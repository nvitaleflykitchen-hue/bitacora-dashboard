# CoordinaciÃ³n Codex / Antigravity

Registro activo. HANDOFF.md de raÃ­z y docs/HANDOFF_SUMMARY.md son historial complementario; no copiarlos Ã­ntegros a prompts ni replicar datos personales.

## 2026-12-04 â€” Codex prepara Antigravity
- Objetivo: segundo agente de desarrollo, mismo remoto, aislamiento de archivos y credenciales.
- Base: origin/main 922c3a3; rama de entrega: antigravity/onboarding.
- Alcance reservado: AGENTS.md, GEMINI.md, .agents/rules, .gitignore y docs/ai; anotaciÃ³n de riesgo en KNOWN_ISSUES.md y decisiÃ³n en DECISIONS.md. Sin cambios funcionales, SQL o producciÃ³n.
- Ã�rbol Codex conservado en main y limpio. Ã�rbol Antigravity separado; ubicaciÃ³n exacta en ANTIGRAVITY_SETUP.md.
- Decisiones: docs/ai como Ã­ndice vigente complementario; MCP locales sin secretos; Supabase solo lectura y proyecto fijo; Vercel/Fly opcionales hasta configurar permisos; no heredar autenticaciones de Codex.
- Pendiente del usuario: autorizar conexiones OAuth en Antigravity; elegir identidad restringida de GitHub y Vercel; decidir protecciÃ³n/privacidad; autorizaciÃ³n de escrituras operativas por otro administrador.
- PrÃ³ximo agente: comenzar con lectura, verificar permisos y proponer una tarea acotada fuera de PRs abiertos. No hacer merge de onboarding sin aprobaciÃ³n de publicaciÃ³n (main activa Vercel).
- Pruebas y commit final: ver cierre aÃ±adido al final de este registro.

## Plantilla por tarea
Fecha/agente; objetivo; rama y base; PR; archivos reservados; cambios; decisiones; pruebas ejecutadas/resultados; DB/deploy autorizados (o no); riesgos; pendientes; siguiente responsable. Actualizar al inicio y cierre. La reserva de una rama no sincroniza automÃ¡ticamente otros worktrees: revisar PR y coordinar solapamientos.

## Cierre de verificaciÃ³n â€” 2026-12-04
- npm ci completado; 560 paquetes, sin copiar entornos ni credenciales.
- Archivos de contexto, frontmatter always_on y 2 JSON MCP validados; git diff --check sin errores; configuraciÃ³n local MCP y secretos potenciales ignorados. Escaneo de patrones en archivos nuevos sin coincidencias.
- npm run check: lint 0 errores/9 advertencias; Vitest 586 aprobadas, 1 omitida, 1 timeout. RepeticiÃ³n aislada reprodujo timeout de 5 s; diagnÃ³stico con lÃ­mite de 15 s aprobÃ³ 4/4. No se modificÃ³ el test ni su configuraciÃ³n; ver CURRENT_STATUS.
- Se ejecutaron por separado los pasos restantes: test:accesos, test:mcp, test:pases, test:seguridad, verify-comedor-qr, verify-flota y build: aprobados. Logs locales fuera del repositorio, en el directorio padre del worktree.
- No afirmar que el check estÃ¡ndar completo fue verde. Validar CI antes de integrar; sin autorizaciÃ³n de merge/despliegue productivo.
- Rama original de Codex permanece en 922c3a3 y limpia; GitHub main sin cambios de esta tarea.

## 2026-12-05 â€” Antigravity implementa `Operativo condicionado` e ingreso registrado a proveedor en Flota
- Objetivo: separar unidades en servicio con tickets/hallazgos abiertos (`operativo_condicionado` / "Operativo condicionado") de unidades ingresadas fÃ­sicamente a taller (`en_reparacion` / "En reparaciÃ³n"), exigiendo proveedor registrado tanto desde la ficha del vehÃ­culo como al pasar un ticket con proveedor a "En Progreso".
- Rama y base: `antigravity/flota-operativo-condicionado`, sobre `origin/main` (`16e4a4d`, post PR `#224`) + commit de onboarding (`206138a`).
- Archivos modificados/creados:
  - `supabase/migrations/20261205153000_flota_operativo_condicionado_proveedor.sql`: amplÃ­a `activos_estado_check` con `'operativo_condicionado'`; normaliza con traza inmutable `ESTADO_VEHICULO::` los 5 vehÃ­culos en `'en_reparacion'` sin proveedor (`AH172MY`, `AH172MS`, `AH213XP`, `JDN192`, `JDN191`) y los vehÃ­culos `'operativo'` con tickets abiertos; cambia `flota_hallazgo_registrar` para pasar `'operativo' -> 'operativo_condicionado'` (nunca a `'en_reparacion'`); agrega trigger `trg_flota_ticket_condicionar` en `mantenimiento.tickets`; exige `proveedor_id` real (`mantenimiento.proveedores`) y registra `proveedor_nombre` + `fecha_ingreso` en `flota_estado_cambiar` / `flota_auditar_activo`.
  - `src/lib/estados.js`, `src/lib/flotaModel.js`, `src/lib/fleetChecklistControl.js`, `src/lib/fleetVehicleDetail.js`, `src/lib/flotaReportPdf.js`: etiquetas, colores, cÃ¡lculo defensivo `effectiveVehicleState` y visualizaciÃ³n de proveedor/fecha de ingreso.
  - `src/components/FleetChecklistDashboard.jsx`, `src/components/FleetVehicleDetail.jsx`, `src/components/FleetStateDialog.jsx`, `src/views/mantenimiento/MntVehiculos.jsx`, `src/views/mantenimiento/MntFlotaGestion.jsx`, `src/mobile/MobileFlota.jsx`: acciÃ³n explÃ­cita Â«Registrar ingreso a proveedorÂ» en ficha, selector obligatorio de proveedor/fecha/ticket al pasar a Â«En reparaciÃ³nÂ», casilla en `TicketModal` y confirmaciÃ³n en Kanban al pasar un ticket con proveedor a Â«En ProgresoÂ».
  - `scripts/verify-flota.mjs`, `src/lib/fleetChecklistControl.test.js`, `src/lib/fleetVehicleDetail.test.js`, `src/components/FleetVehicleDetail.test.jsx`, `src/views/mantenimiento/MntVehiculos.test.jsx`, `docs/FLOTA_CONTROL.md`, `docs/DECISIONS.md`.
