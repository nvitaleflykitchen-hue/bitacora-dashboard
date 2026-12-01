-- Applied with explicit user approval to mixyhfdlzjarvszinytk.
-- Remote migration version: 20261201094302; writes remain disabled.
-- Reuses Auth identities, perfiles, perfil_permisos and audit_log.
begin;

create schema fly_integrations_private;
revoke all on schema fly_integrations_private from public, anon, authenticated, service_role;
create role fly_integrations_executor nologin inherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
-- Membership applies the existing policies TO authenticated. It does not give
-- authenticated membership in the executor or the ability to call its functions.
grant authenticated to fly_integrations_executor;
grant usage on schema fly_integrations_private, bitacora, mantenimiento, equipo, auth to fly_integrations_executor;
grant usage on schema fly_integrations_private to service_role;

create table fly_integrations_private.operation_catalog (name text primary key, definition jsonb not null);
create table fly_integrations_private.configurations (
  id text primary key check (id ~ '^[a-z][a-z0-9_]{1,63}$'),
  name text not null check(length(name) between 1 and 100), department text not null check(length(department)<=100),
  enabled boolean not null default true, writes_enabled boolean not null default false,
  operations text[] not null, fields jsonb not null default '{}', task_categories text[],
  updated_at timestamptz not null default now()
);
create table fly_integrations_private.settings (
  id boolean primary key default true check(id), enabled boolean not null default true,
  writes_enabled boolean not null default false
);
insert into fly_integrations_private.settings(id) values(true);

