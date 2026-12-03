import { z } from 'zod'

const date = z.iso.date()
const site = z.number().int().positive()
const page = { escala_id: site.optional(), desde: date.optional(), hasta: date.optional(), limite: z.number().int().min(1).max(50).default(20), offset: z.number().int().min(0).max(10000).default(0) }
const text = max => z.string().trim().min(1).max(max)
const idem = z.string().uuid().describe('Identificador único de la operación; reutilizar al reintentar la misma solicitud')
const reads = [
  ['get_auditorias', 'auditorias', 'Auditorías autorizadas', 'calidadHub', 'calidad', 'bitacora.auditorias_internas', 'id,codigo,sede_id,tipo_auditoria,origen,estado,fecha_auditoria,fecha_programada,porcentaje_cumplimiento,resultado,puntaje_obtenido,puntaje_maximo,resumen,conclusiones', 'fecha_auditoria', { estado: z.enum(['Borrador','Programada','En curso','Finalizada','Cerrada','Cancelada']).optional(), campo_fecha: z.enum(['fecha_auditoria','fecha_programada']).default('fecha_auditoria') }],
  ['get_capa_acciones', 'acciones-capa', 'Acciones correctivas y preventivas; Cerrado incluye Completada y Verificada', 'capa', 'calidad', 'bitacora.capa', 'id,codigo,sede_id,auditoria_codigo,tipo,descripcion,estado,fecha_limite,fecha_cierre,eficacia_verificada,created_at', 'created_at', { estado: z.enum(['Pendiente','En curso','Cerrado']).optional(), auditoria_codigo: text(100).optional() }],
  ['get_registros_temperatura', 'novedades-cadena-frio', 'Novedades textuales de cadena de frío; no son mediciones de temperatura', 'sedesHub', 'operaciones', 'bitacora.registros', 'id,sede_id,sede_nombre,fecha_reporte,turno,estado_b,detalle_b', 'fecha_reporte', { sector: text(100).optional(), camara: text(100).optional() }],
  ['get_checklists', 'checklists', 'Checklists de apertura y cierre; resumen de la página consultada', 'sedesHub', 'operaciones', 'bitacora.checklists', 'id,sede_id,sede_nombre,tipo,turno,fecha,items_ok,items_total,observaciones', 'fecha', { tipo: z.enum(['apertura','cierre']).optional(), periodo: z.enum(['diario','semanal']).default('diario') }],
  ['get_sedes', 'sedes', 'Sedes autorizadas', 'sedesHub', 'operaciones', 'bitacora.sedes', 'id,nombre,tipo,activa', 'created_at', {}],
  ['get_tareas', 'tareas', 'Tareas autorizadas del área y sedes asignadas', 'tareas', 'tareas', 'bitacora.tareas', 'id,sede_id,titulo,descripcion,categoria,estado,prioridad,fecha_limite,responsable_id,created_at,updated_at', 'created_at', { estado: z.enum(['Pendiente','En proceso','Resuelto','Cancelado']).optional() }],
  ['get_personal', 'personal', 'Personal operativo: identificación laboral mínima, sin DNI, remuneraciones ni datos médicos', 'equipo', 'equipo', 'equipo.personas', 'id,nombre,apellido,puesto,area,sede_ids,activo', 'created_at', {}],
  ['get_activos', 'activos', 'Equipos y activos autorizados, sin documentos privados', 'mntActivos', 'mantenimiento', 'mantenimiento.activos', 'id,codigo_interno,tipo,nombre,marca,modelo,estado,sede_id,dominio,km_actual,km_lectura_fecha', 'created_at', {}],
  ['get_mantenimiento', 'mantenimiento', 'Tickets de mantenimiento autorizados', 'mntTickets', 'mantenimiento', 'mantenimiento.tickets', 'id,numero,sede_id,tipo,activo_id,estado,descripcion,diagnostico,prioridad,created_at,updated_at', 'created_at', { estado: z.enum(['abierto','aprobado','en_progreso','resuelto','rechazado']).optional() }],
  ['get_no_conformidades', 'no-conformidades', 'No conformidades de las sedes autorizadas', 'noConformidades', 'calidad', 'bitacora.no_conformidades', 'id,codigo,sede_id,descripcion,categoria,estado,fecha_apertura,fecha_cierre,created_at', 'fecha_apertura', {}],
]

