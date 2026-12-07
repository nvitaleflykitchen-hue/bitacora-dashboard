// @vitest-environment node
import {it,expect} from 'vitest'
import {PGlite} from '@electric-sql/pglite'
import {readFile} from 'node:fs/promises'

it('reproduce 42501 y permite solo las columnas de finalización con CAS y RLS activo',async()=>{
 const db=new PGlite()
 try {
  await db.exec(`
   CREATE ROLE service_role BYPASSRLS;
   CREATE ROLE authenticated;
   CREATE SCHEMA bitacora;
   CREATE TABLE bitacora.perfiles(id int PRIMARY KEY, activo boolean, rol text, must_change_password boolean, updated_at timestamptz);
   INSERT INTO bitacora.perfiles VALUES (1,true,'consultor',true,'2026-01-01T00:00:00.123456Z');
   ALTER TABLE bitacora.perfiles ENABLE ROW LEVEL SECURITY;
   GRANT USAGE ON SCHEMA bitacora TO service_role,authenticated;
   GRANT SELECT ON bitacora.perfiles TO service_role;
   SET ROLE service_role;
  `)
  const complete=`UPDATE bitacora.perfiles SET must_change_password=false,updated_at=now()
   WHERE id=1 AND activo AND must_change_password AND updated_at='2026-01-01T00:00:00.123456Z' RETURNING id`
  await expect(db.query(complete)).rejects.toMatchObject({code:'42501'})
  await db.exec('RESET ROLE')
  await db.exec(await readFile(new URL('../../supabase/migrations/20261207135727_password_change_profile_column_grants.sql',import.meta.url),'utf8'))
  await db.exec('SET ROLE service_role')
  await expect(db.query("UPDATE bitacora.perfiles SET rol='admin' WHERE id=1")).rejects.toMatchObject({code:'42501'})
  expect((await db.query(complete)).rows).toEqual([{id:1}])
  expect((await db.query(complete)).rows).toEqual([])
  await db.exec('RESET ROLE')
  await db.exec("UPDATE bitacora.perfiles SET must_change_password=true,updated_at='2026-01-02' WHERE id=1; SET ROLE service_role")
  expect((await db.query(complete)).rows).toEqual([])
  expect((await db.query('SELECT must_change_password FROM bitacora.perfiles')).rows).toEqual([{must_change_password:true}])
  await db.exec('RESET ROLE; SET ROLE authenticated')
  await expect(db.query('UPDATE bitacora.perfiles SET must_change_password=false WHERE id=1')).rejects.toMatchObject({code:'42501'})
 } finally { await db.close() }
},30000)
