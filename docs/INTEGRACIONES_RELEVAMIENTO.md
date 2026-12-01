# Integraciones API y MCP — implementación y validación local

Fecha: 2026-12-01 (Argentina). Base GitHub: origin/main, commit 605a9c9.
Rama: codex/integraciones-api-mcp. Carpeta: Fly-Gestion-integraciones en el Escritorio.

## Estado

Código desarrollado y SQL probado en PostgreSQL aislado (PGlite). **Migración aplicada con autorización explícita a cerdova-db, versión remota 20261201094302. Escrituras deshabilitadas; sin credenciales ni asignaciones reales. La aplicación aún no fue desplegada.** La activación requiere publicar el código y completar los pilotos reales de Claude/ChatGPT. No equivale a aceptación completa de todos los módulos de Fly Gestión.

## Relevamiento verificado

- Frontend: React 18, Vite 8, Tailwind y componentes institucionales. Desktop usa `App.jsx`/`Sidebar.jsx`; móvil tiene árbol separado en `MobileMas.jsx`.
- Backend: funciones Node en `api/`, servidor MCP existente en `server/mcp/`, Edge Functions de Supabase. Se conserva esta infraestructura; no se agrega un servicio externo ni dependencia.
- Fuente correcta: `mixyhfdlzjarvszinytk`. El inventario inicial de `public` NO representaba Fly Gestión: los dominios de negocio están en `bitacora`, `mantenimiento` y `equipo`. No se consultaron datos del otro proyecto de la organización.
- Identidad: Supabase Auth y `bitacora.perfiles`; permisos adicionales en `bitacora.perfil_permisos`. Se verificaron columnas, restricciones, políticas y triggers mediante consultas de catálogo de solo lectura.
- Los valores actuales de `perfil_permisos` están restringidos a compras, personal y mantenimiento, con combinaciones cerradas de acciones. No se pueden insertar allí perfiles de integración arbitrarios sin diseñar y revisar una extensión del modelo existente.
- Políticas: las políticas `seguridad_solo_rpc` son **RESTRICTIVE**, no políticas permisivas que habiliten accesos. `perfiles` tiene un trigger de protección de campos de seguridad. No se da por vigente todo hallazgo antiguo de `AGENTS.md` sin contrastarlo con el catálogo actual.
- OAuth: ya existen `mcp_oauth_clients` y `mcp_oauth_grants`; ambas tienen estado separado de los datos de negocio y no se observaron grants directos para `anon`/`authenticated`. Se reutilizan sin volver a ejecutar `docs/mcp-oauth-setup.sql`.
- Auditoría: `audit_log` permite lectura a usuarios autenticados mediante política. No se observaron políticas permisivas de INSERT/UPDATE para esos roles, aunque existen grants; RLS sigue siendo relevante. Por eso los nuevos eventos solo incluyen identidad, canal, operación, resultado e identificador de solicitud, sin resultados, parámetros ni secretos.
- Existe `CredentialDelivery.jsx`: cifra entregas temporales con RSA-OAEP/SHA-1 utilizando una clave pública importada de un manifiesto, conserva ciphertext en localStorage y exporta para un visor Windows. No se encontró una bóveda central administrable con categoría, permisos, custodia, auditoría de revelado y rotación verificables. El visor y la gestión de su clave privada no están incluidos en ese componente. **No se reutiliza para claves API hasta completar esa revisión.**
- Vercel: el conector disponible no tiene acceso al equipo que figura en la copia histórica; el intento de autorizar ese equipo devolvió `Team not found`. Se verificó GitHub, no la igualdad entre el commit clonado y el despliegue en servicio.


## Arquitectura