insert into fly_integrations_private.operation_catalog values ('get_auditorias','{"name":"get_auditorias","route":"auditorias","description":"Auditorías autorizadas","view":"calidadHub","domain":"calidad","table":"bitacora.auditorias_internas","columns":["id","codigo","sede_id","tipo_auditoria","origen","estado","fecha_auditoria","fecha_programada","porcentaje_cumplimiento","resultado","puntaje_obtenido","puntaje_maximo","resumen","conclusiones"],"dateField":"fecha_auditoria","operation":"read","input_fields":["escala_id","desde","hasta","limite","offset","estado","campo_fecha"],"input_schema":{"$schema":"https://json-schema.org/draft/2020-12/schema","type":"object","properties":{"escala_id":{"type":"integer","exclusiveMinimum":0,"maximum":9007199254740991},"desde":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"},"hasta":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"},"limite":{"default":20,"type":"integer","minimum":1,"maximum":50},"offset":{"default":0,"type":"integer","minimum":0,"maximum":10000},"estado":{"type":"string","enum":["Borrador","Programada","En curso","Finalizada","Cerrada","Cancelada"]},"campo_fecha":{"default":"fecha_auditoria","type":"string","enum":["fecha_auditoria","fecha_programada"]}},"required":["limite","offset","campo_fecha"],"additionalProperties":false}}'::jsonb);
insert into fly_integrations_private.operation_catalog values ('get_capa_acciones','{"name":"get_capa_acciones","route":"acciones-capa","description":"Acciones correctivas y preventivas; Cerrado incluye Completada y Verificada","view":"capa","domain":"calidad","table":"bitacora.capa","columns":["id","codigo","sede_id","auditoria_codigo","tipo","descripcion","estado","fecha_limite","fecha_cierre","eficacia_verificada","created_at"],"dateField":"created_at","operation":"read","input_fields":["escala_id","desde","hasta","limite","offset","estado","auditoria_codigo"],"input_schema":{"$schema":"https://json-schema.org/draft/2020-12/schema","type":"object","properties":{"escala_id":{"type":"integer","exclusiveMinimum":0,"maximum":9007199254740991},"desde":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"},"hasta":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"},"limite":{"default":20,"type":"integer","minimum":1,"maximum":50},"offset":{"default":0,"type":"integer","minimum":0,"maximum":10000},"estado":{"type":"string","enum":["Pendiente","En curso","Cerrado"]},"auditoria_codigo":{"type":"string","minLength":1,"maxLength":100}},"required":["limite","offset"],"additionalProperties":false}}'::jsonb);
insert into fly_integrations_private.operation_catalog values ('get_registros_temperatura','{"name":"get_registros_temperatura","route":"novedades-cadena-frio","description":"Novedades textuales de cadena de frío; no son mediciones de temperatura","view":"sedesHub","domain":"operaciones","table":"bitacora.registros","columns":["id","sede_id","sede_nombre","fecha_reporte","turno","estado_b","detalle_b"],"dateField":"fecha_reporte","operation":"read","input_fields":["escala_id","desde","hasta","limite","offset","sector","camara"],"input_schema":{"$schema":"https://json-schema.org/draft/2020-12/schema","type":"object","properties":{"escala_id":{"type":"integer","exclusiveMinimum":0,"maximum":9007199254740991},"desde":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"},"hasta":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"},"limite":{"default":20,"type":"integer","minimum":1,"maximum":50},"offset":{"default":0,"type":"integer","minimum":0,"maximum":10000},"sector":{"type":"string","minLength":1,"maxLength":100},"camara":{"type":"string","minLength":1,"maxLength":100}},"required":["limite","offset"],"additionalProperties":false}}'::jsonb);
insert into fly_integrations_private.operation_catalog values ('get_checklists','{"name":"get_checklists","route":"checklists","description":"Checklists de apertura y cierre; resumen de la página consultada","view":"sedesHub","domain":"operaciones","table":"bitacora.checklists","columns":["id","sede_id","sede_nombre","tipo","turno","fecha","items_ok","items_total","observaciones"],"dateField":"fecha","operation":"read","input_fields":["escala_id","desde","hasta","limite","offset","tipo","periodo"],"input_schema":{"$schema":"https://json-schema.org/draft/2020-12/schema","type":"object","properties":{"escala_id":{"type":"integer","exclusiveMinimum":0,"maximum":9007199254740991},"desde":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"},"hasta":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"},"limite":{"default":20,"type":"integer","minimum":1,"maximum":50},"offset":{"default":0,"type":"integer","minimum":0,"maximum":10000},"tipo":{"type":"string","enum":["apertura","cierre"]},"periodo":{"default":"diario","type":"string","enum":["diario","semanal"]}},"required":["limite","offset","periodo"],"additionalProperties":false}}'::jsonb);
insert into fly_integrations_private.operation_catalog values ('get_sedes','{"name":"get_sedes","route":"sedes","description":"Sedes autorizadas","view":"sedesHub","domain":"operaciones","table":"bitacora.sedes","columns":["id","nombre","tipo","activa"],"dateField":"created_at","operation":"read","input_fields":["escala_id","desde","hasta","limite","offset"],"input_schema":{"$schema":"https://json-schema.org/draft/2020-12/schema","type":"object","properties":{"escala_id":{"type":"integer","exclusiveMinimum":0,"maximum":9007199254740991},"desde":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"},"hasta":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"},"limite":{"default":20,"type":"integer","minimum":1,"maximum":50},"offset":{"default":0,"type":"integer","minimum":0,"maximum":10000}},"required":["limite","offset"],"additionalProperties":false}}'::jsonb);
insert into fly_integrations_private.operation_catalog values ('get_tareas','{"name":"get_tareas","route":"tareas","description":"Tareas autorizadas del área y sedes asignadas","view":"tareas","domain":"tareas","table":"bitacora.tareas","columns":["id","sede_id","titulo","descripcion","categoria","estado","prioridad","fecha_limite","responsable_id","created_at","updated_at"],"dateField":"created_at","operation":"read","input_fields":["escala_id","desde","hasta","limite","offset","estado"],"input_schema":{"$schema":"https://json-schema.org/draft/2020-12/schema","type":"object","properties":{"escala_id":{"type":"integer","exclusiveMinimum":0,"maximum":9007199254740991},"desde":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"},"hasta":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"},"limite":{"default":20,"type":"integer","minimum":1,"maximum":50},"offset":{"default":0,"type":"integer","minimum":0,"maximum":10000},"estado":{"type":"string","enum":["Pendiente","En proceso","Resuelto","Cancelado"]}},"required":["limite","offset"],"additionalProperties":false}}'::jsonb);
insert into fly_integrations_private.operation_catalog values ('get_personal','{"name":"get_personal","route":"personal","description":"Personal operativo: identificación laboral mínima, sin DNI, remuneraciones ni datos médicos","view":"equipo","domain":"equipo","table":"equipo.personas","columns":["id","nombre","apellido","puesto","area","sede_ids","activo"],"dateField":"created_at","operation":"read","input_fields":["escala_id","desde","hasta","limite","offset"],"input_schema":{"$schema":"https://json-schema.org/draft/2020-12/schema","type":"object","properties":{"escala_id":{"type":"integer","exclusiveMinimum":0,"maximum":9007199254740991},"desde":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"},"hasta":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"},"limite":{"default":20,"type":"integer","minimum":1,"maximum":50},"offset":{"default":0,"type":"integer","minimum":0,"maximum":10000}},"required":["limite","offset"],"additionalProperties":false}}'::jsonb);
insert into fly_integrations_private.operation_catalog values ('get_activos','{"name":"get_activos","route":"activos","description":"Equipos y activos autorizados, sin documentos privados","view":"mntActivos","domain":"mantenimiento","table":"mantenimiento.activos","columns":["id","codigo_interno","tipo","nombre","marca","modelo","estado","sede_id","dominio","km_actual","km_lectura_fecha"],"dateField":"created_at","operation":"read","input_fields":["escala_id","desde","hasta","limite","offset"],"input_schema":{"$schema":"https://json-schema.org/draft/2020-12/schema","type":"object","properties":{"escala_id":{"type":"integer","exclusiveMinimum":0,"maximum":9007199254740991},"desde":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"},"hasta":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"},"limite":{"default":20,"type":"integer","minimum":1,"maximum":50},"offset":{"default":0,"type":"integer","minimum":0,"maximum":10000}},"required":["limite","offset"],"additionalProperties":false}}'::jsonb);
insert into fly_integrations_private.operation_catalog values ('get_mantenimiento','{"name":"get_mantenimiento","route":"mantenimiento","description":"Tickets de mantenimiento autorizados","view":"mntTickets","domain":"mantenimiento","table":"mantenimiento.tickets","columns":["id","numero","sede_id","tipo","activo_id","estado","descripcion","diagnostico","prioridad","created_at","updated_at"],"dateField":"created_at","operation":"read","input_fields":["escala_id","desde","hasta","limite","offset","estado"],"input_schema":{"$schema":"https://json-schema.org/draft/2020-12/schema","type":"object","properties":{"escala_id":{"type":"integer","exclusiveMinimum":0,"maximum":9007199254740991},"desde":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"},"hasta":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"},"limite":{"default":20,"type":"integer","minimum":1,"maximum":50},"offset":{"default":0,"type":"integer","minimum":0,"maximum":10000},"estado":{"type":"string","enum":["abierto","aprobado","en_progreso","resuelto","rechazado"]}},"required":["limite","offset"],"additionalProperties":false}}'::jsonb);
insert into fly_integrations_private.operation_catalog values ('get_no_conformidades','{"name":"get_no_conformidades","route":"no-conformidades","description":"No conformidades de las sedes autorizadas","view":"noConformidades","domain":"calidad","table":"bitacora.no_conformidades","columns":["id","codigo","sede_id","descripcion","categoria","estado","fecha_apertura","fecha_cierre","created_at"],"dateField":"fecha_apertura","operation":"read","input_fields":["escala_id","desde","hasta","limite","offset"],"input_schema":{"$schema":"https://json-schema.org/draft/2020-12/schema","type":"object","properties":{"escala_id":{"type":"integer","exclusiveMinimum":0,"maximum":9007199254740991},"desde":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"},"hasta":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"},"limite":{"default":20,"type":"integer","minimum":1,"maximum":50},"offset":{"default":0,"type":"integer","minimum":0,"maximum":10000}},"required":["limite","offset"],"additionalProperties":false}}'::jsonb);
insert into fly_integrations_private.operation_catalog values ('crear_tarea','{"name":"crear_tarea","route":"tareas","description":"Crear una tarea individual en una sede autorizada","view":"tareas","domain":"tareas","operation":"create","input_fields":["escala_id","titulo","descripcion","categoria","prioridad","fecha_limite","idempotency_key"],"input_schema":{"$schema":"https://json-schema.org/draft/2020-12/schema","type":"object","properties":{"escala_id":{"type":"integer","exclusiveMinimum":0,"maximum":9007199254740991},"titulo":{"type":"string","minLength":1,"maxLength":200},"descripcion":{"type":"string","minLength":1,"maxLength":4000},"categoria":{"type":"string","enum":["A","B","C","D","E","F","G","H","OTRA"]},"prioridad":{"default":"Media","type":"string","enum":["Alta","Media","Baja"]},"fecha_limite":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"},"idempotency_key":{"type":"string","format":"uuid","pattern":"^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$","description":"Identificador único de la operación; reutilizar al reintentar la misma solicitud"}},"required":["escala_id","titulo","categoria","prioridad","idempotency_key"],"additionalProperties":false}}'::jsonb);
insert into fly_integrations_private.operation_catalog values ('actualizar_tarea','{"name":"actualizar_tarea","route":"tareas","description":"Actualizar una tarea abierta; no permite cierres, cancelaciones ni cambios de sede","view":"tareas","domain":"tareas","operation":"update","input_fields":["id","escala_id","titulo","descripcion","prioridad","fecha_limite","estado","idempotency_key"],"input_schema":{"$schema":"https://json-schema.org/draft/2020-12/schema","type":"object","properties":{"id":{"type":"integer","exclusiveMinimum":0,"maximum":9007199254740991},"escala_id":{"type":"integer","exclusiveMinimum":0,"maximum":9007199254740991},"titulo":{"type":"string","minLength":1,"maxLength":200},"descripcion":{"type":"string","minLength":1,"maxLength":4000},"prioridad":{"default":"Media","type":"string","enum":["Alta","Media","Baja"]},"fecha_limite":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"},"estado":{"type":"string","enum":["Pendiente","En proceso"]},"idempotency_key":{"type":"string","format":"uuid","pattern":"^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$","description":"Identificador único de la operación; reutilizar al reintentar la misma solicitud"}},"required":["id","escala_id","idempotency_key"],"additionalProperties":false}}'::jsonb);
insert into fly_integrations_private.operation_catalog values ('crear_ticket','{"name":"crear_ticket","route":"mantenimiento","description":"Crear una solicitud individual de mantenimiento","view":"mntTickets","domain":"mantenimiento","operation":"create","action":"report","input_fields":["escala_id","descripcion","tipo","prioridad","activo_id","idempotency_key"],"input_schema":{"$schema":"https://json-schema.org/draft/2020-12/schema","type":"object","properties":{"escala_id":{"type":"integer","exclusiveMinimum":0,"maximum":9007199254740991},"descripcion":{"type":"string","minLength":1,"maxLength":4000},"tipo":{"default":"correctivo","type":"string","enum":["correctivo","preventivo"]},"prioridad":{"default":"media","type":"string","enum":["baja","media","alta","critica"]},"activo_id":{"type":"string","format":"uuid","pattern":"^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"},"idempotency_key":{"type":"string","format":"uuid","pattern":"^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$","description":"Identificador único de la operación; reutilizar al reintentar la misma solicitud"}},"required":["escala_id","descripcion","tipo","prioridad","idempotency_key"],"additionalProperties":false}}'::jsonb);
insert into fly_integrations_private.operation_catalog values ('actualizar_ticket','{"name":"actualizar_ticket","route":"mantenimiento","description":"Actualizar diagnóstico/prioridad de un ticket abierto; no aprueba presupuestos ni cierra trabajos","view":"mntTickets","domain":"mantenimiento","operation":"update","input_fields":["id","escala_id","diagnostico","prioridad","idempotency_key"],"input_schema":{"$schema":"https://json-schema.org/draft/2020-12/schema","type":"object","properties":{"id":{"type":"string","format":"uuid","pattern":"^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"},"escala_id":{"type":"integer","exclusiveMinimum":0,"maximum":9007199254740991},"diagnostico":{"type":"string","minLength":1,"maxLength":4000},"prioridad":{"default":"media","type":"string","enum":["baja","media","alta","critica"]},"idempotency_key":{"type":"string","format":"uuid","pattern":"^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$","description":"Identificador único de la operación; reutilizar al reintentar la misma solicitud"}},"required":["id","escala_id","idempotency_key"],"additionalProperties":false}}'::jsonb);
insert into fly_integrations_private.configurations(id,name,department,operations,task_categories) select v->>'id',v->>'name',v->>'department',array(select jsonb_array_elements_text(v->'operations')),case when v->'task_categories'='null'::jsonb then null else array(select jsonb_array_elements_text(v->'task_categories')) end from (select '{"id":"integral","name":"Acceso Integral Multisede","department":"Dirección y Coordinación","operations":["get_auditorias","get_capa_acciones","get_registros_temperatura","get_checklists","get_sedes","get_tareas","get_personal","get_activos","get_mantenimiento","get_no_conformidades","crear_tarea","actualizar_tarea","crear_ticket","actualizar_ticket"],"task_categories":null,"enabled":true,"writes_enabled":false,"fields":{}}'::jsonb v) s;
insert into fly_integrations_private.configurations(id,name,department,operations,task_categories) select v->>'id',v->>'name',v->>'department',array(select jsonb_array_elements_text(v->'operations')),case when v->'task_categories'='null'::jsonb then null else array(select jsonb_array_elements_text(v->'task_categories')) end from (select '{"id":"rrhh","name":"Recursos Humanos","department":"Recursos Humanos","operations":["get_sedes","get_personal","get_tareas","crear_tarea","actualizar_tarea"],"task_categories":["G"],"enabled":true,"writes_enabled":false,"fields":{}}'::jsonb v) s;
insert into fly_integrations_private.configurations(id,name,department,operations,task_categories) select v->>'id',v->>'name',v->>'department',array(select jsonb_array_elements_text(v->'operations')),case when v->'task_categories'='null'::jsonb then null else array(select jsonb_array_elements_text(v->'task_categories')) end from (select '{"id":"mantenimiento","name":"Mantenimiento multisede","department":"Mantenimiento","operations":["get_sedes","get_activos","get_mantenimiento","get_tareas","crear_ticket","actualizar_ticket"],"task_categories":["E"],"enabled":true,"writes_enabled":false,"fields":{}}'::jsonb v) s;
insert into fly_integrations_private.configurations(id,name,department,operations,task_categories) select v->>'id',v->>'name',v->>'department',array(select jsonb_array_elements_text(v->'operations')),case when v->'task_categories'='null'::jsonb then null else array(select jsonb_array_elements_text(v->'task_categories')) end from (select '{"id":"comedores","name":"Servicios asignados","department":"Comedores","operations":["get_sedes","get_personal","get_checklists","get_registros_temperatura","get_tareas","get_activos","get_mantenimiento","get_auditorias","crear_tarea","actualizar_tarea","crear_ticket"],"task_categories":null,"enabled":true,"writes_enabled":false,"fields":{}}'::jsonb v) s;
insert into fly_integrations_private.configurations(id,name,department,operations,task_categories) select v->>'id',v->>'name',v->>'department',array(select jsonb_array_elements_text(v->'operations')),case when v->'task_categories'='null'::jsonb then null else array(select jsonb_array_elements_text(v->'task_categories')) end from (select '{"id":"calidad","name":"Calidad multisede","department":"Calidad","operations":["get_sedes","get_auditorias","get_capa_acciones","get_no_conformidades","get_registros_temperatura","get_checklists","get_tareas","crear_tarea","actualizar_tarea"],"task_categories":["F"],"enabled":true,"writes_enabled":false,"fields":{}}'::jsonb v) s;

