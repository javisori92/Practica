# Dificultad del repertorio y de Arcade · revisión 2

La dificultad es una estimación musical independiente de cuánto dura la obra.
Los cinco niveles son Muy fácil, Fácil, Intermedia, Difícil y Experta. Corta
(<60 s), Media (60–180 s) y Larga (>180 s) describen duración, no dificultad.
La duración usa el mapa real de tempo, incluidos cambios, y final escrito
cuando está disponible. Se excluye la cuenta de entrada de Arcade.

## Heurística reproducible
Por cada parte realmente interpretable se mide localmente:
- Velocidad de ataque (percentil 20 de intervalos reales, riesgo progresivo
  desde 1,1 hasta 10 ataques/s) y densidad (ventanas de un segundo y ataques
  por segundo de compás según tempo y métrica; no número total de notas).
- Saltos melódicos entre ataques, ponderados por tiempo disponible para
  prepararlos; repetición de alturas a intervalos rápidos.
- Subdivisiones escritas de corcheas, semicorcheas y inferiores; síncopas
  cuando un ataque débil mantiene la nota sobre el pulso siguiente, y
  proporción de subdivisiones no binarias persistentes (aproximación para
  tresillos/grupos irregulares; no se presume cada desfase MIDI un tresillo).
- Acordes y extensión del acorde por mano/pentagrama cuando el original
  identifica las manos; si no, amplitud aproximada de la parte.
- Independencia de voces/manos cuando las pistas son de una misma parte y
  sostienen sonidos mientras otra voz ataca; cambios de tempo (variación
  logarítmica del BPM). No se superponen instrumentos independientes de un
  conjunto para atribuir un acorde imposible a un solo intérprete.

Cada atributo se cuantifica entre 0 y 1 con umbrales continuos. Pesos base:
velocidad .23, densidad .14, saltos .14, repetición .08, subdivisión .11,
ritmos irregulares/síncopas .09, acordes .13 (si polifónico), independencia
.05 (si polifónico), cambios de tempo .03. Se renormalizan los pesos de
atributos aplicables. El índice final es .68 × media ponderada + .23 ×
atributo más exigente + .09 × segundo más exigente; los máximos usan
percentiles locales robustos para que una sección difícil no se diluya
en una pieza larga. Umbrales del índice: .125, .29, .47 y .68. Se escoge
la parte de mayor exigencia para la obra completa. No es una certificación
de grado musical ni una comparación universal entre instrumentos.

Arcade mide exclusivamente las notas objetivo devueltas por el mismo motor
que usa el jugador, sin incluir acordes de acompañamiento o alterar códigos,
reglas competitivas, puntuaciones ni réplicas anteriores. Las obras con
varias fuentes muestran las dificultades/duraciones disponibles, y al filtrar
sólo permiten elegir fuentes que cumplen los filtros. La selección de
dificultad y duración precede al catálogo; pueden verse todas o cambiar filtros.

## Persistencia
La migración v1→v2 sólo modifica etiquetas automáticas y revisión en el
catálogo de importadas. Se conservan notas, IDs, archivos originales, metadatos,
organización y resultados. Se mantiene una decisión manual explícita, con
normalización de antiguas denominaciones (Intermedio → Intermedia).
En Datos de la partitura se propone automáticamente el nivel y los factores
principales; se permite corregir y volver a Automática. El banco de fábrica
mantiene su nivel editorial (normalizado en nombre), y se puede personalizar
o recuperar el nivel de fábrica. Las copias portátiles admiten un campo
opcional validado difficultyOverride; los archivos anteriores siguen soportados.
Las preferencias de filtros se mantienen por usuario y no se modifican por
la elección temporal de dificultad/duración en Arcade.