- Pruebas ejecutadas y resultados:
  - `node scripts/verify-flota.mjs` (Postgres local aislado PGlite): aprobado (normalizaciÃ³n, idempotencia, `operativo_condicionado`, rechazo de `en_reparacion` sin proveedor, alta con proveedor/ticket, rehabilitaciÃ³n con evidencia HTTPS, trigger por ticket manual y permisos).
  - Vitest (10 suites de Flota, 36 tests): `36/36` aprobados.
  - `npm run lint`: aprobado (`0` errores, `8` advertencias preexistentes).
  - `npm run build`: aprobado (`4014` mÃ³dulos en `17.67 s`).
- DB/deploy:
  - **SQL aplicado y verificado en `mixyhfdlzjarvszinytk` (2026-12-05):** 8 unidades sin tickets quedaron en `operativo`, 13 unidades con tickets abiertos sin taller quedaron en `operativo_condicionado` (`0` falsos `en_reparacion`) y RLS activo confirmado (`relrowsecurity = true` en `activos`, `tickets` y `visitas_activo`).
  - Se actualizÃ³ la configuraciÃ³n local de MCP quitando `read_only=true` por pedido expreso de NicolÃ¡s, manteniendo fijo `project_ref=mixyhfdlzjarvszinytk&features=database,docs` y conservando la regla obligatoria de mostrar SQL y pedir confirmaciÃ³n antes de cualquier escritura.
  - Pendiente Ãºnicamente confirmaciÃ³n expresa de NicolÃ¡s para publicar el frontend nuevo en `main` (Vercel). (Publicado en `0f878db` y verificado `READY` en Vercel `dpl_EveAedj3CY8f4EVggES4EyXoMRxk`).

## 2026-12-05 â€” Antigravity unifica barra de filtros y ordenamiento en `Flota > VehÃ­culos`
- Objetivo: llevar el mismo esquema de filtros, tarjetas KPI interactivas y ordenamiento por columnas/alertas de `Flota > Checklist` a `Flota > VehÃ­culos` (`MntFlotaGestion.jsx`).
- Rama y base: `antigravity/flota-vehiculos-filtros`, desde `origin/main` (`0f878db`).
- Archivos modificados:
  - `src/views/mantenimiento/MntFlotaGestion.jsx`: barra de filtros unificada (Sede â€”incluyendo Â«Sin sede asignadaÂ»â€”, VehÃ­culo dependiente de sede, Buscador sin tildes por nombre/patente/marca/modelo/responsable, Estado operativo con opciÃ³n Â«Solo activas (sin bajas)Â», DocumentaciÃ³n y vencimientos, y botÃ³n Â«Limpiar filtrosÂ»), tarjetas KPI clicables para filtrar en 1 clic, encabezados ordenables con `ArrowUpDown` y botÃ³n Â«Priorizar alertasÂ».
  - `src/views/mantenimiento/MntFlotaGestion.test.jsx`: pruebas unitarias/integraciÃ³n de ediciÃ³n de ficha, KPIs clicables, filtro de unidades sin sede, bÃºsqueda sin tildes, documentaciÃ³n vencida y limpieza de filtros.
  - `docs/ai/HANDOFF.md`.
- Pruebas ejecutadas y resultados:
  - `npx eslint` sobre los archivos modificados: `0` errores, `0` advertencias.
  - `npx vitest run src/views/mantenimiento/MntFlotaGestion.test.jsx`: `2/2` aprobados.
  - `npm run build`: aprobado (`4014` mÃ³dulos).
- DB/deploy: no requiere SQL (100% frontend); pendiente de confirmaciÃ³n de NicolÃ¡s para publicar en `main`. (Publicado en `95a63e8` y verificado `READY` en Vercel `dpl_7DdRoxf6AzbpGGMqzQVc3D2A3fJo`).