export const CATALOG = reads.map(([name, route, description, view, domain, table, columns, dateField, filters]) => ({
  name, route, description, view, domain, table, columns: columns.split(','), dateField,
  operation: 'read', schema: z.object({ ...page, ...filters }).strict(),
}))

const task = { escala_id: site, titulo: text(200), descripcion: text(4000).optional(), categoria: z.enum(['A','B','C','D','E','F','G','H','OTRA']), prioridad: z.enum(['Alta','Media','Baja']).default('Media'), fecha_limite: date.optional(), idempotency_key: idem }
const ticket = { escala_id: site, descripcion: text(4000), tipo: z.enum(['correctivo','preventivo']).default('correctivo'), prioridad: z.enum(['baja','media','alta','critica']).default('media'), activo_id: z.string().uuid().optional(), idempotency_key: idem }
CATALOG.push(
  { name: 'crear_tarea', route: 'tareas', description: 'Crear una tarea individual en una sede autorizada', view: 'tareas', domain: 'tareas', operation: 'create', schema: z.object(task).strict() },
  { name: 'actualizar_tarea', route: 'tareas', description: 'Actualizar una tarea abierta; no permite cierres, cancelaciones ni cambios de sede', view: 'tareas', domain: 'tareas', operation: 'update', schema: z.object({ id: z.number().int().positive(), escala_id: site, titulo: text(200).optional(), descripcion: text(4000).optional(), prioridad: task.prioridad.optional(), fecha_limite: date.optional(), estado: z.enum(['Pendiente','En proceso']).optional(), idempotency_key: idem }).strict() },
  { name: 'crear_ticket', route: 'mantenimiento', description: 'Crear una solicitud individual de mantenimiento', view: 'mntTickets', domain: 'mantenimiento', operation: 'create', action: 'report', schema: z.object(ticket).strict() },
  { name: 'actualizar_ticket', route: 'mantenimiento', description: 'Actualizar diagnóstico/prioridad de un ticket abierto; no aprueba presupuestos ni cierra trabajos', view: 'mntTickets', domain: 'mantenimiento', operation: 'update', schema: z.object({ id: z.string().uuid(), escala_id: site, diagnostico: text(4000).optional(), prioridad: ticket.prioridad.optional(), idempotency_key: idem }).strict() },
)
export const CATALOG_BY_NAME = new Map(CATALOG.map(item => [item.name, item]))
export const FUNCTIONAL_PROFILES = [
  { id: 'gerencia', label: 'Gerencia', configuration: 'integral' },
  { id: 'coordinacion', label: 'Coordinación Operativa', configuration: 'integral' },
  { id: 'operaciones', label: 'Operaciones', configuration: 'integral' },
  { id: 'externos', label: 'Usuarios externos', configuration: 'comedores' },
  { id: 'rrhh', label: 'Recursos Humanos', configuration: 'rrhh' },
  { id: 'mantenimiento', label: 'Mantenimiento', configuration: 'mantenimiento' },
  { id: 'comedores', label: 'Gestión de Comedores', configuration: 'comedores' },
  { id: 'calidad', label: 'Calidad', configuration: 'calidad' },
]
export const BASE_CONFIGURATIONS = [
  { id: 'integral', name: 'Acceso Integral Multisede', department: 'Dirección y Coordinación', operations: CATALOG.map(d => d.name), task_categories: null },
  { id: 'rrhh', name: 'Recursos Humanos', department: 'Recursos Humanos', operations: ['get_sedes','get_personal','get_tareas','crear_tarea','actualizar_tarea'], task_categories: ['G'] },
  { id: 'mantenimiento', name: 'Mantenimiento multisede', department: 'Mantenimiento', operations: ['get_sedes','get_activos','get_mantenimiento','get_tareas','crear_ticket','actualizar_ticket'], task_categories: ['E'] },
  { id: 'comedores', name: 'Servicios asignados', department: 'Comedores', operations: ['get_sedes','get_personal','get_checklists','get_registros_temperatura','get_tareas','get_activos','get_mantenimiento','get_auditorias','crear_tarea','actualizar_tarea','crear_ticket'], task_categories: null },
  { id: 'calidad', name: 'Calidad multisede', department: 'Calidad', operations: ['get_sedes','get_auditorias','get_capa_acciones','get_no_conformidades','get_registros_temperatura','get_checklists','get_tareas','crear_tarea','actualizar_tarea'], task_categories: ['F'] },
].map(config => ({ ...config, enabled: true, writes_enabled: false, fields: {} }))
