# Coordinación Codex / Antigravity

Registro activo. HANDOFF.md de raíz y docs/HANDOFF_SUMMARY.md son historial complementario; no copiarlos íntegros a prompts ni replicar datos personales.

## 2026-12-04 — Codex prepara Antigravity
- Objetivo: segundo agente de desarrollo, mismo remoto, aislamiento de archivos y credenciales.
- Base: origin/main 922c3a3; rama de entrega: antigravity/onboarding.
- Alcance reservado: AGENTS.md, GEMINI.md, .agents/rules, .gitignore y docs/ai; anotación de riesgo en KNOWN_ISSUES.md y decisión en DECISIONS.md. Sin cambios funcionales, SQL o producción.
- Árbol Codex conservado en main y limpio. Árbol Antigravity separado; ubicación exacta en ANTIGRAVITY_SETUP.md.
- Decisiones: docs/ai como índice vigente complementario; MCP locales sin secretos; Supabase solo lectura y proyecto fijo; Vercel/Fly opcionales hasta configurar permisos; no heredar autenticaciones de Codex.
- Pendiente del usuario: autorizar conexiones OAuth en Antigravity; elegir identidad restringida de GitHub y Vercel; decidir protección/privacidad; autorización de escrituras operativas por otro administrador.
- Próximo agente: comenzar con lectura, verificar permisos y proponer una tarea acotada fuera de PRs abiertos. No hacer merge de onboarding sin aprobación de publicación (main activa Vercel).
- Pruebas y commit final: ver cierre añadido al final de este registro.

## Plantilla por tarea
Fecha/agente; objetivo; rama y base; PR; archivos reservados; cambios; decisiones; pruebas ejecutadas/resultados; DB/deploy autorizados (o no); riesgos; pendientes; siguiente responsable. Actualizar al inicio y cierre. La reserva de una rama no sincroniza automáticamente otros worktrees: revisar PR y coordinar solapamientos.

## Cierre de verificación — 2026-12-04
- npm ci completado; 560 paquetes, sin copiar entornos ni credenciales.
- Archivos de contexto, frontmatter always_on y 2 JSON MCP validados; git diff --check sin errores; configuración local MCP y secretos potenciales ignorados. Escaneo de patrones en archivos nuevos sin coincidencias.
- npm run check: lint 0 errores/9 advertencias; Vitest 586 aprobadas, 1 omitida, 1 timeout. Repetición aislada reprodujo timeout de 5 s; diagnóstico con límite de 15 s aprobó 4/4. No se modificó el test ni su configuración; ver CURRENT_STATUS.
- Se ejecutaron por separado los pasos restantes: test:accesos, test:mcp, test:pases, test:seguridad, verify-comedor-qr, verify-flota y build: aprobados. Logs locales fuera del repositorio, en el directorio padre del worktree.
- No afirmar que el check estándar completo fue verde. Validar CI antes de integrar; sin autorización de merge/despliegue productivo.
- Rama original de Codex permanece en 922c3a3 y limpia; GitHub main sin cambios de esta tarea.