## 2026-12-05 â€” Antigravity incorpora ocultamiento de dashboard con encabezado y filtros fijos en Flota
- Objetivo: permitir ocultar Ãºnicamente el bloque de tarjetas KPI del dashboard en `Flota > VehÃ­culos` (`MntFlotaGestion.jsx`) y `Flota > Checklist` (`FleetChecklistDashboard.jsx` / `FleetChecklistDashboard.css`), dejando el encabezado y la barra completa de filtros siempre fijos arriba y concentrando el scroll exclusivamente en el listado (con cabeceras de columna fijas).
- Rama y base: `antigravity/flota-dashboard-replegable`, desde `origin/main` (`95a63e8`).
- Archivos modificados: `src/views/mantenimiento/MntFlotaGestion.jsx`, `src/views/mantenimiento/MntFlotaGestion.test.jsx`, `src/components/FleetChecklistDashboard.jsx`, `src/components/FleetChecklistDashboard.css`, `src/components/FleetChecklistDashboard.test.jsx` y `docs/ai/HANDOFF.md`.
- Pruebas ejecutadas: ESLint (`0` errores, `0` warnings), Vitest (`MntFlotaGestion.test.jsx` y `FleetChecklistDashboard.test.jsx`: `6/6` aprobados) y `npm run build`.
- DB/deploy: 100% frontend (sin cambios SQL); publicado en `aec20a7` y verificado `READY` en Vercel (`dpl_6zbzr2syyk3neV8oFa1XTEPx25jq`).

## 2026-12-06 â€” Antigravity agrega Â«Replegar todoÂ» y modo Â«Pantalla completaÂ» comparativo en Flota
- Objetivo: dar tanto **Replegar todo** (que colapsa encabezado, subtÃ­tulos, pestaÃ±as secundarias y tarjetas KPI en una Ãºnica barra compacta de filtros de 1 renglÃ³n dentro de la pestaÃ±a, persistido en `localStorage`) como **Pantalla completa** (`100vw Ã— 100vh`, `z-index: 45` por debajo de modales/drawers, salida con botÃ³n o tecla `Escape`) en `Flota > VehÃ­culos` (`MntFlotaGestion.jsx`) y `Flota > Checklist` (`FleetChecklistDashboard.jsx` / `FleetChecklistDashboard.css`), junto con filas ultracompactas de 1 lÃ­nea para visualizar entre 14 y 25 vehÃ­culos simultÃ¡neamente.
- Rama y base: `antigravity/flota-dashboard-replegable`, sobre `origin/main` (`aec20a7`).
- Archivos modificados: `src/views/mantenimiento/MntFlotaGestion.jsx`, `src/views/mantenimiento/MntFlotaGestion.test.jsx`, `src/components/FleetChecklistDashboard.jsx`, `src/components/FleetChecklistDashboard.css`, `src/components/FleetChecklistDashboard.test.jsx` y `docs/ai/HANDOFF.md`.
- Pruebas ejecutadas: ESLint (`0` errores, `0` warnings), Vitest (`MntFlotaGestion.test.jsx` y `FleetChecklistDashboard.test.jsx`: `6/6` aprobados, incluyendo entrada/salida de Pantalla completa con botÃ³n y `Escape`) y `npm run build`.
- DB/deploy: 100% frontend (sin cambios SQL); pendiente de confirmaciÃ³n expresa de NicolÃ¡s para publicar en `main`.

## 2026-12-04 â€” Antigravity estabiliza `AirportVehicleChecklist` y concurrencia Vitest en Windows
- Objetivo: eliminar el timeout intermitente de 5 s en `AirportVehicleChecklist.integration.test.jsx` y la saturaciÃ³n de workers de Vitest/PGlite en equipos Windows multihilo sin debilitar aserciones ni tocar lÃ³gica de negocio.
- Rama y base: `antigravity/fix-airport-checklist-test-timeout`, creada desde `antigravity/onboarding` (`8d5958d`, dependiente de PR `#223` sobre `origin/main` `922c3a3`); sin PR abierto aÃºn.
- RevisiÃ³n de concurrencia: verificado contra los 5 PRs abiertos de Codex (`#173`, `#162`, `#146`, `#142`, `#105`); ninguno modifica `AirportVehicleChecklist*`, `pasesA4.test.js` ni `vitest.config.js`.
- Archivos modificados en la rama:
  - `src/components/AirportVehicleChecklist.integration.test.jsx` y `src/components/AirportVehicleChecklist.test.jsx`: optimizaciÃ³n del helper `fill()` verificando etiqueta (`#aero-${id}`) y enlace ARIA (`[role="group"][aria-labelledby="aero-${id}"]`) de los 16 Ã­tems sin repetir 64 recorridos globales de `getComputedStyle` en `jsdom` (los tests especÃ­ficos siguen usando `getByRole('group', { name })` y `getByRole('button', { name })`). El primer test bajÃ³ de ~4,8 s (al borde del timeout de 5 s) a ~1,4â€“1,9 s.
  - `vitest.config.js`: `maxWorkers: Math.min(4, availableParallelism())` para evitar que en equipos de 12+ hilos arranquen 11 instancias WASM de PGlite en simultÃ¡neo (baja los suites PGlite de >42 s con timeout de 30 s a ~7,5â€“11,4 s, alineado con la concurrencia de CI).
  - `src/lib/pasesA4.test.js`: timeout explÃ­cito de `15000` ms en la generaciÃ³n de 12 cÃ³digos QR PNG 600x600 + 2 pÃ¡ginas PDF (`jsPDF` + `pdf-lib`), siguiendo el mismo criterio de `src/lib/autorizacionRetiroPdf.test.js`.
  - `docs/ai/mcp_config.example.json` y `docs/ai/HANDOFF.md`: plantillas `disabledTools` sin secretos y registro de validaciÃ³n/cierre.
