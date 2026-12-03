-- REVIEW REQUIRED: additive lifecycle policy. No existing grant is extended.
-- Target: mixyhfdlzjarvszinytk. Apply before deploying the application.
begin;
create table bitacora.mcp_authorization_policies (
  profile text primary key,
  max_days integer not null check(max_days between 1 and 450),
  inactivity_days integer not null default 90 check(inactivity_days between 1 and 90)
);
alter table bitacora.mcp_authorization_policies enable row level security;
revoke all on bitacora.mcp_authorization_policies from public, anon, authenticated;
grant select on bitacora.mcp_authorization_policies to service_role;
insert into bitacora.mcp_authorization_policies(profile,max_days) values
 ('propietario',270),('gerencia',365),('coordinacion',365),('operaciones',365),
 ('rrhh',180),('calidad',180),('mantenimiento',180),('comedores',180),('externos',30);

alter table bitacora.mcp_oauth_grants
 add column authorized_at timestamptz,
 add column authorization_expires_at timestamptz,
 add column functional_profile text,
 add column inactivity_days integer not null default 90 check(inactivity_days between 1 and 90),
 add column last_activity_at timestamptz;
-- Preserve the exact expiry of existing authorizations and all assignments.
update bitacora.mcp_oauth_grants set authorization_expires_at=refresh_expires_at,
 authorized_at=created_at where refresh_expires_at is not null;

-- Record grant lifecycle transitions in the same transaction as their change.
create function fly_integrations_private.audit_grant_lifecycle() returns trigger
language plpgsql security definer set search_path='' as $$
declare op text;
begin
 if new.revoked_at is not null and old.revoked_at is null then op:='authorization_revoked';
 elsif new.access_hash is distinct from old.access_hash and new.access_hash is not null then op:=case when old.refresh_hash is null then 'token_issued' else 'token_refreshed' end;
 elsif new.authorized_at is not null and old.authorized_at is null then op:='authorization_created';
 else return new; end if;
 insert into bitacora.audit_log(usuario_id,accion,tabla,registro_id,detalle)
 values(new.owner_id,'integration_request','integraciones',new.id::text,
 jsonb_build_object('canal','oauth','operacion',op,'resultado','success','grant_id',new.id,'client_id',new.client_id));
 return new;
end $$;
revoke all on function fly_integrations_private.audit_grant_lifecycle() from public,anon,authenticated,service_role;
create trigger audit_grant_lifecycle after update on bitacora.mcp_oauth_grants
 for each row execute function fly_integrations_private.audit_grant_lifecycle();

-- Every disabled profile loses its grants in the same transaction. Re-enabling
-- the profile requires new consent; no old authorization is resurrected.
create function fly_integrations_private.revoke_disabled_user() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if not new.activo and old.activo then
  update bitacora.mcp_oauth_grants set revoked_at=coalesce(revoked_at,now()) where owner_id=new.id and revoked_at is null;
 end if;
 return new;
end $$;
revoke all on function fly_integrations_private.revoke_disabled_user() from public,anon,authenticated,service_role;
create trigger integrations_revoke_disabled after update of activo on bitacora.perfiles
 for each row execute function fly_integrations_private.revoke_disabled_user();

