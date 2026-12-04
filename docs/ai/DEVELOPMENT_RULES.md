# Reglas de desarrollo y coordinación

## Inicio y concurrencia
1. Leer AGENTS.md, docs/ai y documentación del módulo.
2. Confirmar git rev-parse --show-toplevel y git status --short --branch. Revisar git worktree list, git fetch origin, PRs abiertos y diff contra origin/main.
3. Trabajar en codex/<tarea> o antigravity/<tarea>, nunca main. Reservar alcance/archivos en el handoff y comunicar en PR. Revisar git diff origin/main...<rama concurrente> -- <archivos> si hay solapamientos. No resetear cambios ajenos.
4. Antes de integración, repetir fetch y revisar diferencias/CI; resolver conflictos solo en rama propia con pruebas. No hacer merge sin autorización si activa producción.

## Código y diseño
Seguir patrones del archivo, módulos ESM, componentes React funcionales y hooks. Mantener separación UI/queries/autorización; reutilizar utilidades. Evitar refactors generales en correcciones pequeñas. Usar estados de carga/error/vacío, etiquetas accesibles y mensajes en español. Revisar desktop/mobile y tema claro/oscuro. No incluir detalles de infraestructura en flujos de negocio salvo que ayuden al usuario. Preservar bloqueos de permisos, idempotencia y auditoría.

## Pruebas
Node 22 es la referencia CI. Instalar con npm ci; revisar scripts de instalación antes de aprobarlos. No copiar node_modules ni .env de otro worktree. npm run lint, pruebas focalizadas y npm run build según alcance; npm run check antes de integrar código. Documentación/configuración sin ejecución requiere validar sintaxis, enlaces, git diff --check y ausencia de secretos. Ejecutar pruebas adicionales solo si justificadas. No usar mcp:smoke ni pruebas manuales conectadas a producción sin revisar su efecto y autorización.

## Entornos y permisos
No hay staging. .env.example apunta al proyecto real: no copiarlo y completar secretos automáticamente. El worktree nuevo no contiene .env.local, .env.mcp.local ni .vercel. Desarrollo con mocks y pruebas locales primero. Proponer un entorno aislado de datos como tarea separada. No deploy, merge a main, migraciones productivas, cambios de permisos críticos ni publicación de datos sin autorización expresa.

## Cierre
Registrar commit/base/PR, archivos, decisión, pruebas con resultado, riesgos, pasos pendientes y responsable en docs/ai/HANDOFF.md. No afirmar publicación ni éxito de pruebas no ejecutadas. Registrar decisiones duraderas en docs/DECISIONS.md. Actualizar versión/Actualizaciones cuando cambie producto; este onboarding de documentación no modifica versión del producto. Nunca borrar historia para ocultar un secreto: evaluar revocación/rotación y saneamiento del historial con autorización.
