# Control de flota y control obligatorio de frenos

## Alcance

Flota > Checklist presenta Control diario, Historial e Indicadores. Reutiliza las consultas autorizadas y paginadas de activos, visitas, tickets y el historial aeroportuario. El estado operativo distingue entre **Operativo** (sin pendientes), **Operativo condicionado** (unidad en servicio con tickets o hallazgos abiertos pendientes de intervención) y **En reparación** (unidad ingresada físicamente en un proveedor/taller registrado con fecha y trazabilidad); el resultado del checklist y el cumplimiento por unidad/día se muestran por separado. Los filtros de cumplimiento de hoy no afectan el historial.

La matriz semanal/mensual usa la flota y sede actuales. Sin registro histórico no equivale a incumplimiento: no se infieren asignaciones pasadas. Los indicadores históricos cuentan controles, no unidades únicas salvo donde se indica expresamente. Las fotos de gran porte usan el servicio existente de URLs firmadas. El formato general no almacena fotos propias; las evidencias de tickets permanecen en la ficha.

## Frenos

La plantilla general ya exige frenos. Gran porte incorpora el punto obligatorio `frenos`, sin NA ni respuesta preseleccionada. Conserva el flujo existente de observación/ticket ante NC o Crítico. Los controles anteriores no se modifican ni reciben una respuesta inventada.

La migración `20261205123236_flota_frenos_gran_porte.sql` reemplaza únicamente la función de guardado existente: 17 puntos, `frenos` obligatorio, nuevos registros versión 3. Preserva autorización, idempotencia, kilometraje y estado operativo. No cambia GRANT/RLS ni aplica cambios a filas históricas.

## Publicación pendiente

Aplicar exclusivamente en `mixyhfdlzjarvszinytk`, con autorización expresa de producción. Coordinar migración y publicación del frontend: clientes anteriores con 16 puntos recibirán un mensaje para actualizar. No publicar solo el frontend contra el validador antiguo de 16 puntos. No se ejecutó la migración en producción durante el desarrollo.

## Verificación

- Suite completa `npm test` aprobada para el rediseño antes de incorporar frenos.
- 33 pruebas posteriores aprobadas: tablero, modelo, flota general, gran porte, integración y Postgres local PGlite.
- Compilación y lint de archivos modificados.
- Revisión visual local en escritorio, 390 px y temas claro/oscuro con un snapshot real de Supabase, fuera del repositorio. No se insertaron datos de prueba en producción. Esta revisión no sustituye una prueba autenticada de escritura después de la publicación autorizada.
