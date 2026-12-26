# Clasificación y metadatos de partituras

La ficha de importación y la de edición son la misma hoja adaptativa, separada en datos básicos, clasificación musical, carpeta/libro/lección, instrumentos y nivel de práctica. Una lista desplegable nativa permite elegir Sin categoría, Banda sonora, Música clásica, Música popular, Jazz, Música tradicional, Didáctica/estudio u Otra categoría. Solo con Banda sonora se muestra Película; con Música clásica se muestra Periodo/estilo y sugerencias de periodos musicales. En las demás categorías se muestra únicamente el campo contextual pertinente. Los datos no aplicables quedan ocultos sin borrarse; al cambiar de categoría se recuperan.

La organización versión 1 admite la clave opcional `category`, validada con identificadores estables. El anterior texto libre `type` no se sobrescribe: si es una categoría conocida, se presenta esa clasificación; si es desconocido, aparece «Conservar clasificación anterior», con posibilidad de editarlo. Si no había clasificación pero sí película, se presenta Banda sonora; una elección explícita posterior tiene prioridad. Estilo, película, tipo, carpeta, número de lección, descripción e instrumentos conservan sus datos anteriores. No se toca el identificador de partitura, la fuente musical ni las puntuaciones al editar metadatos.

Las bandas sonoras muestran «De la película …» en una línea visual aparte, preservando el subtítulo real. Se muestra en ficha, tarjetas y lista. El buscador reconoce el nombre de la categoría y de la película; la ordenación previa «Tipo» se presenta como «Categoría» sin perder la preferencia almacenada. Las copias de usuario/dispositivo, libros y lotes llevan la nueva clave opcional junto con los datos anteriores; los archivos anteriores sin ella siguen siendo compatibles.

## Diseño

Cabecera y pie fijos, contenido desplazable interno, hoja inferior en móvil vertical y diálogo centrado en pantallas amplias u orientación horizontal. Se usa selección nativa y acciones de 48px CSS. Se agrupan campos por función sin desplegar simultáneamente campos no aplicables. Esta adaptación se basa en [Apple HIG — Menus](https://developer.apple.com/design/human-interface-guidelines/menus), [Apple HIG — Sheets](https://developer.apple.com/design/human-interface-guidelines/sheets) y [Material Design 3 — Bottom sheets](https://m3.material.io/components/bottom-sheets/guidelines); no constituye certificación nativa.

## Pruebas

- `node tests/test-score-category.cjs`: organización antigua y nueva, validación, subtítulo contextual, copia del dispositivo y libro/lote portable sin pérdida.
- `python tests/verify-score-category-chromium.py http://localhost:PUERTO/ /ruta/chrome-headless-shell`: cinco tamaños de pantalla, tema claro/oscuro alterno, importación MusicXML sintético por selector de archivo, edición, cambio de categoría, campos ocultos preservados, libro y lección, ficha/lista/tarjetas/búsqueda, exportación e importación y controles fijos. No usa partituras de usuarios ni comprueba dispositivos físicos.
