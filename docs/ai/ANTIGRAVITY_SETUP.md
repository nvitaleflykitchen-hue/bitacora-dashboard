# Incorporación de Google Antigravity

## Entorno preparado (2026-12-04)
Abrir exactamente C:\Users\nicol\Documents\Antigravity\fly-gestion.
Rama: antigravity/onboarding, basada en 922c3a3. Remoto: https://github.com/nvitaleflykitchen-hue/bitacora-dashboard.git.
Repositorio principal de Codex: C:\Users\nicol\Documents\Codex\fly-integraciones-20261203. No borrar/mover ese directorio: el worktree depende de su .git común. C:\Users\nicol\OneDrive\Desktop\Mantenimiento\bitacora-dashboard no es un repositorio Git válido al corte.

Antigravity está instalado en C:\Users\nicol\AppData\Local\Programs\antigravity\Antigravity.exe. No se detectó comando antigravity/agy en PATH; abrir la carpeta desde la aplicación. No se cambiaron ajustes globales ni sesiones del editor.

Worktrees separan archivos, índice y HEAD; comparten objetos, refs, configuración Git y posiblemente credenciales del usuario de Windows. No son una frontera de seguridad. No usar git config global/local para cambiar políticas compartidas de Codex, ni modificar sus hooks. Usar una identidad/proceso aislado con credenciales acotadas si se requiere aislamiento efectivo.

Hasta que el PR de onboarding se integre con autorización, conservar esta rama como base del entorno. Si otra tarea necesita una rama nueva antes del merge, crearla desde este commit de onboarding y declarar esa dependencia en su PR; origin/main todavía no contiene estas instrucciones. Después del merge, nuevas tareas parten de origin/main actualizado.

## Instrucciones persistentes
AGENTS.md y GEMINI.md son entradas de reglas; .agents/rules/fly-gestion.md usa trigger: always_on. En la aplicación comprobar que la regla aparece activa. La guía oficial actual usa .agents; si la versión instalada usa otra ubicación, importar el mismo contenido mediante Rules del workspace, no inventar archivos globales. No se verificó visualmente la carga de reglas en la aplicación.

## Permisos recomendados antes de conectar
Usar Default con sandbox donde esté disponible; en su defecto Request Review. Evitar Turbo, acceso general al filesystem y aprobación automática de todo MCP. Permitir lectura/edición dentro del worktree, pruebas locales y comandos Git de consulta. Revisar operaciones de red, instalación, push/PR, escritura MCP, migraciones y despliegues. No conceder acceso a .codex, otros repositorios, secretos de Windows, .env productivos ni perfil de navegador de Codex. Git requiere acceso a metadatos de .git compartida: conceder solo el mínimo necesario o usar un clone independiente si el sandbox no permite ese límite.

No se configuró por archivo una política de permisos dependiente de versión: verificarla en la UI. Las reglas Markdown son instrucciones, no bloqueos técnicos. Los permisos del proveedor son la barrera principal.

## Integraciones: preparación y activación
La plantilla docs/ai/mcp_config.example.json no contiene secretos ni inicia servidores. La configuración local ignorada .agents/mcp_config.json contiene solo Supabase limitado. No está autenticada por esta tarea. Para habilitar los otros servicios, incorporar sus entradas de la plantilla desde Customizations > Installed > MCP Servers (IDE: MCP Servers > Manage > View raw config). No reemplazar otras entradas existentes. Completar OAuth con la identidad adecuada y verificar herramientas listadas antes de usarlas.

