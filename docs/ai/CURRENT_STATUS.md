# Estado actual

Corte: 2026-12-04; base origin/main 922c3a32aaf84ca6a42a00fb8aca06834b37c816; producto 2.9.23. No usar este corte como estado vivo indefinido.

## Implementado
- Aplicación multisede desktop/mobile y módulos enumerados en PROJECT_CONTEXT.md.
- CI GitHub Actions (job calidad, Node 22, npm run check), migraciones versionadas y funciones Vercel/Edge.
- PR 220: formato Fly Kitchen en exportaciones NC Word/PDF.
- PR 221: ficha operativa de flota, tickets idempotentes y rehabilitación auditada.
- PR 222: lifecycle MCP, auditoría, recuperación de propietario con MFA/doble administración, alertas de vencimiento y UI de conexiones. Publicación verificada en el trabajo anterior; no se desplegó en este onboarding.

## Pendiente y prioridades
1. Seguridad del repositorio público: revisar información personal histórica y decidir privacidad/saneamiento. main sin protección/rulesets al consultar GitHub; proponer PR obligatorio, check calidad, bloqueo de force-push/borrado y revisión. No se cambiaron estas opciones.
2. Conectar Antigravity con OAuth propio y permisos mínimos; probar autenticación/lectura. Configuración preparada no equivale a conexión validada.
3. Supabase de staging/desarrollo no disponible; definir entorno con datos sintéticos antes de pruebas integradas con escritura.
4. Edición operativa MCP: a la última consulta global/configuraciones tenían writes_enabled=false. Otra administración debe habilitar el alcance autorizado. Solicitud del usuario pendiente; no se modificó DB para eludir doble control.
5. Renovación OAuth del propietario a 270 días: consentimiento quedó pendiente en el flujo anterior; no asumir que terminó ni que todos los grants migraron.
6. Reconciliar docs históricas con código/migraciones; no repetir como vigentes vulnerabilidades de junio sin evidencia actual. Revalidar deuda de dependencias de docs/KNOWN_ISSUES.md con npm audit y alcance concreto.

## Trabajo concurrente observado
PRs abiertos al corte: #173 codex/matriz-sectores, #162 codex/solicitudes-seguimiento, #146 codex/formularios-carga-manual, #142 codex/correo-browix, #105 codex/correo-personas. Consultar nuevamente antes de tomar trabajo en acceso, RRHH o correo; no modificar sus ramas.

## Límites de verificación
Este onboarding es documental y de configuración local. No certifica todas las políticas RLS ni ausencia de secretos en todo el historial. La revisión puntual detectó claves públicas anon en tres scripts oneoff; no se encontraron claves privadas/PAT con los patrones usados. GitHub Secret Scanning devolvió cero alertas visibles. Ver SECURITY_REVIEW.md.

## Verificación local del onboarding
Node 24.13.0 en Windows: npm run check terminó con lint sin errores (9 advertencias), 586 pruebas aprobadas, 1 omitida y 1 timeout de 5 s en AirportVehicleChecklist.integration.test.jsx. Se repitió el timeout al aislar el archivo; una ejecución diagnóstica con --testTimeout=15000 aprobó sus 4 tests (el primero tardó 3,659 s en esa ejecución). No se cambió configuración ni código del test. Esto sugiere variabilidad de tiempos, no prueba una regresión funcional; revalidar en Node 22/CI antes de integrar. El comando estándar completo no quedó aprobado.
