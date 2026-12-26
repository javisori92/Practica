# Dificultad del repertorio
El nivel de una partitura importada era un dato derivado escrito únicamente al
importar un archivo o un lote/libro. Abrir la aplicación recuperaba el nivel
guardado sin recalcularlo. Por eso las partituras antiguas no seguían cambios
anteriores del clasificador.

La revisión 1 centraliza, sin ampliar su alcance, el mismo criterio vigente:
- Intermedio si alguna pista contiene más de 90 notas o una figura dura menos
  de medio pulso de negra.
- Fácil para el resto de partituras válidas.

Al abrir Práctica, cada pieza del catálogo local de importaciones que no
contiene una revisión actual recibe el nivel recalculado y el marcador
difficultyRuleVersion. Se escribe el catálogo completo una sola vez; la
revisión comparte la escritura con la etiqueta. No se toca el banco de fábrica
ni los IDs, notas, títulos, archivos originales, carpetas, grabaciones ni
resultados. Una copia de repertorio antigua restaurada también se actualizará.
Los registros no válidos y marcadores manuales/anteriores de revisión superior
no se modifican. Si el almacenamiento falla o el catálogo no se puede leer,
se conserva el contenido anterior y se reintenta en otro arranque.

No se añade una escala de cinco niveles, ni se afirma medir la complejidad
interpretativa: la regla es una clasificación rápida y limitada.