alter table bitacora.perfil_permisos add column detalle jsonb not null default '{}';
alter table bitacora.perfil_permisos drop constraint perfil_permisos_accion_check;
alter table bitacora.perfil_permisos drop constraint perfil_permisos_modulo_check;
alter table bitacora.perfil_permisos drop constraint perfil_permisos_scope_check;
alter table bitacora.perfil_permisos add constraint perfil_permisos_scope_check check (
  (modulo='compras' and accion in ('request','manage','supervise','invoice','receive')) or
  (modulo='personal' and accion='report') or
  (modulo='mantenimiento' and accion='manage_all') or
  (modulo='integraciones' and accion ~ '^[a-z][a-z0-9_]{1,63}$')
);
create unique index perfil_integracion_unica on bitacora.perfil_permisos(perfil_id) where modulo='integraciones';

create table fly_integrations_private.api_keys (
  id uuid primary key, owner_id uuid not null references bitacora.perfiles(id),
  name text not null check(length(name) between 1 and 100), platform text not null check(length(platform)<=80),
  secret_hash text not null unique check(secret_hash ~ '^[a-f0-9]{64}$'),
  operations text[] not null, created_at timestamptz not null default now(), expires_at timestamptz not null,
  last_used_at timestamptz, revoked_at timestamptz, created_by uuid not null references bitacora.perfiles(id),
  check(expires_at > created_at and expires_at <= created_at + interval '90 days')
);
create index integration_keys_owner on fly_integrations_private.api_keys(owner_id,created_at desc);
create table fly_integrations_private.rate_windows (
  actor uuid not null, window_at timestamptz not null, used integer not null,
  primary key(actor,window_at)
);
create table fly_integrations_private.idempotency (
  actor uuid not null, key uuid not null, fingerprint text not null, result jsonb,
  created_at timestamptz not null default now(), primary key(actor,key)
);
alter table bitacora.mcp_oauth_grants add column allowed_operations text[];
-- Old grants deliberately remain NULL: reconnect to consent to a bounded catalog.
alter table bitacora.mcp_oauth_grants add column scopes text[] not null default array['mcp:read'];

