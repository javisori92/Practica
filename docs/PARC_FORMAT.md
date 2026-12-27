# Práctica Arcade — .parc (versión 1)

Archivo JSON de datos, con extensión `.parc`. No contiene perfiles, puntuaciones, historial, calibración, grabaciones ni código ejecutable. Se importa desde Arcade → Importar reto, o como archivo en Partituras → Vincular versión Arcade. MuseScore no interpreta el contenedor `.parc` directamente: la fuente musical incluida se puede exportar por separado desde la aplicación.

## Estructura

- `format`: `practica-arcade`, `version`: `1`.
- `title`: nombre visible de la obra, separado de su identidad musical.
- `rules`: generación de las reglas competitivas (por ejemplo, `AR11`).
- `identity`: título y autor usados para calcular el código del reto, junto con el identificador de edición cuando corresponde. La identidad no cambia por renombrar o vincular el reto a otra partitura.
- `selection`: índice de la pista seleccionada o `null` para el caso automático.
- `full`: código y SHA-256 de la versión completa; `compact`: código, SHA-256, límites y secuencia de teclas de la versión compacta o `null` si no existe.
- `payload`: paquete portable validado de una única fuente musical (MusicXML, MIDI o modelo interno de Práctica), incluida su configuración de tempo, melodía principal y adaptación manual cuando exista. El paquete conserva el archivo original cuando está disponible.

## Integridad y compatibilidad

La aplicación reconstruye el reto a partir de la fuente y compara las huellas SHA-256 de los datos de juego: ataques, finales, duraciones evaluadas, notas auxiliares, teclas y acompañamiento escrito. No confía únicamente en el código corto. Si el algoritmo o las reglas ya no reproducen exactamente ambas variantes, se rechaza la importación o la reproducción como reto competitivo actual, sin sobrescribir datos existentes. Se conservan las marcas anteriores en su identidad original. Los sonidos, volumen, efectos y acompañamientos opcionales generados siguen siendo preferencias de reproducción; no cambian los datos evaluados.

Las fuentes se validan con el codec de libros portables y sus límites de tamaño. No se incluyen enlaces externos ni se necesitan envíos automáticos. Un reto importado individualmente se marca Solo Arcade; al vincularlo a una obra existente, la partitura original y sus modos Práctica/Recital permanecen intactos.
