# KNOWN_ISSUES — bitacora-dashboard

## Cambio obligatorio: Auth actualizado y perfil bloqueado (2026-12-07)

- **Severidad:** alta; el usuario cambia su contraseña en Auth pero mantiene el bloqueo de acceso.
- **Verificación:** consultas de solo lectura en producción y correlación de logs: PostgreSQL `42501 permission denied for table perfiles` seguido de HTTP 409. `service_role` tiene SELECT/USAGE/BYPASSRLS, pero carece de UPDATE sobre las dos columnas. El trigger de protección ya contempla esos campos para ese rol; no hay trigger de UPDATE de Auth que cambie la versión del perfil. No se reprodujeron escrituras en producción.
- **Corrección propuesta, pendiente de aprobación:** migración `20261207135727_password_change_profile_column_grants.sql`, limitada a `must_change_password` y `updated_at`. Mantener CAS exacto por versión, validar activo al completar y distinguir errores de DB (503) de cero filas (409), con diagnóstico sin datos personales. El destrabe individual se revisa fuera del repositorio.
- **Límite:** Auth y Postgres no comparten transacción; una falla posterior a Auth conserva la obligación. No eliminar el CAS ni reintentar con una versión nueva automáticamente.

## Checklist aeroportuario: timeout local de prueba (2026-12-04)

- **Severidad:** baja para producto, bloquea el check local estándar.
- **Verificación:** npm run check en Windows/Node 24.13.0: 586 aprobadas, 1 omitida, timeout de 5 s en AirportVehicleChecklist.integration.test.jsx:17; se repitió aislado. Diagnóstico con --testTimeout=15000: 4 aprobadas sin alterar archivos.
- **Recomendación:** contrastar con Node 22 de CI y medir el test antes de ajustar límites. No atribuir fallo funcional ni dar por aprobado npm run check. No se cambió código de aplicación.


## Incorporación de agentes: repositorio público y main sin protección (2026-12-04)

- **Severidad:** alta por exposición de documentación personal histórica y ausencia de protección de la rama productiva.
- **Verificación:** API GitHub devuelve visibility=public, Branch not protected y rulesets vacíos; inspección local de HANDOFF.md sin reproducir datos personales. Secret Scanning/Push Protection activos, sin alertas visibles; esto no descarta exposición de datos ni secretos no detectados.
- **Recomendación:** decidir privacidad/saneamiento y protección de main con el propietario; usar identidad restringida y worktree por agente. No se cambiaron visibilidad, permisos críticos ni historial. Detalle y alcance del análisis: docs/ai/SECURITY_REVIEW.md.


## NC: CAPA omitidas en exportación (corregido 2026-12-02)

- **Severidad:** media. La ficha no proporcionaba CAPA a las exportaciones, que tomaban una lista vacía por defecto.
- **Verificación:** inspección de NCFicha y prueba unitaria con consulta simulada.
- **Corrección:** ambas exportaciones cargan las acciones filtradas por no_conformidad_id y propagan errores de lectura.



## Integraciones: contenido sin desplazamiento en escritorio (corregido 2026-12-01)

- **Severidad:** media. El contenedor de escritorio limita la altura y oculta el desbordamiento; Integraciones no tenía un área de desplazamiento propia.
- **Verificación:** inspección del árbol de escritorio y del contenedor mobile, que ya permite desplazamiento vertical.
- **Corrección:** la vista ocupa el espacio disponible, permite encogerse y habilita scroll vertical; conserva el contenedor móvil existente.

## Integraciones MCP: autorización del piloto y RLS (2026-11-30)

- **Severidad:** alta. El piloto MCP consulta negocio con clave privilegiada y filtro por sede. El listado de propietarios de OAuth no equivale a los permisos efectivos del perfil ni a las políticas específicas de cada registro.
- **Verificación:** inspección de `server/mcp/handler.js`, `oauth.js`, permisos y catálogos de Supabase de solo lectura. Las tablas OAuth no tienen grants directos anon/authenticated; la política `seguridad_solo_rpc` es restrictiva. No se probaron escrituras productivas.
- **Mitigación local:** se revalidan identidad Auth, estado, módulos y asignaciones en cada solicitud/canje; token estático apagado por defecto; auditoría mínima y revocación desde la app. REST nueva usa JWT del usuario y conserva RLS.
- **Pendiente:** MCP aún no ejecuta sus consultas de negocio bajo RLS del usuario; resolver antes de ampliar el piloto. La matriz departamental, claves API y rate limit distribuido no están implementados. Detalles en `INTEGRACIONES_RELEVAMIENTO.md`.

## Dependencias heredadas: revisión antes de publicar Integraciones (2026-11-30)

- **Severidad:** pendiente de evaluación de exposición; npm reporta dos avisos críticos y ocho altos.
- **Verificación:** `npm ci --ignore-scripts` usando el lockfile existente y `npm audit --json`: 17 avisos, incluidos `vitest`, `vite` y `xlsx`. No se agregaron dependencias.
- **Recomendación:** revisar avisos y actualizar con pruebas en un cambio delimitado; no ejecutar `npm audit fix --force` sobre la aplicación sin evaluación.

## Tickets de checklist: concurrencia al reutilizar (2026-11-18)

- **Severidad:** media. La consulta de ticket pendiente y su creación/ampliación usan las API existentes en dos pasos. Dos operadores simultáneos pueden duplicar tickets o perder una ampliación concurrente del diagnóstico.
- **Verificación:** inspección de `ChecklistFindings.jsx`, tests de reutilización secuencial. No se hicieron escrituras de prueba en producción.
- **Recomendación:** migrar a una RPC transaccional con bloqueo por vehículo/punto y registro append-only de observaciones; revisar el SQL de permisos con el usuario antes de aplicarlo.

## Checklist vehicular genérico: permisos e identificación (2026-11-16)

- **Severidad:** alta. Las políticas `activos_auth_*` y `visitas_activo_auth_*` permiten SELECT/INSERT/UPDATE con condición `true` para usuarios autenticados. El checklist genérico escribe visitas directamente. Desde la adaptación diaria del 16/11 el responsable se toma de la sesión y no es editable en el formulario, pero el cliente puede ser manipulado. El filtrado visual por sede no es una barrera de servidor.
- **Verificación:** lectura de `pg_policies` en `mixyhfdlzjarvszinytk` y `FlotaChecklist.jsx`. Sin pruebas de escritura en producción.
- **Mitigación preparada para gran porte:** registros nuevos en tabla sin acceso directo, RPC con autor de sesión, validación y alcance por sede, fotos privadas. No se amplían permisos del rol operario sobre mantenimiento. El flujo genérico conserva su comportamiento previo y requiere una revisión separada de permisos.
- **Recomendación:** revisar las políticas existentes con SQL y aprobación explícita. No se aplicó ninguna modificación de RLS durante esta implementación pendiente de autorización.

## Checklist vehicular: error después de guardar (corrección preparada 2026-11-16)

- **Severidad:** media. `FlotaChecklist.jsx` invocaba `toast.success`, inexistente, después de persistir; podía presentar un error aunque el control ya estuviera guardado.
- **Verificación:** lectura del componente y API de `feedback`; build y lint locales.
- **Corrección:** usar `toast.ok`. El nuevo flujo aeroportuario diferencia guardado de control y subida de fotos y utiliza reintentos idempotentes.

## Credenciales: pertenencia a sede y estado físico (corregido el 2026-10-26)

- Severidad: ALTA. La emisión valida catálogo activo pero no contrasta la sede con `personas.sede_ids`; el QR tampoco retira accesos cuando la persona cambia de sede. El catálogo anterior no separa estado físico de autorización.
- Verificación: lectura de `pg_get_functiondef` de emisión, trigger y QR en `mixyhfdlzjarvszinytk`. Sin escrituras en producción.
- Corrección preparada: migración V1.1 comprueba pertenencia en emisión y QR, mantiene permisos y estado físico separados, excluye áreas fuera de servicio e incorpora auditoría privada. Probada con Postgres WASM aislado. SQL autorizado y aplicado el 26/10/2026. Verificado catálogo, RLS y conservación de las 188 credenciales; frontend en PR #176.


## Recreación de v_personas: pérdida de opciones de vista (corregido el 2026-09-29)

- Severidad: ALTO. La primera ejecución de la migración de vínculo externo recreó `public.v_personas` sin preservar `security_invoker=true`.
- Verificación: consulta de `pg_class.reloptions` posterior a la migración en `mixyhfdlzjarvszinytk` devolvió NULL; antes tenía `security_invoker=true`.
- Corrección: se restauró inmediatamente esa opción y se verificó su valor. La migración versionada conserva explícitamente todas las opciones previas al ejecutar CREATE OR REPLACE VIEW. Se probó la conservación con una vista temporal dentro de BEGIN/ROLLBACK.
- Recomendación: al recrear vistas, comparar opciones y permisos antes y después; no asumir que CREATE OR REPLACE conserva `reloptions`. No se modificaron políticas ni GRANT.

## Microbiología: acceso amplio en la tabla histórica (corregido el 2026-09-23)

- Severidad: ALTO. Cualquier usuario autenticado tiene actualmente SELECT, INSERT, UPDATE y DELETE sobre `bitacora.microbiologia_resultados` sin filtro de sede.
- Verificación: consulta estática de `pg_policies`, `information_schema.role_table_grants` y `pg_class.relrowsecurity` en el proyecto `mixyhfdlzjarvszinytk` el 2026-09-22. Las cuatro políticas tienen condición `true`; no se ejecutó ninguna escritura de prueba. La tabla contiene 113 resultados importados.
- Corrección aplicada: la migración `20260922170000_microbiologia_REVIEW.sql` reemplazó las cuatro políticas amplias por SELECT/INSERT/UPDATE con alcance de sede, revocó DELETE y creó un depósito privado para PDF. Una consulta posterior confirmó 113 resultados históricos, tres políticas nuevas, ausencia de DELETE para `authenticated` y el depósito privado. No se modificaron los resultados importados.

## Copiloto local: respuesta fuera de contexto (corregido en 2.9.10)

- Severidad: ALTO, informe operativo incorrecto.
- Verificación: captura del usuario con una respuesta sobre trasplantes; lectura del código confirmó contexto recortado a 30 caracteres y generación limitada a 96 tokens. No se atribuye una causa única al modelo.
- Corrección: Mi Gestión presenta un informe calculado, con detalles desplegables y borradores por responsable, sin generación libre de Ollama. El avance real sigue requiriendo revisar comentarios, subtareas y evidencias de las fichas.

> Verificado contra el proyecto Supabase `mixyhfdlzjarvszinytk` en vivo: `pg_policies`, `pg_class.relrowsecurity`, `pg_trigger`, `pg_proc`, y **pruebas empíricas reales** (simulación de rol `anon`/`authenticated` con `SET LOCAL role` + `request.jwt.claim.sub`, dentro de transacciones cerradas con `ROLLBACK`, sin dejar datos persistentes — confirmado con `SELECT` posterior a cada prueba). Cruzado contra `src/lib/auth.jsx`, `src/components/Sidebar.jsx`, `src/mobile/MobileReporte.jsx`. Fecha de verificación: 2026-06-17.
>
> Cada hallazgo indica cómo fue verificado: **empírico** (se ejecutó la operación real y se observó el resultado), **estático** (lectura de policy/constraint/grant sin ejecutar la operación), o **no verificable** (se documenta la incertidumbre explícitamente).

## Cómo priorizar esto

| Severidad | Significado |
|---|---|
| 🔴 CRÍTICO | Explotable hoy, sin credenciales o con una de bajo privilegio. Acción inmediata. |
| 🟠 ALTO | Acceso indebido a datos sensibles, o rotura de una función operativa real. Resolver esta semana. |
| 🟡 MEDIO | Riesgo real pero acotado, o deuda técnica con impacto indirecto. Resolver este mes. |
| ⚪ BAJO | Higiene de código/infraestructura, sin impacto funcional directo hoy. Resolver cuando haya ventana. |

