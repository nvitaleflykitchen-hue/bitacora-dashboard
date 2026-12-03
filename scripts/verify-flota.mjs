// Postgres aislado: no usa red ni datos de producción.
import {PGlite} from '@electric-sql/pglite'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const db=new PGlite()
const uid='00000000-0000-0000-0000-000000000001', vid='00000000-0000-0000-0000-000000000002'
await db.exec(`
create role anon; create role authenticated; create schema auth; create schema bitacora; create schema mantenimiento;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table bitacora.perfiles(id uuid,activo boolean default true,must_change_password boolean default false,rol text,email text,nombre text,sede_ids bigint[],grupo_id bigint);
create table bitacora.sedes(id bigint,grupo_id bigint);
create table bitacora.perfil_permisos(perfil_id uuid,modulo text,accion text,activo boolean);
create function public.aero_checklist_acceso(bigint) returns boolean language sql as $$select true$$;
create table mantenimiento.activos(id uuid primary key,tipo text,nombre text,estado text,estado_notas text,estado_cambiado_at timestamptz,updated_at timestamptz,sede_id bigint,sede_nombre text,sede text,responsable text,km_actual bigint,km_lectura_fecha date);
create table mantenimiento.tickets(id uuid primary key default gen_random_uuid(),numero serial,activo_id uuid,activo_nombre text,sede_id bigint,sede text,tipo text,descripcion text,diagnostico text,estado text,prioridad text,categoria text,creado_por uuid,created_at timestamptz default now(),updated_at timestamptz);
create table mantenimiento.visitas_activo(id uuid primary key default gen_random_uuid(),activo_id uuid,fecha timestamptz,visitante text,tipo_visita text,created_by uuid,observacion text);
insert into bitacora.perfiles(id,rol,email,nombre,sede_ids) values('${uid}','operario','operador@example.test','Operador',array[24]);
insert into mantenimiento.activos(id,tipo,nombre,estado,sede_id) values('${vid}','VEHICULO','Unidad ficticia','operativo',24);
grant usage on schema bitacora,mantenimiento,auth to authenticated;
grant select on all tables in schema bitacora to authenticated;
grant select,insert,update,delete on all tables in schema mantenimiento to authenticated;
grant usage on all sequences in schema mantenimiento to authenticated;
`)
const sql=await readFile(new URL('../supabase/migrations/20261203105421_flota_operacion_auditada.sql',import.meta.url),'utf8')
await db.exec(sql);await db.exec(sql)
await db.exec(await readFile(new URL('../supabase/migrations/20261203171821_flota_scope_grupo.sql',import.meta.url),'utf8'))
await db.exec(`set role authenticated;set request.jwt.claim.sub='${uid}'`)
const finding=(id,value='observado',note='Hallazgo de prueba')=>db.query('select public.flota_hallazgo_registrar($1,$2,$3,$4,$5) t',[id,vid,'tablero',value,note]).then(r=>r.rows[0].t)
const first=await finding('00000000-0000-0000-0000-000000000010')
assert.equal((await finding('00000000-0000-0000-0000-000000000010')).id,first.id)
await assert.rejects(()=>finding('00000000-0000-0000-0000-000000000010','critico'),/otro contenido/)
const second=await finding('00000000-0000-0000-0000-000000000011','critico')
assert.equal(second.id,first.id);assert.equal(second.prioridad,'critica')
assert.equal((await db.query('select estado from mantenimiento.activos')).rows[0].estado,'en_reparacion')
assert.equal((await db.query('select count(*)::int n from mantenimiento.tickets')).rows[0].n,1)
await assert.rejects(()=>db.query("select public.flota_estado_cambiar($1,'operativo','Reparado',null,null)",[vid]),/permiso/)
await db.exec(`reset role;update bitacora.perfiles set rol='admin';set role authenticated`)
await assert.rejects(()=>db.query("select public.flota_estado_cambiar($1,'operativo','Reparado','https://example.test/evidencia',$2)",[vid,first.id]),/críticos pendientes/)
await db.query("update mantenimiento.tickets set estado='resuelto' where id=$1",[first.id])
await assert.rejects(()=>db.query("select public.flota_estado_cambiar($1,'operativo','Reparado',null,$2)",[vid,first.id]),/evidencia/)
await db.query("select public.flota_estado_cambiar($1,'operativo','Reparación verificada','https://example.test/evidencia',$2)",[vid,first.id])
assert.equal((await db.query('select estado from mantenimiento.activos')).rows[0].estado,'operativo')
await assert.rejects(()=>db.query("delete from mantenimiento.visitas_activo"),/inmutable/)
await assert.rejects(()=>db.query("insert into mantenimiento.visitas_activo(activo_id,observacion) values($1,'ESTADO_VEHICULO::{}')",[vid]),/se genera/)
await db.exec("reset role;update bitacora.perfiles set rol='operario',sede_ids=array[99]::bigint[];set role authenticated")
await assert.rejects(()=>finding('00000000-0000-0000-0000-000000000012'),/no autorizado/)
await db.exec("reset role;update bitacora.perfiles set rol='grupo',sede_ids=array[24]::bigint[],grupo_id=99;insert into bitacora.sedes values(24,1);set role authenticated")
await assert.rejects(()=>finding('00000000-0000-0000-0000-000000000012'),/no autorizado/)
await db.exec('reset role;set role anon')
await assert.rejects(()=>finding('00000000-0000-0000-0000-000000000012'),/permission denied/)
await db.close()
console.log('Flota: idempotencia, reutilización, escalamiento, restricción, rehabilitación, historial y permisos OK')
