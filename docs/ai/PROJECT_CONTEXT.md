# Contexto del proyecto

Verificado contra origin/main 922c3a3, versión 2.9.23, 2026-12-04. Propietario operativo: Fly Kitchen; coordinación: Nicolás. Este resumen complementa docs/ARCHITECTURE.md, PROJECT_STATUS.md, BUSINESS_RULES.md y DECISIONS.md, sin reemplazar su historial.

## Objetivo y dominios
Fly Gestión centraliza la gestión multisede de comedores, hospitales, aeropuertos y producción: novedades/bitácora, escalamientos, tareas, calidad (NC, CAPA, auditorías, temperaturas, microbiología), activos y mantenimiento, flota, compras/requerimientos, personal/RRHH, documentos, credenciales/accesos y trazabilidad. Hay flujos de escritorio, mobile, QR y acceso público acotado. Prioridades: continuidad operativa, aislamiento por sede/rol, trazabilidad y datos consistentes.

## Arquitectura vigente
- React 18 + Vite 8 + Tailwind; JavaScript/JSX y módulos ESM. Navegación principal en src/App.jsx; autenticación en src/lib/auth.jsx; reglas de acceso en src/lib/access.js.
- src/mobile contiene un árbol propio: verificar ambos flujos al modificar lógica compartida. Reutilizar componentes y estilos existentes, con temas claro/oscuro.
- src/lib/supabase.js crea el cliente; db() usa esquema bitacora. Queries compartidas en src/lib/queries.js y módulos especializados; algunas vistas consultan Supabase directamente.
- Supabase aporta Postgres, Auth, Storage, RPC y Edge Functions (supabase/functions); migraciones en supabase/migrations.
- Vercel sirve dist y funciones Node en api/. Existen backend MCP/OAuth, REST de integraciones y resolución de productos. La frase histórica «sin backend propio» ya no describe el código actual.
- server/mcp: autenticación, consentimiento, catálogo, lifecycle; server/integrations: gateway, configuración, credenciales. api/mcp.js, api/mcp-oauth.js, api/integrations.js e integrations-rest.js son puntos de entrada.
- OAuth autoriza al usuario, pero el gateway revalida permisos/sedes/configuración y audita. No confundir acceso al desarrollo con permiso para editar datos de negocio.
- PDF/Word/planillas: jsPDF, pdf-lib, docx, xlsx; otras bibliotecas según package.json. No sustituir bibliotecas o regenerar lockfile sin necesidad.

## Ejecución y entrega
Node 22 en CI; scripts oficiales en package.json. npm run check ejecuta lint, tests (Vitest, verificaciones Node/PGlite) y build. vercel.json define rutas, funciones y build. main es rama de producción; PR obligatorio y aprobación expresa antes de integrar/publicar. No hay staging confirmado. Una preview puede usar la base real: nunca asumir que preview equivale a sandbox.