- Pruebas ejecutadas y resultados (Node 24 en Windows):
  - `npm run lint`: aprobado (0 errores, 9 advertencias preexistentes en archivos no tocados).
  - `vitest run` (dentro de `npm run check`): aprobado `163/163` archivos ejecutados (`1` omitido: `flotaLive.test.js`), `587/587` tests aprobados (`1` omitido), `0` fallos, `0` timeouts.
  - `npm run test:accesos`: aprobado en sandbox.
  - `npm run test:mcp`: aprobado `29/29` (ejecutado fuera del sandbox Ãºnicamente porque levanta servidor HTTP efÃ­mero en `127.0.0.1`, bloqueado por polÃ­tica sin red del sandbox).
  - `npm run test:pases`, `npm run test:seguridad`, `node scripts/verify-comedor-qr.mjs`, `node scripts/verify-flota.mjs` y `npm run build` (`4012` mÃ³dulos en `26.88 s`): aprobados en sandbox.
- DB/deploy: sin cambios en Supabase, esquema, permisos, variables ni despliegues; nada pusheado ni publicado aÃºn.
- Riesgos y limitaciones: cambios exclusivamente en archivos de test, configuraciÃ³n de Vitest y documentaciÃ³n `docs/ai`; esta rama parte de `antigravity/onboarding` (`8d5958d`), por lo que si se abre PR debe declarar dependencia de `#223` (o integrarse junto/despuÃ©s de `#223`).
- Pendientes / siguiente responsable: decisiÃ³n de NicolÃ¡s sobre hacer commit/push de la rama y abrir PR (sin mergear a `main` sin autorizaciÃ³n expresa de publicaciÃ³n), o continuar con el Paso 2 de higiene de seguridad del repositorio.
- Nota 2026-12-06: commit trasladado (cherry-pick `2f063d5`) a `antigravity/fix-test-timeouts` sobre `origin/main` `1718b94`, sin la parte de plantilla MCP; el chequeo completo del 2026-12-06 reprodujo 4 timeouts de 5 s en `AirportVehicleChecklist*` y `pasesA4` con la suite bajo carga.

## 2026-12-07 — Antigravity corrige 	rust proxy y límites de OAuth en /api/mcp-oauth`r
- Objetivo: eliminar los errores de express-rate-limit (ERR_ERL_UNEXPECTED_X_FORWARDED_FOR y ERR_ERL_FORWARDED_HEADER, 8 ocurrencias desde 2026-10-23 en logs de Vercel) y evitar que todos los clientes compartan el mismo contador de límite bajo la IP del proxy.
- Rama y base: `antigravity/fix-mcp-oauth-trust-proxy` sobre `origin/main` (`46c173d`).
- Cambios: `server/mcp/oauth-app.js` (`app.set('trust proxy', 1)` por un solo salto de proxy de Vercel y `rateLimit.validate.forwardedHeader=false` en registro, autorización, token y revocación); `tests/mcp-oauth.test.mjs` (prueba nueva que reproduce ambos errores sin el arreglo y pasa con él).
- Pruebas: `npm run test:mcp` 30/30 (fuera del sandbox por el servidor local); ESLint sobre archivos tocados 0 errores; sin el arreglo la prueba nueva falla con los 2 errores reales de producción.
- DB/deploy: sin SQL ni cambios de variables; pendiente de autorización expresa de Nicolás para publicar en `main`.

## 2026-12-07 — Antigravity limpia advertencias triviales de ESLint
- Objetivo: eliminar las advertencias triviales de ESLint sin alterar la lógica de recarga ni tocar hooks de otros componentes concurrentes.
- Rama y base: `antigravity/fix-eslint-trivial` sobre `origin/main` (`85af359`).
- Cambios:
  - `src/views/EquipoView.jsx`: reubicación de `// eslint-disable-next-line react-hooks/exhaustive-deps` justo sobre el array de dependencias en línea 3305 (eliminando tanto la directiva sin usar como el warning duplicado sobre `load`, conservando exactamente el comportamiento documentado).
  - `src/components/CronogramaMensual.jsx`: eliminación del escape innecesario `\/` en `</script>` dentro de la plantilla HTML de impresión.
- Pruebas: `npm run lint` (`0` errores, bajó de `8` a `5` advertencias — las 5 restantes son `react-hooks/exhaustive-deps` en otros archivos) y `npm run build` (`4014` módulos en `14.46 s`).
- DB/deploy: 100% frontend/lint (sin SQL ni variables); pendiente de confirmación expresa de Nicolás para publicar en `main`.