## 2026-12-05 — Antigravity implementa `Operativo condicionado` e ingreso registrado a proveedor en Flota
- Objetivo: separar unidades en servicio con tickets/hallazgos abiertos (`operativo_condicionado` / "Operativo condicionado") de unidades ingresadas físicamente a taller (`en_reparacion` / "En reparación"), exigiendo proveedor registrado tanto desde la ficha del vehículo como al pasar un ticket con proveedor a "En Progreso".
- Rama y base: `antigravity/flota-operativo-condicionado`, sobre `origin/main` (`16e4a4d`, post PR `#224`) + commit de onboarding (`206138a`).
- Archivos modificados/creados:
  - `supabase/migrations/20261205153000_flota_operativo_condicionado_proveedor.sql`: amplía `activos_estado_check` con `'operativo_condicionado'`; normaliza con traza inmutable `ESTADO_VEHICULO::` los 5 vehículos en `'en_reparacion'` sin proveedor (`AH172MY`, `AH172MS`, `AH213XP`, `JDN192`, `JDN191`) y los vehículos `'operativo'` con tickets abiertos; cambia `flota_hallazgo_registrar` para pasar `'operativo' -> 'operativo_condicionado'` (nunca a `'en_reparacion'`); agrega trigger `trg_flota_ticket_condicionar` en `mantenimiento.tickets`; exige `proveedor_id` real (`mantenimiento.proveedores`) y registra `proveedor_nombre` + `fecha_ingreso` en `flota_estado_cambiar` / `flota_auditar_activo`.
  - `src/lib/estados.js`, `src/lib/flotaModel.js`, `src/lib/fleetChecklistControl.js`, `src/lib/fleetVehicleDetail.js`, `src/lib/flotaReportPdf.js`: etiquetas, colores, cálculo defensivo `effectiveVehicleState` y visualización de proveedor/fecha de ingreso.
  - `src/components/FleetChecklistDashboard.jsx`, `src/components/FleetVehicleDetail.jsx`, `src/components/FleetStateDialog.jsx`, `src/views/mantenimiento/MntVehiculos.jsx`, `src/views/mantenimiento/MntFlotaGestion.jsx`, `src/mobile/MobileFlota.jsx`: acción explícita «Registrar ingreso a proveedor» en ficha, selector obligatorio de proveedor/fecha/ticket al pasar a «En reparación», casilla en `TicketModal` y confirmación en Kanban al pasar un ticket con proveedor a «En Progreso».
  - `scripts/verify-flota.mjs`, `src/lib/fleetChecklistControl.test.js`, `src/lib/fleetVehicleDetail.test.js`, `src/components/FleetVehicleDetail.test.jsx`, `src/views/mantenimiento/MntVehiculos.test.jsx`, `docs/FLOTA_CONTROL.md`, `docs/DECISIONS.md`.
- Pruebas ejecutadas y resultados:
  - `node scripts/verify-flota.mjs` (Postgres local aislado PGlite): aprobado (normalización, idempotencia, `operativo_condicionado`, rechazo de `en_reparacion` sin proveedor, alta con proveedor/ticket, rehabilitación con evidencia HTTPS, trigger por ticket manual y permisos).
  - Vitest (10 suites de Flota, 36 tests): `36/36` aprobados.
  - `npm run lint`: aprobado (`0` errores, `8` advertencias preexistentes).
  - `npm run build`: aprobado (`4014` módulos en `17.67 s`).
- DB/deploy:
  - **SQL aplicado y verificado en `mixyhfdlzjarvszinytk` (2026-12-05):** 8 unidades sin tickets quedaron en `operativo`, 13 unidades con tickets abiertos sin taller quedaron en `operativo_condicionado` (`0` falsos `en_reparacion`) y RLS activo confirmado (`relrowsecurity = true` en `activos`, `tickets` y `visitas_activo`).
  - Se actualizó la configuración local de MCP quitando `read_only=true` por pedido expreso de Nicolás, manteniendo fijo `project_ref=mixyhfdlzjarvszinytk&features=database,docs` y conservando la regla obligatoria de mostrar SQL y pedir confirmación antes de cualquier escritura.
  - Pendiente únicamente confirmación expresa de Nicolás para publicar el frontend nuevo en `main` (Vercel). (Publicado en `0f878db` y verificado `READY` en Vercel `dpl_EveAedj3CY8f4EVggES4EyXoMRxk`).

## 2026-12-05 — Antigravity unifica barra de filtros y ordenamiento en `Flota > Vehículos`
- Objetivo: llevar el mismo esquema de filtros, tarjetas KPI interactivas y ordenamiento por columnas/alertas de `Flota > Checklist` a `Flota > Vehículos` (`MntFlotaGestion.jsx`).
- Rama y base: `antigravity/flota-vehiculos-filtros`, desde `origin/main` (`0f878db`).
- Archivos modificados:
  - `src/views/mantenimiento/MntFlotaGestion.jsx`: barra de filtros unificada (Sede —incluyendo «Sin sede asignada»—, Vehículo dependiente de sede, Buscador sin tildes por nombre/patente/marca/modelo/responsable, Estado operativo con opción «Solo activas (sin bajas)», Documentación y vencimientos, y botón «Limpiar filtros»), tarjetas KPI clicables para filtrar en 1 clic, encabezados ordenables con `ArrowUpDown` y botón «Priorizar alertas».
  - `src/views/mantenimiento/MntFlotaGestion.test.jsx`: pruebas unitarias/integración de edición de ficha, KPIs clicables, filtro de unidades sin sede, búsqueda sin tildes, documentación vencida y limpieza de filtros.
  - `docs/ai/HANDOFF.md`.