do $block$
declare t text;
begin
  foreach t in array array['operation_catalog','configurations','settings','api_keys','rate_windows','idempotency'] loop
    execute format('alter table fly_integrations_private.%I enable row level security',t);
    execute format('revoke all on fly_integrations_private.%I from public,anon,authenticated,service_role',t);
    execute format('grant select on fly_integrations_private.%I to fly_integrations_executor',t);
    execute format('create policy executor_read on fly_integrations_private.%I for select to fly_integrations_executor using(true)',t);
    if t <> 'operation_catalog' then
      execute format('grant insert,update,delete on fly_integrations_private.%I to fly_integrations_executor',t);
      execute format('create policy executor_write on fly_integrations_private.%I for all to fly_integrations_executor using(true) with check(true)',t);
    end if;
  end loop;
end $block$;
-- Key validation uses the dedicated lookup RPC; no direct backend table grant.
-- Administrative persistence remains backend-only; business data is never read
-- by the service_role connection, only by the RLS-enforced worker below.
grant insert on bitacora.audit_log to fly_integrations_executor;
grant usage on sequence bitacora.audit_log_id_seq to fly_integrations_executor;
create policy integration_audit_append on bitacora.audit_log for insert to fly_integrations_executor
with check(usuario_id=auth.uid() and tabla='integraciones' and accion='integration_request');

create function fly_integrations_private.check_configuration() returns trigger
language plpgsql security invoker set search_path='' as $fn$
declare k text; requested jsonb; def jsonb;
begin
  if cardinality(new.operations)>100 or jsonb_typeof(new.fields)<>'object' or octet_length(new.fields::text)>16000 then raise exception 'Invalid configuration'; end if;
  foreach k in array new.operations loop
    if not exists(select 1 from fly_integrations_private.operation_catalog where name=k) then raise exception 'Unknown operation'; end if;
  end loop;
  for k,requested in select * from jsonb_each(new.fields) loop
    select definition into def from fly_integrations_private.operation_catalog where name=k;
    if def is null or jsonb_typeof(requested)<>'array' or exists(
      select 1 from jsonb_array_elements_text(requested) f where not (
        case when def->>'operation'='read' then def->'columns' else def->'input_fields' end ? f
      )
    ) then raise exception 'Unknown field'; end if;
  end loop;
  if new.task_categories is not null and not new.task_categories <@ array['A','B','C','D','E','F','G','H','OTRA'] then raise exception 'Invalid task categories'; end if;
  new.updated_at:=now(); return new;
end $fn$;
create trigger validate_integration_configuration before insert or update on fly_integrations_private.configurations
for each row execute function fly_integrations_private.check_configuration();

create function fly_integrations_private.protect_assignment() returns trigger
language plpgsql security invoker set search_path='' as $fn$
declare actor uuid:=auth.uid(); label text;
begin
  if new.modulo<>'integraciones' and (tg_op='INSERT' or old.modulo<>'integraciones') then return new; end if;
  if new.modulo<>'integraciones' then raise exception 'Cannot change integration module' using errcode='42501'; end if;
  if actor is null or actor=new.perfil_id or not exists(select 1 from bitacora.perfiles where id=actor and activo and rol='admin') then
    raise exception 'Another active administrator must manage integration access' using errcode='42501';
  end if;
  if not exists(select 1 from fly_integrations_private.configurations where id=new.accion) then raise exception 'Unknown configuration'; end if;
  label:=new.detalle->>'functional_profile';
  if label in ('gerencia','coordinacion') and (new.accion<>'integral' or new.detalle ? 'sede_ids') then raise exception 'Integral access must be shared'; end if;
  if label is null or length(label)>80 or jsonb_typeof(new.detalle)<>'object' or
     exists(select 1 from jsonb_object_keys(new.detalle) k where k not in ('functional_profile','sede_ids')) then raise exception 'Invalid assignment'; end if;
  if new.detalle ? 'sede_ids' and (jsonb_typeof(new.detalle->'sede_ids')<>'array' or
    exists(select 1 from jsonb_array_elements_text(new.detalle->'sede_ids') s where s !~ '^[1-9][0-9]*$')) then raise exception 'Invalid site scope'; end if;
  new.created_by:=actor; return new;
end $fn$;
create trigger protect_integration_assignment before insert or update on bitacora.perfil_permisos
for each row execute function fly_integrations_private.protect_assignment();