## 2026-12-07 — Antigravity muestra el error real en `CambiarContrasena.jsx`
- Objetivo: evitar que `CambiarContrasena.jsx` oculte el mensaje real devuelto por la Edge Function `cambiar-clave-obligatoria` detrás del fallback genérico `"No se pudo completar el cambio. Reintentá o consultá a administración."`.
- Rama y base: `antigravity/fix-cambiar-contrasena-error` sobre `origin/main` (`253008c`).
- Cambios:
  - `src/components/CambiarContrasena.jsx`: extrae `error` / `message` desde `changeError.context.json()` cuando `supabase.functions.invoke` devuelve un error HTTP.
  - `src/components/CambiarContrasena.test.jsx`: prueba unitaria que verifica que el mensaje del servidor se renderiza en pantalla ante un HTTP 400.
- Pruebas: ESLint (`0` errores), Vitest (`CambiarContrasena.test.jsx` y `passwordChangeServer.test.js`: `6/6` aprobados) y `npm run build` (`4014` módulos).
- DB/deploy: 100% frontend (sin cambios SQL ni de Edge Functions); pendiente de autorización expresa de Nicolás para publicar en `main`.

## 2026-12-07 — Codex: finalización del cambio obligatorio

- Base: origin/main 6e05439; rama codex/fix-password-completion, worktree independiente.
- Alcance: handler de cambiar-clave-obligatoria, passwordChangeServer.test.js, nueva prueba PGlite de permisos, migración de grants por columna y documentación de diagnóstico.
- Revisión de concurrencia: PRs abiertos 223, 173, 162, 146, 142, 105; sin cambios funcionales solapados observados. Se conserva CambiarContrasena.jsx de main.
- Diagnóstico confirmado en producción mediante lectura: falta UPDATE para service_role; error 42501 correlacionado con 409. Sin escrituras de DB ni despliegues autorizados todavía.
- Propuesta: grant de dos columnas; CAS conservado, activo requerido al completar, errores de DB y conflictos diferenciados con logs sin secretos. Reparación individual fuera de Git para evitar datos personales.
- PR borrador: https://github.com/nvitaleflykitchen-hue/bitacora-dashboard/pull/225.
- Verificación: 12/12 pruebas focalizadas (handler, PGlite y UI); npm run check completo aprobado: lint sin errores (5 advertencias preexistentes), Vitest 605 aprobadas/1 omitida, verificaciones auxiliares de accesos/MCP/pases/seguridad/comedor/flota y build aprobados. Sintaxis del handler y git diff --check correctos. No se verificaron escrituras reales ni se afirmó atomicidad entre Auth y Postgres.
- Pendiente: aprobación de SQL y publicación; integrar PR antes de desplegar conforme AGENTS.md. No usar db push para aplicar migraciones ajenas. Verificación de producción pendiente hasta autorizar SQL.

## 2026-12-07 — Horarios y observaciones de vuelos
- Rama codex/vuelos-horario-observaciones, base 8846603; alcance: VuelosPlantilla.jsx, consultas de calendario, tests y migración de observaciones.
- Horarios reutiliza hora_arribo/hora_salida existentes. Calendario mensual y plantilla semanal mantienen notas independientes y guardado explícito por fila; los errores conservan el borrador. Sólo se envían los campos modificados.
- Verificación: 7 pruebas focalizadas aprobadas, ESLint sin errores y build aprobado. Tabla con desplazamiento horizontal en pantallas angostas; no hay ruta mobile independiente para esta vista.
- SQL y publicación pendientes de aprobación. Migración agrega observaciones text nullable a ambas tablas; no cambia RLS ni grants. Aplicar antes de publicar frontend.

## 2026-12-07 — Planes privados de desarrollo
- Base 4ad9aea; rama codex/planes-privados. Alcance reservado: tablas nuevas aisladas, PlanesPrivados y cliente privatePlans, acceso desde Proyectos y Más mobile, pruebas RLS/UI.
- El módulo general CAPA permite lectura por rol/sede: no usarlo para contenido confidencial. Nueva lista explícita de participantes, supervisión y documentos internos con restricciones adicionales.
- Sin datos personales, documentos reales ni correos en Git o fixtures. Carga inicial privada preparada fuera del repositorio; identidad de miembros validada contra perfiles activos.
- SQL/GRANT/RLS y publicación requieren mostrar el archivo y aprobación expresa. No se aplicaron cambios productivos para esta tarea.

### Cierre de implementación
- SQL mostrado y aplicación/carga/publicación autorizadas expresamente. Migración aplicada únicamente al proyecto permitido; carga confidencial fuera de Git.
- RLS productivo verificado con los cinco miembros y una cuenta administradora ajena mediante transacciones con rollback: documentos por audiencia y acceso exclusivo correctos. anon y service_role sin SELECT en las cinco tablas.
- npm run check aprobado: 619 tests Vitest, 1 omitido; verificaciones auxiliares y build aprobados. Lint: cero errores, cinco advertencias preexistentes. Pruebas PGlite cubren inserción, validación, autoría, revocación e historial inmutable; UI cubre documentos, cambio de cuenta y errores.
- Publicación autorizada por PR; no hay datos personales ni documentos reales en el repositorio.