- Pruebas ejecutadas y resultados:
  - `npx eslint` sobre los archivos modificados: `0` errores, `0` advertencias.
  - `npx vitest run src/views/mantenimiento/MntFlotaGestion.test.jsx`: `2/2` aprobados.
  - `npm run build`: aprobado (`4014` módulos).
- DB/deploy: no requiere SQL (100% frontend); pendiente de confirmación de Nicolás para publicar en `main`. (Publicado en `95a63e8` y verificado `READY` en Vercel `dpl_7DdRoxf6AzbpGGMqzQVc3D2A3fJo`).

## 2026-12-05 — Antigravity incorpora ocultamiento de dashboard con encabezado y filtros fijos en Flota
- Objetivo: permitir ocultar únicamente el bloque de tarjetas KPI del dashboard en `Flota > Vehículos` (`MntFlotaGestion.jsx`) y `Flota > Checklist` (`FleetChecklistDashboard.jsx` / `FleetChecklistDashboard.css`), dejando el encabezado y la barra completa de filtros siempre fijos arriba y concentrando el scroll exclusivamente en el listado (con cabeceras de columna fijas).
- Rama y base: `antigravity/flota-dashboard-replegable`, desde `origin/main` (`95a63e8`).
- Archivos modificados: `src/views/mantenimiento/MntFlotaGestion.jsx`, `src/views/mantenimiento/MntFlotaGestion.test.jsx`, `src/components/FleetChecklistDashboard.jsx`, `src/components/FleetChecklistDashboard.css`, `src/components/FleetChecklistDashboard.test.jsx` y `docs/ai/HANDOFF.md`.
- Pruebas ejecutadas: ESLint (`0` errores, `0` warnings), Vitest (`MntFlotaGestion.test.jsx` y `FleetChecklistDashboard.test.jsx`: `6/6` aprobados) y `npm run build`.
- DB/deploy: 100% frontend (sin cambios SQL); publicado en `aec20a7` y verificado `READY` en Vercel (`dpl_6zbzr2syyk3neV8oFa1XTEPx25jq`).

## 2026-12-06 — Antigravity agrega «Replegar todo» y modo «Pantalla completa» comparativo en Flota
- Objetivo: dar tanto **Replegar todo** (que colapsa encabezado, subtítulos, pestañas secundarias y tarjetas KPI en una única barra compacta de filtros de 1 renglón dentro de la pestaña, persistido en `localStorage`) como **Pantalla completa** (`100vw × 100vh`, `z-index: 45` por debajo de modales/drawers, salida con botón o tecla `Escape`) en `Flota > Vehículos` (`MntFlotaGestion.jsx`) y `Flota > Checklist` (`FleetChecklistDashboard.jsx` / `FleetChecklistDashboard.css`), junto con filas ultracompactas de 1 línea para visualizar entre 14 y 25 vehículos simultáneamente.
- Rama y base: `antigravity/flota-dashboard-replegable`, sobre `origin/main` (`aec20a7`).
- Archivos modificados: `src/views/mantenimiento/MntFlotaGestion.jsx`, `src/views/mantenimiento/MntFlotaGestion.test.jsx`, `src/components/FleetChecklistDashboard.jsx`, `src/components/FleetChecklistDashboard.css`, `src/components/FleetChecklistDashboard.test.jsx` y `docs/ai/HANDOFF.md`.
- Pruebas ejecutadas: ESLint (`0` errores, `0` warnings), Vitest (`MntFlotaGestion.test.jsx` y `FleetChecklistDashboard.test.jsx`: `6/6` aprobados, incluyendo entrada/salida de Pantalla completa con botón y `Escape`) y `npm run build`.
- DB/deploy: 100% frontend (sin cambios SQL); pendiente de confirmación expresa de Nicolás para publicar en `main`.