-- The worker owner is not a table owner, superuser or BYPASSRLS role. The only
-- bridge exposed by PostgREST is a service_role-only SECURITY INVOKER wrapper.
create function fly_integrations_private.context(p_actor uuid) returns jsonb
language plpgsql security invoker set search_path='' as $fn$
declare p bitacora.perfiles; a bitacora.perfil_permisos; c fly_integrations_private.configurations; sites integer[]; perms jsonb;
begin
  select * into p from bitacora.perfiles where id=p_actor and activo and not coalesce(must_change_password,false);
  if p.id is null then return null; end if;
  select * into a from bitacora.perfil_permisos where perfil_id=p_actor and modulo='integraciones' and activo;
  if a.id is null then return null; end if;
  select * into c from fly_integrations_private.configurations where id=a.accion and enabled;
  if c.id is null or not (select enabled from fly_integrations_private.settings where id) then return null; end if;
  select coalesce(array_agg(s.id order by s.id),'{}') into sites from bitacora.sedes s where s.activa and (
    p.rol in ('admin','editor','consultor','flota') or
    (p.rol='grupo' and p.grupo_id is not null and s.grupo_id=p.grupo_id) or
    (p.rol in ('encargado','sede','mnt_editor','operario','deposito') and s.id=any(coalesce(p.sede_ids,'{}')))
  );
  if a.detalle ? 'sede_ids' then select coalesce(array_agg(s),'{}') into sites from unnest(sites) s where a.detalle->'sede_ids' @> to_jsonb(array[s]); end if;
  select coalesce(jsonb_agg(jsonb_build_object('modulo',modulo,'accion',accion)),'[]') into perms from bitacora.perfil_permisos where perfil_id=p_actor and activo and modulo<>'integraciones';
  return jsonb_build_object('profile',jsonb_build_object('id',p.id,'rol',p.rol,'activo',p.activo,'email',p.email,'sede_ids',p.sede_ids,'grupo_id',p.grupo_id),
    'configuration',to_jsonb(c),'assignment',jsonb_build_object('functional_profile',a.detalle->>'functional_profile'),
    'permissions',perms,'sedes',sites,'writes_enabled',(select writes_enabled from fly_integrations_private.settings where id));
end $fn$;