## 2026-12-08 — Antigravity rediseña `Planes privados` con tablero de avance y cuenta regresiva
- Objetivo: transformar `Planes privados` (`src/views/PlanesPrivados.jsx` y `PlanesPrivados.css`, compartido entre escritorio y mobile) en un tablero interactivo con cuenta regresiva de 180 días, avance declarado vs validado, selector de etapas, carga rápida de avances para Oscar (`0/25/50/75/100%`), filtros por estado/búsqueda, matriz de transferencia Mariana → Oscar y feed de últimos movimientos, manteniendo intactos RLS y audiencia restringida de documentos.
- Rama y base: `antigravity/planes-privados-dashboard` sobre `origin/main` (`1e127e1`).
- Archivos modificados: `src/lib/privatePlans.js`, `src/lib/privatePlans.test.js`, `src/views/PlanesPrivados.jsx`, `src/views/PlanesPrivados.css`, `src/views/PlanesPrivados.test.jsx` y `docs/ai/HANDOFF.md`.
- Pruebas: ESLint (`0` errores, `0` warnings), Vitest (`PlanesPrivados.test.jsx`, `privatePlans.test.js` y `privatePlansDatabase.test.js`: `10/10` aprobados) y `npm run build` (`4017` módulos en `8.65 s`).
- DB/deploy: 100% frontend (sin cambios SQL ni de RLS); pendiente de confirmación expresa de Nicolás para publicar en `main`.

## 2026-12-08 — Antigravity suma píldoras diarias, cruce con Capacitaciones, subida de fotos/docs y modal en `Planes privados`
- Objetivo: hacer `Planes privados` (`PlanesPrivados.jsx`, `PlanesPrivados.css`, `privatePlans.js`, `mendozaPills.js`) orientado a autogestión y estímulo para Oscar:
  - 180 píldoras diarias de conducción (`src/lib/mendozaPills.js`) con tarjeta destacada del día y navegación `<` / `Hoy` / `>`.
  - Tarjeta de logros y autogestión (`Primer paso`, `Con respaldo`, `Ritmo sostenido`, `Etapa cerrada`).
  - Cruce automático con `bitacora.capacitaciones` (T+D) para contar capacitaciones realizadas y vincular cualquier curso en 1 clic al entregable de formación.
  - Subida directa de fotos y documentos a Supabase Storage (`planes-privados/<plan>/<entregable>/...`, sin mezclar en `bitacora.adjuntos`) con vista previa en historial.
  - Documentos Word originales movidos a un modal limpio para no desplazar las 6 etapas ni los 43 entregables.
- Pruebas: ESLint (`0` errores), Vitest (`11/11` aprobados) y `npm run build` (`4018` módulos en `9.00 s`).
- DB/deploy: 100% frontend (sin cambios SQL ni de RLS); pendiente de confirmación expresa de Nicolás para publicar en `main`.

## 2026-12-08 — Antigravity rediseña el `Calendario operativo unificado`
- Objetivo: reemplazar las celdas con puntitos de 6 px de `src/views/Calendario.jsx` por un calendario operativo usable con tarjetas legibles en la grilla, vistas **Mes / Semana / Agenda**, buscador, filtros interactivos por área con contadores en vivo, botón **Hoy**, panel lateral preseleccionado en el día actual y navegación directa al módulo desde cada evento (`PendientesHub.jsx` pasa `onNavigate`).
- Rama y base: `antigravity/calendario-operativo` sobre `origin/main` (`341cfaa`).
- Archivos modificados/creados: `src/views/Calendario.jsx`, `src/views/Calendario.test.jsx`, `src/views/PendientesHub.jsx`, `docs/ai/HANDOFF.md`.
- Pruebas: ESLint (`0` errores, `0` warnings), Vitest (`Calendario.test.jsx`: `1/1` aprobado) y `npm run build` (`4018` módulos en `16.29 s`).
- DB/deploy: 100% frontend (sin cambios SQL); pendiente de confirmación expresa de Nicolás para publicar en `main`.