---

## 1. 🔴 CRÍTICO

### 1.1 Cualquiera puede convertirse en `admin` sin autenticarse

**Qué pasa:** `bitacora.perfiles` —la tabla que define el rol y el alcance de sedes de cada usuario— tiene RLS habilitado pero con políticas totalmente permisivas:

| Política | Comando | Roles | Condición |
|---|---|---|---|
| `read_perfiles` | SELECT | `anon`, `authenticated` | `true` |
| `insert_perfiles` | INSERT | `anon`, `authenticated` | `true` |
| `update_perfiles` | UPDATE | `anon`, `authenticated` | `true` |

No hay ninguna condición que limite "solo puedo leer/editar mi propio perfil" ni "solo un admin puede cambiar el rol de otro". El rol `anon` es el que usa cualquier request sin sesión iniciada (la `anon key`, pública, embebida en el bundle JS — ver SETUP.md §3).

**Verificación empírica:** se ejecutó, dentro de una transacción revertida con `ROLLBACK`, lo siguiente simulando `anon` sin ningún token de sesión:

```sql
SET LOCAL role = anon;
UPDATE bitacora.perfiles SET rol = 'admin' WHERE id = '<cualquier uuid>';
```

La operación **se ejecutó sin error** y devolvió la fila modificada con `rol: 'admin'`. Se confirmó después que el `ROLLBACK` revirtió el cambio (no quedó persistido).

**Impacto:** con solo la `anon key` pública (visible para cualquiera que abra las herramientas de desarrollador del navegador en el sitio en producción), sin loguearse, se puede: leer todos los perfiles (nombre, email, sedes, grupo), y escribir cualquier perfil — incluido el propio si ya se tiene una cuenta de bajo privilegio, o el de un tercero. Esto es escalación de privilegios completa: alcanza con un `UPDATE` para obtener rol `admin` y, con eso, acceso a Usuarios y Trazabilidad además de a todo lo demás.

**Recomendación:** reemplazar las 3 políticas por reglas que (a) limiten SELECT/UPDATE a `auth.uid() = id` para usuarios no-admin, (b) prohíban a cualquier rol no-admin modificar la columna `rol`/`sede_ids`/`grupo_id` de su propia fila (vía trigger `BEFORE UPDATE` o columna separada con `WITH CHECK` que compare `OLD.rol = NEW.rol` salvo que el ejecutor sea admin), y (c) eliminen el INSERT/UPDATE para `anon` por completo (el alta de perfil ya la hace `loadPerfil()` autenticado). Esto requiere diseño cuidadoso porque el auto-aprovisionamiento de `consultor` (BUSINESS_RULES.md §1.4) depende de poder insertar la propia fila al primer login.

---

### 1.2 La creación automática de escalamientos está rota para todo usuario real

**Qué pasa:** el trigger `trg_sync_escalamiento` (`AFTER INSERT OR UPDATE OF requiere_escalamiento ON bitacora.registros`) llama a `bitacora.fn_sync_escalamiento()`, que inserta en `bitacora.escalamientos`. Esa función **no es `SECURITY DEFINER`** (`prosecdef: false`), por lo que el `INSERT` que ejecuta corre con los mismos permisos/RLS que la sesión que disparó el trigger — no con privilegios elevados.

`bitacora.escalamientos` tiene una sola política de INSERT, `staff_insert_esc`:

```sql
WITH CHECK (EXISTS (
  SELECT 1 FROM bitacora.perfiles
  WHERE perfiles.id = auth.uid()
    AND perfiles.rol = ANY (ARRAY['Admin','Editor','Encargado','Sede'])  -- capitalizado
))
```

El `CHECK` constraint de `perfiles.rol` (BUSINESS_RULES.md §1.1) solo permite los valores en minúscula `admin, editor, consultor, encargado, grupo, sede`. Ningún perfil real puede tener `rol = 'Admin'` (con mayúscula) — Postgres lo rechazaría al guardarlo. La comparación es de tipo `text` con collation default (case-sensitive, confirmado por `information_schema.columns`), así que `'admin' = 'Admin'` es `false`. **La condición de esta política nunca puede ser verdadera para ningún usuario real.**

**Verificación empírica:** se simuló, dentro de una transacción revertida, un INSERT en `registros` con `requiere_escalamiento = true` y `auth.uid()` apuntando a un perfil real con `rol = 'admin'` y `activo = true` (el mismo flujo que ejecuta `MobileReporte.jsx` al guardar una novedad con escalamiento o con estado "Operación condicionada"):

```
ERROR: 42501: new row violates row-level security policy for table "escalamientos"
CONTEXT: ... PL/pgSQL function bitacora.fn_sync_escalamiento() line 7 ...
```

Como el trigger es `AFTER` y corre dentro de la misma transacción que el `INSERT`/`UPDATE` de `registros`, esta excepción **revierte la operación completa**: el registro tampoco se guarda. No es solo que falte el escalamiento — el usuario ve un error y pierde la novedad que estaba reportando.

