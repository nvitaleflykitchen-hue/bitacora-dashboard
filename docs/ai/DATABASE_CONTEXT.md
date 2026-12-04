# Contexto de base de datos

2026-12-04. Fuente estructural: migraciones versionadas y docs/DATABASE.md, API.md, BUSINESS_RULES.md. Este onboarding no realizó auditoría viva completa de RLS ni modificó la base. Los conteos y hallazgos de junio son históricos.

## Identidad y dominios
Único proyecto autorizado de Fly: mixyhfdlzjarvszinytk (cerdova-db). Está prohibido operar hmyzuuujyurvyuusvyzp, de otro cliente. No seleccionar proyectos por similitud de nombre.

| Esquema | Responsabilidad y relaciones principales |
|---|---|
| bitacora | perfiles relacionados con auth.users; grupos y sedes; registros asociados a sede; escalamientos/NC/tareas originados en registros; CAPA ligada a NC; permisos, auditoría e integraciones |
| mantenimiento | activos y tickets, planes, insumos, proveedores, responsables y eventos; alcance de sede y referencias de activos/vehículos según migración |
| equipo | personas, evaluaciones, historial y procesos de personal; relación con sedes y documentos según módulo |
| public | vistas mnt_* y v_* y tablas de otros dominios; no asumir que todo public pertenece a Fly |
| fly_integrations_private | configuraciones, habilitación global, claves API y recuperación; sin acceso público directo |
| auth / storage | identidad, sesiones y objetos; no exportar sus secretos ni datos privados |

Resolver columnas, FKs y nombres concretos en las migraciones actuales antes de escribir SQL. El acceso es mixto: esquemas explícitos y vistas public, no solo vistas. No cambiar de esquema para esquivar RLS.

## Seguridad
La UI no sustituye RLS/RPC. Toda escritura debe comprobar usuario activo, rol, módulo, sede y campos/operación permitidos. Los roles cerrados están en AGENTS.md y constraints; no inventar nombres. Registros son append-only; conservar triggers protectores. No cambiar grants, políticas, SECURITY DEFINER, search_path ni permisos de EXECUTE sin mostrar SQL y aprobación. Seguridad debe fallar cerrada, nunca devolver todas las sedes por falta de configuración.

MCP: consentimiento y asignación vigente son requisitos distintos. Configuración departamental + interruptor global controlan escrituras. La configuración propia requiere otro administrador; no suplantar su UUID, alterar JWT ni usar service_role para evadirlo. Recuperación de propietario conserva MFA/doble administración y auditoría. Nuevos grants: propietario 270 días, gerencia/coordinación/operaciones 365, perfiles internos restantes definidos en lifecycle 180 y externos 30; tokens de acceso hasta 60 minutos, inactividad 90 días y refresh sin extender límite absoluto. Grants anteriores conservan su vencimiento.

No entregar service_role/secret key al navegador ni variables VITE_ secretas. La clave anon/public no es secreta y necesita RLS correcta. Datos de RRHH, correos, documentos y auditoría no deben viajar a fixtures, chats públicos o repositorio.

## Trabajo permitido
MCP de Supabase propuesto: project_ref fijo, read_only=true, features=database,docs. Consultar metadatos antes de datos; no SELECT * de personal/auth ni exportaciones. Es solo lectura, pero permite exposición de datos: requiere una identidad autorizada. Para cambios preparar migración revisable y rollback; ejecutar tests con mocks/PGlite. No ejecutar supabase db push/reset remoto ni funciones mutantes en producción. No se creó staging ni se certificó que reset local reproduzca toda la historia.
