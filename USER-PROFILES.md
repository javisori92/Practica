# Usuarios: organización y accesibilidad

El acceso de usuario de la cabecera abre una hoja con el perfil en uso, los otros perfiles disponibles y un botón explícito para añadir otro. Cada perfil tiene una acción de edición/gestión con nombre accesible, y los perfiles no activos tienen una acción para usarlos. Se elimina el menú de tres puntos, sin eliminar sus operaciones.

Dentro de cada perfil se separan los datos editables, la exportación de una copia de ese usuario y la eliminación. Exportar genera el mismo JSON validado de antes, con ajustes y estadísticas y sin partituras; las copias se restauran desde un grupo global visible. La gestión conserva el instrumento y las marcas de cada perfil. El borrado sigue siendo una confirmación específica, en rojo, con posibilidad de cancelar o exportar antes de eliminar definitivamente. No cambia la lógica de almacenamiento, selección, validación de copia o eliminación.

En móvil vertical la vista es una hoja inferior, en paisaje/tablet/ordenador un diálogo centrado. Solo el contenido interior se desplaza: la cabecera y el pie de acción permanecen visibles. Objetivos de al menos 48px CSS y contraste basado en colores de la aplicación; confirmaciones compactas centradas. Editar o crear sitúa el foco en el título, no en el campo de nombre. Los controles de formulario conservan su semántica HTML nativa, y al cerrar se devuelve el foco al botón que abrió la hoja.

## Criterios consultados

- [Apple HIG — Menus](https://developer.apple.com/design/human-interface-guidelines/menus): agrupación y organización por importancia, etiquetas explícitas.
- [Apple HIG — Context menus](https://developer.apple.com/design/human-interface-guidelines/context-menus): las funciones no deben depender exclusivamente de un menú oculto.
- [Apple HIG — Sheets](https://developer.apple.com/design/human-interface-guidelines/sheets): contexto específico, acciones de cierre, regreso y finalización.
- [Material Design 3 — Bottom sheets](https://m3.material.io/components/bottom-sheets/guidelines): modalidad, contenido desplazable y adaptación al tamaño.
- [Android Developers — Accessibility API defaults](https://developer.android.com/develop/ui/compose/accessibility/api-defaults): objetivo táctil recomendado 48dp. La implementación web utiliza 48px CSS, sin alegar certificación ni equivalencia física.

## Regresión

`python tests/verify-users-sheet-chromium.py http://localhost:PUERTO/ /ruta/chrome-headless-shell`

Seis tamaños de pantalla, claro/oscuro alternados, alta y cambio de perfiles sintéticos, edición sin foco automático, exportación JSON individual, restauración de copia, cancelar y confirmar eliminación, desplazamiento interior y objetivos táctiles. No utiliza datos personales ni dispositivos físicos.