**Por qué hoy existen 43 escalamientos en la tabla, incluido uno con fecha de hoy:** todos los `registro_id` con `requiere_escalamiento = true` tienen su fila correspondiente en `escalamientos` (0 faltantes, verificado por conteo). Varios comparten timestamp `created_at` idéntico hasta el microsegundo (filas consecutivas creadas en el mismo instante), lo cual es consistente con una carga masiva por backfill (la del hilo de trabajo previo, tareas #10/#11) ejecutada con un rol con privilegios elevados que no pasa por RLS — no con tráfico real de la app vía PostgREST. No se pudo confirmar con certeza absoluta el origen de cada fila individual (no hay columna que registre "creado por backfill vs. trigger"), pero la prueba empírica de este documento demuestra que, **hoy**, el flujo normal de la app no puede generar una por sí mismo.

**Impacto:** cualquier alta o edición de una novedad que dispare `requiere_escalamiento = true` (marcar un ítem de escalamiento, o solo elegir "Operación condicionada" sin ítems — ver BUSINESS_RULES.md §3.1) falla por completo hoy, para cualquier rol, incluido `admin`. Es un bug de disponibilidad/integridad activo, no solo una vulnerabilidad latente.

**Recomendación (urgente):** corregir `staff_insert_esc` para usar los valores reales en minúscula: `ARRAY['admin','editor','encargado','sede']` (o más simple, dado que el resto de las políticas de esta tabla ya no validan nada útil — ver §3.4 — unificar el criterio). Antes de aplicar el fix, confirmar con el equipo si todavía hay novedades con "Operación condicionada" que los usuarios estén reportando y fallando silenciosamente (revisar logs de errores del cliente si existen, o preguntar directamente si vienen notando que "se pierde" la novedad al marcar esa opción).

---

## 2. 🟠 ALTO

### 2.1 Esquema `equipo`: cualquier usuario logueado puede leer y modificar todo el módulo de RRHH

Las 5 tablas de `equipo` (`personas`, `evaluaciones`, `historial_personal`, `logros_config`, `logros_obtenidos`) tienen RLS **deshabilitado** (`relrowsecurity = false`) y grants de `SELECT/INSERT/UPDATE` otorgados a `authenticated` sin ninguna distinción de rol (sin grant a `anon`). Verificado vía `pg_class`/`information_schema.role_table_grants` (detalle completo en API.md §3.4).

**Impacto:** un usuario con rol `sede` o `encargado` (pensado para operar solo su propia sede) puede, con la misma sesión autenticada, leer y editar legajos, evaluaciones de desempeño y antecedentes disciplinarios de **cualquier** empleado de **cualquier** sede — no hay barrera de base de datos, y el frontend no aplica ningún filtro adicional verificado para este módulo. Dato sensible (evaluaciones, sanciones) sin control de acceso real.

**Recomendación:** habilitar RLS en las 5 tablas y restringir por rol (mínimo: solo `admin`/`grupo`/`encargado` de la sede correspondiente puede ver/editar; el resto solo lectura de su propio legajo si aplica).

### 2.2 Esquema `mantenimiento`: 4 tablas sin RLS y con grant a `anon` (alcance no confirmable del todo)

`ejecucion_items`, `plan_checklist`, `ticket_costos`, `visitas_activo` tienen RLS deshabilitado y grants completos (`SELECT/INSERT/UPDATE/DELETE`) otorgados tanto a `anon` como a `authenticated`. A diferencia de `equipo`, aquí el grant **sí** incluye `anon`.

**Lo que no se pudo verificar:** si el esquema `mantenimiento` está expuesto directamente en la API de PostgREST (`db_schemas`) — la consulta a `pg_settings` para ese parámetro no devolvió resultado desde esta conexión. Hay evidencia indirecta de que sí (varios módulos como `EquipoView.jsx`, `MntVehiculos.jsx`, `MntInsumos.jsx` llaman `supabase.schema('mantenimiento')` directo y funcionan en producción — ver API.md §3.1), pero no es una confirmación directa a nivel de configuración.

**Impacto si está expuesto:** acceso sin ningún login a costos de tickets, ítems de ejecución de planes preventivos y visitas de activos.

**Recomendación:** habilitar RLS en las 4 tablas independientemente de si hoy son explotables — el grant a `anon` no debería existir para tablas internas de operación, y depender de que el esquema no esté expuesto en PostgREST es una protección frágil (un cambio de configuración futuro lo expondría sin aviso).

### 2.3 `bitacora.registros`: las políticas por rol son decorativas — el acceso real es total

La tabla tiene políticas superpuestas por comando. Todas son `PERMISSIVE` (confirmado en `pg_policies.permissive`), y Postgres combina políticas permisivas del mismo comando con OR: alcanza con que una sola coincida.

| Comando | Política amplia (siempre coincide) | Políticas angostas (redundantes en la práctica) |
|---|---|---|
| SELECT | `read_registros`: `anon`+`authenticated`, `true` | `staff_read`, `sede_read` (scoped por rol/sede) |
| INSERT | `insert_registros`: `anon`+`authenticated`, `true` | `staff_insert`, `sede_insert` (scoped por rol/sede) |
| UPDATE | `update_registros`: `authenticated`, `true` | `staff_update` (solo admin/editor) |
| DELETE | — (no existe política amplia) | `staff_delete` (solo admin/editor) — pero **bloqueado igual a nivel de trigger** para cualquiera (BUSINESS_RULES.md §3, punto 1) |

**Verificación empírica:** simulando `anon` sin ningún token, dentro de una transacción revertida: `SELECT` sobre `registros` no dio error (acceso total de lectura), e `INSERT` de una fila de prueba se ejecutó sin error (alta sin autenticación).

**Impacto:** cualquiera con la `anon key` puede leer todas las novedades de todas las sedes y fabricar novedades falsas sin loguearse (riesgo de integridad del registro operativo). Cualquier usuario autenticado, sin importar su rol, puede modificar cualquier novedad de cualquier sede (la política angosta `staff_update` no resta nada, porque la amplia ya lo permite). Las políticas `staff_*`/`sede_*` dan una falsa sensación de control de acceso granular que no se sostiene.

**Recomendación:** eliminar las políticas amplias (`insert_registros`, `read_registros`, `update_registros`) y dejar que el control de acceso dependa exclusivamente de las políticas angostas ya existentes — que ya están bien diseñadas (validan rol y, para `sede`, pertenencia de `sede_id`). Esto es, en términos de esfuerzo, el fix de mayor impacto por menor cambio de todo este documento: las reglas correctas ya existen, solo hace falta borrar las que las anulan.

### 2.4 Varias tablas de `bitácora` están completamente abiertas a `anon`+`authenticated`, sin ningún scoping

Verificado en `pg_policies` (`qual`/`with_check` = `true`, sin condición):

| Tabla | Comandos abiertos | Roles |
|---|---|---|
| `adjuntos` | SELECT, INSERT, DELETE | `anon`, `authenticated` |
| `capa` | ALL (incluye DELETE) | `anon`, `authenticated` |
| `contactos` | SELECT, INSERT, UPDATE | `anon`, `authenticated` |
| `no_conformidades` | ALL (incluye DELETE) | `anon`, `authenticated` |
| `requerimientos` | ALL (incluye DELETE) | `public` (= cualquier rol) |
| `sede_contactos` | ALL (incluye DELETE) | `public` |
| `tareas` | SELECT, INSERT, UPDATE | `anon`, `authenticated` |
| `sedes` | ALL (escritura) | `authenticated`; SELECT también abierto a `anon` |

Como contraste, `checklists`/`checklist_items` sí están bien resueltas (políticas con condición real por rol/autor) — no es que el patrón de RLS scoped no exista en el proyecto, es que se aplicó de forma inconsistente entre tablas.

**Impacto:** desde borrar adjuntos o no conformidades ajenas, hasta crear/editar requerimientos de compra o contactos de cualquier sede, sin restricción de rol — en varios casos sin necesidad ni de estar logueado.

**Recomendación:** mismo patrón que §2.3 — definir qué rol/condición debería aplicar a cada tabla (probablemente `staff` para escritura, lectura amplia para autenticados) y reemplazar las políticas `true` por esas condiciones.

### 2.5 `SedeFicha.jsx`: bug de esquema rompe KPIs de tickets/activos en la ficha de sede — ✅ corregido localmente (2026-06-20)

Ya documentado en API.md §3.2 y BUSINESS_RULES.md §5 — se repite aquí por severidad. El componente llama `supabase.schema('mantenimiento').from('mnt_tickets')` y `.from('mnt_activos')`, pero esos nombres son vistas que existen únicamente en `public`, no en `mantenimiento`. La consulta apunta a una relación inexistente en ese esquema, por lo que el KPI de "tickets críticos" y los datos de activos en esa pantalla probablemente no muestren datos reales hoy.

**Corrección aplicada:** las consultas ahora usan `supabase.from('mnt_tickets')`/`.from('mnt_activos')` (sin `.schema('mantenimiento')`). Pendiente de deploy y verificación en producción.

### 2.6 Dos bugs "fail-open" en el cálculo de permisos por sede (`src/lib/auth.jsx`)

Ya documentado en BUSINESS_RULES.md §1.2 — se repite aquí por severidad. Un perfil `grupo` sin `grupo_id`, o `encargado`/`sede` sin `sede_ids` (o con array vacío), cae en la rama `else` de `loadPerfil()` y termina con `allowedSedeIds = null`, es decir, **sin restricción, viendo todas las sedes** — el resultado opuesto al que su rol sugiere. Un perfil mal configurado (por error humano al crearlo) queda con más acceso del que debería tener, no con menos.

**Recomendación:** cambiar el `else` final para que, en ausencia de `grupo_id`/`sede_ids` válidos, el resultado sea un array vacío (`[]`, sin sedes visibles) en lugar de `null` (todas). Failar cerrado, no abierto.

### 2.7 Modal "Ver Reporte" en Escalamientos no mostraba ningún dato — ✅ corregido y deployado (2026-06-18)

**Reportado por el usuario** con captura real: al hacer clic en "Ver Reporte" sobre un escalamiento pendiente, el modal abría vacío (`REPORTANTE: —`, `DETALLE POR CATEGORÍA: Sin detalle por categoría`, sin adjuntos), **sin mostrar ningún error** — el síntoma más confuso de diagnosticar, porque no hay nada en consola que indique la causa.

**Causa raíz (verificada leyendo el código fuente):** en `src/views/Escalamientos.jsx`, el componente calculaba correctamente un objeto `selRegistro` (uniendo el `id` seleccionado con los datos del registro vía join), pero **nunca lo usaba**. El JSX que renderiza el modal pasaba en cambio `registro={{ id: selRegId }}` — un objeto con *únicamente* el `id`, sin ningún otro campo. `RegistroModal` recibe `sede_nombre`, `reportante`, `estado_a..h`, etc. todos `undefined`, y como React simplemente renderiza eso como texto vacío/fallback en vez de tirar una excepción, no aparece ningún error visible. Coincide exactamente con lo reportado.

Además, el join de `getEscalamientosItems()` en `src/lib/queries.js` solo traía 4 columnas del registro relacionado (`id, fecha_reporte, turno, estado_general`) — insuficiente aunque se hubiera usado `selRegistro` tal cual, porque a `RegistroModal` le faltarían igual `reportante`, `estado_a..h`, `detalle_a..h`, `sede_id`, etc.

**Fix aplicado en este paquete** (código, sin cambios de esquema — ya guardado en el repo, pendiente de deploy a Vercel):
- `src/lib/queries.js`: `.select('*, registros(id, fecha_reporte, turno, estado_general)')` → `.select('*, registros(*)')` (trae el registro completo).
- `src/views/Escalamientos.jsx`: `registro={{ id: selRegId }}` → `registro={selRegistro}`.

**Estado:** deployado a Vercel por el usuario el 2026-06-18. Pendiente verificación en vivo (re-click en "Ver Reporte" en producción) para confirmar que el modal ya muestra los datos completos.

### 2.8 Guardar/editar un ticket de Mantenimiento falla: `creado_por` no existe en `mnt_tickets` — ✅ corregido (2026-06-18)

**Reportado por el usuario** con captura real: al editar el ticket #571 ("Desnivelado") y guardar, aparece el error `Could not find the 'creado_por' column of 'mnt_tickets' in the schema cache`.

**Causa raíz (verificada cruzando esquema real + código):** `mantenimiento.tickets` (la tabla real, 677 filas) sí tiene la columna `creado_por` (uuid, FK a `bitacora.perfiles`) y también `evidencia_url`. Pero `public.mnt_tickets` —la vista que el frontend realmente usa (`src/lib/queries.js`, `createTicket`/`updateTicket` apuntan a `supabase.from('mnt_tickets')`, sin especificar esquema, o sea `public`)— es una vista simple (`SELECT <31 columnas explícitas> FROM mantenimiento.tickets`, sin joins, confirmado con `pg_get_viewdef`) que **no incluye ni `creado_por` ni `evidencia_url`**. No es caché de PostgREST desactualizado: la columna directamente no está en la definición de la vista.

`src/views/mantenimiento/MntTickets.jsx` (línea 378) manda `creado_por: perfil?.id || null` en **todo** guardado (alta y edición), así que el error se dispara siempre, para cualquier usuario, en cualquier ticket. `evidencia_url` no se usa en ningún lugar del código hoy — es un campo faltante en la vista pero todavía no es un bug activo.

**Fix aplicado (cambio de esquema, confirmado por el usuario y ejecutado el 2026-06-18):**

```sql
CREATE OR REPLACE VIEW public.mnt_tickets AS
SELECT id, numero, tipo, activo_id, activo_nombre, estado, descripcion, diagnostico,
       responsable, responsable_id, proveedor_id, prioridad, sede, sede_id, categoria,
       lectura_km, fecha_limite, fecha_cierre, costo, presupuesto, presupuesto_aprobado,
       es_externo, presupuesto_estado, costo_estimado, costo_real, oc_numero, oc_estado,
       notas_costos, created_at, updated_at, escalamiento_id,
       creado_por, evidencia_url
FROM mantenimiento.tickets;
```

**Estado:** vista recreada vía `apply_migration`, verificado que ambas columnas aparecen en `information_schema.columns` y que el conteo de filas (677) no cambió. Es un cambio de base de datos — ya está activo en producción sin necesidad de deploy de frontend. Pendiente verificación en vivo (guardar un ticket real) para confirmar que el error no vuelve a aparecer.

---

### 2.9 Crear/editar un ticket falla al elegir sede: `sede_nombre` no existe en `mnt_tickets` — ✅ corregido localmente (2026-06-19)

**Reportado por el usuario** con captura real: al crear un ticket aparece `Could not find the 'sede_nombre' column of 'mnt_tickets' in the schema cache`.

**Causa raíz:** `TicketModal` guardaba tres representaciones de la sede en el formulario (`sede_id`, `sede` y `sede_nombre`) y luego enviaba `...form` completo. Tanto `mantenimiento.tickets` como `public.mnt_tickets` usan `sede` y `sede_id`; no existe `sede_nombre` en esa relación.

**Fix local:** se eliminó la asignación redundante de `sede_nombre` en `MntTickets.jsx` y `createTicket`/`updateTicket` ahora normalizan defensivamente el payload: si reciben el alias, lo convierten a `sede` y nunca lo envían a PostgREST.

**Estado:** build local exitoso. Pendiente deploy y verificación por el usuario creando/editando un ticket con sede; no se escribieron datos de prueba porque no existe staging.

---

### 2.10 Adjuntos de tickets/activos fallaban porque `entity_id` era `bigint` y sus IDs son UUID — ✅ corregido (2026-06-19)

**Reportado por el usuario** con captura real: al subir un archivo al ticket aparece `invalid input syntax for type bigint` seguido del UUID del ticket.

**Causa raíz:** `bitacora.adjuntos` es una relación polimórfica genérica, pero `entity_id` fue definido como `bigint`. Funciona para entidades de ID numérico (`registro`, `capa`, `requerimiento`) y falla para `mantenimiento.tickets`/`activos`, cuyos IDs son UUID.

**Fix requerido:** cambiar `entity_id` a `text` con `USING entity_id::text`; no tiene FK y la conversión preserva los IDs numéricos existentes. El frontend ya normaliza todos los IDs con `String()` y elimina del Storage el archivo recién subido si el INSERT de metadatos falla.

**Estado:** columna cambiada a `text` por el usuario en Supabase y verificada mediante `information_schema.columns` (captura real). Frontend corregido y build exitoso; falta desplegar esa versión y repetir una carga. La prueba fallida anterior probablemente dejó un archivo huérfano en Storage porque la versión desplegada todavía no hacía rollback.

---

### 2.11 Impresión y navegación QR de activos incompletas — ✅ corregido localmente (2026-06-19)

**Reportado por el usuario** con captura real: la etiqueta impresa mostraba texto pero no la imagen QR. Además, el flujo debía abrir la ficha autorizada del equipo para consultar manuales o generar un ticket.

**Causas raíz encontradas:** la impresión se lanzaba con un timeout fijo de 400 ms sin esperar la carga de la imagen remota; en pantallas menores a 768 px `MobileApp` interceptaba la ruta `?scan=activo&id=<uuid>`; la vista QR convertía el UUID con `Number()` al consultar tickets; y el alta rápida enviaba una columna inexistente `titulo`.

**Fix local:** impresión en blanco y negro que espera `img.onload`; etiqueta de 80 mm con marco y sin ubicación; ruta QR prioritaria en mobile después de autenticar; contenedor mobile con scroll propio; UUID conservado como string; payload de ticket válido; acceso desde la ficha QR a manual principal y documentos/adjuntos del activo.

**Estado:** build final exitoso. Pendiente deploy y prueba física de impresión/escaneo desde un teléfono autenticado y otro sin sesión. El scoping por sede/rol todavía requiere diseño y aplicación de RLS; ocultar botones en frontend no sería suficiente.

---

### 2.12 Alta de ticket QR ofrecía `predictivo`, rechazado por `tickets_tipo_check` — ✅ corregido localmente (2026-06-19)

**Reportado por el usuario** con captura real desde teléfono: al guardar una avería de tipo `predictivo`, Postgres respondió `new row for relation "tickets" violates check constraint "tickets_tipo_check"`.

**Causa raíz:** el constraint real admite solo `correctivo`/`preventivo`, pero QR, ticket rápido, editor principal y el editor legado de Kanban contenían opciones adicionales incompatibles.

**Fix local:** `TICKET_TIPOS_VALIDOS` centraliza los dos valores permitidos; todas las superficies lo reutilizan y `normalizeTicketPayload()` valida defensivamente antes de llamar a Supabase con un mensaje comprensible.

**Estado:** build exitoso y cero tipos incompatibles restantes en `src/`. Pendiente deploy y repetición del alta QR. La captura confirma que navegación, login, ficha, documentos y scroll mobile ya alcanzan correctamente el formulario.

### 2.13 Compras: `bitacora.perfil_permisos` vacía bloquea a `grupo`/`encargado` para cerrar el flujo de compras (2026-06-22)

**Qué pasa:** el trigger `bitacora_private.protect_requerimiento_after_send()` (sobre `bitacora.requerimientos`) exige, para avanzar un requerimiento más allá del estado "Enviado" (Enviado→En compra, En compra→Recibido, Recibido→Cumplido como no-solicitante, o para modificar `comprador_id`/`proveedor_seleccionado`/`cotizacion_estado`/etc.), que el usuario sea `admin`/`editor` **o** tenga una fila en `bitacora.perfil_permisos` con `accion` en `manage`/`supervise` para el módulo `compras`.

`bitacora.perfil_permisos` existe pero tiene **0 filas** (verificado en vivo), y no hay ninguna pantalla en `Usuarios.jsx` ni en ningún otro lugar de la app para crear esas filas.

Mientras tanto, el frontend (`src/lib/access.js`, función `canWrite()`) le da `compras/manage` a los roles `admin`, `editor`, `grupo` **y** `encargado` por igual, y `Requerimientos.jsx` les muestra los mismos botones de gestión a los cuatro. Las transiciones tempranas (Pendiente→Aprobado/Observado/Rechazado/Cancelado y el envío Aprobado→Enviado) sí funcionan para `grupo`/`encargado`, porque ahí el trigger valida con `is_purchase_approver()`, que sí incluye esos dos roles.

**Impacto:** hoy, si un usuario `grupo` o `encargado` intenta avanzar un requerimiento ya enviado (marcarlo "Recibido", confirmarlo "Cumplido", asignar comprador/proveedor), la base rechaza la operación con `Solo Compras puede avanzar esta etapa` — un error crudo de Postgres, sin mensaje amigable en la UI. En la práctica, **solo las 4 cuentas `admin` pueden hoy completar el circuito de compras de punta a punta**; el resto ve botones que no van a funcionar.

**Verificado:** lectura en vivo de `pg_trigger`/`pg_proc` (definición completa del trigger), conteo de filas de `perfil_permisos` (0), `git diff`/lectura de `Usuarios.jsx` (sin UI de gestión de esa tabla) y de `access.js`/`Requerimientos.jsx` (qué roles ven qué botones).

**Recomendación:** decisión pendiente del usuario, no solo código — ver BACKLOG.md, pregunta abierta. Opciones: (a) construir una pantalla para dar de alta filas en `perfil_permisos` (lo más alineado con el diseño que ya está en la base), (b) aflojar el trigger para que acepte también a `is_purchase_approver()`-equivalente (`grupo`/`encargado`) en las etapas posteriores a "Enviado", o (c) combinar ambas. Cualquier cambio de trigger/política se presenta como SQL para aprobación explícita antes de aplicarse — no se tocó nada en la base para este hallazgo.

---

### 2.14 Mobile cubre 8 de los 33 módulos de escritorio — CAPA y Personal/RRHH no tienen ninguna vista mobile (2026-06-22)

**Qué pasa:** se confirmó vía código (`src/mobile/MobileApp.jsx`, nav fija de 7 pestañas: Inicio, Tareas, Sedes, Escalam., Checklist, Tickets, Compras) contra el inventario completo de vistas de escritorio (`src/views/` + `src/views/mantenimiento/`, 33 archivos) que mobile **no tiene equivalente para**:

- **CAPA / Calidad** (`CAPA.jsx`, `CalidadHub.jsx`, `NoConformidades.jsx`) — cero acceso desde mobile a planes de acción correctiva ni no conformidades.
- **Personal/RRHH** (`EquipoView.jsx`, `OrganigramaView.jsx`) — cero acceso desde mobile a legajos, evaluaciones u organigrama.
- **Todo el back-office de Mantenimiento** salvo Tickets: `MntActivos`, `MntPlanes`, `MntInsumos`, `MntKanban`, `MntMatafuegos`, `MntProveedores`, `MntResponsables`, `MntVehiculos`, `MntFlotaGestion`, `MntDashboard`, `AuditoriaView` (11 vistas) — mobile solo tiene `MobileTickets`.
- **Indicadores, DashboardGlobal, Calendario, SedeFicha, SedeResponsables, Usuarios** — sin vista mobile.

**Confirmado en el routing (no es solo ausencia de archivo):** `App.jsx` decide escritorio vs. mobile únicamente por ancho de viewport (`window.innerWidth < 768`, línea 95-101), sin distinción de rol ni opción de "ver versión completa". Esto significa que **un `admin` que abre la app desde el celular también queda limitado a las 7 pestañas** — no hay forma de escapar a la vista de escritorio desde un dispositivo angosto.

**Impacto:** cualquier usuario que opere solo desde mobile (típicamente `encargado`/`grupo`/`sede` en planta) no puede hoy ver ni actuar sobre CAPA, no conformidades, ficha de personal, ni la mayoría del módulo de Mantenimiento — debe pedirle a alguien con acceso a escritorio que lo haga por él. Esto coincide con lo reportado por el usuario.

**Verificado:** lectura de `src/mobile/MobileApp.jsx` (nav real) y de `App.jsx` (lógica `isMobile`), contra el listado de archivos de `src/views/` y `src/views/mantenimiento/`.

**Recomendación:** no es un bug de una línea — es alcance de producto pendiente. Antes de construir nada, decidir con el usuario el orden de prioridad (ver BACKLOG.md, ítem nuevo). Construir cada vista mobile nueva reutilizando `queries.js` (mismo patrón que `MobileTickets.jsx`/`MobileRequerimientos.jsx`) para no duplicar lógica de negocio.

---

## 3. 🟡 MEDIO

### 3.1 El menú (`Sidebar.jsx`) no oculta módulos por rol — el control real depende de cada vista, no verificado vista por vista

Ya documentado en BUSINESS_RULES.md §1.3. Solo la sección "ADMIN" (Usuarios, Trazabilidad) está gateada por `isAdmin`; todo lo demás (Mantenimiento, Flota, Equipo, Calidad, etc.) se muestra a todos los roles. El redirect automático de `encargado`/`sede` a `sedeEncargado` es solo la pantalla de entrada, no una barrera — nada impide navegar manualmente a cualquier otra vista. Si esas vistas filtran sus datos según `allowedSedeIds` no fue auditado módulo por módulo en este paquete (ver BACKLOG.md).

### 3.2 RBAC 100% client-side, sin equivalente sistemático en RLS

Esto es la causa raíz de la categoría de hallazgos de §2.3/§2.4: `allowedSedeIds` se calcula en el navegador y depende de que cada query del frontend lo respete. Donde sí hay políticas RLS con condición real (`staff_*`/`sede_*` en `registros`, `checklist_items`/`checklists`), quedan anuladas por políticas amplias coexistentes (§2.3) o simplemente no existen para otras tablas (§2.4). No hay, hoy, una single source of truth de control de acceso a nivel de base que refleje el modelo de roles documentado en BUSINESS_RULES.md §1.

### 3.3 Edge Function `bitacora-ingest` sin ninguna verificación de autenticación

Ya documentado en API.md §1.3. A diferencia de `invite-user` y `admin-user-actions`, no valida JWT ni ningún secreto compartido en su código. No está referenciada desde `src/`, lo que sugiere un consumidor externo (posiblemente vinculado al sistema de Apps Script de los hilos de trabajo previos sobre el gap de novedades — no confirmado de forma directa). Cualquiera que conozca la URL del endpoint puede insertar filas en `bitacora.registros` sin credenciales.

### 3.4 Valores de rol "fantasma" en políticas RLS (no bloquean nada, pero son ruido/trampa de mantenimiento)

Distinto del hallazgo de §1.2 (que sí bloquea todo): estas políticas tienen una rama muerta dentro de una lista `OR` más amplia, así que el resto de la condición sigue funcionando:

- `escalamientos.staff_read_esc` incluye `'viewer'` en su lista de roles permitidos — valor que no existe en el `CHECK` de `perfiles.rol`. Las otras 5 ramas (`admin`, `editor`, `encargado`, `consultor`, `grupo`) sí son válidas y funcionan.
- `auditoria`'s política `Admins ven auditoria` incluye `'superadmin'` además de `'admin'` — solo `'admin'` puede coincidir alguna vez.

**Recomendación:** limpiar estos valores al corregir §1.2, para que el código de las políticas no sugiera roles que no existen (riesgo de confusión para el próximo desarrollador, no riesgo de seguridad en sí).

### 3.5 `invite-user`: fallback `rol: rol || 'Editor'` capitalizado (latente, no disparado por la UI actual)

Ya documentado en BUSINESS_RULES.md §1.5. El flujo actual (`Usuarios.jsx`) siempre envía un `rol` válido en minúscula, así que este fallback no se ejecuta hoy. Si alguna vez se dispara, falla con error de constraint (no guarda un perfil corrupto silenciosamente). Corregir el literal a `'editor'` por prolijidad.

---

### 3.6 Tareas mostraba códigos `CAT.H`/`CAT.X` en lugar del nombre de categoría — ✅ corregido localmente (2026-06-19)

**Reportado por el usuario** con captura real de la vista Kanban. La fuente de etiquetas ya existía en `TareaForm.jsx`, pero las superficies no la presentaban de forma consistente: tabla mostraba `Cat.H`, mobile solo `H`, y Kanban combinaba código + etiqueta.

**Fix local:** se agregó `getCategoriaLabel()` como helper compartido y Kanban, tabla y mobile muestran solo el nombre humano (`Cliente / Usuario / Incidentes`, por ejemplo). El helper acepta mayúsculas/minúsculas y conserva como fallback cualquier valor desconocido.

**Estado:** helper verificado con 3 casos y build local exitoso. Pendiente deploy del frontend.

---

### 3.7 La pestaña Adjuntos del ticket quedaba vacía por props incorrectas — ✅ corregido localmente (2026-06-19)

**Detectado al revisar la solicitud de adjuntar archivos y manuales:** `MntTickets.jsx` invocaba `AdjuntosPanel` con `entidad`/`entidadId`, pero el componente espera `entityType`/`entityId`. Al no recibir ID, retornaba `null` y la pestaña quedaba vacía sin error.

**Fix local:** el ticket usa ahora `entityType="ticket"`/`entityId={ticket.id}`. La ficha del activo incorpora además una pestaña “Documentos / Manuales” con `entityType="activo"`, reutilizando el mismo almacenamiento genérico para archivos y links externos.

**Estado:** contrato de todos los usos de `AdjuntosPanel` verificado y build local exitoso. Pendiente deploy y prueba de una subida real; no se probó contra producción porque no existe staging.

---

### 3.8 Tickets y Tablero de Gestión usaban editores distintos para la misma fila — ✅ corregido localmente (2026-06-19)

**Reportado por el usuario** al comparar el ticket #680 en ambas vistas. Los dos módulos ya operaban sobre la misma fila de `public.mnt_tickets`, pero Kanban mantenía un editor parcial duplicado, mientras Tickets ofrecía Datos, Historial, Costos/OC y Adjuntos.

**Riesgo:** dos formularios para la misma entidad podían evolucionar con campos y validaciones diferentes. Además, Kanban consultaba una selección parcial de columnas, peligrosa si se reutilizaba para guardar el objeto completo.

**Fix local:** `MntTickets.jsx` exporta el editor completo y `MntKanban.jsx` lo reutiliza directamente. Kanban carga tickets completos mediante `getTickets()`, junto con los catálogos de activos, responsables, proveedores y sedes. Arrastrar conserva el cambio rápido de estado; hacer clic abre el mismo editor completo que la pantalla Tickets.

**Estado:** build local exitoso. No requiere cambios en Supabase; pendiente deploy y verificación visual.

---

### 3.9 Mobile usaba dominios incompatibles con PostgreSQL — ✅ corregido localmente; constraint de origen pendiente (2026-06-21)

**Verificación estática y contra producción:** `MobileReporte.jsx` ofrecía turnos `Mañana/Tarde/Noche`, niveles `Alto/Muy alto` y enviaba `origen_form='app'`. Los constraints reales de `bitacora.registros` aceptan únicamente `Apertura/Cierre/Único`, `Bajo/Normal/Pico` y, para origen, `Comedores/Hospitales`. `MobileTareas.jsx` intentaba guardar estados minúsculos (`pendiente/en_curso/resuelto`) aunque `bitacora.tareas` exige `Pendiente/En proceso/Resuelto/Cancelado`.

**Fix local:** los dominios de reportes y tareas ahora viven en `src/lib/operationalDomains.js`; mobile consume esos valores, deriva el origen desde el grupo real de la sede y usa una clase única de scroll táctil. Se agregaron pruebas unitarias del contrato.

**Estado:** corregido en producción el 2026-06-21 mediante la migración `expand_registros_operational_origins_20260621`. El CHECK admite los seis grupos actuales y `RESTAURANTES` quedó normalizado como `Restaurantes`; los 341 registros existentes se conservaron.

---

### 3.10 Push configurado, pero VAPID_SUBJECT impedía el envío (actualizado 2026-09-25)

**Verificación contra producción, 2026-09-25:** existen suscripciones push activas y miles de notificaciones in-app. Los logs de `send-priority-notification` revelaron `Vapid subject is not a valid URL. nvitale@flykitchen.com.ar`: el secreto `VAPID_SUBJECT` contenía un correo sin prefijo `mailto:`. La función publicada ahora normaliza ese valor y conserva el aviso in-app cuando Web Push falla.

**Actualización 2026-09-25:** la migración `20260925_push_device_preferences_REVIEW.sql` está aplicada y el frontend de preferencias está publicado. Un evento posterior reveló otro error: `Vapid private key must be a URL safe Base 64 (without "=")`. La función v21 normaliza comillas, prefijo y padding de una clave válida y valida VAPID al arrancar. Un arranque controlado terminó sin `push-config` en los logs, por lo que formato y presencia de secretos ya son válidos. Aún falta confirmar un envío efectivo y la recepción en un teléfono; la función no recibió un evento real posterior a la corrección. Si la clave privada no corresponde a la pública, habrá que reemplazar la pareja VAPID y renovar las suscripciones.

La campanita in-app sigue funcionando independientemente del resultado de Web Push.

**Impacto:** con los secretos sin configurar, el botón "Activar notificaciones" sigue sin completar el flujo (la función responde error "Faltan secretos VAPID"). Es la única pieza que falta — no hay más código pendiente.

**Recomendación:** completar los pasos 2-5 de arriba (manuales, en los dashboards de Supabase y Vercel) y avisar para verificar juntos en un dispositivo real.

---

### 3.11 Gobernanza: 3 archivos "REVISIÓN — NO EJECUTAR" ya estaban aplicados en producción (2026-06-22)

**Qué pasa:** el repo tiene 3 archivos SQL con el banner "REVIEW ONLY — NO EJECUTAR SIN APROBACIÓN EXPLÍCITA DEL USUARIO" (`supabase/security/20260620_access_hardening_REVIEW.sql`, `supabase/security/20260620_compras_workflow_REVIEW.sql`, `supabase/migrations/20260621_expand_registros_operational_origins_REVIEW.sql`). Se verificó contra la base real (`mixyhfdlzjarvszinytk`) que **los tres ya están corriendo en producción**: tablas (`perfil_permisos`, `compras_rutas`), columnas nuevas en `requerimientos`, triggers (`protect_requerimiento_after_send`, `set_requerimiento_solicitante`), las 3 políticas RLS nuevas de `requerimientos`, y el constraint `registros_origen_form_check` coinciden exactamente con lo que definen los archivos.

El tercer archivo (`20260621_...`) es honesto al respecto — su propio comentario de cabecera dice "APLICADA 2026-06-21". Los otros dos siguen mostrando el banner de "no ejecutar" pese a estar igual de aplicados.

**Impacto:** no se puede confiar en el banner "REVIEW ONLY" de un archivo para saber si ya corrió contra la base — al menos dos de tres no reflejan su estado real. Si en el futuro se asume que un archivo REVIEW está pendiente y se reaplica sin verificar primero, hay riesgo de error (doble aplicación, conflicto con cambios ya hechos a mano).

**Recomendación:** confirmar con el usuario quién aplicó estos tres scripts y cuándo (¿Codex/Antigravity tuvieron acceso directo a Supabase, o fue el usuario?). De acá en adelante, antes de tratar cualquier archivo `*_REVIEW.sql` como pendiente, verificar primero contra la base en vivo (no asumir por el nombre/banner del archivo).

---

### 3.12 El formulario "Nuevo Reporte" quedaba transparente sobre la vista activa — ✅ corregido localmente (2026-06-28)

**Reportado por el usuario** con una captura real del formulario abierto sobre el Kanban. El contenedor de escritorio y la raíz mobile usaban `background: var(--bg)`, pero `--bg` no existe en `src/index.css`; el navegador descartaba esa declaración y dejaba ver el contenido del fondo a través del formulario.

**Fix local:** se reemplazó la variable inexistente por `var(--abyss)`, se definió un fondo opaco en la raíz de `MobileReporte`, y se reforzaron el overlay, el borde y la sombra del modal de escritorio.

**Estado:** corregido localmente. Pendiente deploy y verificación visual en producción.

---

### 3.13 La sincronización de Google Forms dejó novedades fuera de la app — ✅ corregido (2026-07-02)

**Qué pasó:** las planillas de Hospitales/Aeropuertos y Comedores continuaron recibiendo respuestas, pero el proceso externo que debía copiarlas a `bitacora.registros` dejó huecos. La app no consulta Google Sheets: solo muestra las filas que ya existen en Supabase.

**Verificación empírica:** se exportaron completas las dos planillas y se reenviaron sus 585 respuestas al Edge Function idempotente `bitacora-ingest`. La función omitió 494 filas que ya existían e insertó 91 filas faltantes, sin errores. Una segunda pasada devolvió 585 filas omitidas y 0 insertadas, confirmando que todas las respuestas quedaron representadas por las constraints únicas de `registros`. `bitacora.errores_ingesta` quedó con 0 errores.

**Estado actual:** los datos faltantes quedaron recuperados en producción. La respuesta más reciente de Hospitales es del 02/07/2026 02:13 y la de Comedores del 01/07/2026 22:39.

**Causa confirmada:** los dos activadores instalables `Al enviar el formulario` habían sido eliminados. El historial mostró que `onFormSubmitHospitales` se ejecutó correctamente por última vez el 30/06/2026 01:48 y después no volvió a invocarse, aunque la planilla siguió recibiendo respuestas. En Comedores tampoco existía el activador; solo quedaba el reporte mensual.

**Fix aplicado:** se recrearon en Apps Script los activadores `Desde la hoja de cálculo → Al enviar el formulario` para `onFormSubmitHospitales` y `onFormSubmitComedores`. Se verificó que ambos figuran activos en sus respectivos proyectos. No se generó una respuesta ficticia para probarlos porque no existe staging y el formulario/base son de producción.

**Recomendación:** mientras Google Forms siga habilitado, mantener un trigger instalable `onFormSubmit` por cada planilla, registrar respuestas HTTP distintas de `{ ok: true }` y ejecutar una reconciliación diaria idempotente como red de seguridad. Si el corte definitivo hacia la carga directa en la app ya fue aprobado, cerrar los formularios para evitar que los usuarios sigan enviando respuestas a un canal sin sincronización.

---

### 3.14 Las fechas sin hora del módulo Equipo se mostraban un día antes — ✅ corregido localmente (2026-07-02)

**Qué pasaba:** las columnas Postgres de tipo `date` llegan al frontend como `yyyy-mm-dd`. `EquipoView.jsx` y `MobilePersonal.jsx` las convertían con `new Date(valor).toLocaleDateString('es-AR')`; JavaScript interpreta ese formato como medianoche UTC y, en Argentina (UTC-3), lo mostraba como el día anterior. Por ejemplo, el formulario editaba `01/07/2026` pero la tarjeta mostraba `30/06/2026`.

**Fix local:** escritorio y mobile ahora usan `fmtFechaLarga()` de `src/lib/dateUtils.js`, que extrae las partes UTC sin desplazar el día. Se corrigieron fecha de ingreso, evaluaciones, historial y logros.

**Verificación:** prueba automatizada para `2026-07-01` y `2026-07-01T00:00:00.000Z`; suite completa 25/25 y `npm run build` exitoso.

---

## 4. ⚪ BAJO

### 4.1 10 funciones trigger con `EXECUTE` otorgado a `anon`/`authenticated`, pero inertes

Ya documentado en API.md §2.2. Postgres no permite invocar una función de retorno `trigger` fuera de un contexto de trigger real, así que el grant heredado (nunca revocado) no es explotable. Limpieza de higiene, no riesgo activo.

### 4.2 Código fuente de las 3 Edge Functions sin respaldo en ningún repositorio

Ya documentado en DEPLOYMENT.md §1. Recuperado para este paquete consultando el proyecto en vivo; no existe en ningún archivo del repo.

### 4.3 Sin control de versiones (`.git`) ni CI/CD

Ya documentado en PROJECT_STATUS.md.

### 4.4 Carpeta duplicada `bitacora-dashboard/bitacora-dashboard/`

Ya documentado en SETUP.md §2 y REPOSITORY_AUDIT.md.

### 4.5 Archivos residuales en la raíz del repo

~52 `vite.config.js.timestamp-*.mjs`, 3 carpetas de build (`dist/`, `dist2/`, `dist_v2/`), un `BITACORA.MD.docx` de 221 KB. Ya documentado en SETUP.md §6.

---

## 5. Tabla resumen

| # | Hallazgo | Severidad | Verificación | Esfuerzo de fix estimado |
|---|---|---|---|---|
| 1.1 | `perfiles` totalmente abierta — escalación a admin sin login | 🔴 Crítico | Empírica | Medio (rediseñar 3 políticas + trigger anti-auto-promoción) |
| 1.2 | RLS rompe creación de escalamientos para todos | 🔴 Crítico | Empírica | Bajo (corregir 1 policy: minúsculas) |
| 2.1 | `equipo` sin RLS — RRHH abierto a cualquier autenticado | 🟠 Alto | Estática | Medio (habilitar RLS + políticas por rol en 5 tablas) |
| 2.2 | `mantenimiento` 4 tablas sin RLS + grant a `anon` | 🟠 Alto | Estática (alcance no confirmable) | Medio |
| 2.3 | `registros` — políticas angostas anuladas por amplias | 🟠 Alto | Empírica | Bajo (borrar 3 políticas amplias) |
| 2.4 | 8 tablas de bitácora totalmente abiertas | 🟠 Alto | Estática | Medio (definir y aplicar condición por tabla) |
| 2.5 | `SedeFicha.jsx` apunta a esquema incorrecto | 🟠 Alto | Estática (código) | Muy bajo (2 líneas) |
| 2.6 | Fail-open en `grupo`/`encargado`/`sede` sin asignación | 🟠 Alto | Estática (código) | Muy bajo (cambiar `null` por `[]`) |
| 2.7 | Modal "Ver Reporte" vacío en Escalamientos | 🟠 Alto | Empírica (reproducido en vivo) | ✅ Corregido y deployado |
| 2.8 | `mnt_tickets` sin `creado_por`/`evidencia_url` — falla guardado de tickets | 🟠 Alto | Empírica (reproducido en vivo) | ✅ Corregido (vista recreada) |
| 2.9 | `sede_nombre` enviado a `mnt_tickets` — falla guardado al elegir sede | 🟠 Alto | Empírica (captura real) + estática | ✅ Corregido localmente; falta deploy |
| 2.10 | `adjuntos.entity_id` bigint rechazaba UUID de tickets/activos | 🟠 Alto | Empírica + verificación de columna | ✅ Corregido en Supabase; falta deploy/prueba final |
| 2.11 | QR de activo no imprimía imagen y el flujo mobile/ticket usaba UUID incorrectamente | 🟠 Alto | Empírica (captura) + estática | ✅ Corregido localmente; falta deploy/prueba física |
| 2.12 | QR ofrecía tipos de ticket rechazados por el CHECK | 🟠 Alto | Empírica (captura) + constraint documentado | ✅ Corregido localmente; falta deploy/prueba final |
| 2.13 | Compras: `perfil_permisos` vacía bloquea a `grupo`/`encargado` pasado "Enviado" | 🟠 Alto | Estática (trigger + conteo en vivo) | Medio — requiere decisión del usuario (UI de permisos vs. aflojar trigger) |
| 2.14 | Mobile cubre 8/33 vistas de escritorio — sin CAPA, sin Personal/RRHH, sin back-office de Mantenimiento | 🟠 Alto | Estática (nav real de `MobileApp.jsx` vs. inventario de `src/views/`) | Alto — feature work, no fix puntual; requiere priorización del usuario |
| 3.1 | Sidebar no oculta por rol | 🟡 Medio | Estática (código), no auditado vista por vista | Medio (requiere auditoría adicional) |
| 3.2 | RBAC sin equivalente sistemático en RLS | 🟡 Medio | Estática | Alto (rediseño transversal) |
| 3.3 | `bitacora-ingest` sin autenticación | 🟡 Medio | Estática (código) | Bajo (agregar secreto compartido o JWT) |
| 3.4 | Roles fantasma en políticas (`viewer`, `superadmin`) | 🟡 Medio | Estática | Muy bajo |
| 3.5 | `invite-user` fallback capitalizado | 🟡 Medio | Estática (código) | Muy bajo |
| 3.6 | Tareas muestra códigos de categoría en vez de etiquetas humanas | 🟡 Medio | Empírica (captura real) + estática | ✅ Corregido localmente; falta deploy |
| 3.7 | Adjuntos del ticket vacío por props incorrectas | 🟡 Medio | Estática (código) | ✅ Corregido localmente; falta deploy/prueba real |
| 3.8 | Tickets y Kanban tenían editores diferentes para la misma fila | 🟡 Medio | Empírica (capturas) + estática | ✅ Corregido localmente; falta deploy |
| 3.11 | 3 archivos "REVISIÓN — NO EJECUTAR" ya aplicados en producción sin registro de aprobación | 🟡 Medio | Estática (comparación schema real vs. archivo) | Bajo — requiere respuesta del usuario, no código |
| 3.12 | "Nuevo Reporte" transparente por variable CSS inexistente | 🟡 Medio | Empírica (captura real) + estática | ✅ Corregido localmente; falta deploy |
| 3.13 | Google Forms siguió recibiendo respuestas sin sincronizarlas con la app | 🟡 Medio | Empírica (reconciliación completa + historial/activadores de Apps Script) | ✅ 91 filas recuperadas y ambos activadores recreados |
| 3.14 | Fechas `date` de Equipo se mostraban un día antes por conversión UTC→local | 🟡 Medio | Empírica (capturas) + prueba automatizada | ✅ Corregido localmente en desktop/mobile; falta deploy |
| 4.1–4.5 | Higiene de repo/infraestructura | ⚪ Bajo | Estática | Bajo |

## Edenred — calidad de coordenadas de origen (2026-10-03)

- **Severidad:** media; una coordenada errónea puede sugerir una estación de otra localidad.
- **Verificación:** cruce del Excel del 30/09/2026 con el endpoint público `https://edenred.com.ar/wp-json/edenred/v1/estaciones/map`. El Excel no contiene latitud/longitud y tiene localidad/provincia invertidas. El mapa público repite puntos en distintas localidades (por ejemplo, YPF MANZI de Córdoba y BLANCA CONTIGAS de Marcos Juárez comparten `-32.686645,-62.105383`) y presenta coincidencias ambiguas.
- **Mitigación implementada:** importación conservadora por localidad, provincia y dirección; exclusión de puntos compartidos entre localidades y candidatos separados más de 250 m. De 1.792 estaciones, 1.138 tienen coordenadas utilizables; 654 siguen disponibles por búsqueda y navegación por dirección, sin distancia inventada.
- **Recomendación:** solicitar a Edenred un catálogo georreferenciado validado para completar la cobertura. No afirmar que estas comprobaciones validan físicamente cada estación. Ver `docs/EDENRED.md`.

## 6. Lo que este documento no cubre

No se auditó línea por línea cada vista de escritorio/mobile para confirmar que respeta `allowedSedeIds` en sus queries (§3.1) — es el ítem de mayor incertidumbre restante y queda como acción de seguimiento en BACKLOG.md. Tampoco se verificó si existen otros consumidores de la `anon key` además del frontend (por ejemplo, si algún script externo ya depende del comportamiento abierto de alguna de las tablas de §2.3/§2.4 — corregir esas políticas sin coordinar podría romper algo que hoy "funciona" apoyado en el agujero).

---

## Actualizaciones 2026-07-08

- **§2.1 (equipo sin control por rol) — ✅ RESUELTO.** Migración `equipo_mnt_rbac` aplicada (SQL en `supabase/security/20260708_equipo_mnt_rbac_REVIEW.sql`, aprobada por el usuario). Las 5 tablas de `equipo` ahora usan el patrón rol+sede de reclutamiento: admin/editor todo, consultor lectura, grupo/encargado acotados a sus sedes, sede/operario/flota/mnt_editor sin acceso. Verificación empírica (transacciones con ROLLBACK): rol `sede` lee 0/47 personas; `encargado` (sede 10) lee exactamente sus 10; admin lee todo.
- **§2.2 (mantenimiento) — ✅ FASE 1 RESUELTA.** DELETE restringido a admin/editor/mnt_editor (verificado: encargado borra 0 tickets) y grants a `anon` revocados en las 18 tablas. SELECT/INSERT/UPDATE siguen abiertos a cualquier autenticado — scoping por sede pendiente (fase 2, requiere auditar vista por vista).
- **§2.13 (Compras bloqueado) — ✅ RESUELTO.** Seed de `compras.manage` aplicado a los 5 encargados + grupo Gestión de Comedores, y nueva UI de permisos de módulo en `Usuarios.jsx` (columna Compras + modal admin-only). Queries `getPermisosCompras`/`setPermisoCompras` en `queries.js`.
- **AUDITORIA_2026-07 §1.2 (tablas cerdova en public) — decisión del usuario: dejar como está.** La app cerdova está poco usada / en desarrollo, usa auth propia sobre la anon key, y cerrarla la rompería. Riesgo aceptado explícitamente el 2026-07-08; revisar si la app cerdova pasa a uso activo (la opción recomendada sigue siendo migrarla a su propio proyecto Supabase).
- Nota operativa: se detectó que el mount de OneDrive puede servir **copias truncadas** de archivos recién editados (mismo patrón que rompió `NoConformidades.jsx` en julio). Antes de commitear un archivo recién modificado, verificar `wc -l` contra lo esperado.

## Actualizaciones 2026-07-08 (tarde) — auditoría de procesos

- **Tickets de Planta de Producción Córdoba (sede 24) eliminados** por decisión del usuario: eran 675 de 696 (97% del historial). Backup completo en tablas `mantenimiento.zz_backup_tickets_pcba_20260708` (+historial y costos). Restaurar con `INSERT INTO mantenimiento.tickets SELECT * FROM mantenimiento.zz_backup_tickets_pcba_20260708;`.
- **Modo pausa de sedes** (migración `sedes_modo_pausa`): columna `bitacora.sedes.en_pausa` + trigger `trg_despausar_sede` que reanuda al insertar un registro. Una sede pausada no cuenta en cumplimiento, indicadores ni "sin reporte hoy". Botón PAUSAR/REANUDAR en la ficha de sede (solo canManage). Pausadas de inicio: Hospital Unquillo (17), Planta Córdoba (24), CAO CLUB (26), Saint Michel (27).
- **Reporte de eficiencia de Mantenimiento (PDF)**: `src/lib/mntEficienciaPdf.js` + botón "Eficiencia PDF" en Tickets (general o por sede según el selector). Para la revisión semanal de pendientes.
- **Digest diario 07:10** configurado como tarea programada de Claude (Cowork): sedes sin carga ayer, escalamientos sin dueño, tickets fuera de SLA. Requiere la app Claude abierta.
- **§2.4 (tablas bitácora abiertas) — ✅ RESUELTO (fase 2, 2026-07-08).** Migración `bitacora_rls_fase2`: capa, no_conformidades, tareas, contactos, sede_contactos, sedes y adjuntos cerradas a anon y con modelo rol+sede para autenticados (SQL en `supabase/security/20260708_bitacora_rls_fase2_REVIEW.sql`). Verificación empírica: anon lee 0 filas en todas; encargado ve solo tareas de su sede (5/33). DELETE restringido a admin/editor (adjuntos: también quien lo subió).

## Actualizaciones 2026-07-14 — revisión de cierre

- **Cron de preventivos devuelve HTTP 400 — corregido localmente, pendiente de despliegue controlado.** La función `cron-preventivos` enviaba `tipo='Preventivo'` y `prioridad='Media'`, pero los dominios reales de `mantenimiento.tickets` usan minúsculas. La rama de escalamiento también consultaba columnas inexistentes (`entidad_id`, `entidad_tipo`) en `bitacora.escalamientos`. Se corrigieron ambos recorridos en `supabase/functions/cron-preventivos/index.ts`. No se despliega automáticamente porque existen 52 planes vencidos sin ticket abierto y la siguiente ejecución podría generar hasta 52 tickets reales; requiere revisión operativa previa.
- **Dependencias del frontend — ✅ resuelto localmente.** `jsPDF` se actualizó a 4.2.1 y Vite a 8.1.4 con su complemento React 6.0.3. `npm audit` informa 0 vulnerabilidades y el build de producción finaliza correctamente.
- **Anulación de documentos de personal — preparada, pendiente de aprobación SQL.** El borrado directo se reemplaza por una solicitud con motivo y autorización de un administrador distinto. Es una baja lógica: conserva documento, adjuntos y trazabilidad. La migración exacta está en `supabase/migrations/20260714194500_historial_personal_anulacion_doble_control.sql` y no se aplicó porque incluye RLS y grants.
- **§3.1 parcial — tickets sin dueño:** regla de dueño único implementada. `sugerirResponsable()` usa `reglas_escalacion` (categoría+prioridad → responsable) con fallback al nivel 1 activo; los tickets nuevos sin responsable se auto-asignan (con aviso) o exigen elección.
- **22 warnings de exhaustive-deps → 0.** Los loads pasaron a useCallback con deps reales (allowedSedeIds incluido donde faltaba: datos de sede desactualizados al cambiar permisos sin recargar). Dos casos intencionales quedaron documentados con eslint-disable justificado.

## 2026-10-13 — Encabezado de ficha personal superpuesto (corregido)
- **Severidad:** baja, presentación visual.
- **Verificación:** captura del usuario y revisión de EquipoView: acciones sin salto de línea comprimían el bloque del nombre y los indicadores quedaban como columnas competidoras. El encabezado móvil usa otra estructura.
- **Corrección:** indicadores debajo de la identidad, acciones en una fila propia adaptable y encabezado sin contracción vertical. No cambia datos ni consultas.


## 2026-10-14 — Emisión de credenciales y permisos de sectores (corregido)
- **Severidad:** media. La emisión anterior anulaba la credencial antes de insertar la nueva; un fallo podía dejar a la persona sin emisión activa. La actualización directa permitía reactivar estados invalidados.
- **Verificación:** revisión de la implementación previa y pruebas aisladas PGlite de rollback, versión obsoleta, roles y transiciones. Sin inserciones de prueba en producción.
- **Corrección:** RPC transaccional con bloqueo por persona y comprobación de versión; trigger que conserva la autorización e impide reactivar credenciales invalidadas. Migración aprobada y aplicada el 2026-10-14. Ver docs/CREDENCIALES_MULTISEDE.md.
- **Recomendación:** verificar siempre el QR; las tarjetas impresas conservan una instantánea. No repetir la migración ya aplicada.

## 2026-10-14 — Dependencias con avisos de seguridad
- **Severidad:** pendiente de evaluación por alcance. npm ci sobre el lockfile de main informa 19 vulnerabilidades (6 moderadas, 11 altas, 2 críticas); contradice la observación de cero avisos del 2026-07-14.
- **Verificación:** npm ci en rama limpia basada en main 62b0f04, sin cambios de versiones de dependencias.
- **Recomendación:** revisar npm audit y actualizar en un cambio dedicado con pruebas de compatibilidad; no ejecutar audit fix --force durante la publicación de credenciales.

## 2026-10-14 — Aviso erróneo al descargar credenciales A4 (corregido)
- **Severidad:** baja. Tras descargar, la pantalla llamaba a `toast.success`, que no existe, y mostraba un error.
- **Verificación:** revisión de `CredencialesMasivasA4.jsx` y API de `feedback.js`.
- **Corrección:** usar `toast.ok`, conservando el manejo de errores de generación.

## 2026-10-14 — Foto rota en credencial (2.9.16)
- **Severidad:** media; imagen de identificación ausente en vista previa.
- **Verificación:** captura del usuario y consulta de sólo lectura: el objeto PNG original sigue en Storage. La vista usaba una URL firmada en caché sin gestionar errores del elemento img; no se confirmó la causa HTTP de la captura.
- **Corrección:** descargar los bytes mediante la sesión del usuario y usar una data URL, también para PDF; aviso persistente y reintento ante fallos. No cambia RLS ni publica el bucket.
- **Recomendación:** si la descarga autenticada falla, revisar permisos/conectividad desde la sesión afectada; no volver a cargar la foto antes de comprobar el error.

## 2026-10-15 — Sectores de otra sede en credenciales
- **Severidad:** media. La interfaz ofrecía el catálogo de Córdoba a personas de otras sedes.
- **Verificación:** consulta de sólo lectura confirmó ficha Mendoza con snapshot de sectores Córdoba.
- **Corrección frontend 2.9.18:** catálogo limitado a las sedes asignadas 21/24, sin sectores impresos en otras sedes y bloqueo de descarga de snapshots incompatibles. La reemisión retira los sectores incompatibles e invalida el QR anterior de forma atómica.
- **Limitación:** las emisiones existentes conservan su snapshot y QR hasta reemitirlas; la restricción de sedes está en el cliente. No se cambian políticas ni permisos SQL en este ajuste.


## Confirmaciones detrás del formulario de Flota (corrección preparada 2026-10-19)

- Severidad: ALTO, bloqueo de guardado/cierre con cambios pendientes.
- Verificación: lectura de TicketModal en MntVehiculos.jsx: capa 1000; guardar Resuelto y descartar invocan FeedbackHost, cuya confirmación tenía capa 210. Coincide con la captura del usuario.
- Corrección: renderizar el feedback global mediante portal en document.body, con confirmaciones y avisos por encima de los formularios existentes (incluido Correos con capa 10000). No se modifican datos ni se omiten las confirmaciones.
- Recomendación: mantener formularios debajo de las capas globales de feedback y probar los flujos de confirmar/cancelar al introducir modales.


## CAPA: detalle se cierra al guardar subtareas (corrección preparada 2026-10-20)

- Severidad: MEDIA, interrupción de la carga operativa.
- Verificación: saveSubtareas invoca onReload y load activaba loading; el render reemplazaba CapaAuditoria/CapaKanban por un indicador, perdiendo su estado detail.
- Corrección: las actualizaciones desde el detalle recargan en segundo plano sin desmontar la vista. Una subtarea fallida conserva el texto para reintentar.
- Recomendación: mantener montados los detalles durante actualizaciones internas; reservar la carga bloqueante para cambios de contexto.


### Flota: avance de tickets y biblioteca documental (2026-10-21)

- **Severidad:** Alta operativa para el avance de tickets.
- **Verificación:** el CHECK real de mantenimiento.tickets en mixyhfdlzjarvszinytk acepta en_progreso; el adaptador de Flota enviaba en progreso. El arrastre convertía IDs UUID mediante parseInt, impidiendo actualizar la tarjeta correcta.
- **Corrección:** normalización bidireccional de en_progreso, IDs conservados como texto, actualización visual solo después del guardado confirmado y errores visibles. Se conserva la equivalencia histórica aprobado/Bloqueado del tablero actual. Proveedor y documentos comparten proveedor_id y entity_type=ticket con mantenimiento/mobile.
- **Validación:** pruebas del estado, guardado de proveedor/UUID, manejo de error y adjuntos; sin escrituras de prueba en producción.
- **Limitación de privacidad:** consulta de storage.buckets confirma bitacora-adjuntos.public=true; pg_policies confirma que adjuntos permite SELECT/INSERT a authenticated sin ámbito de sede salvo id_proyecto. La biblioteca de sedes usa esta infraestructura existente y advierte que no se cargue documentación confidencial. La visibilidad por sede en UI no sustituye aislamiento de servidor.
- **Recomendación:** para documentación confidencial, revisar almacenamiento privado, URLs firmadas y RLS por entidad/sede. Requiere mostrar SQL y autorización explícita antes de aplicar. No se modificaron políticas ni buckets.

### Novedades de vehículos omitidas en reportes (corregido 2026-10-21)
- Severidad: alta funcional. El resumen del turno anterior decía que no había novedades cuando solo existían novedades vehiculares.
- Verificación: consulta de solo lectura del registro 4323 y vehiculo_novedades en el proyecto autorizado; categorías A–H vacías, novedad vinculada existente.
- Corrección: consulta por registro_id y componente compartido en detalle desktop/mobile, turno anterior y ficha de sede; estados de carga, error y reintento, descartando respuestas de reportes anteriores.
- Recomendación: mantener las novedades vinculadas visibles independientemente de las categorías generales. Pruebas de regresión sin escrituras en producción.

### Checklists: plantillas de limpieza incompatibles con el CHECK de tipo (2026-10-22)

- **Severidad:** alta funcional para guardar las plantillas adicionales.
- **Verificación:** inspección de solo lectura de constraints en el proyecto autorizado: `bitacora.checklists.tipo` acepta apertura/cierre. `src/data/checklistSedeTemplates.js` define además limpieza_diaria, limpieza_semanal y limpieza_quincenal para Libertad. No había envíos en la tabla al inspeccionarla.
- **Efecto:** esos tipos adicionales no pueden persistirse bajo el constraint actual. No existe cronograma de envíos esperados para inferir omisiones.
- **Recomendación:** alinear contrato de plantillas y esquema mediante una migración específica y pruebas de guardado. El endpoint MCP solo consulta apertura/cierre; la agrupación semanal no se presenta como cumplimiento de una plantilla semanal. No se modifica la base en esta tarea.

### QR de credencial: pantalla pública sin desplazamiento (2026-10-26)

- **Severidad:** media operativa; los sectores inferiores quedaban fuera de la pantalla.
- **Verificación:** `body` usa `overflow:hidden`; la vista pública sólo definía `min-height:100vh`. Reproducción aislada con 19 sectores y navegador de 720 px de alto.
- **Corrección:** contenedor de altura `100dvh` y scroll vertical propio, alineado arriba. Verificado desplazamiento hasta el último sector y texto final; prueba de regresión incluida.
- **Recomendación:** mantener scroll propio en las rutas públicas que evitan el layout principal.

### Ficha interna al cambiar de QR (2026-10-26)

- **Severidad:** media de presentación: podía conservar datos de la consulta anterior tras un error.
- **Verificación:** el efecto reiniciaba loading/error pero no data al cambiar el token.
- **Corrección:** se limpia la ficha antes de consultar el nuevo QR. Los sectores se obtienen de la validación vigente sólo después de autorizar la ficha interna; un error de acceso no reutiliza permisos históricos.

### Generadores de encomiendas ausentes de Recursos (2026-10-28)

- **Severidad:** media operativa; faltaban las herramientas de envío y autorización de retiro.
- **Verificación:** comparación de origin/main con el respaldo local id-programacion-pruebas: faltaban ambos componentes, generadores PDF y entradas del catálogo.
- **Corrección:** recuperados en la biblioteca compartida por Equipo de escritorio y móvil, sólo para administradores, conservando RecursosCompartidos. Se limita el texto y ajusta la etiqueta al A5; la autorización tiene desplazamiento en pantallas pequeñas.
- **Recomendación:** mantener pruebas de apertura, acceso y generación. Los modelos conservan remitente, autorizados y firma originales; requieren revisión operativa cuando cambien esos datos. DNI queda editable y opcional: la consulta actual de responsables no lo devuelve. No se modificó la base de datos.

### Flota: ficha e informe incompletos (2026-10-29)

- **Severidad:** alta funcional; se omitían nueve intervenciones del caso AC065RF y se confundía serie con patente.
- **Verificación:** SQL de sólo lectura en el proyecto autorizado y comparación con filtros del frontend. Categoría histórica distinta de Vehiculos; columnas año/combustible ausentes; informe basado en ficha anterior sin recarga.
- **Corrección:** consulta por activo sin filtro de categoría/estado, ficha actualizada, guardado parcial, campos persistentes, historial y PDF compartidos en escritorio/móvil. Migración aditiva sin modificar registros ni permisos.
- **Recomendación:** reconciliar SENASA, ARIEL y respaldo del preventivo con documentación real. Conservar pruebas de fechas, paginación y guardado parcial. Detalle y limitaciones en FLOTA_CORRECCION_AC065RF.md.

### Contactos rápidos desactualizados respecto de Usuarios/Equipo (2026-11-05)

- **Severidad:** Media; datos de contacto antiguos y enlaces de llamada/WhatsApp desalineados.
- **Verificación:** revisión estática: Inicio desktop/mobile consultaba únicamente directorio_contactos y cargaba una sola vez.
- **Cambio local:** resolución de personas por perfil_id, correo o nombre completo único; nombre y teléfono priorizan Usuarios, faltantes desde Equipo; el correo de contacto proviene de Equipo o del directorio, nunca se sustituye por el correo de acceso de Usuarios. No se escribe en perfiles ni en Auth. Conserva contactos generales. Inicio recarga al recuperar foco y cada minuto visible. El editor conserva los valores originales del directorio para no persistir datos derivados.
- **Recomendación:** vincular explícitamente las personas con perfil_id para mantener la identidad aunque cambien nombre y correo. Pendiente publicación y verificación con sesiones de los distintos roles; las consultas respetan los permisos existentes.
### Edición de contactos desde Inicio (2026-11-05)

- **Severidad:** Media si falla una de las escrituras de una ficha vinculada.
- **Verificación:** el cliente guarda secuencialmente Usuarios (nombre/teléfono), Equipo (nombre/apellido/teléfono/correo de contacto) y directorio; no existe una transacción entre esas solicitudes. Prueba automatizada de fallo en la segunda escritura confirma el aviso de guardado parcial.
- **Cambio local:** edición desde tarjetas desktop/mobile para admin; actualiza las fuentes vinculadas y recarga Inicio al guardar. Nunca envía `email` a perfiles ni llama a Auth. Confirma cada UPDATE con una fila retornada; ante error parcial informa que se debe reintentar. No se aplicaron cambios de base ni políticas.
- **Recomendación:** evaluar una RPC transaccional si se requiere atomicidad; cualquier cambio de permisos requiere revisión y aprobación previa. El acceso real sigue dependiendo de RLS existente, no del botón del frontend.

### Portería: acompañantes y aislamiento de cuentas (2026-11-06)

- **Severidad:** Alta para exclusividad del nuevo rol; media para bloqueo de entrega.
- **Verificación:** sólo lectura en `mixyhfdlzjarvszinytk`: `acompanantes_pase` devuelve `id` y consulta `perfiles.id` sin alias, causando ambigüedad PL/pgSQL. El CHECK de perfiles no contiene `seguridad`. Varias políticas existentes permiten operaciones a authenticated sin filtrar rol.
- **Cambio preparado:** `supabase/security/seguridad_porteria_REVIEW.sql`: alias explícito, rol nuevo, RPC limitada por sede, trazabilidad de DNI y primer escaneo, políticas restrictivas sólo para Seguridad y hook REST de lista permitida. Prueba en Postgres aislado confirma restricciones e idempotencia. No aplicado en producción: requiere aprobación de GRANT/RLS según AGENTS.md §0.3.
- **Recomendación:** aplicar el SQL revisado de forma coordinada con el frontend y create-user-direct, y probar una sesión real de guardia tras autorización. Ver `docs/SEGURIDAD_PORTERIA.md`.

### Contraseña temporal mostrada al crear usuarios (2026-11-06)

- **Severidad:** Media; impide que el administrador entregue las credenciales correctas.
- **Verificación:** `create-user-direct` v16 genera contraseña aleatoria y devuelve `data.temp_password`, pero Usuarios mostraba y copiaba el literal 123456.
- **Cambio preparado:** usa exclusivamente la contraseña temporal devuelta, sin registrarla en logs ni persistirla; las cuentas existentes conservan su clave. La función de alta ampliada exige administrador activo.
- **Recomendación:** publicar la pantalla junto con el flujo de Seguridad y entregar las claves por el canal que decida el administrador.
## Alta de usuario desde Equipo: Seguridad y contraseña temporal (corregido el 2026-11-11)

- Severidad: MEDIA. HabilitarUsuarioModal omitía el rol seguridad y no enviaba sede_ids; además mostraba 123456 aunque create-user-direct devuelve una contraseña aleatoria.
- Verificación: comparación del formulario con Usuarios y el contrato de create-user-direct; pruebas de UI con solicitud simulada.
- Corrección: opción Seguridad / Portería, sedes activas seleccionables y obligatorias, contraseña recibida del servidor y aviso de que vincular una cuenta existente conserva sus permisos.
- Recomendación: verificar ambos puntos de alta cuando se incorporen roles o cambie la respuesta del servidor. No se crearon cuentas reales durante la prueba.
## Usuarios: recuperación anunciaba un email inexistente (corregido el 2026-11-11)

- Severidad: BAJA. La confirmación de reset_password decía que enviaría un email; el endpoint sólo genera un enlace.
- Verificación: lectura del código desplegado de admin-user-actions y del formulario Usuarios.
- Corrección: la confirmación y el botón indican que generan un enlace de recuperación, sin envío de correo.
- Recomendación: mantener los textos alineados con la acción real del endpoint.

## Pases temporales: impresión antes de la entrega (corregido el 2026-11-11)

- Severidad: MEDIA. El reemplazo de PasesAcompanados por Portería omitió la descarga PDF de los pases disponibles; sólo quedó accesible para entregas abiertas.
- Verificación: inspección de SeguridadPorteria y prueba de UI que descarga ATA-01 sin invocar entregar.
- Corrección: botón Descargar PDF para imprimir por pase disponible; sección desplegada inicialmente al entrar desde Equipo. Conserva el generador existente, QR persistente y descarga de pases en circulación.
- Recomendación: mantener la impresión independiente del registro de entrega y cubrir ambas acciones con la prueba de regresión.


### Verificador Edge en Windows — corregido 2026-11-12

- **Severidad:** baja, afecta la ejecución local de `npm run check`.
- **Verificación:** con finales CRLF el verificador de Seguridad no retiraba el import remoto antes de evaluar el contrato simulado y fallaba con `Cannot use import statement outside a module`.
- **Corrección:** aceptar LF y CRLF al retirar la primera línea; mantener la prueba aislada sin conexión a producción.


### Carga inicial de Equipo — optimizada 2026-11-12

- **Severidad:** media, demora de navegación y ráfaga de solicitudes de fotos.
- **Verificación:** el módulo importaba paneles secundarios de forma inmediata y cada avatar solicitaba URLs firmadas aun fuera de pantalla; la lista esperaba también todo el historial de evaluaciones.
- **Corrección:** paneles diferidos con indicador local, consulta de evaluaciones al abrir Análisis y fotos al aproximarse al área visible. El componente de avatar compartido también optimiza la lista móvil. Los datos y permisos permanecen sin cambios.

### QR aeroportuario interceptado por ficha pública — corregido 2026-11-16

- **Severidad:** media. El QR externo mostraba la ficha pública antes de alcanzar el checklist autenticado. El escáner interno enviaba activos a Mantenimiento y rechazaba operarios.
- **Verificación:** recorrido de App desde la URL real `?scan=activo&id=...`; seis pruebas de integración cubren las cuatro unidades, login/cambio obligatorio de clave y conservación de la ficha pública de otros activos.
- **Corrección:** las cuatro unidades ingresan por AuthProvider y su checklist; el escáner interno usa esa misma URL antes de aplicar el permiso de activos generales. Se conservan los QR impresos y la validación de sede de las RPC.
- **Recomendación:** probar siempre la ruta desde App, no solamente el componente de formulario.


## Checklist aeroportuario: formulario anterior y límite por turno (resuelto 2026-11-18)
- Severidad: media, bloqueo operativo de cargas repetidas.
- Verificación: en la app abierta el formulario anterior no incluía el modal por punto y deshabilitaba Guardar al existir vehículo/fecha/turno. La base confirmaba la misma restricción UNIQUE y la validación RPC.
- Resolución: se elimina el turno para nuevas cargas, se conserva el historial y se registra la hora de servidor; permanece la idempotencia por ID de envío. Actualizar las sesiones abiertas para cargar el formulario nuevo. Modal por punto en portal y explicación NA sin ticket.
- Validación: prueba RPC con rol operario, 100 controles conformes con igual km + NC + NA + reintento idempotente, transacción ROLLBACK; cantidad y hash de los dos controles reales sin cambios. Pruebas integradas de formulario completo sin sustituir el manejador de observaciones.


### Entrega de credenciales: consulta de prevalidación rechazada (corregido 2026-11-23)
- Severidad: alta funcional; impedía todas las altas y restablecimientos del lote.
- Verificación: `has_function_privilege` confirma que `get_persona_for_user_enable` solo permite ejecución a service_role, mientras el componente la invocaba como authenticated. El error se mostraba incorrectamente como persona inactiva.
- Corrección: consultar los campos mínimos de `equipo.personas` con la sesión administrativa y sus políticas existentes. Las funciones administrativas conservan su validación del servidor. No se cambian GRANT ni RLS. Separar errores de consulta de bajas reales y no anunciar éxito ni habilitar entrega cuando no hay credenciales preparadas.


### Autor de checklist y cambio de sesión (2026-11-24; corregido en código)
- Severidad: alta, integridad de autoría.
- Verificación: prueba con dos cuentas y respuesta de perfil anterior demorada. `loadPerfil` publicaba resultados sin validar si la hidratación seguía vigente; el guardado de flota general tomaba nombre e ID del perfil en memoria. El control runId existía solamente en error/finalización.
- Corrección: invalidar consultas al cambiar sesión, descartar respuestas tardías o de otra identidad, limpiar el perfil anterior y verificar el usuario y su perfil actual antes de guardar un checklist general. El flujo aeroportuario ya determina el autor mediante RPC en el servidor. No se modificaron permisos de base.
- Limitación: esto demuestra una condición de carrera posible; los registros históricos consultados no permiten identificar por sí solos a la persona física que los completó. No reasignar autorías sin evidencia.

### Escáner QR sin solicitud de cámara (corregido 2026-11-25)
- Severidad: media, bloqueo operativo del escaneo en navegadores sin BarcodeDetector.
- Verificación: AssetQrScannerModal retornaba antes de invocar getUserMedia al no existir BarcodeDetector. Pruebas reproducen solicitud sin ese API, lectura, permiso denegado, reintento y cierre mientras el permiso está pendiente.
- Corrección: usar BrowserQRCodeReader de la dependencia existente, solicitar cámara y mostrar instrucciones específicas ante bloqueo, cámara ausente u ocupada. Botón para reintentar y limpieza del stream al cerrar.
- Recomendación: verificar también permisos del sitio y del sistema operativo. La aplicación no puede forzar una nueva autorización si el navegador la bloqueó previamente.


### Integraciones: lector privilegiado del piloto y activación pendiente (2026-12-01)
- Severidad: alta antes de habilitar nuevos departamentos. El piloto MCP leía tablas con credencial privilegiada y filtros de aplicación; no aplicaba RLS del actor.
- Corrección local: ambos transportes usan una RPC cerrada con ejecutor NOLOGIN/NOBYPASSRLS, propietario distinto de tablas y claims restauradas. No hay fallback a lecturas privilegiadas. Se verificaron denegaciones RLS con PostgreSQL aislado y datos sintéticos.
- Activación pendiente: la migración de integraciones no fue aplicada; requiere revisión y aprobación de AGENTS.md §0.3. Los grants antiguos deben reconectarse. El conector Vercel no pudo acceder al equipo histórico; no se verificó el despliegue en servicio ni los pilotos reales Claude/ChatGPT.
- Alcance: catálogo inicial de diez consultas/cuatro escrituras ordinarias; no cubre adjuntos, borrados, aprobaciones ni exportaciones sensibles. Ver INTEGRACIONES_RELEVAMIENTO.md.



## Flota: concurrencia y rehabilitación (2026-12-03)

**Severidad: alta.** La confirmación de hallazgos consultaba tickets y luego insertaba desde el navegador: dos controles concurrentes podían duplicar una falla. El editor también permitía cambiar de reparación a operativo sin motivo ni evidencia. Verificado por revisión de ChecklistFindings y saveFleetVehicle; pruebas aisladas en Postgres WASM.

Corrección: RPC transaccional con bloqueo por vehículo, identificador idempotente y reutilización de ticket abierto; escalamiento a crítica y restricción. La rehabilitación requiere permiso por rol/sede, ausencia de tickets críticos abiertos, ticket resuelto, motivo y evidencia HTTPS. Trigger de activos y visitas históricas inmutables conservan autor/fecha/cambios de estado, sede, responsable y km. Migración `20261203105421_flota_operacion_auditada.sql`, autorizada explícitamente por el usuario el 2026-12-03. No cambia RLS ni corrige retroactivamente inconsistencias históricas; la ficha las señala.

## Integraciones MCP: exclusión al migrar al gateway (2026-12-03)

- Severidad: alta, disponibilidad de acceso funcional.
- Evidencia: `20261201013414_integrations_controlled_gateway.sql` exige una fila activa de `perfil_permisos` en `context()`, pero no migra las autorizaciones anteriores a asignaciones. Las autorizaciones OAuth anteriores tampoco tenían `allowed_operations`, que ahora se exige. El propietario conservaba `rol=admin`, pero no tenía asignación; no se encontró una vía de recuperación.
- No se identificó una revocación manual en la autorización OAuth del propietario. La autorización original venció el 2026-11-22. Son dos condiciones separadas: expiración de consentimiento y falta de permiso funcional.
- Corrección operativa verificada: asignación Integral/Coordinación por otro administrador el 2026-12-03 y consulta MCP real exitosa tras nuevo consentimiento.
- Prevención: migraciones aditivas que no alteran asignaciones; inventario previo y posterior de asignaciones y consentimientos; recuperación con UUID fijo, MFA reciente y segundo administrador. No deducir permisos de un nombre, correo, cargo o consentimiento antiguo.