-- Scheduled inside Postgres: no public HTTP cron endpoint or client credentials.
create function fly_integrations_private.notify_expiring_grants() returns void
language plpgsql security definer set search_path='' as $$
declare g record; stage text; deadline timestamptz;
begin
 for g in select * from bitacora.mcp_oauth_grants where owner_id is not null and revoked_at is null and refresh_expires_at is not null loop
  deadline:=least(coalesce(g.authorization_expires_at,g.refresh_expires_at),coalesce(g.last_activity_at,g.authorized_at,g.created_at)+make_interval(days=>g.inactivity_days));
  stage:=case when deadline<=now() then 'expired' when deadline<=now()+interval '7 days' then '7' when deadline<=now()+interval '15 days' then '15' else null end;
  if stage is null then continue; end if;
  insert into bitacora.notificaciones(destinatario_id,modulo,entidad_tipo,entidad_id,titulo,cuerpo,prioridad,url,dedupe_key)
  values(g.owner_id,'integraciones','mcp_authorization',g.id::text,
    case when stage='expired' then 'Autorización MCP vencida o inactiva' else 'Autorización MCP próxima a vencer' end,
    'Revisá Integraciones e iniciá una nueva autorización desde tu asistente. Vencimiento efectivo: '||deadline::text,
    'alta','/?view=integraciones','mcp:'||g.id::text||':'||stage)
  on conflict(destinatario_id,dedupe_key) where dedupe_key is not null do nothing;
  if found then
   insert into bitacora.audit_log(usuario_id,accion,tabla,registro_id,detalle)
   values(g.owner_id,'integration_request','integraciones',g.id::text,jsonb_build_object('canal','scheduler','operacion',case when stage='expired' then 'authorization_expired' else 'expiry_notice' end,'resultado','success','grant_id',g.id,'client_id',g.client_id,'stage',stage));
  end if;
 end loop;
end $$;
revoke all on function fly_integrations_private.notify_expiring_grants() from public,anon,authenticated,service_role;
select cron.schedule('fly-mcp-authorization-alerts','15 * * * *','select fly_integrations_private.notify_expiring_grants()');


-- Recovery is a two-person, MFA-authenticated operation. No trigger is disabled
-- and no session identity is forged. The approver is the actual second admin.
create table fly_integrations_private.owner_recoveries (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null check(owner_id='626b2a44-be84-4b3e-a03f-505eaf9d195e'),
 requested_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '30 minutes',
 approved_by uuid,
 completed_at timestamptz
);
alter table fly_integrations_private.owner_recoveries enable row level security;
revoke all on fly_integrations_private.owner_recoveries from public,anon,authenticated,service_role;

create function bitacora.recover_integration_owner(p_request uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); owner_uuid constant uuid:='626b2a44-be84-4b3e-a03f-505eaf9d195e'; ticket fly_integrations_private.owner_recoveries; mfa_at timestamptz;
begin
 select max(to_timestamp((a->>'timestamp')::double precision)) into mfa_at
 from jsonb_array_elements(coalesce(auth.jwt()->'amr','[]')) a where a->>'method' in ('totp','phone','webauthn');
 if not exists(select 1 from auth.sessions where id=(auth.jwt()->>'session_id')::uuid and user_id=actor and (not_after is null or not_after>now())) then raise exception 'Active session required' using errcode='42501'; end if;
 if actor is null or coalesce(auth.jwt()->>'aal','')<>'aal2' or mfa_at is null or mfa_at<now()-interval '5 minutes' or mfa_at>now()+interval '1 minute' then
  raise exception 'Recent MFA verification required' using errcode='42501';
 end if;
 if p_request is null then
  if actor<>owner_uuid then raise exception 'Owner required' using errcode='42501'; end if;
  if exists(select 1 from fly_integrations_private.owner_recoveries where owner_id=actor and expires_at>now() and completed_at is null) then
   raise exception 'Recovery already pending';
  end if;
  insert into fly_integrations_private.owner_recoveries(owner_id) values(actor) returning * into ticket;
  insert into bitacora.notificaciones(destinatario_id,modulo,entidad_tipo,entidad_id,titulo,cuerpo,prioridad,url,dedupe_key)
   select id,'integraciones','owner_recovery',ticket.id::text,'Recuperación del propietario pendiente','El propietario verificó MFA. Revisá la solicitud en Integraciones.','alta','/?view=integraciones','owner-recovery:'||ticket.id::text
   from bitacora.perfiles where activo and rol='admin' and id<>actor;
 else
  if actor=owner_uuid or not exists(select 1 from bitacora.perfiles where id=actor and activo and rol='admin' and not coalesce(must_change_password,false)) then
   raise exception 'Another active administrator required' using errcode='42501';
  end if;
  select * into ticket from fly_integrations_private.owner_recoveries where id=p_request and completed_at is null and expires_at>now() for update;
  if ticket.id is null then raise exception 'Recovery unavailable' using errcode='42501'; end if;
  update bitacora.perfiles set activo=true,rol='admin' where id=owner_uuid;
  -- protect_assignment observes auth.uid() of the real authenticated approver.
  insert into bitacora.perfil_permisos(perfil_id,modulo,accion,activo,detalle)
   values(owner_uuid,'integraciones','integral',true,'{"functional_profile":"coordinacion"}')
   on conflict(perfil_id) where modulo='integraciones' do update set accion=excluded.accion,activo=excluded.activo,detalle=excluded.detalle;
  update fly_integrations_private.owner_recoveries set approved_by=actor,completed_at=now() where id=ticket.id;
  insert into bitacora.notificaciones(destinatario_id,modulo,entidad_tipo,entidad_id,titulo,cuerpo,prioridad,url,dedupe_key)
   select id,'integraciones','owner_recovery',ticket.id::text,'Acceso del propietario recuperado','Recuperación aprobada con MFA y registrada en Trazabilidad.','alta','/?view=integraciones','owner-recovered:'||ticket.id::text
   from bitacora.perfiles where activo and rol='admin';
 end if;
 insert into bitacora.audit_log(usuario_id,accion,tabla,registro_id,detalle)
 values(actor,'integration_request','integraciones',ticket.id::text,jsonb_build_object('canal','app','operacion',case when p_request is null then 'owner_recovery_requested' else 'owner_recovered' end,'resultado','success','owner_id',owner_uuid,'request_id',ticket.id));
 return jsonb_build_object('request_id',ticket.id,'completed',p_request is not null);
