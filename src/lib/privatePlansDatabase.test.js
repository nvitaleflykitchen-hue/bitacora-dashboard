// @vitest-environment node
import {it,expect} from 'vitest'
import {PGlite} from '@electric-sql/pglite'
import {readFile} from 'node:fs/promises'

const uid=n=>`00000000-0000-0000-0000-${String(n).padStart(12,'0')}`
it('limita planes, documentos y avances a miembros activos, sin bypass administrativo o de integración',async()=>{
 const db=new PGlite()
 const role=async(id)=>db.exec(`RESET ROLE; SELECT set_config('request.jwt.claim.sub','${uid(id)}',false); SET ROLE authenticated;`)
 const rows=async table=>(await db.query(`SELECT * FROM bitacora.${table}`)).rows
 const insert=async(plan,item,state='en_curso',progress=50,evidence='')=>db.query(`INSERT INTO bitacora.planes_privados_avances(plan_id,entregable_id,estado,progreso,detalle,evidencia) VALUES($1,$2,$3,$4,'Avance ficticio',$5) RETURNING *`,[uid(plan),uid(item),state,progress,evidence])
 try {
  await db.exec(`
   CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
   CREATE SCHEMA auth; CREATE SCHEMA bitacora;
   CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
   GRANT USAGE ON SCHEMA auth,bitacora TO authenticated,anon,service_role;
   CREATE TABLE bitacora.perfiles(id uuid PRIMARY KEY,nombre text,activo boolean,must_change_password boolean,rol text);
   INSERT INTO bitacora.perfiles VALUES
    ('${uid(1)}','Participante de prueba',true,false,'encargado'),
    ('${uid(2)}','Supervisión de prueba',true,false,'encargado'),
    ('${uid(3)}','Admin ajeno',true,false,'admin'),
    ('${uid(4)}','Otro plan',true,false,'admin');
   GRANT SELECT ON bitacora.perfiles TO authenticated;
   ALTER DEFAULT PRIVILEGES IN SCHEMA bitacora GRANT ALL ON TABLES TO anon,authenticated,service_role;
  `)
  await db.exec(await readFile(new URL('../../supabase/migrations/20261208015817_private_development_plans.sql',import.meta.url),'utf8'))
  await db.exec(`
   INSERT INTO bitacora.planes_privados(id,titulo,objetivo,fecha_inicio,duracion_dias,etapas) VALUES
    ('${uid(10)}','Plan de prueba','Objetivo','2026-12-07',180,'[]'),('${uid(20)}','Otro plan','Objetivo','2026-12-07',180,'[]');
   INSERT INTO bitacora.planes_privados_miembros VALUES
    ('${uid(10)}','${uid(1)}','participante','Participante'),('${uid(10)}','${uid(2)}','supervisor','Supervisor'),('${uid(20)}','${uid(4)}','supervisor','Otro');
   INSERT INTO bitacora.planes_privados_entregables(id,plan_id,etapa,orden,titulo,dia_limite) VALUES
    ('${uid(11)}','${uid(10)}',1,1,'Entregable',30),('${uid(21)}','${uid(20)}',1,1,'Otro',30);
   INSERT INTO bitacora.planes_privados_documentos(plan_id,titulo,audiencia,contenido) VALUES
    ('${uid(10)}','Personal','todos','Documento ficticio'),('${uid(10)}','Interno','supervisores','Interno ficticio');
  `)
  await role(3)
  for(const table of ['planes_privados','planes_privados_miembros','planes_privados_entregables','planes_privados_avances','planes_privados_documentos']) expect(await rows(table)).toEqual([])
  await expect(insert(10,11)).rejects.toMatchObject({code:'42501'})
  await expect(db.exec(`INSERT INTO bitacora.planes_privados_miembros VALUES('${uid(10)}','${uid(3)}','supervisor','Intruso')`)).rejects.toMatchObject({code:'42501'})
  await role(1)
  expect((await rows('planes_privados')).map(row=>row.id)).toEqual([uid(10)])
  expect((await rows('planes_privados_documentos')).map(row=>row.titulo)).toEqual(['Personal'])
  expect((await rows('planes_privados_miembros')).length).toBe(1)
  const update=(await insert(10,11)).rows[0]
  expect(update.autor_id).toBe(uid(1));expect(update.autor_nombre).toBe('Participante de prueba')
  await expect(insert(10,11,'validado',100,'Evidencia')).rejects.toMatchObject({code:'42501'})
  await expect(insert(10,21)).rejects.toMatchObject({code:'23503'})
  await expect(insert(20,21)).rejects.toMatchObject({code:'42501'})
  await expect(db.exec(`UPDATE bitacora.planes_privados_avances SET detalle='Ocultar'`)).rejects.toMatchObject({code:'42501'})
  await expect(db.exec('DELETE FROM bitacora.planes_privados_avances')).rejects.toMatchObject({code:'42501'})
  await expect(db.exec(`INSERT INTO bitacora.planes_privados_avances(plan_id,entregable_id,estado,progreso,detalle,autor_id) VALUES('${uid(10)}','${uid(11)}','en_curso',50,'Falso','${uid(2)}')`)).rejects.toMatchObject({code:'42501'})
  await role(2)
  expect((await rows('planes_privados_documentos')).length).toBe(2)
  await expect(insert(10,11,'validado',100,'')).rejects.toMatchObject({code:'23514'})
  await insert(10,11,'validado',100,'Evidencia revisada')
  expect((await rows('planes_privados_avances')).length).toBe(2)
  await db.exec(`RESET ROLE; UPDATE bitacora.perfiles SET must_change_password=true WHERE id='${uid(1)}'`)
  await role(1);expect(await rows('planes_privados')).toEqual([])
  await db.exec(`RESET ROLE; UPDATE bitacora.perfiles SET must_change_password=false,activo=false WHERE id='${uid(1)}'`)
  await role(1);expect(await rows('planes_privados_documentos')).toEqual([])
  await db.exec(`RESET ROLE; DELETE FROM bitacora.planes_privados_miembros WHERE perfil_id='${uid(2)}'`)
  await role(2);expect(await rows('planes_privados_avances')).toEqual([])
  for(const databaseRole of ['anon','service_role']) {
    await db.exec(`RESET ROLE; SET ROLE ${databaseRole}`)
    for(const table of ['planes_privados','planes_privados_miembros','planes_privados_entregables','planes_privados_avances','planes_privados_documentos']) await expect(rows(table)).rejects.toMatchObject({code:'42501'})
  }
 } finally {await db.close()}
},30000)
