# Integraciones: cambio preparado para revisión — 2026-12-03

## Estado

Rama `codex/integraciones-vigencia-recuperacion`, base `origin/main` (4d52548).
El acceso MCP del propietario se comprobó con una consulta real `get_sedes`.
La versión 2.9.23 está preparada localmente. El SQL NO está aplicado y la aplicación NO está publicada.

## Política

- Propietario UUID `626b2a44-be84-4b3e-a03f-505eaf9d195e`: 270 días.
- Gerencia, Coordinación y Operaciones: 365 días.
- RRHH, Calidad, Mantenimiento y Comedores: 180 días.
- Externos y perfiles desconocidos: 30 días.
- Token de acceso: hasta 60 minutos, limitado además por la fecha máxima.
- Inactividad: 90 días o el máximo del perfil, el menor. El refresh no cuenta como actividad.
- Fecha máxima fijada al consentimiento; las rotaciones no la extienden.
- Permisos y estado del usuario se verifican en cada operación.
- Las autorizaciones existentes conservan sus vencimientos y alcances; adoptar la política exige nuevo consentimiento.
- Los parámetros están en `bitacora.mcp_authorization_policies`; sólo administración de base puede cambiarlos con revisión. No hay autoasignación de permisos por cambiar una vigencia.

## SQL propuesto

Archivo completo: `supabase/migrations/20261203184158_integrations_lifecycle_recovery.sql`.
Crea una tabla de políticas con RLS y lectura sólo del backend, añade fechas y metadatos a los consentimientos, audita emisión/refresh/revocación en la misma transacción, revoca al dar de baja un perfil, y programa avisos horarios en pg_cron. No cambia el trigger `protect_assignment`, ni políticas de acceso a tablas operativas, ni la habilitación de escrituras.

La recuperación exige MFA de menos de cinco minutos y sesión vigente del propietario; otro administrador activo verifica su propio MFA para aprobar dentro de 30 minutos. La función conserva la identidad autenticada del aprobador. La solicitud, aprobación y notificaciones quedan registradas. El UUID del propietario no puede borrarse ni cambiarse y su rol administrativo no puede degradarse desde una edición ordinaria. Dar de baja su cuenta sigue siendo posible y revoca los consentimientos; la recuperación requiere aprobación separada.

La ruta `/mcp/recover` permite recuperar incluso si la asignación de Integraciones se perdió. No recupera cuentas eliminadas en Auth ni sustituye la recuperación de contraseña o del segundo factor. Una transferencia de propiedad requiere un procedimiento revisado independiente.

## Aplicación y comprobaciones pendientes

1. Aprobar el SQL completo, según AGENTS.md §0.3. Aplicarlo exclusivamente a `mixyhfdlzjarvszinytk`.
2. Verificar tablas, funciones, RLS, cron y advisors; revisar recuento y alcance de asignaciones antes/después.
3. Integrar el PR y desplegar desde `origin/main` limpio según AGENTS.md §0.6.
4. Probar tarjetas en claro/oscuro, escritorio y móvil, y MFA con cuentas reales.
5. Iniciar nuevos consentimientos del propietario y Gerencia para adoptar 270/365 días. Comprobar refresh real, lectura, revocación y avisos.
6. Las escrituras siguen sujetas a sus dos interruptores existentes y al consentimiento. Otro administrador debe habilitar las operaciones deseadas de la configuración propia; no se habilitan como efecto lateral de esta migración. La suite prueba escrituras permitidas y denegadas en una base efímera; no se insertaron datos operativos de prueba en producción.

## Causa y preservación

La migración del 01/12 introdujo una asignación obligatoria sin transición para identidades anteriores. La nueva migración no modifica ni crea asignaciones ordinarias. Antes de futuras migraciones, comparar el inventario de `perfil_permisos` y los consentimientos: no inventar un alcance a partir del rol admin o una autorización histórica. La ausencia debe resolverse por un administrador real y quedar auditada.

## Validación local

`npm run test:mcp` incluye pruebas HTTP OAuth/PKCE, scopes, rotación, RLS, escrituras autorizadas, denegaciones, expiración, inactividad, deduplicación y MFA de recuperación. También se verifican el componente Integraciones, el consentimiento y la versión visible; `npm run build` y ESLint sobre los archivos modificados.

La vista muestra hasta 50 autorizaciones y hasta 20 eventos por tarjeta dentro de los últimos 1.000 eventos recuperados. No representa un historial exhaustivo. Los nombres de cliente son los declarados por ellos, no una identidad verificada. La última actividad acredita uso, no una sesión actualmente abierta.

Referencias: https://supabase.com/docs/guides/auth/auth-mfa/totp y https://supabase.com/docs/guides/auth/sessions.