end $$;
revoke all on function bitacora.recover_integration_owner(uuid) from public,anon,service_role;
grant execute on function bitacora.recover_integration_owner(uuid) to authenticated;

create function bitacora.pending_owner_recoveries() returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from bitacora.perfiles where id=auth.uid() and activo and rol='admin') then
  raise exception 'Admin required' using errcode='42501';
 end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'requested_at',requested_at,'expires_at',expires_at)),'[]') from fly_integrations_private.owner_recoveries where completed_at is null and expires_at>now());
end $$;
revoke all on function bitacora.pending_owner_recoveries() from public,anon,service_role;
grant execute on function bitacora.pending_owner_recoveries() to authenticated;

-- The owner identity is a fixed UUID, never a mutable role label or email.
-- This blocks unilateral removal; transfer of ownership requires a separate,
-- explicitly reviewed migration rather than an ordinary user-edit action.
create function fly_integrations_private.protect_owner_identity() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if old.id='626b2a44-be84-4b3e-a03f-505eaf9d195e' then
  if tg_op='DELETE' then raise exception 'Owner transfer requires reviewed procedure' using errcode='42501'; end if;
  if new.id<>old.id or (old.rol='admin' and new.rol<>'admin') then
   raise exception 'Owner transfer requires reviewed procedure' using errcode='42501';
  end if;
 end if;
 if tg_op='DELETE' then return old; end if; return new;
end $$;
revoke all on function fly_integrations_private.protect_owner_identity() from public,anon,authenticated,service_role;
create trigger protect_integration_owner before update or delete on bitacora.perfiles for each row execute function fly_integrations_private.protect_owner_identity();

create function fly_integrations_private.audit_assignment_change() returns trigger
language plpgsql security definer set search_path='' as $audit$
declare item bitacora.perfil_permisos;
begin
 if tg_op='DELETE' then item:=old; else item:=new; end if;
 if item.modulo='integraciones' then
  insert into bitacora.audit_log(usuario_id,accion,tabla,registro_id,detalle)
  values(auth.uid(),'integration_request','integraciones',item.perfil_id::text,
   jsonb_build_object('canal','app','operacion','assignment_'||lower(tg_op),'resultado','success','target_id',item.perfil_id,'configuration',item.accion,'enabled',item.activo,'scope',item.detalle));
 end if;
 if tg_op='DELETE' then return old; end if; return new;
end $audit$;
revoke all on function fly_integrations_private.audit_assignment_change() from public,anon,authenticated,service_role;
create trigger audit_integration_assignment after insert or update or delete on bitacora.perfil_permisos for each row execute function fly_integrations_private.audit_assignment_change();
commit;
