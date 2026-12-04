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

## 2026-12-04 — Antigravity valida entorno Git y conexiones MCP
- Objetivo: ejecutar Paso 1 de incorporación (verificar estado Git/worktrees y validar lectura mínima en los 4 servidores MCP sin tocar producción ni datos personales).
- Rama y base: `antigravity/onboarding` (`8d5958d`), base `origin/main` (`922c3a3`); PR abierto `#223`.
- Archivos reservados/modificados: `docs/ai/HANDOFF.md` y `docs/ai/mcp_config.example.json` (más configuración local ignorada de MCP).
- Estado Git y worktrees:
  - `C:/Users/nicol/Documents/Antigravity/fly-gestion` limpio en `antigravity/onboarding` (`8d5958d`).
  - `C:/Users/nicol/Documents/Codex/fly-integraciones-20261203` intacto en `main` (`922c3a3`).
  - Nota operativa: el sandbox de terminal bloquea el acceso a `.git/worktrees/fly-gestion` fuera del directorio del workspace; los comandos `git` requieren aprobación puntual fuera del sandbox mientras se mantenga el esquema de worktree compartido.
- Validación y endurecimiento de conexiones MCP (solo lectura, sin exponer secretos):
  - `github-fly`: autenticado mediante configuración local ignorada (toolsets `repos,pull_requests`). `list_pull_requests` sobre `nvitaleflykitchen-hue/bitacora-dashboard` devolvió 6 PRs abiertos (`#223`, `#173`, `#162`, `#146`, `#142`, `#105`). Se bloquearon localmente en `disabledTools`: `merge_pull_request`, `delete_repository`, `create_repository`, `fork_repository`.
  - `supabase-fly-readonly`: OAuth activo fijado a `project_ref=mixyhfdlzjarvszinytk`, `read_only=true`, `features=database,docs` (5 herramientas de solo lectura). `list_tables` en `bitacora`, `mantenimiento` y `equipo` devolvió metadatos de 135 tablas (todas con `rls_enabled: true`), sin consultar filas personales.
  - `vercel-fly`: OAuth activo (`nvitaleflykitchen-3071`, `team_bK3SVeUIvlG2eQWjZtgqKMFw`). `list_projects` devolvió solo `bitacora-dashboard` (`prj_S0Z2YRiONwuCk5Fef0fR0ofWy9iE`); `list_deployments` confirmó producción `READY` en `main` (`922c3a3`) y preview `READY` en `antigravity/onboarding` (`8d5958d`). Se aplicó bloqueo local mediante `disabledTools` (131 herramientas mutantes, de extracción de variables de entorno, dominios, DNS, sandboxes y firewall) tanto en `.agents/mcp_config.json` como en la configuración global activa del cliente, conservando intactas las demás entradas existentes.
  - `fly-gestion`: OAuth activo contra `/api/mcp`. Expone únicamente las 10 herramientas de lectura (sin herramientas de escritura activas). `get_sedes(limite=5)` devolvió 5 sedes activas (`has_more: true`).
- DB/deploy: ninguna escritura en DB, sin cambios de variables ni despliegues.
- Pendientes inmediatos:
  1. Decidir si subir (`commit`/`push`) `docs/ai/HANDOFF.md` y `docs/ai/mcp_config.example.json` a la rama `antigravity/onboarding` (PR `#223`, sin mergear a `main`).
  2. Pasar al Paso 2 (higiene de seguridad del repo) o al Paso 3 (diagnosticar y estabilizar `AirportVehicleChecklist.integration.test.jsx`).

## 2026-12-04 — Antigravity estabiliza `AirportVehicleChecklist` y concurrencia Vitest en Windows
- Objetivo: eliminar el timeout intermitente de 5 s en `AirportVehicleChecklist.integration.test.jsx` y la saturación de workers de Vitest/PGlite en equipos Windows multihilo sin debilitar aserciones ni tocar lógica de negocio.
- Rama y base: `antigravity/fix-airport-checklist-test-timeout`, creada desde `antigravity/onboarding` (`8d5958d`, dependiente de PR `#223` sobre `origin/main` `922c3a3`); sin PR abierto aún.
- Revisión de concurrencia: verificado contra los 5 PRs abiertos de Codex (`#173`, `#162`, `#146`, `#142`, `#105`); ninguno modifica `AirportVehicleChecklist*`, `pasesA4.test.js` ni `vitest.config.js`.
- Archivos modificados en la rama:
  - `src/components/AirportVehicleChecklist.integration.test.jsx` y `src/components/AirportVehicleChecklist.test.jsx`: optimización del helper `fill()` verificando etiqueta (`#aero-${id}`) y enlace ARIA (`[role="group"][aria-labelledby="aero-${id}"]`) de los 16 ítems sin repetir 64 recorridos globales de `getComputedStyle` en `jsdom` (los tests específicos siguen usando `getByRole('group', { name })` y `getByRole('button', { name })`). El primer test bajó de ~4,8 s (al borde del timeout de 5 s) a ~1,4–1,9 s.
  - `vitest.config.js`: `maxWorkers: Math.min(4, availableParallelism())` para evitar que en equipos de 12+ hilos arranquen 11 instancias WASM de PGlite en simultáneo (baja los suites PGlite de >42 s con timeout de 30 s a ~7,5–11,4 s, alineado con la concurrencia de CI).
  - `src/lib/pasesA4.test.js`: timeout explícito de `15000` ms en la generación de 12 códigos QR PNG 600x600 + 2 páginas PDF (`jsPDF` + `pdf-lib`), siguiendo el mismo criterio de `src/lib/autorizacionRetiroPdf.test.js`.
  - `docs/ai/mcp_config.example.json` y `docs/ai/HANDOFF.md`: plantillas `disabledTools` sin secretos y registro de validación/cierre.
- Pruebas ejecutadas y resultados (Node 24 en Windows):
  - `npm run lint`: aprobado (0 errores, 9 advertencias preexistentes en archivos no tocados).
  - `vitest run` (dentro de `npm run check`): aprobado `163/163` archivos ejecutados (`1` omitido: `flotaLive.test.js`), `587/587` tests aprobados (`1` omitido), `0` fallos, `0` timeouts.
  - `npm run test:accesos`: aprobado en sandbox.
  - `npm run test:mcp`: aprobado `29/29` (ejecutado fuera del sandbox únicamente porque levanta servidor HTTP efímero en `127.0.0.1`, bloqueado por política sin red del sandbox).
  - `npm run test:pases`, `npm run test:seguridad`, `node scripts/verify-comedor-qr.mjs`, `node scripts/verify-flota.mjs` y `npm run build` (`4012` módulos en `26.88 s`): aprobados en sandbox.
- DB/deploy: sin cambios en Supabase, esquema, permisos, variables ni despliegues; nada pusheado ni publicado aún.
- Riesgos y limitaciones: cambios exclusivamente en archivos de test, configuración de Vitest y documentación `docs/ai`; esta rama parte de `antigravity/onboarding` (`8d5958d`), por lo que si se abre PR debe declarar dependencia de `#223` (o integrarse junto/después de `#223`).
- Pendientes / siguiente responsable: decisión de Nicolás sobre hacer commit/push de la rama y abrir PR (sin mergear a `main` sin autorización expresa de publicación), o continuar con el Paso 2 de higiene de seguridad del repositorio.
