# Dificultad del repertorio y de Arcade · revisión 3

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
La migración anterior v1→v2 sólo modifica etiquetas automáticas y revisión en el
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

## Revisión 3: carga real de ambas manos

La revisión 2 escogía la mano de mayor índice y medía independencia cuando
una nota quedaba sostenida mientras atacaba la otra mano. Esto podía dar más
peso a una melodía llena de notas con un bajo de redondas que a un pasaje
que realmente exige mover ambas manos. La revisión 3 mantiene todas las
métricas anteriores para una parte monofónica, una parte sin manos
identificables y Arcade. Para una parte con dos pentagramas identificables,
calcula cada mano por separado y añade coordinación explícita; no confunde
la extensión entre las manos con la extensión de un acorde de una sola mano.

Cada ataque simultáneo de un acorde cuenta una sola vez (la extensión del
acorde sigue siendo una métrica independiente). Por mano se calcula:
- Ataques por segundo sobre el tiempo de la parte; se transforma entre
  0,55 y 4,6 ataques/s.
- Carga recurrente: ventanas de dos segundos a lo largo de toda la obra,
  con saturación de cuatro ataques por ventana. No depende del número total
  de notas ni de la duración absoluta de la pieza.
- Desplazamientos rápidos: distancia entre centros de las posiciones
  sucesivas (mediana de las alturas del ataque), ponderada por tiempo real
  disponible. Saltos frecuentes desde 2–12 semitonos y desde 0,8–4 ataques/s
  cuentan más; una redonda o acorde sostenido no obtiene esta carga.
- Coordinación: coincidencia de actividad en ventanas de dos segundos,
  proximidad temporal real de ataques (±350 ms), y proporción de ataques
  independientes frente a coincidentes (±55 ms). Una mano que sostiene
  una redonda no cuenta como una serie de nuevos ataques.

Se añade al índice máximo de las manos .12 × menor carga de ambas manos +
.10 × coordinación + .07 × movimiento rápido × actividad conjunta +
.035 × actividad de izquierda + .015 × actividad de derecha, cuando
las manos se identifican por nombre o pentagrama. La izquierda tiene un
pequeño peso adicional en el repertorio, independiente del usuario. Se
limita a 1. Los umbrales de niveles permanecen iguales. Se reduce así el
riesgo de considerar experta una partitura sólo por un bajo sostenido,
conservando los pasajes melódicos genuinamente virtuosos en niveles altos.
La ficha muestra un índice técnico de 0–100 (no puntuación de juego)
y hasta tres factores principales, incluida carga, coordinación y saltos de las manos. Las métricas internas por pentagrama permiten calibrar
más adelante con ejercicios autorizados por el profesor; no equivalen a
una clasificación oficial. La independencia tradicional sigue aplicándose
cuando no se pueden identificar dos pentagramas separados.

Migración v2→v3: las obras importadas automáticas se recalculan sin
modificar notas, identificadores, originales, organización ni puntuaciones.
Los registros v2 con ajuste manual explícito y los niveles de fábrica no se
modifican. Las decisiones manuales de versiones más antiguas se preservan
con la normalización histórica, como antes. La copia de seguridad y el
formato portable no requieren cambios. La ley de dificultad Arcade,
duración y competición no cambian.

Pruebas contrastivas sintéticas a 100 BPM: corcheas en MD + redondas o
acordes sostenidos MI 0,254 (Fácil); misma MD + corcheas con saltos MI
0,668 (Difícil); mismo ritmo MI repetido sin saltos 0,387 (Intermedia);
MD negras + MI corcheas con saltos 0,610 frente a MD semicorcheas juntas +
MI redondas 0,511. Las octavas simultáneas elevan una textura de 0,254 a
0,311 (Intermedia). La misma actividad saltada en la izquierda obtiene
0,500 frente a 0,485 cuando está en la derecha. La repetición triple de la textura exigente conserva el
índice aproximadamente 0,669 y cambia únicamente la duración. Ambos extremos (calmo y
virtuoso) también se prueban. Son ejemplos de la heurística, no ejercicios
calibrados sobre interpretaciones de alumnos reales.

### Anclajes pedagógicos aportados por el profesor
La mano izquierda tiene además una referencia progresiva, no una regla
rígida, que distingue una redonda sola, acordes sostenidos en redondas o
blancas, negras/corcheas, corcheas en arpegios con recorrido superior a una
octava y semicorcheas con desplazamiento amplio. Se mide el recorrido de
las posiciones sucesivas en una ventana móvil de cuatro negras: permite
reconocer una subida de arpegio hecha con saltos pequeños. El umbral es más
de 12 semitonos; no se atribuye ese recorrido a un acorde simultáneo. Se
mide la proporción temporal de cada textura sobre la parte entera, con
una rampa de cobertura: aproximadamente 10–64 % para ritmos frecuentes,
12–62 % para semicorcheas amplias, y 12–55 % para acordes sostenidos. El
tempo real modula el peso. Estos límites son heurísticos y no identifican
la digitación real del músico. El índice final es el mayor entre el cálculo
conjunto anterior y el anclaje de la textura de izquierda; no elimina una
exigencia mayor en derecha. Con la misma MD de negras, a 100 BPM, las
cinco texturas dan Muy fácil 12/100, Fácil 19/100, Intermedia 32/100,
Difícil 52/100 y Experta 72/100; una aparición aislada de una figura breve
no produce el mismo ascenso. Una MD de corcheas aun con una MI de redondas
puede legítimamente resultar Fácil (25/100), ilustrando por qué estos
escalones no sustituyen el análisis global. Se preserva la importancia de
tempo, síncopas, octavas/dobles notas, densidad, movimiento, repetición y
coordinación, y no cambian las reglas de Arcade.

### Instrumentos monofónicos
Además de todos los criterios melódicos anteriores, se añade hasta .07 por
alternancia de duraciones/intervalos de ataque (por ejemplo corchea y dos
semicorcheas, o figuras con puntillo). Se compara el ritmo escrito en negras
para no confundir un cambio de tempo con una alternancia de figuras. La
fuente original identificada por timbre, etiqueta de partitura o nombre
reconocible de parte puede ajustar el peso: viento metal hasta .12 adicional
por saltos de registro en movimiento real, y voz hasta .10 por saltos y
.08 por amplitud robusta del registro escrito (percentiles 5 y 95, 9–25
semitonos). Si no hay identificación, se aplica sólo la parte genérica.
No se infiere que una nota sea alta o baja para una persona concreta ni se
presume su tesitura, embocadura o digitación. Transponer toda la voz una
octava conserva el índice al mantenerse sus intervalos y rango relativo.
En pruebas sintéticas con tempo y densidad iguales, metal en movimiento
conjunto 28/100, con grandes saltos 59/100, con saltos y alternancia
rítmica 80/100; voz rango estrecho 27/100 y rango amplio con saltos
65/100. El cálculo Arcade sigue exactamente las métricas v2 de su melodía.
