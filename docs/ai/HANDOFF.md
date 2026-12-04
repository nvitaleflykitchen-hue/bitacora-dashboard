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
