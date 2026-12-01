# Integraciones API y MCP — relevamiento y primera implementación

Fecha: 2026-11-30 (Argentina). Base: `origin/main`, commit `605a9c9`.
Rama local: `codex/integraciones-api-mcp`.

## Estado de entrega

Esta entrega es una primera etapa de consultas y revocación, **no el sistema completo solicitado**. No se desplegó, no se generaron credenciales reales y no se modificó la base productiva. La nueva API permanece apagada por defecto. No se certifica conexión real con Claude o ChatGPT.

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

## Gerencia y Coordinación

La consulta mínima de los perfiles solicitados encontró a Benjamín y Nicolás activos con rol `admin`. El alcance de ese rol es global: `sede_ids` no limita un administrador. Se conserva la regla existente, ahora compartida por sesión y backend en `getAssignedSedeIds`.

Para las cuatro consultas implementadas, iguales configuraciones de habilitación y sedes producen iguales herramientas, restricciones y resultados autorizables, conservando cada `userId`. La prueba usa identidades sintéticas distintas y asignaciones diferentes para verificar esa equivalencia.

Romina tiene rol `encargado` y sedes explícitas. Ese rol utiliza `sede_ids`, aunque también tenga `grupo_id`; no se amplía al grupo completo.

No se asignaron perfiles ni se alteraron permisos de personas reales. Todavía no existe la configuración administrable «Acceso Integral Multisede» ni las otras cuatro configuraciones base. Tampoco se extrapola esta paridad de lectura a eliminaciones u otras capacidades: el código actual contiene excepciones de aplicación, por ejemplo `canDeletePerson`, que deben tratarse al diseñar cada operación crítica.

## Arquitectura implementada

```text
MCP /api/mcp ── OAuth individual + autorización vigente ──┐
                                                        ├─ servicio común ─ Supabase
REST /api/v1/* ─ sesión Auth + autorización vigente ──────┘
                       │
                       └─ audit_log (metadatos mínimos)

Integraciones (desktop / móvil) ─ /api/integrations ─ autorizaciones OAuth existentes
```

`server/integrations/service.js` concentra esquemas Zod estrictos, proyecciones de campos, filtros, límite 50, paginación, orden por fecha/ID, restricción de sedes, manejo de errores y auditoría. `server/mcp/tools.js` solo adapta ese catálogo a MCP. No se expone SQL ni nombres arbitrarios de tablas.

`server/integrations/access.js` combina el perfil vigente, las reglas existentes de `access.js`, el alcance global configurado y las sedes otorgadas. Una conexión jamás amplía automáticamente las sedes consentidas. El servidor comprueba también existencia/bloqueo del usuario Auth, perfil activo y cambio de contraseña pendiente. Las consultas fallan cerradas si esa verificación no está disponible.

El proveedor OAuth vuelve a comprobar acceso en consentimiento, canje de código, refresh y uso del token. Conserva tokens opacos hasheados, cifrado autenticado de clientes, PKCE S256, códigos de un solo uso, refresh rotativo y revocación. La validación PKCE ahora está dentro del proveedor: `skipLocalPkceValidation` indica al SDK que pase el verifier, no que se omita su validación.

El token estático queda **deshabilitado por defecto**. La compatibilidad explícita requiere `MCP_ALLOW_LEGACY_TOKEN=true` y `MCP_LEGACY_OWNER_ID`; también revalida la identidad. No constituye el nuevo sistema de claves API.

## API REST disponible en código

| Endpoint GET | Herramienta común |
|---|---|
| `/api/v1/auditorias` | `get_auditorias` |
| `/api/v1/acciones-capa` | `get_capa_acciones` |
| `/api/v1/novedades-cadena-frio` | `get_registros_temperatura` |
| `/api/v1/checklists` | `get_checklists` |
| `/api/v1/openapi` | Contrato OpenAPI dentro de `data` |

La API nueva exige una sesión individual verificada con Supabase Auth y habilitación en el listado del piloto; usa clave pública y JWT del usuario para las consultas de negocio, preservando RLS. **No acepta tokens opacos MCP como tokens REST**: tienen un recurso destinatario distinto. La identidad nunca procede de un parámetro de entrada.

Respuestas: `{ request_id, data }` o `{ request_id, error: { code, message } }`. `X-Request-Id` permite correlación. Sin caché. Los métodos de escritura se rechazan. El orden actual es fijo descendente; no hay ordenamiento arbitrario. La documentación exportable está en `integrations-openapi.json` y se genera desde los mismos esquemas.

## Administración y revocación

Administración → Integraciones, o móvil → Más → Integraciones. Los usuarios operativos también disponen de Mis integraciones en escritorio.

- Muestra URL canónica configurada, consultas habilitadas y hasta 50 autorizaciones recientes.
- Un administrador de aplicación ve las autorizaciones; un usuario no administrador solo ve las propias.
- Revocar exige sesión verificada y POST del mismo origen; el backend controla propietario o administrador. No confía en flags de rol/identidad del cliente.
- La revocación marca el grant existente; acceso y refresh se rechazan en las siguientes solicitudes. Una solicitud ya autorizada y en ejecución puede completar su lectura.
- El estado mostrado se deduce del plazo y revocación del grant; no es una señal de conexión online, ni sustituye los permisos vigentes.
- No se inventan KPIs, actividad o clientes conectados. No se infiere Claude/ChatGPT por un nombre de cliente que puede falsificarse.

