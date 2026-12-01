# Fly Gestión — API y MCP

La implementación vigente se describe en [INTEGRACIONES_RELEVAMIENTO.md](./INTEGRACIONES_RELEVAMIENTO.md). API, MCP y administración de Integraciones se publicaron mediante los PR #216–#218. La conexión completa de cada cliente requiere su autorización y prueba individual.

## Habilitación del piloto MCP

La asignación activa en Integraciones y la lista opcional `MCP_OAUTH_OWNER_IDS` se aplican conjuntamente. Si la lista tiene usuarios, una asignación por sí sola no habilita la conexión. El 2026-12-01 se incorporó la cuenta de Gerencia a esa lista en Production y Preview, conservando la cuenta previa del piloto, con autorización del administrador.

Los cambios de variables requieren un nuevo despliegue, publicado por GitHub. Después, iniciar nuevamente la conexión desde Claude: las solicitudes OAuth anteriores vencen. Las sedes, operaciones y escrituras siguen sujetas a los permisos vigentes; esta habilitación no activa escrituras.

## Preparación

1. Revisar la migración supabase/migrations/20261201013414_integrations_controlled_gateway.sql. AGENTS.md exige autorización explícita antes de aplicar GRANT/RLS a producción. No volver a ejecutar mcp-oauth-setup.sql: las tablas OAuth históricas ya existen.
2. Configurar SUPABASE_URL con el único proyecto permitido mixyhfdlzjarvszinytk, SUPABASE_SECRET_KEY solo backend, MCP_PUBLIC_URL HTTPS canónica terminada en /api/mcp, MCP_ALLOWED_SEDE_IDS y MCP_OAUTH_ENCRYPTION_KEY (32 bytes independientes, base64). No usar variables VITE para secretos.
3. Activar MCP_OAUTH_ENABLED después de verificar la migración. Para REST usar INTEGRATIONS_REST_ENABLED=true. Ambos están apagados en el ejemplo. MCP_OAUTH_OWNER_IDS limita opcionalmente un piloto; vacío usa las asignaciones de Integraciones.
4. Desde Integraciones, otro administrador asigna la configuración a cada usuario. Gerencia y Coordinación comparten integral. Sin asignación activa no hay acceso a datos, aunque se pueda administrar o revocar una conexión propia.

El backend falla cerrado si falta el gateway o la autorización no puede verificarse. El token estático histórico queda desactivado; si se habilita explícitamente necesita propietario individual y solo permite consultas.

## Claude y ChatGPT

Agregar una conexión MCP personalizada a la URL HTTPS /api/mcp cuando la cuenta, el plan y la organización permitan esa función. El cliente descubre OAuth; el usuario inicia sesión en Fly Gestión y revisa el destino y los scopes. No ingresar claves de Supabase ni compartir contraseñas. La configuración concreta del cliente debe validarse en el piloto real; no se certifica compatibilidad por pasar las pruebas del SDK.

Discovery:

- /.well-known/oauth-authorization-server
- /.well-known/oauth-protected-resource/api/mcp

Transporte: Streamable HTTP POST. Sin SSE independiente ni sesiones persistentes de transporte. Las herramientas se calculan por usuario. El nombre del cliente OAuth no prueba su identidad comercial.

mcp:read solicita consultas. mcp:read mcp:write solicita también las cuatro escrituras ordinarias, siempre sujetas a configuración, permisos, sedes e idempotencia. La pantalla distingue ambos consentimientos. El servidor no acepta ampliar scopes al renovar; cambios de capacidad requieren reconectar. Los grants del piloto anterior, sin allowed_operations, deben reconectarse.

## API REST

GET /api/v1/openapi devuelve el contrato en data; [integrations-openapi.json](./integrations-openapi.json) es la exportación independiente.

Autenticación: Authorization: Bearer con JWT individual de Fly Gestión o una clave fly_live_ emitida desde Integraciones. Los tokens opacos MCP no son válidos en REST. No enviar el secreto en la URL. Respuestas con request_id y data, o error normalizado; X-Request-Id permite correlación.

GET: auditorias, acciones-capa, novedades-cadena-frio, checklists, sedes, tareas, personal, activos, mantenimiento, no-conformidades.

POST/PATCH: tareas y mantenimiento. JSON estricto, escala_id autorizado e idempotency_key UUID obligatorio. Reutilizar la misma clave y el mismo cuerpo ante un fallo de red; otro cuerpo con la misma clave responde 409. No hay endpoints de borrado, cierre ni aprobación.

Las escrituras están apagadas en settings y en cada configuración. Habilitarlas requiere ambas autorizaciones y las reglas de la aplicación. El límite global es 60 operaciones/minuto/usuario, además de protección local de ráfagas.

## Claves y revocación

La pantalla entrega una clave por única vez usando RSA-OAEP/SHA-256 con una clave privada efímera del navegador. Guardarla en el gestor de secretos del cliente. El servidor solo conserva su hash. No se puede recuperar; si se pierde la entrega, revocar o rotar. Expiración máxima 90 días, operaciones individuales, revocación inmediata para solicitudes posteriores. Una solicitud ya autorizada puede finalizar.

Conexiones OAuth y claves API tienen ciclos independientes. Revocar la conexión invalida acceso y refresh; rotar una clave API invalida la anterior en la misma transacción. Retirar asignaciones o desactivar el perfil también bloquea las siguientes operaciones.

## Pruebas y publicación

npm run test:mcp ejecuta pruebas HTTP, SDK OAuth/MCP y PostgreSQL aislado. Las pruebas no escriben en Supabase productivo. npm run dev normalmente apunta a producción: no usarlo para fabricar registros de ensayo.

Publicación: rama codex → PR → checks → integración en main → despliegue autorizado. Confirmar equipo y proyecto Vercel antes de publicar; el conector disponible no pudo acceder al equipo histórico. La guía de activación y límites está en el relevamiento.

Ante incidentes, apagar MCP_OAUTH_ENABLED e INTEGRATIONS_REST_ENABLED y deshabilitar settings. No restaurar el antiguo acceso privilegiado a tablas para sortear fallos del gateway.