## 2026-12-08 — Antigravity reemplaza sincronización Ollama por Google Drive en Bandeja › Correos
- Objetivo: eliminar las referencias a Ollama en `Bandeja › Correos` y habilitar la sincronización directa desde las dos carpetas privadas de Google Drive de Nicolás (`Recibidos`: `1uXX38rMUw_BaAxwDBMJJr2HIKQcr8RaA` y `Enviados`: `1Yvlrgu0wmS1cgPQpklcFAIsncBF8E6V0`).
- Rama y base: `antigravity/correos-drive-sync`, desde `origin/main` (`09453eb`).
- Archivos creados/modificados:
  - `server/correo/drive-sync.js`: handler `createDriveSyncHandler` con autenticación Bearer timing-safe (`CORREO_DRIVE_SYNC_TOKEN`), normalización de payloads, clasificación automática sin Ollama (`classifyDriveEmail`), deduplicación por `(buzon_id, sha256)` e inserción en `bitacora.correos` (`ai_estado: 'lista'`, `ai_modelo: 'drive-sync'`).
  - `api/correo-drive-sync.js` y `vercel.json`: endpoint serverless (`/api/correo-drive-sync`, `maxDuration: 30`).
  - `docs/CORREO_DRIVE_APPS_SCRIPT.js`: Google Apps Script listo para pegar con ambos IDs de carpeta de Drive (`recibidos` / `enviados`) y soporte `.eml`, `text/*`, `.pdf` y Google Docs.
  - `src/lib/correos.js`: selecciona `carpeta` y `original_path`, filtra por carpeta (`recibidos` / `enviados`) y abre enlaces `https://` de Drive en pestaña nueva desde `downloadCorreoFile`.
  - `src/views/Correos.jsx`: reemplaza textos/filtros de Ollama por Google Drive / `Clasificados`, agrega filtro `Carpeta`, etiqueta `Recibido` / `Enviado` en tarjetas y botón `Abrir archivo en Google Drive`.
  - `tests/correo-drive-sync.test.mjs`: pruebas unitarias de `classifyDriveEmail` y `createDriveSyncHandler`.
- Pruebas ejecutadas y resultados:
  - `npx eslint src/views/Correos.jsx src/lib/correos.js server/correo/drive-sync.js api/correo-drive-sync.js tests/correo-drive-sync.test.mjs`: aprobado (`0` errores).
  - `node --test tests/correo-drive-sync.test.mjs`: `2/2` aprobados.
  - `npx vitest run --maxWorkers=2 src/views/Correos.test.jsx src/lib/correoDestinos.test.js src/lib/correosActivos.test.js`: `3` archivos, `32/32` aprobados.
  - `npm run build`: aprobado (`4018` módulos en `16.48 s`).
- DB/deploy: no requiere SQL; pendiente que Nicolás cargue `CORREO_DRIVE_SYNC_TOKEN` en Vercel, pegue `docs/CORREO_DRIVE_APPS_SCRIPT.js` en `script.google.com` y autorice publicar en `main`.

## 2026-12-08 — Antigravity restringe Copiloto Fly a Nicolás y lo conecta con Fly-Ops (OpenCode)
- Objetivo: restringir **Copiloto Fly · Sala de control de hoy** (`MiGestionPanel.jsx`) exclusivamente a `nicolasvitale8@gmail.com` y habilitar la publicación de cortes operativos desde el agente `Fly-Ops` de OpenCode.
- Rama y base: `antigravity/copiloto-fly-ops`, desde `origin/main` (`aa69915`).
- Archivos creados/modificados:
  - `src/components/MiGestionPanel.jsx` y `src/components/ExecutiveReport.jsx`: restringe `visible` a `nicolasvitale8@gmail.com`, consulta el último corte en `bitacora.copiloto_briefings` y agrega la pestaña **Informe Fly-Ops (OpenCode)** con resumen, prioridades, indicadores rápidos comparativos y próximos cortes sugeridos.
  - `server/copiloto/briefing.js`, `api/copiloto-briefing.js` y `vercel.json`: endpoint `POST /api/copiloto-briefing` protegido con `COPILOTO_SYNC_TOKEN` (o `CORREO_DRIVE_SYNC_TOKEN`).
  - `supabase/migrations/20261208120000_copiloto_briefings.sql`: tabla `bitacora.copiloto_briefings` con RLS exclusivo para `nicolasvitale8@gmail.com` (pendiente de aprobación/ejecución por el usuario).
  - `docs/FLY_OPS_OPENCODE_PROMPT.md`: prompt listo para pegar en `Fly-Ops` (OpenCode).
  - `src/components/MiGestionPanel.test.jsx` y `tests/copiloto-briefing.test.mjs`: pruebas unitarias.
- Pruebas ejecutadas y resultados:
  - `npx eslint` sobre los archivos tocados/nuevos: `0` errores (`1` warning preexistente).
  - `node --test tests/copiloto-briefing.test.mjs`: `1/1` aprobado.
  - `npx vitest run --maxWorkers=2 src/components/MiGestionPanel.test.jsx src/components/ExecutiveReport.test.jsx src/lib/executiveBriefing.test.js`: `3` archivos, `5/5` tests aprobados.
  - `npm run build`: aprobado (`4018` módulos en `6.24 s`).
- DB/deploy: pendiente aprobación/ejecución de `supabase/migrations/20261208120000_copiloto_briefings.sql` en `mixyhfdlzjarvszinytk` y autorización de Nicolás para publicar en `main`.

