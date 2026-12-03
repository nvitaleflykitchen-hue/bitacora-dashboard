# Exportación de no conformidades

Los botones PDF y Word de la ficha de NC usan el formato `Respuesta NC.docx` recibido el 02/12/2026. El archivo fuente se conserva en `src/assets/nc/respuesta-nc.docx`; el Word se rellena sobre una copia del paquete OOXML y el PDF reproduce sus tablas en papel Carta.

Ambas salidas comparten datos: fecha de apertura, emisor, producto, lote, vencimiento, proveedor, descripción, responsable, observaciones, CAPA vinculadas y adjuntos. La sede, categoría, marca, presentación, fecha de recepción y causa raíz se conservan en Observaciones. La categoría no se interpreta como origen: las casillas quedan vacías cuando no hay un origen registrado. No se inventa una conclusión a partir del estado cerrado.

Las acciones CAPA se consultan por `no_conformidad_id` al exportar. Un error al recuperar CAPA o adjuntos interrumpe la descarga y se muestra en la ficha, evitando presentar un informe incompleto. Imágenes mantienen proporción; los otros archivos y las imágenes que no se pueden cargar conservan un enlace. No se modifica la NC ni la base de datos.

La plantilla permite que el texto continúe en páginas adicionales. Se quitaron los textos de ejemplo Xx y la promesa de investigación del original. Las tablas flotantes se convierten a flujo normal para evitar superposiciones. Pruebas: `src/lib/noConformidadInforme.test.js`; muestras ficticias opcionales con `NC_RENDER_SAMPLES=1`.