## Controles y límites de esta etapa

Implementados: alcance por usuario/sede/módulo para las consultas existentes, parámetros estrictos, campos permitidos, denegación por defecto, auditoría de operaciones ejecutadas y rechazadas dentro del servicio, errores sanitizados, desactivación de token compartido por defecto y protección local de ráfagas.

**Límites que impiden declarar aceptación completa:**

1. MCP conserva el cliente privilegiado del piloto para sus lecturas. La revalidación en backend mejora el control, pero no reemplaza las restricciones RLS específicas de cada registro (por ejemplo planes CAPA). Debe migrarse a ejecución con RLS efectivo o a servicios de base con permisos acotados antes de ampliar su uso departamental. La nueva REST sí utiliza RLS del usuario.
2. La habilitación de usuarios y el techo de sedes todavía están en variables de servidor. Falta administración persistente de las cinco configuraciones/seis perfiles, campos, submódulos y operaciones.
3. Falta el ciclo de claves API individuales (emisión, hash, caducidad, entrega validada y rotación). No se generaron claves para simularlo.
4. No están implementadas escrituras, adjuntos, aprobaciones, exportaciones sensibles, idempotencia transaccional ni confirmaciones críticas. Permanecen fuera del catálogo.
5. El límite de 60 solicitudes/minuto/usuario es **por instancia** y acota memoria. No es rate limiting distribuido; requiere control global en plataforma o persistencia atómica antes de habilitación general.
6. La auditoría actual cubre ejecuciones del servicio y revocaciones; no contabiliza todos los rechazos del protocolo/autenticación ni descubrimiento de herramientas. El dashboard agregado y la retención de logs quedan pendientes.
7. Falta el piloto real en Claude/ChatGPT, revisión de tratamiento de datos y pruebas con cuentas de ensayo de los seis perfiles. No se realizaron pruebas con datos personales reales.
8. `npm audit` sobre el lockfile heredado reportó 17 avisos (7 moderados, 8 altos, 2 críticos), incluidos Vitest/Vite y xlsx. No se ejecutó una actualización masiva que altere el proyecto. Revisar exposición y actualizaciones antes de publicar.

## Pruebas realizadas

- Línea base: seis pruebas MCP/OAuth existentes correctas antes del cambio.
- `npm run test:mcp`: 15 pruebas correctas. Flujo HTTP MCP/OAuth con SDK real, clientes públicos y confidenciales, PKCE, audiencia, un solo uso, refresh, revocación, aislamiento por sede/módulo, usuario eliminado/bloqueado, reducción de permisos, REST con JWT del usuario, fallo de auditoría y límites. Supabase simulado y SQL OAuth histórico verificado en PGlite; sin escrituras productivas.
- Vitest: 37 pruebas correctas en acceso, sesión, consentimiento, Integraciones y atajos móviles. La revocación no se dispara sin confirmación de interfaz; los fallos de configuración no muestran métricas ficticias.
- `npm run build`: correcto. Avisos de tamaño de chunks y externalización de `buffer` en docx.
- `npm run lint`: cero errores, nueve advertencias en archivos existentes ajenos al cambio.
- `git diff --check`: correcto.

No son pruebas end-to-end de producción ni certificación visual en navegador. No se inició un servidor con credenciales productivas.

## Publicación y reversión

1. Revisar este cambio y resolver los límites de autorización de MCP antes de habilitar nuevos departamentos. No habilitar el catálogo de escritura como atajo.
2. Preparar entorno aislado de validación: no existe staging confirmado. La configuración de `npm run dev` normalmente apunta a producción.
3. Usar el flujo del repositorio: rama `codex/*` → PR → checks → integración en main → despliegue autorizado. Confirmar equipo, proyecto, commit y variables de Vercel.
4. REST necesita `INTEGRATIONS_REST_ENABLED=true` y `SUPABASE_PUBLISHABLE_KEY` (clave pública del proyecto); el valor por defecto es false. OAuth conserva sus variables actuales. Nunca usar prefijos VITE para secretos.
5. Comprobar discovery, consentimiento, consultas acotadas, revocación desde Fly Gestión y rechazo posterior del acceso/refresh. Completar pilotos por plataforma sin atribuir compatibilidad por pruebas de SDK solamente.
6. Reversión: desactivar `INTEGRATIONS_REST_ENABLED` para la API nueva; revertir el commit de aplicación si es necesario. No hay nuevas migraciones que deshacer. Las revocaciones ya efectuadas siguen vigentes y no se deben anular para volver a una versión previa.

No se aplicó SQL de seguridad. Cualquier ampliación posterior de GRANT/RLS requiere un archivo revisable y la aprobación prevista en `AGENTS.md` §0.3.

## Referencias oficiales consultadas

- [Supabase changelog](https://supabase.com/changelog.md).
- [Supabase Auth getUser](https://supabase.com/docs/reference/javascript/auth-getuser).
- [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security).
- [MCP Authorization](https://modelcontextprotocol.io/specification/latest/basic/authorization).
- [Claude remote MCP](https://platform.claude.com/docs/en/agents-and-tools/remote-mcp-servers).
- [OpenAI autenticación de integraciones](https://developers.openai.com/plugins/build/auth).

Las condiciones de plan y habilitación organizacional se deben verificar en la cuenta que ejecutará el piloto. La configuración de estas plataformas no sustituye la autorización de Fly Gestión.