## 2026-12-09 — Antigravity agrega Reporte Diario Privado en Planes Privados y alertas automáticas de matafuegos
- Rama: `antigravity/copiloto-fly-ops`.
- Archivos agregados/modificados:
  - `supabase/migrations/20261209164500_notificar_matafuegos_por_vencer.sql`: función `bitacora.fn_notificar_matafuegos_por_vencer()` + job diario `pg_cron` (08:00 ART) para notificar a responsable de sede, Nicolás y Calidad (`dedupe_key` único por equipo y fecha). Aplicado por el usuario (`10` notificaciones iniciales).
  - `supabase/migrations/20261209170000_planes_privados_reportes.sql`: tabla privada `bitacora.planes_privados_reportes` con RLS exclusivo para miembros del plan (`planes_privados_miembros`). Pendiente de ejecución por el usuario.
  - `src/lib/privatePlans.js`, `src/views/PlanesPrivados.jsx` y `src/views/PlanesPrivados.test.jsx`: tarjeta **REPORTE DIARIO PRIVADO** con estado del día (`Normal`/`Con desvíos`/`Crítico`), resumen, bloqueos y adjunto de foto/archivo.
- Pruebas ejecutadas y resultados:
  - `npx eslint src/views/PlanesPrivados.jsx src/lib/privatePlans.js src/views/PlanesPrivados.test.jsx`: `0` errores.
  - `npx vitest run --maxWorkers=2 src/views/PlanesPrivados.test.jsx`: `8/8` aprobados.
  - `npm run build`: `4019` módulos en `16.22 s`.

## 2026-12-09 (tarde) — Antigravity agrega opción "Reporte confidencial" en Nuevo Reporte
- Rama: `antigravity/copiloto-fly-ops`.
- Objetivo: permitir que Oscar Alegre (`alegre.oscar@yahoo.com.ar`), Nicolás (`nicolasvitale8@gmail.com`) y Benjamín (`gerencia@flykitchen.com.ar`) marquen un reporte completo como confidencial en `+ Nuevo Reporte`, oculto para el resto de la escala.
- Archivos creados/modificados:
  - `supabase/migrations/20261209194500_registros_confidenciales.sql`: agrega columna `confidencial boolean NOT NULL DEFAULT false`, excluye `confidencial = true` del índice único `registros_sede_turno_dia_uq` y crea políticas RLS `AS RESTRICTIVE` (`SELECT` e `INSERT`) limitadas a los 3 emails autorizados. Pendiente de ejecución por el usuario.
  - `src/lib/access.js`: helper `canUseConfidentialReport(email)`.
  - `src/mobile/MobileReporte.jsx`: interruptor **🔒 Reporte confidencial** visible solo para esos 3 usuarios; al activarlo omite duplicado del turno y no genera escalamientos ni tickets públicos.
  - `src/components/RegistroModal.jsx`: badge `🔒 Confidencial` en el detalle del registro.
- Pruebas ejecutadas y resultados:
  - `npx eslint src/lib/access.js src/mobile/MobileReporte.jsx src/components/RegistroModal.jsx`: `0` errores.
  - `npx vitest run --maxWorkers=2 src/lib/access.test.js`: `26/26` aprobados.
  - `npm run build`: `4019` módulos en `23.55 s`.

## 2026-12-10 — Antigravity implementa Plan Integral de Capacitación por Escala (Copa / IOSA)
- Rama y base: `antigravity/plan-capacitacion-escalas`, desde `origin/main` (`1673271`).
- Archivos creados/modificados:
  - `supabase/migrations/20261210100000_plan_capacitacion_escalas.sql`: tabla `bitacora.capacitacion_cursos` (7 cursos `01`–`07`), columnas `curso_codigo`/`vigencia_meses` en `capacitaciones`, `nota`/`aprobado`/`fecha_vencimiento` en `capacitacion_asistentes`, `perfil_operativo_copa` en `equipo.personas`, y función + job `pg_cron` de alertas a 60/30/15 días. Pendiente de ejecución por el usuario.
  - `src/lib/capacitacionEscalas.js` y `src/lib/capacitacionEscalas.test.js`: lógica de escalas (`COR`, `ROS`, `MDZ`, `SLA`, `TUC`), perfiles (`P1`–`P5`), tolerancia cero, semáforos y exportador CSV Pre-IOSA.
  - `src/views/Capacitaciones.jsx` y `src/views/Capacitaciones.test.jsx`: pestañas `Sesiones`, `Matriz por Escala (Copa/IOSA)` y `Cronograma Anual`, selector de curso `01`–`07`, carga de nota % y cálculo automático de vencimiento.
- Pruebas ejecutadas y resultados:
  - `npx eslint`: `0` errores.
  - `npx vitest run --maxWorkers=2 src/lib/capacitacionEscalas.test.js src/views/Capacitaciones.test.jsx`: `2` archivos, `4/4` tests aprobados.
  - `npm run build`: `4020` módulos en `11.27 s`.
- Actualización multi-aerolínea y 11 códigos (`HAB-01..03`, `SEC-01..02`, `COPA-01..04`, `IATA-01`, `CAL-01`):
  - Jurisdicción ADP diferenciada (`AA2000/ANAC` en COR/MDZ/SLA/TUC vs `AIR Rosario` en ROS).
  - Semáforo 4 colores (`> 60d`, `60–31d` Amarillo, `30–1d` Naranja, `<= 0` Rojo).
  - Pestaña **Multi-Aerolínea (Copa · W2F · Arajet)** en `Capacitaciones.jsx`.
  - Verificación: `eslint` `0` errores, Vitest `4/4` aprobados, `npm run build` (`4020` módulos en `9.68 s`).
