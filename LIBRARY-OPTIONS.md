# Opciones de partituras

La misma hoja sirve para visualización por tarjetas y por lista, gestión del repertorio y selección de partitura. Los ajustes más frecuentes aparecen en filas de selección nativas, con valor actual visible. La navegación por carpetas/libros aparece solo para esas colecciones; las operaciones de gestión y lotes se despliegan bajo su propio grupo. Restablecer y Listo permanecen a la vista aunque se desplace el contenido. Las opciones se aplican inmediatamente sin cambiar los controladores de búsqueda, clasificación o metadatos.

En móvil vertical, el diálogo se presenta como una hoja inferior. En horizontal y pantallas amplias, se presenta centrado con desplazamiento interno. Se mantienen los colores de la aplicación y las áreas de interacción de 48 píxeles CSS (la casilla de compatibilidad usa la fila de etiqueta completa). Los selectores nativos preservan navegación por teclado y modos de entrada del sistema; los botones antiguos permanecen ocultos únicamente como adaptadores de los controladores existentes. El foco vuelve al botón de opciones al cerrar; la hoja bloquea el desplazamiento del fondo.

Arcade entra directamente al catálogo completo compatible. La dificultad y duración son simultáneas, opcionales y se siguen calculando sobre la melodía jugable. El orden inicial es «Recientes primero»: partidas iniciadas recientemente en Arcade del perfil activo, sin contar entrar y cancelar el vestíbulo, con récords históricos de título inequívoco y el historial general como respaldo inicial, seguida del resto por título. Restablecer recupera antes todas las piezas y el orden reciente. Los filtros y el orden Arcade se guardan en las preferencias de piano de cada perfil (también si el instrumento activo es otro), aparte de biblioteca/práctica; no se modifican la puntuación, pista reproducida, reglas del reto ni entrada de teclado.

## Guías consultadas

- [Apple Human Interface Guidelines — Menus](https://developer.apple.com/design/human-interface-guidelines/menus): comandos agrupados, frecuencia y longitud, estado actual visible, consistencia de etiquetado.
- [Apple HIG — Sheets](https://developer.apple.com/design/human-interface-guidelines/sheets): hoja centrada en una tarea y presentación adaptativa.
- [Apple HIG — Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility): controles identificables, interacción accesible y contraste.
- [Material Design 3 — Bottom sheets](https://m3.material.io/components/bottom-sheets/guidelines): modalidad, desplazamiento de contenido y presentación en tamaño compacto.
- [Material Design 3 — Chips](https://m3.material.io/components/chips/guidelines): las opciones de filtro no requieren mostrar simultáneamente conjuntos de chips si se necesita una selección compacta.
- [Android Developers — Accessibility API defaults](https://developer.android.com/develop/ui/compose/accessibility/api-defaults): tamaño táctil recomendado 48dp. La adaptación web usa 48px CSS; no equivale a una certificación nativa ni a una comprobación física.

## Prueba

`python tests/verify-library-options-chromium.py http://localhost:PUERTO/ /ruta/chrome-headless-shell`

Seis tamaños de viewport, claro/oscuro alternados, pie fijo, scroll interno, filtros y orden persistentes, catálogo directo y recientes Arcade, independencia respecto del repertorio y navegación de práctica, recital y reproductor. Se inicia un ejercicio sintético en el navegador y se abandona durante la cuenta atrás; no se prueba hardware físico.
