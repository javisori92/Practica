# Distribución automática de sistemas y escala uniforme
La ampliación anómala procedía de aplicar un tamaño mínimo de lectura distinto
a cada sistema que contenía un solo compás. El modo Partitura por sistemas
comparte ahora una sola escala base y el mismo factor de zoom y altura entre
todos sus sistemas. Si un compás excepcionalmente denso necesita más anchura,
puede desplazarse horizontalmente a esa misma escala, sin deformar los demás.

En distribución automática, MuseScore realiza primero su maquetación habitual.
Si el último sistema contiene un único compás claramente más estrecho que
los sistemas normales, se valoran redistribuciones de los últimos dos o tres
sistemas: anchura nativa medida después de la composición y presupuesto
semántico (densidad, voces, letra). El número fijo de compases por sistema no
se modifica. Se intentan hasta dos propuestas, y la nueva maquetación sólo
se acepta cuando MuseScore devuelve exactamente el mapa de compases,
sus posiciones temporales y las nuevas divisiones propuestas. Si no caben,
se conserva la composición anterior, a escala uniforme.

Los saltos explícitos del documento son la referencia preferente: se mantienen
cuando el reparto es legible. Sólo un último sistema muy desequilibrado
(menos del 58% de la anchura normal y con espacio para redistribuir)
puede motivar una adaptación, que se anuncia en el visor. No se inventan,
suprimen ni recortan compases. El archivo fuente, sus notas y sus saltos
originales se conservan; únicamente se modifica MusicXML temporal para el
visor. Los cachés antiguos de distribución automática se recalculan.

Al rotar o cambiar de anchura se vuelve a evaluar el diseño desde la fuente
original incluso si contiene saltos explícitos; el modo de número fijo de
compases conserva su distribución. La prueba de rotación 390→844→390 px
verifica reapertura real, continuidad de los compases y escala común.