REST /api/v1/* y MCP /api/mcp comparten catálogo, validación, servicio y gateway. La identidad procede de Auth verificado, una clave API individual o un grant OAuth; nunca de parámetros de negocio.

El cliente backend solamente invoca una RPC funcional. La RPC pública es SECURITY INVOKER y ejecutable exclusivamente por service_role; delega en una función privada cuyo propietario es fly_integrations_executor, NOLOGIN, NOBYPASSRLS y sin propiedad sobre tablas. Ese rol hereda authenticated para aplicar las políticas existentes. Se establecen las claims del actor y se restauran al salir. No existe fallback a consultas de negocio con service_role. Las pruebas comprueban que una política restrictiva sigue ocultando registros aunque el alcance de la integración los incluya.

La credencial maestra sigue limitada a Auth y persistencia técnica. No se comparte con usuarios, asistentes ni clientes. No se agrega un servidor externo.

## Configuración y perfiles

Se reutiliza perfil_permisos: módulo integraciones, acción igual al identificador de configuración y detalle JSON con perfil funcional y sedes opcionales. Las restricciones anteriores de compras, personal y mantenimiento se conservan. No hay tablas nuevas de usuarios ni roles de negocio.

| Perfil | Configuración | Alcance inicial |
|---|---|---|
| Gerencia | integral | Todo el catálogo autorizado |
| Coordinación Operativa | integral | Exactamente la misma configuración |
| RRHH | rrhh | Personal y tareas de categoría G |
| Mantenimiento | mantenimiento | Activos, tickets y tareas E |
| Comedores | comedores | Sedes asignadas y operación diaria |
| Calidad | calidad | Auditorías, CAPA, no conformidades y tareas F |

Gerencia y Coordinación no admiten configuraciones diferentes ni restricciones individuales de sede en la asignación. Las identidades y auditorías permanecen separadas. El rol vigente y RLS siguen siendo límites superiores. No se asignaron usuarios reales. Otro administrador debe asignar el acceso propio; tampoco se permite editar la configuración a la que el administrador está asignado. Se permiten configuraciones y etiquetas funcionales adicionales desde la aplicación.

MCP_ALLOWED_SEDE_IDS continúa siendo el techo de sedes de la instalación. MCP_OAUTH_OWNER_IDS es un techo opcional de piloto; vacío utiliza las asignaciones vigentes. Ninguna variable por sí sola concede acceso sin una asignación activa.

## Operaciones

| Recurso REST | Herramienta de consulta |
|---|---|
| auditorias | get_auditorias |
| acciones-capa | get_capa_acciones |
| novedades-cadena-frio | get_registros_temperatura |
| checklists | get_checklists |
| sedes | get_sedes |
| tareas | get_tareas |
| personal | get_personal |
| activos | get_activos |
| mantenimiento | get_mantenimiento |
| no-conformidades | get_no_conformidades |

Prefijo /api/v1/, método GET. POST/PATCH tareas y mantenimiento corresponden a crear_tarea, actualizar_tarea, crear_ticket y actualizar_ticket. El contrato exportable está en integrations-openapi.json; GET /api/v1/openapi lo devuelve dentro de data.

Las escrituras están bloqueadas globalmente y por configuración al instalar. Requieren habilitación en ambos niveles, permiso de aplicación, sede y un idempotency_key UUID. No se exponen cierres, cancelaciones, aprobaciones de presupuesto, borrados, SQL libre ni cambios de sede/autor. Para los perfiles especiales de calidad, editar tareas sigue realizándose en la aplicación hasta cubrir sus reglas particulares de edición.

Las consultas tienen parámetros estrictos, hasta 50 filas por página, offset máximo 10000 y campos permitidos. Personal excluye DNI, remuneraciones y salud. El catálogo de frío contiene novedades textuales, no mediciones numéricas. Los checklists semanales agrupan registros observados: no prueban cumplimiento de un cronograma inexistente.

## Credenciales y OAuth

Claves API: secreto aleatorio de 256 bits, identificador público, SHA-256 persistido, vigencia máxima 90 días, hasta 20 claves activas por usuario. Operaciones acotadas y revalidación de Auth/perfil/configuración en cada uso. Rotación revoca la clave anterior y crea la nueva en una transacción. No hay función de recuperar el secreto.

Entrega: RSA-OAEP/SHA-256 con clave pública efímera generada por el navegador. La clave privada permanece en memoria; el servidor responde con ciphertext. La interfaz permite copiar el secreto una sola vez, sin persistirlo en localStorage ni URLs. Si se pierde la respuesta o se cierra el aviso, se debe revocar/rotar. No se reutiliza ni se modifica el sistema de entrega de contraseñas existente; no se guardan sesiones OAuth recuperables.

OAuth: tokens opacos hasheados, PKCE S256, códigos de un uso, refresh rotativo con plazo absoluto de 30 días. mcp:read por defecto; mcp:write requiere solicitud y consentimiento visibles. La lista de operaciones se congela al consentir y se intersecta con permisos actuales en cada solicitud. Refresh puede reducir scopes pero no ampliarlos. Los grants anteriores sin allowed_operations deben reconectarse. Tokens MCP no sirven como credenciales REST.

## Administración y auditoría

Integraciones está disponible en escritorio y móvil. Incluye conexiones/revocación, perfiles, configuraciones por operación/campo, claves/rotación/revocación, actividad real y guía de conexión. La actividad muestra hasta 100 eventos; las conexiones hasta 50; no son conteos globales ni un indicador online. Los no administradores solo ven claves, conexiones y actividad propias. No hay KPIs simulados.

Las consultas y escrituras pasan por un contador atómico compartido de 60 operaciones/minuto/usuario; existe además una defensa de ráfagas por instancia. Las escrituras, idempotencia y auditoría se confirman juntas: si falla la auditoría, no se persiste el cambio. El log contiene identidad, canal, operación, resultado e ID de solicitud, nunca parámetros, filas devueltas o secretos. La auditoría histórica de la aplicación tiene su propia política de lectura; no se amplía para esta interfaz.

## SQL para revisión

Archivo completo: ../supabase/migrations/20261201013414_integrations_controlled_gateway.sql.

Efectos: esquema técnico privado; rol técnico con RLS; cinco configuraciones; extensión de perfil_permisos con validación de asignación; almacenamiento hash-only de claves; contador global; idempotencia; campos de consentimiento en grants existentes; RPCs privadas y wrappers limitados al backend; política de INSERT de auditoría limitada al actor y a eventos de integración. No elimina registros de negocio ni asigna permisos a personas reales. Escrituras inicialmente apagadas.

AGENTS.md §0.3 exige mostrar este SQL y recibir confirmación explícita antes de aplicarlo a producción. No ejecutar db push ni aplicar migraciones pendientes del repositorio de forma masiva. El proyecto permitido es mixyhfdlzjarvszinytk.

## Validación y pendientes de activación

Las pruebas incluyen el SDK MCP por HTTP, OAuth, PKCE, scopes, revocación, seis perfiles, campos/categorías/sedes, prohibición de autoasignación, claves cifradas, idempotencia, rollback por fallo de auditoría, rate limit compartido y REST→PostgreSQL aislado. Las tablas de prueba usan los tipos de columnas relevados y datos sintéticos; no son una copia de todos los triggers/políticas productivos.

Antes de habilitar uso real:

1. Revisar/aprobar el SQL; validar el conjunto contra una base de ensayo que reproduzca los triggers/políticas existentes. No hay staging confirmado actualmente.
2. Confirmar el equipo/proyecto de Vercel y su commit; el conector disponible no pudo acceder al equipo histórico. No se afirma que el despliegue vigente coincida con GitHub.
3. PR y checks desde codex/integraciones-api-mcp; integrar antes de desplegar según AGENTS.md. No publicar desde una rama de respaldo.
4. Configurar secretos solo backend y techo de sedes; mantener escrituras apagadas. Asignar cada perfil desde otra cuenta administrativa.
5. Completar consentimiento, consulta y revocación en Claude y ChatGPT con cuentas de ensayo. Después validar escrituras ordinarias; no activar operaciones críticas que no existen en el catálogo.

Quedan fuera de este catálogo inicial: adjuntos, exportaciones sensibles, aprobaciones y borrados, cobertura completa de todos los módulos, cuotas globales para registro OAuth/administración y retención automática de idempotencia/auditoría. No se anuncia soporte de esos flujos. El lockfile heredado tuvo 17 avisos de npm audit; revisar dependencias/exposición antes de publicar sin realizar actualizaciones masivas ajenas al cambio.

Reversión operativa: deshabilitar Integraciones en settings, apagar INTEGRATIONS_REST_ENABLED y MCP_OAUTH_ENABLED. No volver al antiguo lector privilegiado de MCP. Conservar historial, claves revocadas y asignaciones para investigación; no borrar tablas como mecanismo de rollback.

## Resultado de validación local (2026-12-01)

- Vitest completo con dos workers: 159 archivos, 572 pruebas correctas; una prueba live omitida por diseño.
- La primera ejecución sin limitar workers agotó tiempos en tres pruebas y comunicación entre workers. La repetición completa con menor concurrencia pasó, sin cambiar assertions ni ampliar timeouts.
- npm run test:mcp: 24 pruebas correctas, incluidas siete pruebas del gateway sobre PGlite.
- Repetición final de pantallas Integraciones/Administración y consentimiento: seis pruebas correctas.
- Verificaciones existentes de accesos V1.1/FA global, pases, Seguridad/Edge y QR comedor: correctas.
- Build: correcto. Lint del proyecto: cero errores, nueve advertencias preexistentes. Lint final de los archivos de esta implementación: sin observaciones.
- git diff --check: correcto. GitHub origin/main continúa en 605a9c9 después del fetch de comprobación.
- Vercel: consulta al equipo histórico rechazada con 403; authorize_team_access devolvió 404 Team not found. No se pudo obtener un enlace de autorización válido ni comprobar producción.

Estas verificaciones usan datos sintéticos y no son un piloto real en Claude/ChatGPT ni una certificación visual en navegador. No se generaron credenciales utilizables en producción.

## Fuentes oficiales consultadas

- https://supabase.com/changelog.md
- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://supabase.com/docs/reference/javascript/auth-getuser
- https://modelcontextprotocol.io/specification/latest/basic/authorization
- https://platform.claude.com/docs/en/agents-and-tools/remote-mcp-servers
- https://developers.openai.com/plugins/build/auth


## Aplicación autorizada: incompatibilidades de despliegue (2026-12-01)

El usuario autorizó aplicar la migración con escrituras apagadas. Los dos intentos fueron revertidos íntegramente por PostgreSQL: primero rechazó opciones SET de claims en CREATE FUNCTION ejecutado por un usuario no superusuario; luego rechazó transferir la propiedad sin poder asumir el rol técnico. Se comprobó que no quedaron esquema/rol nuevos ni modificaciones a las restricciones originales.

La restauración de claims se corrigió mediante set_config y restauración explícita antes de cada retorno; las excepciones deshacen los cambios locales. Ocho pruebas aisladas del gateway pasan, incluida creación por usuario no superusuario y restauración del contexto previo.

Pendiente de nueva autorización por AGENTS.md: membresía temporal de despliegue, sin herencia automática, para transferir propiedad. Se revoca el permiso temporal dentro de la misma transacción. No se aplicó esta ampliación de GRANT:

```sql
grant fly_integrations_executor to postgres with inherit false, set true;
-- Transferencias de propiedad ya previstas en la migración.
revoke fly_integrations_executor from postgres;
```


## Aplicación confirmada (2026-12-01)

Tras la autorización adicional del usuario, se aplicó integrations_controlled_gateway al proyecto mixyhfdlzjarvszinytk. Versión remota: 20261201094302. Se ajustó el orden de GRANT/transferencia de propiedad para el usuario no superusuario de Supabase. La validación anticipada de los tres wrappers SQL se desactiva únicamente durante su creación, sin cambiar sus permisos; se restablece antes del COMMIT y se verificó ejecución bajo service_role.

Verificaciones posteriores: cinco configuraciones y catorce operaciones; writes_enabled=false global y en cada configuración; seis tablas privadas con RLS; ejecutor NOLOGIN/NOSUPERUSER/NOBYPASSRLS; wrappers SECURITY INVOKER ejecutables por service_role, no por anon/authenticated. postgres no conserva SET ni herencia sobre fly_integrations_executor. Cero claves y cero asignaciones. Gateway rechaza identidad sin asignación; snapshot administrativo funciona bajo service_role. Pruebas ejecutadas en transacciones ROLLBACK sin registros de negocio de ensayo.

El archivo local conserva el identificador de creación 20261201013414, mientras el servicio registró 20261201094302. No ejecutar db push indiscriminado ni repetir este SQL: conciliar el historial antes de futuras operaciones CLI.

Pendiente fuera de esta migración: publicación del código, acceso al equipo Vercel, asignaciones desde una cuenta administrativa y pilotos reales de Claude/ChatGPT. No se habilitaron escrituras.


## Publicación mediante GitHub

PR #216: despliegue automático desde GitHub. vercel.json activa INTEGRATIONS_REST_ENABLED como configuración no secreta; la autorización individual, las asignaciones y las dos barreras de escritura siguen vigentes. Las escrituras permanecen apagadas en Supabase.