| Servicio | Acceso mínimo y límites | Estado |
|---|---|---|
| GitHub | Repositorio bitacora-dashboard únicamente. Metadata/Contents lectura para revisar; Contents escritura y Pull requests escritura solo para ramas y PRs de trabajo. No Administration, Actions/Workflows escritura, secrets ni otros repositorios. Si OAuth ofrece alcance excesivo, usar una identidad limitada o un PAT fine-grained guardado en un gestor seguro, nunca en JSON versionado. | Endpoint preparado en plantilla. gh de esta máquina tiene admin: NO es la identidad mínima para Antigravity. |
| Supabase | project_ref=mixyhfdlzjarvszinytk, read_only=true, features=database,docs. OAuth separado. No habilitar administración/cuentas, escritura, Edge deploy ni storage de negocio. Consultar metadatos primero. | Entrada local preparada; autorización y prueba desde Antigravity pendientes. |
| Vercel | Identidad con acceso al proyecto Fly y lectura de deploy/logs, según roles disponibles en el plan. Mantener herramientas mutantes deshabilitadas o bajo aprobación; no conectar una cuenta admin si no puede acotarse. No existe garantía de solo lectura por el nombre de la entrada ni por el endpoint. | Plantilla; equipo/rol y OAuth pendientes. No enlazar .vercel ni descargar variables productivas. |
| Fly Gestión | OAuth propio para una cuenta de desarrollo con sedes/módulos mínimos. Empezar con consultas. No heredar token del propietario ni tokens de ChatGPT. | Endpoint /api/mcp preparado. Escrituras operativas actualmente bloqueadas y requieren otro administrador. |

Las conexiones MCP de Codex/ChatGPT no se transfieren a Antigravity. No instalar indiscriminadamente otros conectores (Gmail/Drive/etc.): no son necesarios para desarrollar. OAuth de desarrollo no habilita por sí mismo edición operativa. En Fly solo existen las escrituras catalogadas: tareas/tickets, sin borrados/cierres/aprobaciones por MCP; ampliar catálogo exige tarea y revisión aparte.

## Variables y ejecución
No se copiaron .env ni .vercel. No completar .env.example con producción para probar. Pruebas con mocks/PGlite no requieren secretos. Node 22 es el estándar CI; host observado Node 24.13.0/npm 11.6.2, diferencia a tener en cuenta si hay fallos. Una UI local necesitará configuración de un backend aislado o una sesión de pruebas explícitamente autorizada; build correcto no certifica comportamiento productivo.

## Primer mensaje para Antigravity
Leé AGENTS.md, GEMINI.md y docs/ai/PROJECT_CONTEXT.md, DATABASE_CONTEXT.md, DEVELOPMENT_RULES.md, CURRENT_STATUS.md, HANDOFF.md y ANTIGRAVITY_SETUP.md. Confirmá carpeta, rama antigravity/*, estado Git y PRs concurrentes. Enumerá las integraciones realmente autenticadas y sus límites, sin mostrar secretos. Proponé una primera tarea acotada fuera del trabajo activo de Codex; registrá alcance y archivos en HANDOFF. Desarrollá y probá en tu rama con mocks. No modifiques producción, no hagas merge a main ni despliegues sin mi autorización expresa. Al terminar entregá diff/commit, pruebas, riesgos y pendientes.

## Validación de conexión (después de OAuth)
- GitHub: leer metadata del repositorio y PRs abiertos, comprobar identidad/alcance. No probar escribiendo en main.
- Supabase: comprobar proyecto fijo y catálogo de tablas/columnas; no leer filas personales ni intentar una escritura para probar el bloqueo.
- Vercel: listar únicamente el proyecto Fly y el último estado de despliegue; no deploy ni extracción de env.
- Fly: listar herramientas y realizar get_sedes con límite pequeño; verificar que el alcance corresponde a la cuenta. No crear datos de prueba productivos.
Registrar fecha, identidad no sensible, herramientas y resultados en HANDOFF. Si OAuth/transportes no son compatibles, reportar error saneado sin copiar credenciales; no usar proxies improvisados con tokens del propietario.

## Fuentes oficiales consultadas
- https://antigravity.google/docs/rules
- https://antigravity.google/docs/mcp
- https://antigravity.google/docs/permissions
- https://supabase.com/docs/guides/ai-tools/mcp
- https://vercel.com/docs/agent-resources/vercel-mcp
- https://docs.github.com/en/copilot/how-tos/provide-context/use-mcp/set-up-the-github-mcp-server
Las ubicaciones/opciones de UI pueden variar por versión; consultar estas fuentes antes de adaptar configuración.