-- Validate independently of the HTTP/MCP schemas: only scalar catalog arguments.
create function fly_integrations_private.validate_args(def jsonb, args jsonb) returns boolean
language plpgsql security invoker set search_path='' as $fn$
declare k text; v jsonb; spec jsonb; kind text; n numeric;
begin
  if args is null or jsonb_typeof(args)<>'object' or octet_length(args::text)>32768 then return false; end if;
  if exists(select 1 from jsonb_array_elements_text(def->'input_schema'->'required') r where not args ? r and not (def->'input_schema'->'properties'->r) ? 'default') then return false; end if;
  for k,v in select * from jsonb_each(args) loop
    spec:=def->'input_schema'->'properties'->k;
    if spec is null then return false; end if;
    kind:=spec->>'type';
    if kind='integer' then
      if jsonb_typeof(v)<>'number' then return false; end if;
      n:=(v#>>'{}')::numeric;
      if n<>trunc(n) or n < coalesce((spec->>'minimum')::numeric,-9007199254740991) or n > coalesce((spec->>'maximum')::numeric,9007199254740991) or n <= (spec->>'exclusiveMinimum')::numeric then return false; end if;
    elsif kind='string' then
      if jsonb_typeof(v)<>'string' or length(v#>>'{}')<coalesce((spec->>'minLength')::int,0) or length(v#>>'{}')>coalesce((spec->>'maxLength')::int,4000) then return false; end if;
      if spec->>'format'='date' then
        if (v#>>'{}') !~ '^\d{4}-\d{2}-\d{2}$' then return false; end if;
        perform (v#>>'{}')::date;
      elsif spec->>'format'='uuid' then perform (v#>>'{}')::uuid;
      end if;
    else return false;
    end if;
    if spec ? 'enum' and not spec->'enum' @> jsonb_build_array(v) then return false; end if;
  end loop;
  if args->>'desde' > args->>'hasta' then return false; end if;
  return true;
exception when others then return false;
end $fn$;

create function fly_integrations_private.run_read(def jsonb, args jsonb, ctx jsonb, sites integer[]) returns jsonb
language plpgsql security invoker set search_path='' as $fn$
declare relation text; cols text; date_field text; cond text; statement text; rows jsonb; page jsonb;
  lim integer:=coalesce((args->>'limite')::integer,20); off integer:=coalesce((args->>'offset')::integer,0);
  chosen jsonb; cats text[];
begin
  -- Identifiers originate ONLY in the immutable catalog, never request input.
  relation:=format('%I.%I',split_part(def->>'table','.',1),split_part(def->>'table','.',2));
  chosen:=coalesce(ctx->'configuration'->'fields'->(def->>'name'),def->'columns');
  if jsonb_array_length(chosen)=0 then raise exception 'No fields authorized' using errcode='42501'; end if;
  select string_agg(format('t.%I',c),',') into cols from jsonb_array_elements_text(chosen) c;
  date_field:=def->>'dateField';
  if def->>'name'='get_auditorias' then date_field:=coalesce(args->>'campo_fecha','fecha_auditoria'); end if;
  cond:=case def->>'name' when 'get_sedes' then 't.id=any($1) and t.activa'
    when 'get_personal' then 't.sede_ids && $1' else 't.sede_id=any($1)' end;
  cond:=cond||format(' and ($2->>''desde'' is null or t.%I >= ($2->>''desde'')::date) and ($2->>''hasta'' is null or t.%I < ($2->>''hasta'')::date+1)',date_field,date_field);
  if def->>'name' in ('get_auditorias','get_tareas','get_mantenimiento') then cond:=cond||' and ($2->>''estado'' is null or t.estado=$2->>''estado'')'; end if;
  if def->>'name'='get_capa_acciones' then
    cond:=cond||' and t.tipo in (''Correctiva'',''Preventiva'') and ($2->>''auditoria_codigo'' is null or t.auditoria_codigo=$2->>''auditoria_codigo'') and ($2->>''estado'' is null or t.estado=any(case $2->>''estado'' when ''Pendiente'' then array[''Pendiente''] when ''En curso'' then array[''En ejecución''] else array[''Completada'',''Verificada''] end))';
  elsif def->>'name'='get_registros_temperatura' then
    args:=jsonb_set(args,'{desde}',to_jsonb(coalesce(args->>'desde',(current_date-30)::text)));
    cond:=cond||' and t.detalle_b is not null and t.detalle_b<>'''' and ($2->>''sector'' is null or strpos(lower(t.detalle_b),lower($2->>''sector''))>0) and ($2->>''camara'' is null or strpos(lower(t.detalle_b),lower($2->>''camara''))>0)';
  elsif def->>'name'='get_checklists' then cond:=cond||' and ($2->>''tipo'' is null or t.tipo=$2->>''tipo'')';
  elsif def->>'name'='get_tareas' then
    if ctx->'configuration'->'task_categories'<>'null'::jsonb then
      select array_agg(c) into cats from jsonb_array_elements_text(ctx->'configuration'->'task_categories') c;
      cond:=cond||' and t.categoria=any($5)';
    end if;
  end if;
  statement:=format('select coalesce(jsonb_agg(to_jsonb(r)),''[]''::jsonb) from (select %s from %s t where %s order by t.%I desc nulls last,t.id desc limit $3 offset $4) r',cols,relation,cond,date_field);
  execute statement into rows using sites,args,lim+1,off,cats;
  select coalesce(jsonb_agg(r),'[]') into page from jsonb_array_elements(rows) with ordinality x(r,n) where n<=lim;
  return jsonb_build_object('fuente',def->>'table','datos',page,'has_more',jsonb_array_length(rows)>lim,'next_offset',case when jsonb_array_length(rows)>lim then off+lim end);
end $fn$;

create function fly_integrations_private.run_write(op text, args jsonb, ctx jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $fn$
declare row_data jsonb; cats text[]; site integer:=(args->>'escala_id')::integer;
begin
  if not (ctx->>'writes_enabled')::boolean or not (ctx->'configuration'->>'writes_enabled')::boolean then raise exception 'Writes disabled' using errcode='42501'; end if;
  if ctx->'configuration'->'task_categories'<>'null'::jsonb then select array_agg(c) into cats from jsonb_array_elements_text(ctx->'configuration'->'task_categories') c; end if;
  if ctx->'configuration'->'fields' ? op and exists(select 1 from jsonb_object_keys(args) k where k not in ('id','escala_id','idempotency_key') and not ctx->'configuration'->'fields'->op ? k) then raise exception 'Field denied' using errcode='42501'; end if;
  if op='crear_tarea' then
    if cats is not null and not (args->>'categoria')=any(cats) then raise exception 'Category denied' using errcode='42501'; end if;
    insert into bitacora.tareas(sede_id,titulo,descripcion,categoria,prioridad,fecha_limite,creado_por)
    values(site,args->>'titulo',args->>'descripcion',args->>'categoria',coalesce(args->>'prioridad','Media'),(args->>'fecha_limite')::date,auth.uid())
    returning jsonb_build_object('id',id,'sede_id',sede_id,'estado',estado) into row_data;
  elsif op='actualizar_tarea' then
    update bitacora.tareas set titulo=coalesce(args->>'titulo',titulo),descripcion=coalesce(args->>'descripcion',descripcion),
      prioridad=coalesce(args->>'prioridad',prioridad),fecha_limite=coalesce((args->>'fecha_limite')::date,fecha_limite),estado=coalesce(args->>'estado',estado),updated_at=now()
    where id=(args->>'id')::integer and sede_id=site and estado in ('Pendiente','En proceso') and (cats is null or categoria=any(cats))
    returning jsonb_build_object('id',id,'sede_id',sede_id,'estado',estado) into row_data;
  elsif op='crear_ticket' then
    if args ? 'activo_id' and not exists(select 1 from mantenimiento.activos where id=(args->>'activo_id')::uuid and sede_id=site) then raise exception 'Asset denied' using errcode='42501'; end if;
    insert into mantenimiento.tickets(sede_id,tipo,descripcion,prioridad,activo_id,creado_por)
    values(site,coalesce(args->>'tipo','correctivo'),args->>'descripcion',coalesce(args->>'prioridad','media'),(args->>'activo_id')::uuid,auth.uid())
    returning jsonb_build_object('id',id,'sede_id',sede_id,'estado',estado) into row_data;
  elsif op='actualizar_ticket' then
    update mantenimiento.tickets set diagnostico=coalesce(args->>'diagnostico',diagnostico),prioridad=coalesce(args->>'prioridad',prioridad),updated_at=now()
    where id=(args->>'id')::uuid and sede_id=site and estado in ('abierto','en_progreso')
    returning jsonb_build_object('id',id,'sede_id',sede_id,'estado',estado) into row_data;
  else raise exception 'Unknown operation' using errcode='42501'; end if;
  if row_data is null then raise exception 'Record not writable' using errcode='42501'; end if;
  return jsonb_build_object('registro',row_data);
end $fn$;

create function fly_integrations_private.gateway(p_actor uuid,p_operation text,p_args jsonb,p_request uuid,p_channel text,p_sedes integer[]) returns jsonb
language plpgsql security definer set search_path='' set row_security=on
 as $fn$
declare saved_claims text:=coalesce(current_setting('request.jwt.claims',true),''); saved_sub text:=coalesce(current_setting('request.jwt.claim.sub',true),''); saved_role text:=coalesce(current_setting('request.jwt.claim.role',true),''); ctx jsonb; def jsonb; sites integer[]; used_count integer; v_result jsonb; fail text; fingerprint text; prior fly_integrations_private.idempotency;
begin
  -- Restore caller claims before every return. Unhandled errors roll back the
  -- statement/subtransaction, including all local set_config calls.
  perform set_config('request.jwt.claims',jsonb_build_object('sub',p_actor,'role','authenticated')::text,true);
  perform set_config('request.jwt.claim.sub',p_actor::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  if p_actor is null or p_request is null or p_channel not in ('api','mcp') then perform set_config('request.jwt.claims',saved_claims,true); perform set_config('request.jwt.claim.sub',saved_sub,true); perform set_config('request.jwt.claim.role',saved_role,true); return jsonb_build_object('ok',false,'code','forbidden'); end if;
  ctx:=fly_integrations_private.context(p_actor);
  if ctx is null then perform set_config('request.jwt.claims',saved_claims,true); perform set_config('request.jwt.claim.sub',saved_sub,true); perform set_config('request.jwt.claim.role',saved_role,true); return jsonb_build_object('ok',false,'code','forbidden'); end if;
  if p_operation='__context' then perform set_config('request.jwt.claims',saved_claims,true); perform set_config('request.jwt.claim.sub',saved_sub,true); perform set_config('request.jwt.claim.role',saved_role,true); return jsonb_build_object('ok',true,'data',ctx); end if;
  insert into fly_integrations_private.rate_windows(actor,window_at,used) values(p_actor,date_trunc('minute',now()),1)
    on conflict(actor,window_at) do update set used=fly_integrations_private.rate_windows.used+1 returning used into used_count;
  delete from fly_integrations_private.rate_windows where actor=p_actor and window_at<now()-interval '2 minutes';
  begin
    if used_count>60 then fail:='rate_limited'; raise exception 'Rate exceeded'; end if;
    select definition into def from fly_integrations_private.operation_catalog where name=p_operation;
    if def is null or not ctx->'configuration'->'operations' ? p_operation then fail:='forbidden'; raise exception 'Denied'; end if;
    if not fly_integrations_private.validate_args(def,p_args) then fail:='invalid_parameters'; raise exception 'Arguments denied'; end if;
    select coalesce(array_agg(s::integer),'{}') into sites from jsonb_array_elements_text(ctx->'sedes') s where s::integer=any(p_sedes);
    if cardinality(sites)=0 or (p_args ? 'escala_id' and not (p_args->>'escala_id')::integer=any(sites)) then fail:='forbidden'; raise exception 'Site denied'; end if;
    if p_args ? 'escala_id' then sites:=array[(p_args->>'escala_id')::integer]; end if;
    if def->>'operation'='read' then
      v_result:=fly_integrations_private.run_read(def,p_args,ctx,sites);
    else
      fingerprint:=encode(sha256(convert_to(p_operation||p_args::text,'UTF8')),'hex');
      insert into fly_integrations_private.idempotency(actor,key,fingerprint) values(p_actor,(p_args->>'idempotency_key')::uuid,fingerprint) on conflict do nothing;
      select * into prior from fly_integrations_private.idempotency where actor=p_actor and key=(p_args->>'idempotency_key')::uuid for update;
      if prior.fingerprint<>fingerprint then fail:='conflict'; raise exception 'Idempotency conflict'; end if;
      -- Recheck write gates even when returning a previously committed response.
      if not (ctx->>'writes_enabled')::boolean or not (ctx->'configuration'->>'writes_enabled')::boolean then fail:='forbidden'; raise exception 'Writes disabled'; end if;
      v_result:=prior.result;
      if v_result is null then
        v_result:=fly_integrations_private.run_write(p_operation,p_args,ctx);
        update fly_integrations_private.idempotency set result=v_result where actor=p_actor and key=prior.key;
      end if;
    end if;
  exception when insufficient_privilege then fail:='forbidden'; when others then fail:=coalesce(fail,'source_unavailable');
  end;
  -- Same transaction: failed audit persistence rolls back any business mutation.
  insert into bitacora.audit_log(usuario_id,accion,tabla,registro_id,detalle)
  values(p_actor,'integration_request','integraciones',p_request::text,jsonb_build_object('canal',p_channel,'operacion',case when def is null then 'unknown' else p_operation end,'resultado',coalesce(fail,'success'),'request_id',p_request));
  if fail is not null then perform set_config('request.jwt.claims',saved_claims,true); perform set_config('request.jwt.claim.sub',saved_sub,true); perform set_config('request.jwt.claim.role',saved_role,true); return jsonb_build_object('ok',false,'code',fail); end if;
  perform set_config('request.jwt.claims',saved_claims,true); perform set_config('request.jwt.claim.sub',saved_sub,true); perform set_config('request.jwt.claim.role',saved_role,true); return jsonb_build_object('ok',true,'data',v_result);
end $fn$;



create function fly_integrations_private.manage(p_actor uuid,p_action text,p_args jsonb,p_request uuid) returns jsonb
language plpgsql security definer set search_path='' set row_security=on
 as $fn$
declare saved_claims text:=coalesce(current_setting('request.jwt.claims',true),''); saved_sub text:=coalesce(current_setting('request.jwt.claim.sub',true),''); saved_role text:=coalesce(current_setting('request.jwt.claim.role',true),''); profile bitacora.perfiles; own_config text; payload jsonb; target uuid; cfg text; changed uuid;
begin
  perform set_config('request.jwt.claims',jsonb_build_object('sub',p_actor,'role','authenticated')::text,true);
  perform set_config('request.jwt.claim.sub',p_actor::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  select * into profile from bitacora.perfiles where id=p_actor and activo and not coalesce(must_change_password,false);
  if profile.id is null then raise exception 'Active profile required' using errcode='42501'; end if;
  select accion into own_config from bitacora.perfil_permisos where perfil_id=p_actor and modulo='integraciones' and activo;
  if p_action='snapshot' then
    select jsonb_build_object('is_admin',profile.rol='admin','actor_id',p_actor,
      'settings',(select to_jsonb(t)-'id' from fly_integrations_private.settings t where id),
      'configurations',case when profile.rol='admin' then (select coalesce(jsonb_agg(to_jsonb(t) order by name),'[]') from fly_integrations_private.configurations t) else '[]'::jsonb end,
      'profiles',case when profile.rol='admin' then (select coalesce(jsonb_agg(to_jsonb(t)),'[]') from (select id,nombre,rol,activo,sede_ids from bitacora.perfiles order by nombre limit 500) t) else '[]'::jsonb end,
      'assignments',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from (select perfil_id,accion,activo,detalle from bitacora.perfil_permisos where modulo='integraciones' and (profile.rol='admin' or perfil_id=p_actor)) t),
      'api_keys',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from (select id,owner_id,name,platform,operations,created_at,expires_at,last_used_at,revoked_at from fly_integrations_private.api_keys where profile.rol='admin' or owner_id=p_actor order by created_at desc limit 100) t),
      'activity',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from (select id,usuario_id,created_at,detalle from bitacora.audit_log where tabla='integraciones' and (profile.rol='admin' or usuario_id=p_actor) order by id desc limit 100) t)
    ) into payload;
    perform set_config('request.jwt.claims',saved_claims,true); perform set_config('request.jwt.claim.sub',saved_sub,true); perform set_config('request.jwt.claim.role',saved_role,true); return payload;
  end if;
  if p_action in ('assign','configure','settings') and profile.rol<>'admin' then raise exception 'Admin required' using errcode='42501'; end if;
  if p_action='assign' then
    target:=(p_args->>'perfil_id')::uuid;
    insert into bitacora.perfil_permisos(perfil_id,modulo,accion,activo,detalle)
      values(target,'integraciones',p_args->>'configuration',(p_args->>'enabled')::boolean,p_args->'detail')
      on conflict(perfil_id) where modulo='integraciones' do update set accion=excluded.accion,activo=excluded.activo,detalle=excluded.detalle;
  elsif p_action='configure' then
    cfg:=p_args->>'id';
    if cfg=own_config then raise exception 'Another administrator must edit your configuration' using errcode='42501'; end if;
    insert into fly_integrations_private.configurations(id,name,department,enabled,writes_enabled,operations,fields,task_categories)
      values(cfg,p_args->>'name',p_args->>'department',(p_args->>'enabled')::boolean,(p_args->>'writes_enabled')::boolean,
        array(select jsonb_array_elements_text(p_args->'operations')),p_args->'fields',
        case when p_args->'task_categories'='null'::jsonb then null else array(select jsonb_array_elements_text(p_args->'task_categories')) end)
      on conflict(id) do update set name=excluded.name,department=excluded.department,enabled=excluded.enabled,writes_enabled=excluded.writes_enabled,operations=excluded.operations,fields=excluded.fields,task_categories=excluded.task_categories;
  elsif p_action='settings' then
    if (p_args->>'writes_enabled')::boolean and exists(select 1 from fly_integrations_private.configurations where id=own_config and writes_enabled) then raise exception 'Another administrator must enable your writes' using errcode='42501'; end if;
    update fly_integrations_private.settings set enabled=(p_args->>'enabled')::boolean,writes_enabled=(p_args->>'writes_enabled')::boolean where id;
  elsif p_action='issue_key' then
    target:=(p_args->>'owner_id')::uuid;
    if target<>p_actor and profile.rol<>'admin' then raise exception 'Owner required' using errcode='42501'; end if;
    if not exists(select 1 from bitacora.perfiles where id=target and activo and not coalesce(must_change_password,false)) then raise exception 'Active owner required' using errcode='42501'; end if;
    select accion into cfg from bitacora.perfil_permisos where perfil_id=target and modulo='integraciones' and activo;
    if not exists(select 1 from fly_integrations_private.configurations where id=cfg and enabled and array(select jsonb_array_elements_text(p_args->'operations')) <@ operations)
      or jsonb_array_length(p_args->'operations')=0 then raise exception 'Operations denied' using errcode='42501'; end if;
    if (select count(*) from fly_integrations_private.api_keys where owner_id=target and revoked_at is null and expires_at>now())>=20 then raise exception 'Key limit reached'; end if;
    if p_args ? 'replace_id' then
      update fly_integrations_private.api_keys set revoked_at=now() where id=(p_args->>'replace_id')::uuid and owner_id=target and revoked_at is null returning id into changed;
      if changed is null then raise exception 'Key unavailable' using errcode='42501'; end if;
    end if;
    insert into fly_integrations_private.api_keys(id,owner_id,name,platform,secret_hash,operations,expires_at,created_by)
      values((p_args->>'id')::uuid,target,p_args->>'name',p_args->>'platform',p_args->>'secret_hash',array(select jsonb_array_elements_text(p_args->'operations')),(p_args->>'expires_at')::timestamptz,p_actor);
  elsif p_action='revoke_key' then
    update fly_integrations_private.api_keys set revoked_at=coalesce(revoked_at,now()) where id=(p_args->>'id')::uuid and (owner_id=p_actor or profile.rol='admin') returning id into changed;
    if changed is null then raise exception 'Key unavailable' using errcode='42501'; end if;
  else raise exception 'Unknown action' using errcode='42501'; end if;
  insert into bitacora.audit_log(usuario_id,accion,tabla,registro_id,detalle)
    values(p_actor,'integration_request','integraciones',p_request::text,jsonb_build_object('canal','app','operacion',p_action,'resultado','success','request_id',p_request));
  perform set_config('request.jwt.claims',saved_claims,true); perform set_config('request.jwt.claim.sub',saved_sub,true); perform set_config('request.jwt.claim.role',saved_role,true); return jsonb_build_object('saved',true);
end $fn$;

create function fly_integrations_private.lookup_key(p_id uuid,p_hash text) returns jsonb
language plpgsql security definer set search_path='' set row_security=on as $fn$
declare row_data jsonb;
begin
  update fly_integrations_private.api_keys set last_used_at=now()
    where id=p_id and secret_hash=p_hash and revoked_at is null and expires_at>now()
    returning jsonb_build_object('id',id,'owner_id',owner_id,'operations',operations) into row_data;
  return row_data;
end $fn$;

-- Harden all private routines, including triggers, before granting narrow entrypoints.
revoke all on all functions in schema fly_integrations_private from public,anon,authenticated;
grant execute on all functions in schema fly_integrations_private to fly_integrations_executor;

-- Ownership of SECURITY DEFINER entrypoint functions is assigned below.
-- Temporary deployment membership required by managed PostgreSQL for ownership transfer.
-- Revoked in the same transaction after all ownership transfers.
grant fly_integrations_executor to postgres with inherit false, set true;
-- No inherited superuser/table-owner privileges: only authenticated RLS applies.
grant create on schema fly_integrations_private to fly_integrations_executor;
grant execute on function fly_integrations_private.gateway(uuid,text,jsonb,uuid,text,integer[]) to service_role;
alter function fly_integrations_private.gateway(uuid,text,jsonb,uuid,text,integer[]) owner to fly_integrations_executor;
revoke create on schema fly_integrations_private from fly_integrations_executor;
-- The deployer intentionally does not inherit the worker permissions. Validate
-- these thin SQL wrappers at runtime under their authorized service_role caller.
set local check_function_bodies=off;
create function bitacora.integration_gateway(p_actor uuid,p_operation text,p_args jsonb,p_request uuid,p_channel text,p_sedes integer[]) returns jsonb
language sql security invoker set search_path='' as $fn$
  select fly_integrations_private.gateway(p_actor,p_operation,p_args,p_request,p_channel,p_sedes);
$fn$;
revoke all on function bitacora.integration_gateway(uuid,text,jsonb,uuid,text,integer[]) from public,anon,authenticated;
grant execute on function bitacora.integration_gateway(uuid,text,jsonb,uuid,text,integer[]) to service_role;

grant create on schema fly_integrations_private to fly_integrations_executor;
grant execute on function fly_integrations_private.manage(uuid,text,jsonb,uuid),fly_integrations_private.lookup_key(uuid,text) to service_role;
alter function fly_integrations_private.manage(uuid,text,jsonb,uuid) owner to fly_integrations_executor;
alter function fly_integrations_private.lookup_key(uuid,text) owner to fly_integrations_executor;
revoke create on schema fly_integrations_private from fly_integrations_executor;
create function bitacora.integration_manage(p_actor uuid,p_action text,p_args jsonb,p_request uuid) returns jsonb
language sql security invoker set search_path='' as $fn$ select fly_integrations_private.manage(p_actor,p_action,p_args,p_request) $fn$;
create function bitacora.integration_key_lookup(p_id uuid,p_hash text) returns jsonb
language sql security invoker set search_path='' as $fn$ select fly_integrations_private.lookup_key(p_id,p_hash) $fn$;
revoke all on function bitacora.integration_manage(uuid,text,jsonb,uuid),bitacora.integration_key_lookup(uuid,text) from public,anon,authenticated;
grant execute on function bitacora.integration_manage(uuid,text,jsonb,uuid),bitacora.integration_key_lookup(uuid,text) to service_role;

set local check_function_bodies=on;
revoke fly_integrations_executor from postgres;
commit;
