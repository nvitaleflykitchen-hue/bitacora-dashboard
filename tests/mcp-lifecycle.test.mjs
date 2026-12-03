import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { DAY, OWNER_ID, DEFAULT_POLICIES, grantUsable, connectionStatus, policyProfile } from '../server/mcp/lifecycle.js'

const admin='10000000-0000-4000-8000-000000000001'
const session='20000000-0000-4000-8000-000000000001'
const client='30000000-0000-4000-8000-000000000001'
const migration = new URL('../supabase/migrations/20261203184158_integrations_lifecycle_recovery.sql',import.meta.url)

test('absolute expiry, inactivity and six authorization states',()=>{
 const now=Date.now(), iso=n=>new Date(n).toISOString()
 const row={created_at:iso(now-DAY),authorized_at:iso(now-DAY),authorization_expires_at:iso(now+269*DAY),refresh_expires_at:iso(now+269*DAY),inactivity_days:90}
 assert.equal(policyProfile({userId:OWNER_ID,functionalProfile:'coordinacion'}),'propietario')
 assert.equal(DEFAULT_POLICIES.propietario,270);assert.equal(DEFAULT_POLICIES.gerencia,365)
 assert.equal(connectionStatus(row,now),'authorized')
 assert.equal(connectionStatus({...row,authorization_expires_at:iso(now+7*DAY)},now),'expiring')
 assert.equal(connectionStatus({...row,authorization_expires_at:iso(now)},now),'expired')
 assert.equal(connectionStatus({...row,authorized_at:iso(now-91*DAY)},now),'inactive')
 assert.equal(connectionStatus({...row,revoked_at:iso(now)},now),'revoked')
 assert.equal(connectionStatus({...row,refresh_expires_at:null,code_expires_at:iso(now+60000)},now),'pending')
 assert.equal(grantUsable({...row,authorized_at:iso(now-91*DAY)},now),false)
 assert.equal(grantUsable({...row,authorized_at:iso(now-91*DAY),last_activity_at:iso(now-DAY)},now),true)
})

test('migration preserves grants, deduplicates alerts, revokes disabled users and enforces MFA recovery',async()=>{
 const db=new PGlite()
 try {
 await db.exec(`
 create role anon;create role authenticated;create role service_role;
 create schema auth;create schema bitacora;create schema fly_integrations_private;create schema cron;
 create function auth.jwt() returns jsonb language sql as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
 create function auth.uid() returns uuid language sql as $$select (auth.jwt()->>'sub')::uuid$$;
 create table auth.sessions(id uuid,user_id uuid,not_after timestamptz);
 create function cron.schedule(text,text,text) returns bigint language sql as $$select 1::bigint$$;
 create table bitacora.perfiles(id uuid primary key,activo boolean,rol text,must_change_password boolean default false);
 create table bitacora.perfil_permisos(perfil_id uuid,modulo text,accion text,activo boolean,detalle jsonb,created_by uuid);
 create unique index fixture_assignment on bitacora.perfil_permisos(perfil_id) where modulo='integraciones';
 create table fly_integrations_private.configurations(id text primary key);
 insert into fly_integrations_private.configurations values('integral');
 create table bitacora.audit_log(id bigserial,usuario_id uuid,accion text,tabla text,registro_id text,detalle jsonb);
 create table bitacora.notificaciones(destinatario_id uuid,modulo text,entidad_tipo text,entidad_id text,titulo text,cuerpo text,prioridad text,url text,dedupe_key text);
 create unique index fixture_notice on bitacora.notificaciones(destinatario_id,dedupe_key) where dedupe_key is not null;
 create table bitacora.mcp_oauth_grants(id uuid primary key default gen_random_uuid(),owner_id uuid,client_id uuid,created_at timestamptz default now(),refresh_expires_at timestamptz,revoked_at timestamptz,access_hash text,refresh_hash text);
 insert into bitacora.perfiles(id,activo,rol) values('${OWNER_ID}',true,'admin'),('${admin}',true,'admin');
 insert into bitacora.mcp_oauth_grants(owner_id,client_id,refresh_expires_at) values('${admin}','${client}',now()+interval '6 days');
 grant usage on schema auth,bitacora to authenticated;
 `)
 const original=await readFile(new URL('../supabase/migrations/20261201013414_integrations_controlled_gateway.sql',import.meta.url),'utf8')
 const start=original.indexOf('create function fly_integrations_private.protect_assignment()')
 const end=original.indexOf('-- The worker owner',start)
 await db.exec(original.slice(start,end))
 await db.exec(await readFile(migration,'utf8'))
 assert.equal((await db.query('select refresh_expires_at=authorization_expires_at as preserved from bitacora.mcp_oauth_grants')).rows[0].preserved,true)
 await db.exec('select fly_integrations_private.notify_expiring_grants();select fly_integrations_private.notify_expiring_grants();')
 assert.equal((await db.query('select count(*)::int as n from bitacora.notificaciones')).rows[0].n,1)
 await db.exec(`update bitacora.perfiles set activo=false where id='${admin}'`)
 assert.ok((await db.query('select revoked_at from bitacora.mcp_oauth_grants')).rows[0].revoked_at)
 await assert.rejects(()=>db.exec(`update bitacora.perfiles set rol='editor' where id='${OWNER_ID}'`),/Owner transfer/)
 await db.exec(`update bitacora.perfiles set activo=true where id='${admin}';insert into auth.sessions values('${session}','${OWNER_ID}',null)`)
 const claims=async(id,aal='aal2',timestamp=Math.floor(Date.now()/1000))=>db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id,aal,session_id:session,amr:[{method:'totp',timestamp}]})])
 await claims(OWNER_ID,'aal1');await db.exec('set role authenticated')
 await assert.rejects(()=>db.query('select bitacora.recover_integration_owner()'),/MFA/)
 await db.exec('reset role');await claims(OWNER_ID)
 await db.exec('set role authenticated')
 const ticket=(await db.query('select bitacora.recover_integration_owner() as result')).rows[0].result.request_id
 await assert.rejects(()=>db.query('select bitacora.recover_integration_owner($1)',[ticket]),/Another active administrator/)
 await db.exec('reset role');await db.exec(`update auth.sessions set user_id='${admin}'`);await claims(admin)
 await db.exec('set role authenticated')
 await db.query('select bitacora.recover_integration_owner($1)',[ticket])
 await assert.rejects(()=>db.query('select bitacora.recover_integration_owner($1)',[ticket]),/Recovery unavailable/)
 await db.exec('reset role')
 const assignment=(await db.query('select * from bitacora.perfil_permisos')).rows[0]
 assert.equal(assignment.created_by,admin);assert.equal(assignment.accion,'integral')
 assert.equal((await db.query("select count(*)::int as n from bitacora.audit_log where detalle->>'operacion'='owner_recovered'")).rows[0].n,1)
 await db.exec('set role anon');await assert.rejects(()=>db.query('select bitacora.recover_integration_owner()'),/permission denied/)
 } finally {await db.close()}
})
