## 1.1.246

- Al exportar o guardar una edición compatible, Práctica actualiza una copia del MSCZ de MuseScore 4. Puede conservar los identificadores, la maquetación y los recursos originales al corregir alturas, plicas, cifrados existentes, títulos, indicaciones de tempo y saltos.
- Si la edición cambia la estructura o no se puede asociar con seguridad, se regenera el MSCZ al exportarlo y se intenta recuperar el estilo original. Conviene comprobar la paginación.
- Las partituras nuevas usan una plantilla de estilo local sin música. El editor permite descargar directamente el PDF desde el menú de exportación.

## 1.1.245

- Adaptar partitura para piano y voz con cuatro niveles, inversiones, arpegios y silencios comunes. Se abre una copia editable y se conserva la obra original.
- Exportación directa del MSCZ sin editar en el editor de piano. Se conservan las exclusiones de pedal automático al adaptar y se abre la exportación de vídeo al primer toque.

## 1.1.244

- Arcade: aplica la calibración táctil guardada solamente cuando está activada; conserva el reloj de sonido y los criterios de ataque, duración y racha.
- Arcade: compensa de forma conservadora retrasos excepcionales de salida de audio cuando se verifican marcas de tiempo fiables. Mantiene el comportamiento habitual y no guarda una marca parcial si se pierde la sincronización.

## 1.1.243

- Arcade: dimensiones del teclado independientes del registro de cada canción y de la fase de carga; altura recalculada antes de jugar.
- Arcade: todas las canciones requieren pulsar «Empezar» tras la preparación, incluso con audio en caché o sin barra de carga.

## 1.1.242

- Editor: selector de intervalos con dos ruedas de segunda a décima, cualidades compatibles y modo por semitonos.
- Reproductor simple: barra de carga de audio basada en el trabajo completado; las fases sin medición disponible se muestran como indeterminadas.
- Guías de piano: representar la altura escrita de las notas utilizadas en ambas claves, con líneas adicionales sin cambios ficticios de octava.
- Reproductor continuo: conservar los cifrados de inversión escritos en todas las vistas y mejorar la separación de sistemas.

## 1.1.241

- Editor: «Transportar» desplaza la selección existente. «Añadir intervalo» crea notas simultáneas arriba o abajo con nombres y escritura diatónica correctos; la octava pasa al nuevo menú y se conservan las notas y manos originales.

## 1.1.240

- Pedal interpretativo compartido en editor, práctica, reproductores y Arcade; visualización diferenciada y exclusiones por compás conservando la notación y las indicaciones escritas.
- Recuperación del reloj de audio tras bloquear o reactivar la pantalla, conservando el punto de escucha.
- Vista previa MuseScore compatible con cifrados de inversión; desplazamiento continuo de cursor y pentagrama con interpolación musical.
- Guías del teclado con referencia al do central y rangos de claves continuos; orden derecha–izquierda de las pistas de piano.

## 1.1.239

- Páginas y sistemas editables con zoom, orden instrumental, texto de tempo, calderones, cifrados y formato de impresión de piano.

## 1.1.238

- Selección por rectángulo, manos de interpretación, edición independiente de intervalos, grupos irregulares directos, plicas, voces y ligaduras al pegar.

## 1.1.237

- Lectura y seguimiento más estables, cifrado y letra en copias para imprimir, metrónomo vectorial, pausa de Arcade y renovación del pedal al enlazar compases.

## 1.1.236

- Análisis armónico con índices y recorridos ordenados. Un límite de decodificación por contexto protege los conjuntos. Revisión de precisión, pedal y acompañamiento.

## 1.1.235

- Perfiles Fiel, Natural y Concierto en Sonido, con ajustes de expresividad, resonancia y rubato. El análisis de volumen se distingue por perfil.

## 1.1.234

- Ataques y finales por instrumento, vibrato progresivo en notas largas y decaimiento de guitarra con las propias muestras. Se respetan los eventos MIDI interpretados.

## 1.1.233

- Balance del acorde según la voz principal. Fraseo de apoyaturas, resoluciones, notas de paso y respuesta, con rubato moderado en sucesiones rápidas.

## 1.1.232

- Resonancia selectiva del piano, decaimiento según el registro y la posición del CC64, liberación progresiva y control de acumulación de graves en el pedal automático.

## 1.1.231

- Bucles calibrados para 302 muestras de viento, cuerda y órgano. Menos eventos de volumen en el motor completo y espacio reservado a las notas.

## 1.1.230

- El reproductor simple prepara las intensidades reales que necesita la obra. Los conjuntos recuperan capas dinámicas bajo demanda sin bloquear el inicio ni sacrificar la muestra base de cada instrumento.

## 1.1.229

- Práctica conserva la fuente rítmica escrita en las adaptaciones a instrumentos monofónicos, incluso al doblar octavas. Las figuras, silencios, tresillos, puntillos, barras de unión y ligaduras de unión de la voz seleccionada no se regeneran. Las reducciones de piano separan las voces escritas de la mano elegida. MIDI mantiene ataques y duraciones; no contiene una notación gráfica original.
- Transporte opcional a Do mayor / La menor también para piano, preservando ambas manos, acordes, claves, acompañamientos y datos de reanudación; el original no cambia.
- Para viento con acompañamiento en la misma partitura MuseScore/MusicXML o MIDI multipista, nuevo modo Tocar con acompañamiento: solo suenan las pistas acompañantes mientras avanza la partitura del solista a un tempo regulable; sin micrófono, grabación, puntuación ni registros.

## 1.1.228

- El reproductor simple muestra solo las filas cercanas a la pantalla y mantiene la cola entera. Incluye posición en la cola, navegación con flechas, Inicio y Fin, y búsqueda por palabras.
- En el reproductor simple, los conjuntos se preparan sin generar la partitura combinada. La selección de instrumentos y la mezcla se mantienen.
- Práctica recupera la parte, los compases y el transporte al continuar desde Inicio. Las armaduras muestran las dos tonalidades relativas. Las copias incluyen el transporte y admiten el tempo decimal de la partitura.
- Partituras permite combinar título, autor y carpetas en la búsqueda y limpiarla sin perder la selección de carpeta. Se agilizan el recuento en subcarpetas y los récords de Arcade.
- Corregida la desaparición intermitente de Usuarios al iniciar. Se limita la precarga del editor en conexiones lentas y dispositivos de poca memoria.

## 1.1.227

- Catálogo y búsqueda más ágiles, actualización parcial del teclado y del reproductor, desplazamiento del editor y marcadores de Arcade optimizados.
- Lectura por lotes de los metadatos de partituras antiguas. Se evita reconstruir el catálogo al abrir una pieza.
- Correcciones en móviles pequeños para los controles de reproducción, la elección de piano y los botones de ajustes. Iconos distintos para las ayudas de lectura y la configuración de reproducción.

## 1.1.226

- Práctica monofónica con selector de pista adaptable, ajuste al registro y transporte opcional a Do mayor escrito o La menor. Lectura de la armadura inicial MIDI.

## 1.1.225

- Comprobación de versión por lectura parcial durante la instalación. Pruebas de actualización y apertura del editor sin conexión.

## 1.1.224

- Ajustes de almacenamiento con limpieza selectiva de audio, partituras renderizadas y análisis. Reserva de espacio para datos personales.

## 1.1.223

- El editor de piano y sus tres hojas de estilo se cargan bajo demanda o con Inicio inactivo. Las aperturas concurrentes comparten la descarga y se mantiene la instalación sin conexión.

## 1.1.222

- Captura monofónica con reloj de audio y ruta de compatibilidad. Verificación espectral de octavas agudas y graves con fundamental débil.

## 1.1.221

- En partituras grandes se dibujan las celdas de pista próximas al área visible y se agrupan las miniaturas. La regla conserva todos los compases y el piano roll limita antes las notas visibles.

## 1.1.220

- Arcade localiza las barras visibles con un índice temporal, reutiliza partículas y accede directamente a cada tecla.

## 1.1.219

- La normalización y la codificación WAV del reproductor simple se ejecutan en un Worker. Se transfieren los canales sin duplicar la memoria y se cancela el trabajo obsoleto.

## 1.1.218

- La reproducción de la grabadora y la pausa de la guía siguen el reloj audible. La práctica reajusta la latencia ante cambios persistentes de salida. La prueba de cursor utiliza el mapa de tempo con rubato.

## 1.1.217

- La evaluación en directo reconsidera los ataques ambiguos de notas repetidas con el criterio de la evaluación final, incluidos los acordes.

## 1.1.216

- Reproductor simple. Los MIDI originales y las canciones largas arrancan en cuanto está listo su propio audio. La precarga de la cola continúa durante la escucha. Dos ejercicios breves de hasta 25 segundos pueden seguir preparándose juntos para mantener la transición con la pantalla bloqueada.
- Se reutiliza el WAV sin pérdida en el dispositivo con una caché de hasta 96 MiB. La clave incluye el usuario, la pieza, la interpretación y los ajustes de audio. La primera escucha conserva la síntesis completa y la normalización.
- El botón Siguiente puede usar la primera canción preparada sin esperar al resto de la cola.
- La letra y su interruptor quedan sobre la barra de tiempo en el reproductor simple. Arcade prescinde de la letra sin eliminar los datos del MIDI.

## 1.1.215

- Arcade abre el piano mientras prepara el MIDI. «Afinando instrumentos» muestra el avance según la lectura del banco, los bloques de audio recibidos y las fases del motor. El porcentaje indica trabajo completado. La cuenta atrás espera a que pulses «Empezar».
- Se descarta la preparación pendiente al salir, girar el móvil o enviar la app a segundo plano antes de empezar. Una partida en curso conserva la pausa.
- Las preferencias se consultan sin volver a procesar todo el historial cuando los datos no han cambiado. El catálogo reutiliza los récords durante el dibujo de las filas y el teclado agrupa los cambios de tamaño por fotograma.
- Pruebas actualizadas para la guía de práctica, la lectura de partituras, las claves, los acordes, la biblioteca y la carga MIDI.

## 1.1.214

- Los editores de melodía Arcade y MIDI utilizan siempre MS Basic recomendado (compatible), sin descargar ni renderizar el banco completo en memoria para la preescucha. La reproducción de juego y del reproductor conserva su motor y los MIDI originales y cambios guardados permanecen intactos. Se mantienen los ataques vinculados, la selección de pistas, el tempo, el volumen y el pedal disponible en la preescucha compatible.

## 1.1.213

- Los MIDI originales SMF 0/1 con reinicios iniciales GM1 y Roland GS se importan sin descartar datos musicales. Se conservan los mensajes y bytes de la fuente; otros SysEx siguen protegidos.
- La edición de la pista principal automática se refleja al jugar; las barras Arcade personalizadas vinculadas siguen sus notas de origen conservando ajustes visuales y se comprueba que no se superpongan.
- Los MIDI se editan y clasifican también desde Partituras y Editor > Repertorio, con título, autor y subtítulo independientes del archivo original. El editor reproduce el flujo nativo con MS Basic y respeta los controles originales.
- Arcade: botón Jugar prioritario, opciones secundarias plegadas y teclado táctil móvil fijo de 12 teclas blancas, con melodía centrada y todas las teclas con el mismo estilo.

## 1.1.212

- Arcade conserva dos segundos adicionales de cola sonora antes de los resultados. La puntuación se cierra en el mismo instante que antes, sin nuevos ataques. MS Basic MIDI deja liberar pedales y notas pendientes al final y consume la reverberación, con fundido final suave si queda sonido; el archivo original y el reproductor simple no cambian.

## 1.1.211

- Editor MIDI directo independiente del editor Arcade: cambiar altura, posición y duración de notas existentes por pista, con desplazamiento preciso sin cuantización por defecto, deshacer/rehacer y almacenamiento no destructivo. Solo se modifican los pares de eventos de las notas seleccionadas; se preservan el fichero original, los restantes mensajes, los controles y los datos de tempo y letra. Los cambios se oyen en Arcade y el reproductor simple; se guardan y verifican en .parc y libros portables. Se rechazan cambios que romperían vínculos de notas o controles expresivos específicos.

- Letra MIDI sincronizada tipo karaoke en dos líneas, con resaltado gradual de sílabas, marco lila compacto y ajuste al ancho en Arcade y reproductor simple. Arcade conserva Mostrar letra desactivado por defecto; no modifica la música ni su sincronización.

## 1.1.210

- MIDI originales de Arcade: disponibles también en el reproductor simple, con todas las pistas y controles originales, no como partitura reconstruida. Se conservan las colas y la normalización del reproductor.
- Cambiar pista principal desde Arcade o la ficha de biblioteca sin volver a importar. El editor Arcade puede crear una melodía personalizada vinculando ataques del MIDI original; los ajustes visuales, los récords anteriores y el archivo original permanecen independientes. La melodía personalizada viaja en el formato .parc.

## 1.1.209

- iPhone: el sonido en directo usa MS Basic compatible. iPhone/iPad: ruta de salida simplificada con protección de nivel. Los MIDI exclusivos de Arcade conservan sus mensajes originales y se renderizan con MS Basic completo en un Worker antes de comenzar la partida, evitando AudioWorklet en estos dispositivos. Si la preparación no puede completarse, se avisa y se utiliza acompañamiento compatible aproximado. Se conserva el formato y el contenido de todos los archivos.

## 1.1.208

- Arcade admite importar MIDI original exclusivamente como reto, sin reconstrucción MusicXML ni límite gráfico de páginas. El acompañamiento SMF 0/1 usa canales persistentes FluidSynth/MS Basic completo y conserva mensajes de control, panorámica, bend, programas, pedal, expresión, efectos MIDI, percusión y tempo. La melodía seleccionada se toca al piano; las notas de otras pistas se conservan. Letra MIDI opcional, fuente original y configuración portables en .parc. No se aplica humanización del acompañamiento original. Se avisa si el motor completo o los bancos requeridos no están disponibles.

## 1.1.207

- La primera escucha prepara hasta dos canciones. Después se precargan hasta cuatro, con presupuesto de audio en memoria, cancelación de trabajos obsoletos y renderizado de una sola obra a la vez.

## 1.1.206

- Copiar, cortar, pegar, trasladar y repetir notas conserva la intensidad MIDI original. Las figuras vinculadas mantienen sus protecciones.

## 1.1.205

- El reproductor descarta las precargas de otra cola, adapta la carátula al girar y recupera la posición al volver a la página.

## 1.1.204

- Arcade entra en pausa al girar el móvil. Vuelve a vertical y pulsa Continuar para retomar la misma partida. Ajustes de teclado a 320 px, contraste, puntuación, mensajes MIDI y zoom del editor de melodías.
- El reproductor simple prepara bloques de hasta cuatro canciones consecutivas en un mismo audio local. El salto dentro del bloque funciona aunque el navegador suspenda JavaScript. La preparación inicial puede tardar más. Los límites de duración, formato y memoria pueden acortar los bloques. Entre bloques se necesita que el sistema permita continuar la reproducción.
- Nombres de nota por parte y pentagrama, con espacio adicional para los acordes densos. Ajustes en la búsqueda, los controles de sesión, Vista y ayudas, la altura del piano y la vista Mixta.
- Editor y grabadoras con controles adaptables, apertura de Guardar tras importar .record, mejor contraste y más espacio útil en pantallas bajas. Mejoras en Mis interpretaciones, Récords y Ajustes con texto ampliado.

## 1.1.203

- Reproductores y editor: seguimiento de la voz melódica por contexto, registro, continuidad y ritmo. Equilibrio automático y acotado entre melodía y acompañamiento, sin sustituir el mezclador ni las dinámicas expresamente indicadas.
- Rubato de frase suave y ligado al contorno e intensidad tonal mediante un solo reloj reversible para audio, cursor, repeticiones, búsqueda y metrónomo. Mantiene duración total y respeta tempo escrito y MIDI interpretado. No cambia Práctica, Arcade ni la compensación de latencia de MS Basic completo.

## 1.1.202

- Reproductor continuo de piano en ordenador: los nombres de nota se dibujan sobre la misma maquetación nativa, con ajuste tipográfico local y sin ampliar globalmente la separación entre pentagramas; acordes densos admiten una segunda columna local. Se conserva el cursor y se evita recortar la mano izquierda.
- Legato de motivos rítmicos repetidos en editor y reproductores: las articulaciones escritas tienen prioridad; articulación sonora local, sin editar la partitura ni desplazar ataques, sin cambiar mezcla, tempo, Práctica ni Arcade.

## 1.1.201

- Primera fase de fraseo musical automático: curvas suaves, motivos repetidos/transportados, aproximación tonal y límites de frase; solo Reproductores y Editor. Respetar matices, reguladores y MIDI interpretado. Sin modificar ataques, tiempos, pedal ni puntuación; Práctica y Arcade conservan su motor anterior.

## 1.1.200

- Interpretación expresiva común del editor, Escuchar, Arcade y acompañamientos de Práctica/Recital. Análisis armónico independiente por piano y respeto de las articulaciones, velocidades MIDI, matices y pedal originales; el pedal puede ser automático, solo escrito o desactivado sin alterar la partitura.
- Normalización de canción completa activada por defecto, con objetivo equilibrado de −16 LUFS, suave −18 y alta −14; ganancia fija, máximo +12 dB y protección de pico. Se conserva la mezcla de instrumentos y la dinámica; no se normaliza cada pista por separado.
- Medición integrada de la sonoridad y estimación de pico real en PCM del reproductor simple y de la interpretación original. En el editor y reproductor con muestras compatibles, análisis previo acotado y reutilización de muestras ya decodificadas; si la obra es extensa, el motor completo está en tiempo real o hay percusión/muestras no disponibles, se emplea una estimación conservadora con protección de salida. La protección en vivo no es una certificación de dBTP en todas las rutas externas.
- Ajustes de sonido comunes: normalización, intensidad, interpretación expresiva, pedal y recordar análisis; caché limitada, invalidación al cambiar obra/mezcla/tempo/ajustes. Medidor de pico de salida general en el mezclador, sin usar el micrófono.
- Se mantiene la reproducción original de MuseScore con pedal solo escrito y expresión automática desactivada cuando es compatible; las transformaciones emplean el procesamiento en tiempo real. Corrección del atributo dynamics individual de MusicXML en el editor.

## 1.1.199

- Mezclador en el transporte del editor con canales por pista, silencio, solo y salida general. Pulsa un porcentaje para restablecerlo. La mezcla se guarda en la obra y se aplica al reproducirla.
- Lectura del volumen MusicXML, de los controles de volumen y expresión MIDI y de los niveles disponibles en los ajustes de audio de MuseScore. Al convertir a partitura se toma el nivel inicial de cada canal MIDI.
- Selecciona y arrastra sobre una pista para marcar pulsos. Copia o corta, toca el punto de destino y pega añadiendo una voz o reemplazando el fragmento. La regla sigue marcando compases completos en todas las pistas.
- Tijeras y Ctrl/Cmd+X para notas, fragmentos y compases. Se bloquean recortes que romperían figuras protegidas o ligadas.

## 1.1.198

- Reproductor simple en el catálogo y en los ajustes de reproducción. Lista, búsqueda, favoritas, cola, aleatorio, repetición y controles multimedia del dispositivo.
- La obra se prepara en audio local con el banco compatible para reproducirla sin depender del dibujo de la partitura. El funcionamiento en segundo plano depende del sistema.
- Carátula predeterminada y fotos personalizadas por usuario y obra. Recorte cuadrado, desplazamiento y zoom editables guardados en el dispositivo.

## 1.1.197

- El reproductor permite escuchar todos los instrumentos o una selección por obra, con una mezcla independiente de la práctica. El teclado puede centrarse en el registro de un instrumento.
- Acceso a barras, partitura continua, por compases y completa desde los ajustes de reproducción. Opciones para continuar en segundo plano y mantener la pantalla encendida según disponibilidad del dispositivo.
- MS Basic completo toma como referencia la salida de audio con latencias largas, agrupa la ordenación de eventos de síntesis y admite un ajuste de imagen en el reproductor y el editor.

## 1.1.196

- El editor lee el tempo de la obra completa al cambiar de pista y utiliza las mismas indicaciones para la barra, la regla y la reproducción.
- La indicación metronómica abre el panel Metrónomo. Permite escribir el tempo, subir o bajar un pulso, marcar el ritmo a toques y elegir figura, puntillo y posición del cambio.
- El panel mantiene visibles los botones de cierre y aplicación en móvil. Configuración de la partitura dispone de desplazamiento interno.

## 1.1.195

- MS Basic compatible conserva una capa de muestras por instrumento en partituras multipista. Cuando falta espacio, prioriza los timbres sobre capas adicionales de intensidad y estéreo.
- Se detecta y recorta el silencio inicial de las muestras para que se oigan las notas cortas incluso al cambiar su altura.

## 1.1.194

- El editor multipista reproduce la percusión de MusicXML con las mismas asignaciones MIDI que Práctica. Al tocar su nombre se abre la mezcla. Los golpes sin correspondencia MIDI se omiten con aviso.
- El estado de reproducción del borrador distingue MS Basic completo y compatible.

## 1.1.193

- En móvil el menú de herramientas se centra y deja espacio para el pie del editor y los gestos del sistema. En horizontal con poca altura reparte las cinco opciones en dos columnas.

## 1.1.192

- El menú de tres puntos del editor reúne cinco secciones con navegación de vuelta. El título abre las acciones de archivo y el acceso a la melodía Arcade.
- La barra cambia al seleccionar notas o compases y distingue Barras de Partitura. Incluye iconos nuevos, accesos personalizables y ayuda de teclado.
- El inspector reúne intensidad, matices, duración individual y herramientas de selección. Transponer permite probar la primera nota y aplicar intervalos u octavas.
- Los ajustes de cada pista agrupan instrumento y mezcla. Los cambios de tonalidad, compás y navegación se pueden iniciar desde los compases.
- En Visualización se puede activar el carril de intensidad MIDI. Cada trazo se deshace como una sola operación.
- La expresión automática respeta las pistas con tomas MIDI grabadas y evita aplicar el pedal de respaldo a pasajes cromáticos densos sobre bajo sostenido.

## 1.1.185

- Práctica y reproductor en continuo: el fondo y degradado de las claves fijas cubren toda la altura musical, incluidos el pentagrama inferior y los nombres al desplazar una vista previa.
- Los nombres de notas usan ajustes locales de tamaño y posición. La geometría sin nombres es la referencia; solo se acepta una redistribución nativa pequeña cuando resuelve colisiones, conservando el tamaño de las figuras incluso con zoom. Si la densidad excepcional supera el espacio razonable, se evita deformar la partitura.
- Editor: seleccionar notas en la partitura sitúa el cursor de reproducción en el mismo tiempo escrito en todas las pistas y el piano roll, también con selección múltiple.
- Al editar la notación, la vista previa anterior permanece visible hasta sustituirse por el nuevo grabado; se conserva el desplazamiento y se muestra «Actualizando vista previa…». Durante la actualización se bloquean las zonas de toque antiguas para evitar modificar una nota equivocada.
- La selección contextual permite quitar barras dobles, repeticiones, casillas, ligaduras completas o enlaces de unión inequívocos, matices, reguladores y articulaciones compatibles. Elimina las parejas estructurales sincronizadas y mantiene el resto de la música; Deshacer restaura la marca.
- Selecciona uno o varios compases para añadir casilla 1ª o 2ª de repetición directamente desde Partitura.
- Cambios de tonalidad y compás desde el compás seleccionado en Partitura o Barras. Armadura escrita de la pista actual o cambio global respetando la transposición instrumental; el compás cambia de forma atómica en todas las partes hasta la siguiente indicación. Se rechazan cambios que recortarían notas o invalidarían vínculos.
- Reproducción del editor: cursor compuesto en una capa ligera independiente, posición compartida entre notación, pistas y piano roll, interpolación visual acotada al reloj de salida y controles de transporte actualizados con menor frecuencia. La programación de audio y los saltos de repetición siguen el reloj original.

## 1.1.184

- Nombres de notas: solo aparecen en los ataques, no en las continuaciones de ligaduras de unión. Las nuevas notas de un acorde mixto conservan su nombre.
- Partitura por sistemas: activar u ocultar los nombres conserva la geometría, los compases y la escala de la notación. Se usa el estilo de lectura continua y ajuste local del texto; en densidades extremas se evitan solapamientos sin forzar una nueva maquetación.
- Los nombres tienen prioridad sobre los matices que interfieren debajo del pentagrama; los matices se desplazan visualmente cuando hay espacio y se restauran al ocultar nombres.
- Pedal: Ped. al inicio, línea continua con pico angular en cambios inmediatos y gancho final. Se proyecta en la vista escrita cuando la correspondencia temporal puede verificarse, sin modificar la música ni el archivo original. El PDF conserva el grabado nativo.
- Título de partitura: proporción predeterminada de MuseScore, 22 pt por 1,75 mm de espacio de pentagrama, también en el visor interno.

- Editor: la columna para añadir compases al final ocupa aproximadamente la mitad y se distingue mediante gris adaptado a la apariencia.
- Crescendo y diminuendo: selección de una o varias notas o de compases completos consecutivos; los extremos se anclan en el tiempo real de MusicXML para evitar reguladores truncados en MuseScore.
- Salto de página en la barra seleccionada (Ctrl/Cmd+Intro o botón); se conserva en todas las partes. Las páginas de partituras propias o repaginadas que superan el 60 % del área musical se justifican verticalmente en la vista previa, PDF y exportación MuseScore, solo cuando se verifica que los compases y sus tamaños no cambian.

## 1.1.183

- Título, subtítulo y autor sincronizados entre Editar datos, el editor y las páginas de partitura y PDF. La creación incluye subtítulo opcional, título centrado y autor alineado a la derecha. Se conservan las notas y el original importado; también se proyectan los encabezados actualizados de MuseScore.
- Los cambios de datos de una partitura mantienen la identidad de su reto Arcade.
- Piano roll: se elimina la fila vacía de silencios; los silencios escritos se mantienen en el pentagrama y el pedal conserva su carril.

## 1.1.182

- Editor: la vista de partitura y el MusicXML guardado completan los huecos temporales con silencios, incluidos los compases y pentagramas vacíos. Se preservan las notas, voces, silencios escritos y la anacrusa opcional.
- Las ligaduras de unión se representan como una sola barra continua en el visor superior de pistas, sin unir ataques repetidos independientes.
- El visor nativo de partitura detecta cruces reales de ligaduras y solicita una maquetación alternativa al motor gráfico únicamente cuando mejora la separación. Conserva la música y las indicaciones originales.
- Se pueden dibujar notas directamente a través de barras de compás y repetir con R figuras y acordes ligados, conservando su duración y sus ataques. Deshacer restaura la edición completa.

## 1.1.181

- Arcade: el jugador siempre suena a piano, también cuando toca una melodía creada a partir de otras pistas. Se conservan las alturas, ataques, duraciones y asociaciones originales; solo se omiten los eventos vinculados del acompañamiento.
- Mezcla exclusiva de Arcade: se reduce la atenuación de las pistas de fondo, se acerca su nivel al piano y se recupera el nivel durante pausas de la melodía. Se mantiene la expresión escrita y el limitador de salida, sin afectar a otros modos.

## 1.1.180

- Modo noche: panel de puntuación personal, niveles y favoritos del repertorio, controles de ajustes y ambos editores con fondos y contrastes adaptados. El papel musical y el modo día se conservan.
- Partituras: buscador a la izquierda y Añadir a la derecha en la misma fila, también en móvil.
- Melodía Arcade de partituras multiinstrumentales: se escribe la clave, armadura y compás inicial una sola vez; se conservan los cambios reales. Se eliminan las redundancias de la pista generada en la representación de versiones anteriores sin alterar el original guardado.
- Editor: carril de pedal visible únicamente en pistas de piano, incluida la parte de un solo pentagrama. Se conserva el comportamiento sonoro previo. Pie de información del editor Arcade más fino en tablets táctiles, respetando texto y zona segura.
- Deshacer y rehacer recuperan una selección múltiple perdida al pulsar fuera de ella, sin modificar las notas ni crear una edición musical. Los botones Seleccionar y Nota reflejan su estado real al activarlos o desactivarlos.

## 1.1.179

- Editor (normal y Arcade): el desplazamiento del trackpad se recupera inmediatamente aunque Safari no emita el final de un gesto de zoom. Los gestos mantienen el anclaje y los dos ejes en ambos visores; se comprueba en Chromium y WebKit.
- Editor de partitura: arrastre de notas individuales, grupos y acordes entre compases, incluidas las áreas con silencios reemplazables. Si la figura cruza una barra de compás se divide mediante ligaduras de unión, conservando el ritmo y un solo ataque por nota. Desplazamiento horizontal automático en el borde del visor.
- Plicas: las notas de una misma mano, ataque y duración se reagruparán en un acorde cuando sea seguro. Las voces con distintas duraciones o notación original protegida se conservan; las partituras anteriores permiten una reparación explícita y reversible.
- Guardar una partitura existente conserva el mismo registro, su ubicación, las preferencias y los resultados. Solo Guardar como crea otra entrada. Se publica la nueva revisión de notación de manera atómica y se conservan las versiones Arcade vinculadas.
- El visor multipista mantiene su posición vertical y la pista activa al seleccionar compases, también en las pantallas táctiles.

## 1.1.178

- Editor de partitura: selección de notas, compases y barras en el visor nativo, con ligadura de expresión, staccato, tenuto, acento, dinámicas, reguladores, barras normal/doble/final/repetición y salto de sistema con Intro. Se guardan en MusicXML, respetan estructura y se escuchan en la audición del editor. Repeticiones y saltos se sincronizan en todas las partes.
- Nueva partitura: Autor debajo de Título, guardado en MusicXML y repertorio, opción Nuevo libro… desde la creación o los datos de la pieza, sin crear libros al cancelar.
- Repertorio en lista: Nivel y Duración en columnas independientes con sus filtros existentes.
- Arcade de ordenador: teclado del ordenador por defecto (teclas físicas españolas), registro de doce teclas blancas, proporciones realistas y laterales atenuados; entradas táctil, PC y MIDI diferenciadas, con récords separados. MIDI solo en navegadores compatibles.
- Vista previa de práctica: teclado de aproximadamente un tercio, nombres centrados, dos tercios para barras; no se modifica la práctica activa.
- Solo notas: acordes exigen mantener todas las alturas simultáneamente, con tolerancia natural entre ataques y sin penalización de ritmo. En reconocimiento polifónico, la detección de acordes usa los intervalos reales estimados por el modelo, en lugar de sumar ataques.

## 1.1.177

- Editor de partitura: arrastre de la duración entre compases, dividido en figuras y ligaduras de unión de MusicXML, con una sola barra y ataque sonoro. Las ligaduras ambiguas, acordes y elementos protegidos se mantienen intactos.
- Pista gráfica de pedal de resonancia en la parte inferior del piano roll, editable con barras y respetando el pedal escrito en la partitura.
- Selección de la pista completa, Ctrl/⌘+A, flechas de semitono y Mayús+flechas de octava. Mayús+clic selecciona ambas manos del piano; las pistas no activas son referencias de lectura.
- Numeración franco-belga por defecto (Do3 central), científica configurable en Ajustes; marcado visual del Do central sin modificar alturas musicales, MIDI ni MusicXML.
- Accesos rápidos contextuales ±8ª para desplazar, y +↑8/+↓8 para duplicar en pistas polifónicas; Arcade mantiene solo desplazamiento visual sin modificar el sonido original.
- Trackpad: gesto de desplazamiento horizontal y vertical según el panel; zoom mediante pellizco o Ctrl/⌘+rueda.

## 1.1.176

- Creación de partituras: formación de varios instrumentos desde el inicio (incluido piano y voz), compás con dos ruedas de 1–12 y denominadores 1/2/4/8/16, armadura de −7 a +7 con tonalidades relativas informativas y Tap Tempo. Se conservan el piano solo, cuatro manos y los instrumentos transpositores.
- Editores de partitura y Arcade: herramientas junto al nombre de pista en escritorio, filas de teclas blancas claras y negras oscuras también en modo noche, nombres actualizados durante el arrastre y atajo R para repetir selección o última nota, sin sobrescribir música.
- Selección de compases mediante arrastre y tiradores sincronizados en ambas reglas del editor; la selección de notas se conserva al salir de la herramienta y se limpia al pulsar una zona vacía. Cursor de mano cerrado únicamente durante el agarre de una nota.
- Franja de ampliación al final del piano roll del editor normal, para añadir uno o varios compases a todas las pistas en una operación.

## 1.1.175

- Partitura continua: los pentagramas uniformes comparten un único trazado a lo ancho de la pantalla entre la cabecera fija y las notas, sin líneas superpuestas ni escalones. Los sistemas con líneas interrumpidas conservan su propio trazado. Se integra sobre 1.1.174 sin alterar los cambios del editor, la reproducción ni el reloj.

## 1.1.174

- Repertorio por lotes, acceso a la última edición, indicador de cambios, recuperación del zoom y carga de vídeo bajo demanda.

## 1.1.173

- Ejercicios independientes por compases, edición junto a la melodía y exportación con extensión propia.

## 1.1.172

- Intensidad por nota, gradaciones, cuantización, referencias y salida compartida con compensación de picos.

## 1.1.171

- Selección por altura, voz, duración y mano, encuadre con F y escucha de notas o compases con bucle.

## 1.1.170

- Escucha al pulsar, dibujar y mover notas, atajos de teclado, selección con Mayús y copia con Alt y arrastre.

## 1.1.169

- Más espacio para editar, tamaño de pistas por orientación y doble toque para plegar.

## 1.1.168

- Herramientas agrupadas en Vista, Partitura, Escritura y Preferencias y acciones de selección contextuales.

## 1.1.167

- Piano roll por ventanas, historial compartido, transferencia por lotes y cursores sincronizados.

## 1.1.166

- Selección incremental en el piano roll sin reconstruir la partitura.

## 1.1.165

- Melodías Arcade personalizadas: vínculos verificables entre barras jugables y eventos originales; las ediciones de octava y duración no cambian la partitura original ni duplican las notas vinculadas en el acompañamiento. Las notas originales se activan al acertar, conservando su ritmo, altura e instrumento. Arcade automático sin cambios.
- Partitura continua: los nombres de nota conservan la maquetación y tamaño del pentagrama; ajuste moderado de texto y espacio puntual solo en casos de colisión.
- Menú principal en ventanas amplias de escritorio con la misma distribución del iPad. Cabecera de selección y selector de instrumento corregidos en modo noche.
- Los editores reproducen el recorrido real de repeticiones y casillas, conservando el cursor y los compases escritos. En ordenador, el lápiz dibuja arrastrando la duración de las notas y el piano roll admite zoom anclado por rueda o gesto de pellizco.
- Letra: sílabas centradas y proporcionadas; se preservan las estrofas de las casillas correspondientes y se muestran los signos de repetición en vista por sistemas, manteniendo el despliegue continuo.
- Se conserva el comportamiento de reproducción actual de Safari, Chrome y dispositivos táctiles.

## 1.1.164

- Interpretación expresiva automática: pedal compartido guiado por compás, bajos y armonía, con prioridad para pedal escrito y articulaciones, y decaimiento en los silencios conjuntos.
- Acentos métricos naturales, balance entre voces del mismo pentagrama y legato en pasajes sin articulaciones escritas; se conserva el nivel base de los matices y la interpretación MIDI registrada. La opción también está disponible para instrumentos distintos del piano y conjuntos.
- Editor Arcade: las voces internas de un mismo instrumento y pentagrama se muestran en una pista común, manteniendo referencias de origen y edición independiente.

## 1.1.163

- Vista superior de pistas en los editores normal y Arcade: compases con anchura legible de forma predeterminada; cuando se reduce el zoom, las etiquetas se espacian automáticamente para evitar solapamientos. Se conservan todos los destinos de compás.
- Zoom horizontal independiente mediante pellizco, desplazamiento con un dedo y gestos de zoom con rueda; controles accesibles para ampliar, reducir y restablecer desde las opciones. El punto bajo los dedos permanece anclado, sin mover el cursor de edición.
- Botón de reproducción completamente circular en móviles, tabletas y escritorio, incluida la orientación horizontal. Se conservan la sincronización de audio y vídeo y los cambios de 1.1.162.

## 1.1.162

- Sincronización de las barras y la partitura con el reloj de salida del audio. Se mantienen las mejoras de dibujo y de búsqueda de notas de la versión anterior.
- El teclado y los destellos de las barras esperan al inicio de la reproducción, incluso al retomar una obra a mitad de compás. Las pausas y los cambios de tempo toman la posición audible en el momento de pulsar.

## 1.1.161

- Reproducción más fluida en partitura y barras. Interpolación del reloj visual, desplazamiento con precisión inferior a un píxel y búsqueda de notas visibles sin recorrer toda la obra en cada fotograma.
- Actualizada la caché de la aplicación para que los dispositivos instalados reciban la nueva versión.

## 1.1.160

- Editor multipista con escucha independiente, ajustes por pista, alta directa y acciones de archivo en el título. Transferencia de notas entre pistas con opción de conservar la altura de concierto.
- Arrastre de la selección, deselección al pulsar en vacío y ajuste de duración desde ambos bordes en el piano roll. Controles de escucha en Arcade.
- MS Basic completo comprueba la señal y prepara los instrumentos de la obra. El motor compatible sigue siendo el predeterminado y sirve de respaldo.

## 1.1.159

- Recuperado el motor compatible anterior (muestras instrumentales compactas de MS Basic y percusión compatible) como predeterminado para todo el dispositivo. No inicia ni descarga el SF3 completo al reproducir.
- Motor MS Basic completo opcional en Ajustes → Sonido y en el Reproductor. Si no puede iniciarse, se cancela su carga y se recupera el motor compatible sin perder el contenido de la obra. Los programas no disponibles en el banco ligero utilizan el timbre compatible más cercano.
- Se conserva la reproducción original de MuseScore únicamente con el motor completo seleccionado y cuando es viable. Se mantienen los cambios de editor, multipista, repeticiones, mezcla y normalización de versiones anteriores.

## 1.1.158

- Editor multipista: borrado de selecciones como una única operación, conservando tiempos, voces no seleccionadas, acordes y enlaces musicales; los silencios en grupos irregulares mantienen su duración. Se puede deshacer y rehacer la operación completa.
- Las partituras largas admiten hasta 512 compases en el editor de pistas. Se reconocen anacrusas iniciales implícitas por su duración, claves de octava y partes con adornos de entrada conservados. Se mantiene la protección de percusión no afinada y notaciones especiales no editables.
- Vista de pistas más ligera, sin volver a analizar todo el documento por cada selección; historial y borradores automáticos con memoria acotada y recuperación local.
- El Reproductor multipista carga todas las voces originales sin solicitar melodía principal. Partitura original completa, modo continuo y barras de colores por instrumento; no duplica la pista especial de Arcade.
- Arranque del audio a partir del gesto de reproducción, validación de señal nativa y recuperación con MS Basic completo en tiempo real si el renderizado original no está disponible. Las obras extensas en dispositivos móviles usan la reproducción en tiempo real con aviso; se evita mantener dos motores de audio completos a la vez. Se conserva la opción original para obras y dispositivos compatibles.

## 1.1.157

- MS Basic completo: SoundFont oficial SF3 de MuseScore, verificado por SHA-256 y guardado localmente después de la primera descarga. Sintetizador FluidSynth en AudioWorklet para los programas MIDI y bancos reales, incluida la batería; no se sustituyen instrumentos por osciladores o piano cuando falta un timbre. Se recupera la asignación de sonidos de las importaciones anteriores sin alterar notas ni registros.
- Reproductor: interpretación original de MuseScore con su motor integrado y MS Basic para partituras originales a tempo y sin modificaciones de mezcla o armonización. Respeta las repeticiones, matices y efectos del motor. Ganancia fija de protección contra saturación; controles de transporte y opción de síntesis interactiva cuando se modifica la interpretación.
- Se conservan las alternativas elegidas explícitamente para piano. El banco principal se prepara antes de iniciar la reproducción, con aviso de descarga y sin cambiar sonidos a escondidas. La grabadora de viento/voz reproduce sus notas con el instrumento del banco y conserva la referencia de afinación. Se comprueba el recorrido desplegado de las referencias de las grabaciones de recital, preservando la compatibilidad con las grabaciones anteriores.

## 1.1.156

- Editor de partituras: las repeticiones, casillas y saltos se muestran en una franja compartida bajo la regla superior. Permite gestionarlos con validación de destinos y dependencias, sin modificar las notas, y deshacer los cambios.
- Desplegar repeticiones: crea y guarda una copia independiente siguiendo el recorrido comprobado por el motor MuseScore, con todas las pistas sincronizadas. Conserva el original y el borrador; comprueba el límite de compases y los metadatos de Arcade.

## 1.1.155

- Piano roll: escribir notas en los huecos ahora sustituye únicamente la parte ocupada del silencio escrito, sin modificar las notas contiguas ni las otras voces. Si la figura elegida o recordada es demasiado larga, se utiliza la figura válida más larga que quepa en el hueco. Los silencios con indicaciones protegidas y los solapamientos reales siguen protegidos. Copiar, pegar y repetir conservan los fragmentos restantes de silencio.

## 1.1.154

- Editores de partituras y Arcade rediseñados con la distribución, tipografía, colores y tamaños de la maqueta aprobada: cabecera, transporte de una fila, pistas continuas, separador, herramientas contextuales, piano roll y pie.
- El resumen superior usa su propia escala, con el cursor sincronizado y navegación rápida. Se mantienen los gestos táctiles de dos dedos, edición de notas y compases, copia, pegado y deshacer.
- Reproducción con bucle, controles de posición y tempo, plegado de pistas y menús compactos. Añadir y eliminar pistas musicales desde las herramientas del editor de partituras; el editor Arcade conserva la separación entre la melodía y las pistas originales.
- Adaptación a móvil, tablet, ordenador y modo oscuro. Conservación de borradores y guardado sin cerrar el editor.
- Repertorio del editor: seleccionar una obra abre la edición directamente; al cerrar vuelve al mismo selector. La ficha de biblioteca presenta Practicar, Escuchar, Editar y Más, preservando exportaciones y opciones Arcade. La pantalla de preparación del reto abre directamente su melodía editable y vuelve al mismo reto sin crear partidas ni puntuaciones.
- Duplicar pista con identidad propia, cambiar instrumento y repetir una nota, acorde o grupo sin sobreescribir música existente. Guardar como crea una copia independiente, manteniendo el documento original.
- Grabadora: abrir una copia de la interpretación como partitura editable, aproximando los tiempos a una cuadrícula musical y manteniendo la grabación original sin cambios.

## 1.1.153

- Editar partitura abre directamente el editor de pistas y barras a pantalla completa, sin la pista auxiliar de Arcade. Admite acordes y voces independientes en pentagramas individuales. Las partidas con elementos no editables se mantienen como vista protegida, evitando el editor antiguo y la modificación del original.
- Distribución compacta en iPad y ordenador: desplazamiento rápido sobre las pistas, herramientas centrales en una línea, rango Arcade en un pie estrecho y Ajustar melodía solo cuando hay notas fuera del rango.
- Actualizaciones coherentes: una versión completa de la aplicación permanece disponible durante la edición, sin mezclar sus archivos con otros. La nueva versión se activa al cerrar las ventanas anteriores.
- Práctica: los destellos y las partículas se desvanecen naturalmente mientras se muestra el confeti final, sin reiniciar la puntuación ni el audio.

## 1.1.152

- Grabadora de piano: al terminar una toma aparece automáticamente la vista de barras lista para escuchar desde el principio. Play/Pausa integrado y reanudación desde la posición exacta; arrastre vertical para recorrer la toma y Detener para volver al inicio.
- Edición directa: seleccionar una barra, cambiar su altura arrastrándola horizontalmente y asignar mano izquierda o derecha mediante iconos. Se conservan los ataques, las duraciones y los datos de interpretación.
- Metrónomo y cuantización automática independientes, desactivada por defecto. Cuadrícula de redondas, blancas, negras, corcheas, semicorcheas, fusas y tresillos. Se acercan los ataques a la cuadrícula sin acortar las notas; los tiempos originales se conservan y pueden restaurarse sin perder las ediciones de altura o mano.

## 1.1.151

- Selección directa de compases desde el número de la regla: se resalta toda la columna, de arriba abajo. Barra contextual con iconos de copiar, pegar, repetir, vaciar, eliminar y deseleccionar. Rango permite seleccionar varios; las operaciones por pista o mano se mantienen como opción avanzada.
- Se usa la numeración escrita del MusicXML para las etiquetas y confirmaciones, y el índice real para la edición. Comprobados compases con anacrusa numerada 0 y obras con numeración de inicio distinta de 1. Las operaciones mantienen la confirmación y validación progresiva sin cerrar el editor.

## 1.1.150

- Gestión de compases: distingue Eliminar compases de todas las pistas (desplaza la música posterior) y Vaciar notas de las pistas elegidas (mantiene la duración). Confirmación dentro del panel existente, progreso visible y validación por pista.
- El editor permanece abierto al aplicar cambios de estructura y al deshacer/rehacer, sin abrir otro diálogo nativo. Conserva las notas editadas y el borrador se actualiza únicamente después de aplicar con éxito la operación completa.

## 1.1.149

- Borradores locales automáticos por usuario en el editor de partituras y Arcade. El menú Editor ofrece retomar una edición pendiente, eliminarla o dejarla para más tarde. Los cambios se guardan aparte de la biblioteca y pueden recuperarse tras recargar o cerrar inesperadamente el editor.
- Guardar confirma la edición sin cerrar el editor, muestra aviso visible y permite seguir trabajando. Las sucesivas pulsaciones actualizan únicamente la edición guardada durante la sesión, sin duplicados ni sobrescribir la fuente original; las acciones de aplicar a otra vista mantienen su flujo.

## 1.1.148

- Confeti lateral de Arcade durante la espera final al completar una práctica, antes de los resultados; respeta la reducción de movimiento y no aparece al terminar manualmente.
- Separación visual en barras de notas repetidas para distinguir sus ataques, sin modificar tiempos musicales, reproducción ni evaluación.

## 1.1.147

- Selección de compases desde el visor superior: pulsa Compases y marca el primero y el último. Se resalta la columna completa de todos los instrumentos. Acciones abre las operaciones de copiar, repetir, vaciar, eliminar y pegar.
- Panel de compases integrado en el editor, sin superponer diálogos nativos. Controles centrados y scroll interno en móvil, tablet y escritorio.
- Editor multipista: selección de varias pistas en el piano roll, colores independientes, pista activa editable y las restantes como referencia; selección de todas o solo la activa, reproducción conjunta con los timbres MS Basic de las pistas visibles.

## 1.1.146

- Editor normal: visor continuo de pistas encima del piano roll, selección directa de instrumentos y manos, altura ajustable, acceso inmediato a añadir pistas y operaciones de compases. El inspector queda como información contextual.
- Barra fina de desplazamiento rápido en ambos editores, sincronizada con la línea de tiempo y el piano roll; muestra el compás visible y funciona independientemente del zoom.
- Arcade conserva su interfaz y permite tomar notas y compases de las pistas originales como referencia, pero solo modifica la melodía jugable. La edición estructural de compases e instrumentos corresponde al editor normal.

- Controles de mano derecha e izquierda siempre visibles encima de las barras, acorde de plica común al coincidir ataque y duración; voces distintas cuando no coinciden. En la vista previa de Partitura se omite la anacrusa opcional vacía.

- Ajuste opcional para utilizar la duración de la última nota introducida en las siguientes inserciones.

- El modo Añadir se identifica con un lápiz: un toque en una celda vacía escribe la nota; sin lápiz se conserva el doble toque.

## 1.1.145

- Editor normal: selección por toque y rectángulo, navegación y zoom con dos dedos, mano activa para nuevas notas, inspector informativo, silencios implícitos y asignación automática de acordes o voces independientes según ataque y duración.
- Se pueden mover, transportar y redimensionar varias notas juntas; al pegar un grupo se conserva su selección. Si una nota de un acorde cambia a una duración independiente, se separa su voz sin alterar las demás.
- Edición de compases en el editor normal, multipista y Arcade: selección de rangos y pistas, copiar, pegar reemplazando o insertando, repetir, vaciar y eliminar, con deshacer/rehacer. Se protegen las estructuras de notación que no pueden modificarse con seguridad.
- Reproducción del borrador con MS Basic, tempo escrito, cursor sincronizado y controles Play/Pausa, Detener e Inicio.
- Añadir pistas de 20 instrumentos comunes con metadatos de instrumento, transposición y compases sincronizados, conservando el borrador original.
- Nuevas partituras: zona de anacrusa opcional atenuada antes del compás 1. Se elimina al guardar si queda vacía; si contiene notas conserva el tramo ocupado y sincroniza todas las pistas. La reproducción omite el espacio opcional sin música.

## 1.1.144

- Editor: teclado vertical del piano roll más estrecho, aproximadamente 46 px, manteniendo todos los nombres de nota legibles. Las pistas superiores mantienen su ancho y la rejilla y el desplazamiento permanecen sincronizados.

## 1.1.143

- Editor Arcade: rejilla de tiempos y alturas dibujada con coordenadas absolutas, sincronizada con notas, teclado, compases y cursor al ampliar, reducir o desplazar. Subdivisiones ancladas a cada compás, incluidos cambios de métrica y anacrusas. Los datos musicales no cambian al hacer zoom.
- Se elimina la franja de ayuda permanente; los avisos relevantes se muestran temporalmente sin ocupar espacio del editor.

## 1.1.142

- Grabadora: contactos táctiles independientes y tiempos corregidos únicamente ante eventos obsoletos; se bloquean selección de texto y menús del sistema sobre teclas. Acordes y sueltas escalonadas mantienen la duración real de cada nota.
- Teclado de Grabadora: 12 teclas blancas por defecto en móvil vertical, proporción de Arcade; tirador fino sin rótulo, ajuste de tamaño proporcional entre límites y desplazamiento del registro, incluso en reproducción cuando no hay contactos activos.
- Editor de partituras: captura táctil de acordes independiente, sin selección de texto ni cancelación por eventos duplicados.

## 1.1.141

- Grabadora de piano: transporte fijo y compacto, paneles de ajustes y grabaciones independientes y plegables. Se mantienen los flujos de importación, guardado, exportación, reproducción, práctica y edición de manos.
- Registro del teclado desplazable y altura ajustable mediante tirador independiente; nombres opcionales y barras con acabado 3D de Práctica. Se mantienen los contactos multitáctiles y los eventos MIDI.
- Grabación libre en tiempo real (milisegundos) o con metrónomo, tempo y compás seleccionables, un compás de entrada y metrónomo opcional al reproducir/practicar. Ambos modos preservan ataques, duración, intensidad y pedal sin cuantizar.
- La reproducción usa el reloj del AudioContext y programación anticipada de los tiempos originales. Velocidad 100 % por defecto al grabar o cargar; archivos .record anteriores compatibles.

## 1.1.140

- Partitura por sistemas: nombres alineados bajo sus notas, espaciado horizontal localizado para los pasajes densos y sin reducir el tamaño de las notas. Se preserva la geometría de los sistemas no afectados en la maquetación original.
- Resultados en modo noche: tarjetas de Total, Notas, Ritmo, Pulso e historial con superficies oscuras y contraste legible.
- Terminar sin ataques registrados cancela la práctica sin resultados ni historial. Las entradas polifónicas pendientes se analizan antes de decidir.
- Solo notas: el detalle de partitura conserva el color original de las notas no tocadas y presenta solo Acierto (verde) y Corregida (naranja). Los modos rítmicos conservan su valoración.

## 1.1.139

- Arcade: inicio y resultados en dos tarjetas verticales del mismo ancho, centradas y adaptadas al espacio disponible. La clasificación tiene un área desplazable con cabecera fija y acciones accesibles.
- Piano Arcade en tablet: teclas activas aproximadamente un 20 % más largas, sin cambiar su ancho ni registro; se conservan las teclas laterales oscurecidas y el espacio útil para las barras.
- Minipentagramas del teclado: el do central pertenece por defecto a clave de sol. Cuando la voz de sol incluye notas inferiores, el límite baja a la nota real más grave; las teclas sin notas de la obra conservan una división estable.

## 1.1.138

- Partitura por sistemas: nueva preferencia «Respetar maquetación», conserva los saltos originales o permite redistribuir sistemas de forma adaptativa. Se eliminan los avisos superpuestos de maquetación. Los nombres de notas mantienen el mismo tamaño de grabado y amplían el espacio desplazable para las etiquetas.
- Práctica y recital: los controles Terminar y Reiniciar tienen ancho suficiente para sus etiquetas en tablet.
- Menú de tablet: Biblioteca y Escuchar y tocar arriba, Progreso y Herramientas abajo; Reproductor y Grabadora en paralelo, Mis interpretaciones debajo, alineados con las filas de Biblioteca.

## 1.1.137

- Arcade en tablets: pantalla completa, teclas útiles centradas de ancho proporcionado (hasta 56 píxeles CSS por blanca) y teclas laterales oscurecidas e inactivas. Mayor espacio vertical para las barras. Adaptación automática por frases si la melodía supera la capacidad visible; récords por configuración y sonido original conservado. Móvil mantiene 12 blancas y retos .parc conservan su verificación exacta.
- Editor Arcade: la franja se ajusta al dispositivo y al espacio disponible. Los mapas de octava para distintos registros se conservan de forma independiente en MusicXML, versiones enlazadas, libros/lotes y copias compatibles; las notas de la melodía original no se modifican.
- Revisión general del modo noche: selectores, cuadros, acciones y controles dinámicos adaptados sin cambiar los colores de las superficies musicales.
- Menú de iPad: Biblioteca, Progreso y Herramientas a la izquierda; Escuchar y tocar a la derecha, con alturas naturales. Grabadora sustituye a Grabador.
- Piano normal de tablet: altura automática un 20 % menor sin estrechar teclas; tecla negra al 55 % y ayuda visual alineada. Los minipentagramas comparten el mismo marco y los nombres la misma línea; las teclas graves por debajo de la voz de sol muestran clave de fa. El ajuste manual se conserva.

## 1.1.136

- Selector de melodía principal Arcade: tarjeta centrada y tres botones verticales en todas las pantallas, con desplazamiento cuando no cabe. Selector nativo y acciones adaptados al modo noche.
- Biblioteca de Partituras: en modo noche la cabecera comparte el fondo de la página en lugar de una tarjeta clara; búsqueda, selector Tarjetas/Lista y opciones conservan su superficie, y Añadir mantiene el naranja.

## 1.1.135

- Transporte del editor: compás y pulso tienen ancho reservado; ningún control se desplaza al reproducir o cambiar el tipo de escucha.
- Importación multiinstrumental: texto «tocarán con el piano», botones alineados dentro del cuadro y Cancelar siempre accesible, sin importar la orientación.

## 1.1.134

- Editor Arcade: zoom independiente de tiempo y altura por dirección del pellizco, selector de eje y botones −/+, con anclaje en el centro del gesto. Se mantiene el desplazamiento con dos dedos y el modo de selección.
- Selección de todas o ninguna de las pistas con un toque, además de pistas individuales. La reproducción alterna entre selección y conjunto completo; si se incluye Arcade se respetan las reservas de ataques del acompañamiento.
- Subir o bajar una octava un grupo de notas en la melodía original con deshacer/rehacer. En la vista compacta, el mismo control modifica solo la tecla asignada, sin alterar la altura sonora.
- Menú de tres puntos del editor por delante de las barras y la regla de compases.
- Nueva partitura de piano: opción Generar pista Arcade a partir de la voz superior de todos los eventos de la mano derecha; revisión del rango y aplicación al borrador sin guardar todavía en el repertorio. El piano original permanece en sus dos pentagramas.
- Vista previa de partitura continua mediante MuseScore, sin sustituir el piano roll. Respeta las indicaciones escritas; el cursor recorre la partitura sin regenerar el sistema en cada compás.

## 1.1.133

- Editor Arcade: franja de 12 teclas calculada sobre la melodía actual, naranja para notas fuera del rango. Propuesta automática por frases, vista original/compacta con notas recolocadas en azul, ajustes de octava sobre la selección y aplicación o descarte antes de guardar. El mapa escrito se incluye en MusicXML, se verifica con la interpretación real y sus repeticiones, y se conserva en versiones vinculadas, copias portables y retos .parc. Las alturas sonoras y la partitura original se mantienen. Si no se define adaptación, Arcade continúa con su cálculo automático.
- Escucha de los editores Arcade y multiinstrumental: MS Basic de MuseScore por instrumento, preparación de muestras antes de reproducir y aviso si se necesita respaldo temporal; no cambia el banco configurado para el resto de la aplicación.
- Guías Arcade y notas creadas a mano: la asignación automática elimina exclusivamente el evento de acompañamiento que coincide en altura sonora y ataque. Una nota larga que sustituye un floreo no silencia las repeticiones posteriores de esa altura. Se conservan las asignaciones explícitas de fragmentos copiados y las configuraciones ya verificadas.

## 1.1.132

- Piano roll: números de compás discretos arriba, alineados a las líneas reales de compás. El doble toque en una posición libre añade una nota. El movimiento y la duración de las notas recién añadidas se previsualizan y guardan con los mismos valores, limitados al espacio libre para no borrar otras notas.

- Transporte del editor: un único botón alterna Play/Pausa en el mismo sitio, incluido durante la preparación del sonido; Stop sigue reiniciando la posición.

- Editor Arcade: pellizco para ampliar y reducir barras y alturas con anclaje en el punto de contacto; dos dedos desplazan el piano roll aun durante una selección múltiple, sin deseleccionar ni modificar notas. Un dedo selecciona, mueve o redimensiona; ambos bordes de la barra son editables. Lápiz para añadir y papelera directa con deshacer/rehacer. Copia y pegado mantienen el cursor, posiciones relativas y notas de origen.
- Separador arrastrable entre pistas y piano roll para ajustar sus alturas; controles agrupados en pantallas bajas horizontales, teclado y ratón compatibles. El editor de partituras originales y la puntuación Arcade no cambian.

## 1.1.131

- Editor Arcade rediseñado como secuenciador continuo: pistas arriba, piano roll común abajo, selección de una o varias pistas visibles, notas o rangos de compases, copia y pegado en el cursor, arrastre de altura/tiempo, resize, añadir/borrar, deshacer/rehacer. Los compases copiados preservan también los silencios y la melodía Arcade sigue siendo monofónica. Se conserva el acompañamiento original y las asignaciones exactas de las notas reservadas al jugador; las demás pistas se mantienen como fuentes de solo lectura.
- Transporte común con avance/retroceso por compás, play, pausa y stop, audición de pistas visibles o mezcla completa, y vista de partitura con el motor MuseScore. Editor de melodía accesible también desde partituras de piano de una sola parte con fuente editable, guardando una versión vinculada. Adaptación compacta y retos .parc verificados se mantienen independientes.
- Comprobado en 12 resoluciones de navegador, arrastre táctil simulado, copia y pegado reales y visualización de partitura en tres tamaños. No cambia la puntuación Arcade.

## 1.1.130

- Arcade (FX intensos): estela del ancho exacto de cada barra, visible durante toda su duración. Al desaparecer el extremo final en la línea del piano, el brillo se contrae y se disuelve en pequeñas partículas locales durante 280 ms. Las barras siguientes se dibujan por delante. No varían el teclado, las puntuaciones ni el audio.

## 1.1.129

- Editor musical: interfaz de documento adaptable, cabecera fija con Guardar, vistas Barras y Partitura y barra contextual inferior. Inspector colapsable en pantallas compactas y lateral en ventanas amplias. Vista Partitura usa MuseScore y selección verificada de notas; la edición precisa se aplica al mismo borrador. Selección múltiple, copia, pegado exacto sin solapamientos, octavas y deshacer/rehacer. Los elementos con vínculos o notación compleja se protegen frente a copias no verificables.
- Pistas: línea de tiempo, selección de parte y compás, escucha de referencia, edición independiente de la música escrita sin cambiar las demás partes ni su duración; guardado conjunto como nueva edición. Entradas de creación, importación para editar, repertorio y revisión OMR conservan sus acciones y retornos.
- Arcade: selección visual de pista principal y fragmentos por compases o notas individuales, asignación verificable al jugador, editor compacto rediseñado y adaptación de versión vinculada. La guía expresamente llamada Arcade o Melodía Arcade se reconoce en nuevas importaciones MusicXML y suprime únicamente los intervalos coincidentes en altura sonora del acompañamiento. Las configuraciones verificadas .parc anteriores no se reinterpretan.
- Diseño sensible al espacio disponible, probado con 12 tamaños y orientaciones; se conservan motor de puntuación, teclado de juego, fuentes originales y registros previos. La comprobación física de Safari iPhone, Android y MIDI/micrófono queda pendiente.

## 1.1.128

- Vista continua de interpretaciones desplegadas: conserva la clave efectiva de cada pentagrama y solo escribe cambios reales; las repeticiones se marcan con una doble barra ordinaria sin volver a activar los saltos. No modifica la partitura original, el recorrido de reproducción ni las puntuaciones.
- Arcade: ocultar la flecha superior de retorno solo en la pantalla de resultados; se conserva Elegir otra partitura, Salir y la flecha de la presentación previa.

## 1.1.127

- Formato .parc: exportación/importación de retos Arcade, desde Partituras o el propio Arcade. Incluye la fuente musical y configuración, identidad competitiva, mapa compacto y huellas SHA-256 de las variantes verificadas. No incluye perfiles, puntuaciones ni historial. Una importación aislada se marca Solo Arcade; también se puede vincular el reto a una partitura original existente. Se comprueba que la reconstrucción coincida antes de compartir, importar y jugar.
- Las exportaciones de libros y lotes conservan la exclusividad Arcade y la identidad de los retos .parc. No se modifican el teclado, las tolerancias ni los récords de retos previos.

## 1.1.126

- Repertorio: Vincular versión Arcade desde las opciones de una partitura importada. La copia alternativa conserva su fuente musical y se utiliza exclusivamente para Arcade; la original y sus estadísticas de Práctica/Recital se mantienen. Una sola entrada, etiqueta informativa, dificultad del reto y código de puntuación independientes. Sustituir/desvincular no borra marcas.
- Libros y lotes portables: la versión Arcade opcional viaja con la fuente original y su configuración, verificada por SHA-256. Las copias anteriores siguen siendo compatibles; la adaptación se conserva también en el catálogo de IndexedDB incluido en respaldo.
- Progreso → Récords: modalidades Práctica, Recital, Arcade y Expresión, mejores marcas agrupadas por obra y usuario en orden descendente, filtros por nivel, detalles e historial. En Arcade solo se clasifican códigos competitivos vigentes; las marcas anteriores o sin verificar permanecen aparte. Diseño adaptativo con controles accesibles y objetivos táctiles de 48 px, inspirado en Apple HIG y Material Design.
- Se conserva el teclado y el juez de puntuación de Arcade 1.1.125.

## 1.1.125

- Arcade: estelas cian y doradas más largas, tipo estrella fugaz, siempre detrás de las barras y con desvanecimiento al acercarse a la tecla. Latido de luz suave con destellos laterales en compases completos de espera y cuenta atrás completa; luz sostenida en la última nota larga tras una espera completa y atenuación al terminar. Mantiene el límite de frecuencia y movimiento reducido.
- Navegación: flecha superior izquierda y Elegir otra partitura vuelven al selector; Salir vuelve al inicio. Solo se confirma la salida o reinicio de una partida en curso.
- Registro compacto: selección automática en móvil cuando corresponde, aviso informativo sin lista desplegable; tablet conserva registro completo. Se muestran récords correspondientes al registro activo, sin borrar los demás.
- Depuración: modo optativo en Ajustes → Latencia y calibración, desactivado por defecto; el registro de tres partidas solo aparece cuando se habilita. No se registra ni envía automáticamente. El teclado y el sistema de puntuación de 1.1.124 se mantienen.

## 1.1.124

- Arcade: se restaura la ruta táctil local del teclado de 1.1.122 tras detectar cancelaciones del navegador en el iPhone. Se conserva la tecla inicial al deslizar el dedo y la entrada multitáctil. Sin cambios en puntuación, tolerancias, adaptación, editor ni efectos.

## 1.1.123

- Arcade compacto: análisis métrico de frases con anacrusa, contando a partir del primer compás completo. Se prefieren periodos de 2, 4, 8, 16 y 32 compases y el inicio de la siguiente anacrusa, sin forzar cortes de notas sostenidas ni ignorar silencios, cadencias o cambios de tonalidad. Respeta compases irregulares, cambios de métrica y retornos de repetición. Se conserva el editor sin cambios; los mapas manuales y sus identidades siguen siendo válidos.
- Efectos intensos de Arcade: pequeñas estelas luminosas de cada barra y pulso ambiental suave sincronizado con la cuenta atrás y los silencios escritos. Texturas precalculadas y reutilizadas, límites adaptativos de renderizado y respeto a movimiento reducido y efectos clásicos. No alteran la entrada, los ataques, la duración ni la puntuación.
- Entrada táctil Arcade: cada contacto conserva la tecla inicial hasta finalizar; se descartan inicios duplicados y eventos de ratón de compatibilidad mientras existe un contacto nativo. La segunda pulsación real conserva su independencia y no se modifica la puntuación.

## 1.1.122

- Arcade multiinstrumental: Voice deja de ser obligatoria; se propone una pista principal y se permite elegir otra o crear una melodía personalizada. Los fragmentos asignados se retiran exactamente del acompañamiento por nota, pista de origen e intervalo, sin afectar a otras notas ni al archivo original. La melodía del jugador suena en piano únicamente al acertarla. La configuración se incluye en Exportar lección y en el MusicXML editado.
- Adaptación compacta: cálculo automático por defecto; editor de barras con franja dinámica de doce teclas blancas, notas fuera del rango en rojo, cambios por octavas, selección individual o por compases/frases, deshacer y restaurar. Se guarda únicamente un mapa válido, separado de la partitura original y de los récords de otras configuraciones. Exportar lección comparte tanto la pista principal como el mapa compacto.

## 1.1.121

- Partituras multiinstrumentales: pista Voice única, melódica y en tono real para Arcade. Aviso de importación con opción de crearla en el editor o descartar; editor permite copiar pistas o compases y editar notas sin alterar las demás partes. Guardado y compartición de la versión editada en MusicXML completo.
- Práctica y Recital: selección de pista, prioridad al instrumento propio y opción de piano sin cambiar el perfil, con entrada táctil, micrófono o MIDI. La referencia Voice no se duplica como acompañamiento. Las partituras existentes se conservan; Arcade pide preparar Voice cuando falta.

## 1.1.120

- Arcade compacto: optimización musical de octavas por frases, con referencia flexible a periodos de 2, 4, 8, 16 y 32 compases y a silencios, notas largas y cambios de tonalidad. Los motivos repetidos de ritmo semejante intentan utilizar las mismas teclas; se penalizan los saltos artificiales y las inversiones del dibujo melódico. El sonido, la duración original y el registro completo no cambian. Solo los mapas compactos modificados reciben una nueva identidad competitiva.

## 1.1.118

- Acompañamiento armonizado: Estilo, Volumen y Probar acompañamiento solo aparecen al activarlo, en Práctica, Recital, Reproductor y Arcade. Al desactivarlo se conservan los ajustes guardados.

## 1.1.117

- Repertorio: migración automática del catálogo de partituras de localStorage a IndexedDB. El catálogo anterior solo se elimina del almacén limitado después de confirmar que la base de datos contiene la misma copia. Se conservan identificadores, archivos originales, organización y estadísticas. Se comprueba la versión previa a cada escritura y se evita sobrescribir otro catálogo abierto en otra pestaña.
- Importación, edición, eliminación, lotes y libros, dificultad automática y copias totales/parciales utilizan el nuevo almacén. Las copias existentes mantienen el mismo formato y se restauran sin volver a llenar localStorage con partituras. Los ajustes y registros pequeños siguen en su almacén actual; no se cambia Arcade ni la evaluación.

## 1.1.116

- Arcade: los floreos asistidos suenan en legato, con ataques originales, enlaces sin hueco y un solapamiento muy breve. Se siguen activando solo al pulsar y mantener la tecla; al soltarla se cancelan los sonidos pendientes. No cambia la puntuación del reto completo.
- Arcade compacto: análisis determinista del contorno melódico y los límites de las frases para mantener una misma octava cuando sea posible. Se favorecen los cambios en silencios, compases o saltos ya existentes, evitando cambios aislados y colisiones entre teclas. Todas las notas conservan su altura sonora y sus tiempos. Solo las distribuciones compactas efectivamente modificadas reciben un nuevo código de desafío; las demás conservan los récords vigentes.

## 1.1.115

- Arcade: asistencia exclusiva para floreos extremadamente rápidos. Dos notas contiguas de hasta 120 ms que alternan por grado conjunto y vuelven a una nota principal de al menos el doble de duración forman una sola barra (~). Al mantener su tecla, suenan las tres notas originales; al soltarla se cancelan los sonidos restantes. Se puntúan el ataque y sostenimiento del grupo; las escalas, repeticiones, pasajes rápidos sin resolución, solapamientos y articulaciones separadas mantienen sus ataques normales. Compacto respeta los grupos. Solo los retos completos afectados por floreos cambian de código; los demás conservan sus marcas.
- Arcade compacto: las notas fuera del intervalo ya no se excluyen. Se desplazan por octavas únicamente en las barras, digitación táctil y evaluación, y suenan en la altura original al tocarlas. Se mantienen todos los ataques de la melodía adaptada, incluida la duración y el tempo. Las marcas compactas anteriores se conservan separadas; el reto completo no cambia por esta adaptación.

## 1.1.114

- Arcade táctil: modo compacto opcional en teléfonos cuando el registro original supera 12 teclas blancas. Selección determinista del intervalo de 12 teclas que conserva más ataques; las notas excluidas suenan automáticamente con sus alturas, articulación y tempo originales, sin puntuar. El selector permite regresar al registro completo si cabe con precisión. Tablet y ordenador siguen usando el reto completo. Los códigos, reglas AR11 y marcas del modo completo permanecen idénticos; las marcas compactas tienen código independiente y aparecen separadas en el catálogo y ranking. No cambia la partitura ni los demás modos.

## 1.1.113

- Arcade (AR11): la melodía exigida nunca contiene dos notas simultáneas. Si una nueva nota melódica entra antes de terminar la anterior, se recortan solo la barra y su duración evaluable; el sonido escrito restante pasa al acompañamiento automático, respetando la articulación y sin duplicar una nota repetida. Se conservan el tempo, ataques, duración total, deslizamiento desactivado y multitoque independiente. Las marcas AR10 anteriores quedan separadas y no aparecen en el catálogo vigente. No se modifica la partitura original ni Práctica/Recital.

## 1.1.112

- Reproductor: ajustes de reproducción accesibles desde el icono de controles; el acompañamiento automático basado en acordes escritos aparece antes de la repetición A–B. Se puede activar o desactivar durante la escucha sin volver al inicio; la reproducción se prepara de nuevo desde la posición actual. El pedal y la interpretación expresiva automática también se pueden activar o desactivar durante la escucha cuando proceden, conservando las indicaciones originales. Se mantienen los ajustes por partitura y no se cambian las reglas de Arcade ni Práctica/Recital.

## 1.1.111

- Repertorio: categoría Videojuegos con nombre del videojuego opcional y subtítulo de procedencia en tarjetas, lista y ficha, sin alterar el subtítulo de la partitura. Incluye búsqueda, ordenación, copias de seguridad y libros/lotes portátiles. Se conservan películas y demás datos previos al cambiar de categoría.

## 1.1.110

- Arcade: el catálogo de tarjetas y lista localiza los récords de las reglas actuales incluso si la partitura se interpreta con repeticiones desplegadas. Se verifica el código exacto del reto, sin atribuir marcas por título. Las puntuaciones de versiones anteriores permanecen guardadas pero no se muestran en el catálogo, conforme al criterio acordado. No se toca la puntuación, la mecánica ni el ranking de la partida.

## 1.1.109

- MuseScore 4.6/4.7: recupera las armaduras convencionales guardadas como concertKey y, cuando existe, actualKey. La copia de compatibilidad usa la armadura realmente escrita y respeta los instrumentos transpositores. El MusicXML conserva los cambios de armadura y los accidentales impresos correspondientes, sin cambiar alturas sonoras, ritmos, compases ni archivo nativo original. Reparación al abrir partituras previamente importadas si se conserva el original. No se inventan armaduras especiales o no declaradas.
- Partitura continua: la cabecera fija cambia de armadura al alcanzar el compás correspondiente, con las alteraciones entre clave y compás; las señales de cortesía no anticipan el cambio. Los cambios escritos aparecen también en la partitura por sistemas; las repeticiones restauran la armadura de la sección visitada. Se mantiene la distinción entre armadura y alteración accidental de una nota.

## 1.1.108

- Piano: digitaciones centradas vertical y horizontalmente en la superficie libre de las teclas blancas, entre las teclas negras y su borde inferior. Si están activos los nombres de las notas, el círculo y el nombre forman un conjunto compacto centrado, con el número encima. El tamaño se adapta al espacio disponible. El minipentagrama cede temporalmente en la tecla con digitación para evitar superposiciones; las demás teclas y las negras mantienen su diseño. No cambia la interacción ni la evaluación.

## 1.1.107

- Práctica, Recital y Reproductor: selector nativo de instrumento en la cabecera de Elegir partitura. Comienza con el instrumento habitual, permite probar cualquiera (también Voz), lista agrupada por familia y últimos instrumentos usados en la sesión. No modifica el perfil. El catálogo y la entrada/visualización se adaptan automáticamente.
- Las preferencias, afinación, mezclas, filtros y marcas de cada instrumento se conservan de forma independiente. Seguir practicando recupera la última práctica también si se hizo con otro instrumento; la fecha de esa configuración se conserva en las copias de seguridad. Las sesiones nuevas vuelven al instrumento habitual. Arcade conserva su piano táctil y sus reglas.

## 1.1.106

- Importación MuseScore 4.7: recupera los símbolos de acordes escritos en el formato nativo nuevo; no confunde los símbolos vacíos producidos por el conversor antiguo con una indicación explícita de N.C. Se conserva el último acorde hasta el siguiente cambio, incluido el pedal y el acompañamiento. Las partituras existentes con el original nativo conservado se reparan al abrirlas, sin alterar notas ni marcas guardadas. Se conserva el archivo original y sus recursos.
- Ventanas de Usuarios, Filtros y ordenación y Datos de partitura: altura contenida por la zona visible, contenido y desplazamiento propios, y cabecera y acciones accesibles en pantallas pequeñas y en horizontal. No modifica los avisos de confirmación.
- Solo notas: la asistencia de teclado está activa por defecto, con preferencia independiente de la de los modos cronometrados. Las notas pendientes de un acorde se resaltan hasta tocarlas. Se conserva la elección de cada modo, también en copias de seguridad. Arcade no cambia.

## 1.1.105

- Todos los teclados táctiles (Arcade, Práctica, Recital y Grabador) mantienen la tecla inicial de cada dedo hasta soltarlo. Deslizar hacia otra tecla no cambia la altura, no libera la nota anterior y no genera otra pulsación. Los contactos independientes y la reparación de marcas de tiempo de iOS se conservan. El editor ya funcionaba con tecla capturada; no se modifican los gestos de desplazamiento de la partitura ni de ajuste del teclado.
- Arcade AR10 separa las marcas obtenidas sin deslizamientos; todos los récords AR9 y anteriores se conservan en su apartado correspondiente. Las reglas de ataque, duración, racha y puntuación no cambian.

## 1.1.104

- Arcade, Práctica y Recital táctiles: ampliar la reparación de marcas temporales duplicadas de WebKit a las sueltas y transiciones, conservando el reloj automático y los márgenes de puntuación. Un contacto no se convierte en otro por cruzar brevemente el borde al levantar el dedo: los deslizamientos requieren 35 ms de permanencia, se cancelan si se suelta o vuelve antes y conservan la hora original del cruce. Las pulsaciones nuevas físicas siguen siendo inmediatas. No se altera el criterio AR9 ni el diagnóstico temporal.

## 1.1.103

- Resultado: «Ver detalle por nota» y «Precisión por compás» muestran únicamente la partitura continua coloreada y la partitura con barras de precisión, respectivamente. Se eliminan las listas duplicadas inferiores, conservando el cálculo, el resumen y las ayudas breves. Cuando no puede asociarse la notación de forma fiable se informa, sin inventar notas.
- Partituras continuas, por bloques y por sistemas: los aciertos y errores se representan solo mediante el color de las cabezas de nota; se quitan los símbolos de verificación, cruces y su carril extra. Se mantienen digitaciones, nombres de notas, la leyenda de colores y el cursor.

## 1.1.102

- Práctica y Recital táctiles usan por defecto la misma sincronización automática del reloj de salida que Arcade (0 ms adicional). Los valores de calibración manual anteriores se conservan, pero solo se aplican si se activa explícitamente el nuevo ajuste avanzado «Usar corrección manual». La prueba rítmica sigue disponible para detectar un desfase residual. Copias de seguridad conservan tanto el valor como la opción. No se toca Arcade ni la precisión del micrófono o MIDI.

## 1.1.101

- Práctica y Recital con piano táctil adoptan el mismo reconocimiento de contactos simultáneos y la reparación de marcas temporales duplicadas de Arcade. Mantienen la corrección de desfase guardada por el usuario; Arcade conserva su reloj común sin calibración individual.
- Hasta 40 ms de margen de suelta para notas largas ordinarias (máximo 10 % de la duración), respetando los niveles Fácil 25 %, Intermedio 50 % y Avanzado 75 %. MIDI, micrófono, legato escrito, ligaduras de unión y expresión estricta no cambian. Resultados táctiles cronometrados con criterio 17; conserva el historial anterior.

## 1.1.100

- Arcade corrige una anomalía táctil observada en iPhone: cuando un segundo contacto llega con una marca temporal exactamente igual a la del dedo que continúa pulsado y la diferencia con el reloj de recepción supera 100 ms, se usa el reloj de recepción con la latencia táctil habitual medida. No se amplía la ventana de ataque ni se asigna automáticamente una nota esperada.
- Arcade AR9: conserva el objetivo del 75 % en blancas, notas largas y nota final, con hasta 40 ms de margen al soltar (máximo 10 % del tiempo disponible). Si el ataque fue válido y la suelta queda en ese margen, se conserva la racha y la puntuación completa de sostenimiento. Recuperaciones tardías y notas cortas no cambian. Récords AR8 y anteriores siguen separados.
- El diagnóstico temporal continúa disponible para comprobar el arreglo en un iPhone real.

## 1.1.99

- Diagnóstico temporal de Arcade, voluntario y exclusivamente local en memoria: registra tres intentos completos de la misma partitura, señales táctiles y Pointer Events originales, coordenadas, identificadores, contactos simultáneos, eventos ignorados, asignación de notas, tiempo de llegada y reloj musical, saltos de fotogramas, resultado por nota y puntuación. Exporta JSON (comprimido en sesiones grandes si el navegador lo admite), sin grabar audio, perfil ni enviar datos automáticamente. Reglas AR8 y clasificación intactas.
- Prueba automatizada Chromium/CDP de tres partidas con contactos solapados y exportación; pendiente analizar los datos obtenidos en el iPhone real.

## 1.1.98

- Arcade AR8: el sostenimiento completo y la racha de blancas, notas largas y final requieren el 75 %; las notas cortas conservan el margen de racha 35–50 % y tienen puntuación completa en 65–75 % según duración real. Recuperación tardía proporcional anclada al nuevo límite. Clasificaciones AR7 y anteriores preservadas.
- Teclado Arcade: contactos táctiles independientes por identificador nativo para alternar dedos sin cortar otra tecla, con soporte de ratón, lápiz y dispositivos de solo Pointer Events; protección ante pequeños desplazamientos involuntarios del dedo y huecos subpíxel. Pruebas multitoque automatizadas, no equivalentes a verificación física de Safari/iPhone.

## 1.1.97

- Arcade AR7: margen táctil según duración real a tempo original. En figuras breves, 35–50 % para conservar la racha y 65–85 % para máxima puntuación de duración; blancas, notas largas y final: 85 % para ambos. La puntuación progresiva conserva media puntuación al mantener media nota; los ataques correctos se evalúan independientemente y no se castiga dos veces un retraso dentro del margen admitido.
- Ataques perdidos: recuperación proporcional a partir de la pulsación hasta el límite de sostenimiento de la barra original, con tope de la duración pendiente, sin recuperar ataque ni racha. Las notas repetidas conservan el hueco visual sin acortar la barra más allá de la duración exigida.
- Récords AR6 y anteriores conservados en su clasificación histórica, con reglas AR7 idénticas para todos los usuarios. No se modifican otros modos ni el acompañamiento.

## 1.1.96

- Acompañamiento armonizado opcional por usuario y obra cuando contiene símbolos de acorde escritos: persistencia y reataque por compás, cambios internos, silencios conjuntos, inversiones por debajo de la melodía y fundamental grave; siete estilos de patrón ajustables. No altera el reto ni las notas evaluadas de Arcade.
- Balance de melodía y acompañamiento: reducción de acompañamiento de 3,5 dB y recuperación suave en pausas de melodía; sin variar la ganancia maestra durante la interpretación.
- Salamander Grand: calidades Ligera (3 capas, 2,27 MB), Alta (8 capas, 6,04 MB) y Completa (16 capas, 12,09 MB); descarga incremental, caché y límite de memoria. Arranque acotado y recuperable, con MS Basic como respaldo si la carga falla o tarda demasiado. Comprobaciones automatizadas en Chromium, pendiente confirmación física de Safari/iPhone.
- Cifrado escrito visible en notación interactiva, incluso cuando faltan raíces en el SVG del motor. El pedal expresivo sigue acordes escritos, también en compases sin nuevo cifrado, y conserva la resonancia durante medio silencio conjunto; prioridad a pedal y articulaciones escritos. Fuente original y exportaciones intactas.
- Partitura completa: cabecera próxima al borde superior al iniciar, desplazamiento natural hasta llegar al centro y continuidad de seguimiento hasta el final. Eliminación de crédito de autor duplicado preservando otros créditos y tipografía proporcional.

## 1.1.95

- Reproducción musical: recorrido nativo MuseScore de repeticiones, casillas, Da Capo, Dal Segno, Fine y Coda. Barras y Continuo desplegados; Partitura completa conserva escritura y saltos del cursor. Estrofas correspondientes a las pasadas cuando están escritas; archivos y estadísticas anteriores intactos; casos ambiguos no verificables identificados.
- Sonido: MS Basic (MIT) por defecto en 22 instrumentos, con bancos locales compactos por timbre, múltiples intensidades y carga bajo demanda. Salamander Grand V3 (CC BY 3.0) opcional para piano (3 capas, 88 teclas cubiertas, unos 2,3 MB), aviso de primera elección y ajuste persistente; FluidR3 disponible como respaldo. Créditos y licencias incluidos.
- Normalización previa de audio: análisis de picos, polifonía, intensidad y duraciones efectivas; ganancia estable durante reproducción, protección digital a 0 dBFS y objetivo aproximado de −5 dBFS, sin alterar dinámicas ni salida MIDI externa.
- Notación: subtítulo explícito del archivo al importar, separado del título y de las categorías; edición previa preservada. Vista Partitura adaptable conserva tipografía y tamaños proporcionales disponibles en el motor nativo, digitaciones escritas; vista original, impresión y PDF desde fuente intacta. Marcas metronómicas ocultas conservan el tempo interno sin aparecer en la notación; visible el texto de tempo. Las importaciones antiguas con tempo oculto perdido pueden necesitar reimportación.

## 1.1.94

- Representación de pedal de MuseScore: reparación de líneas nativas sin relleno en todas las vistas; cambios diagonales originales reconocidos en MSCZ y enlaces exactos de indicaciones importadas, sin alterar notas ni eventos de pedal. La ficha conserva el dibujo nativo cuando la fuente original está disponible.
- Texto musical completo en Partitura y continuo: extensión de recortes verticales para indicaciones, dinámicas y símbolos ligados al sistema; eliminación de restos de créditos/encabezados ajenos a la vista. Se mantienen título y autor de vista por sistemas y los archivos originales. Caché derivada de notación renovada.
- Interpretación expresiva automática: pedal compartido por ambas manos como norma, bajo sostenido como ancla armónica, patrones repetitivos de la derecha y cambios armónicos reales dentro del compás. Legato automático más suave en Reproductor, conservando ataques, duraciones evaluadas, matices, pedal/articulaciones escritos y datos MIDI del músico.
- Añadir/editar partitura: categorías en desplegable, película solo en Banda sonora, estilo/periodo contextual; organización de libro/carpeta diferenciada. Subtítulo real intacto y origen de película visible de forma independiente. Conservación de metadatos anteriores y compatibilidad con copias, libros y lotes.

## 1.1.93

- Gestión de usuarios: perfil en uso distinguido, cambiar y editar perfiles mediante acciones explícitas, alta accesible, copias de usuario separadas y eliminación protegida por confirmación centrada. Sin menús de tres puntos ambiguos.
- Hoja adaptativa en móvil y diálogo centrado en pantallas amplias, con cabecera/pie fijos, contenido desplazable, foco inicial sin apertura automática del teclado, y contraste/objetivos táctiles comprobados. Se conservan perfiles, estadísticas y formatos de copia existentes.

## 1.1.92

- Clasificación musical v3: índice técnico de 0–100 con cinco referencias pedagógicas de la mano izquierda, densidad y saltos mantenidos, extensión de arpegios, octavas/dobles notas, ritmo, tempo y coordinación. En monofónicos, variedad rítmica, saltos de viento metal y registro relativo de voz, sin presuponer la tesitura de la persona. Migración automática sin modificar obras ni récords ni sustituir niveles manuales.
- Filtros y ordenación en un panel organizado y accesible: selección nativa por criterio, gestión separada, cabecera y pie fijos, restablecer y listo, hoja móvil o diálogo amplio. Preferencias y opciones conservadas.
- Arcade abre directamente el repertorio, ordena por partidas recientes de forma predeterminada y permite filtrar opcionalmente dificultad de la melodía y duración. Preferencias y recientes separados de Práctica; no cambia el cálculo de dificultad de la melodía, la puntuación ni las reglas.

## 1.1.91

- Clasificación musical explicable en cinco niveles según tempo, densidad, saltos, repetición, ritmo, acordes y coordinación; duración independiente, corrección manual y migración automática. Arcade filtra dificultad de la melodía real y duración antes de mostrar las obras, sin modificar puntuación ni reglas.
- En Partitura, una práctica a una mano recorre el silencio inicial, los silencios internos y los compases finales de la otra mano al tempo musical sin añadir objetivos ni penalizaciones. Barras iniciadas directamente conserva su comportamiento anterior.

- Iconografía de Lucide integrada localmente (SVG seleccionados, licencia ISC/MIT, sin CDN); alineación vertical y coherencia de controles en menú, biblioteca, ajustes, reproductor y editor.

- Reproductor de piano: el cursor prioriza las columnas de la voz superior mientras dura la nota, recorre la izquierda durante silencios reales y conserva la continuidad entre compases.
- En continuo, la barra inicial del gran pentagrama se obtiene de los segmentos colineales nativos de MuseScore, sin duplicados al desplazar.

- Vista por sistemas: cada pentagrama conserva la misma escala. Se equilibran finales huérfanos según densidad y anchura nativa, incluso con saltos escritos si la legibilidad lo requiere; se reevalúa al rotar y no se modifica el archivo original. Se renueva únicamente la caché derivada de la representación.

## 1.1.90

- La interfaz utiliza «Barras» en lugar de «Cascada» en los modos, ajustes y exportación. Se mantienen los identificadores y preferencias internas.
- Interpretación expresiva de piano en Reproductor y acompañamientos: análisis armónico por bajo, notas repetidas/mantenidas y tiempos fuertes; cambios incluso por tiempo, continuidad entre compases, resonancia virtual selectiva, y respeto de las indicaciones originales. Si el pedal escrito cubre al menos el 60 % de compases, no se infiere pedal adicional; con menos cobertura, únicamente en zonas sin pedal escrito.
- Lectura continua: clave, armadura y compás fijos a izquierda, glifos nativos por pentagrama, cambios al inicio de su compás y número de compás independiente. La tabla de repertorio aprovecha la altura completa también en pantallas amplias.

## 1.1.89

- Cabecera de biblioteca y selector compartida por tarjetas y lista. Instrumento, búsqueda, contador Piezas y botones Tarjetas/Lista siempre visibles; colecciones, filtros, ordenación y gestión reunidos en Opciones.
- Preferencias de repertorio por usuario: se conservan filtros, carpeta/libro y ordenación entre sesiones, búsqueda durante la navegación y restablecimiento explícito.
- Recalcula automáticamente el nivel de partituras importadas existentes mediante el mismo criterio actual de importación individual y por lotes, preservando IDs, archivos, metadatos y estadísticas.

## 1.1.88

- Interrupciones móviles: Práctica, Recital y Arcade pasan a pausa al cambiar de aplicación, mantienen la sesión y permiten continuar de forma explícita. El Reproductor conserva su posición. Los intentos con captura interrumpida no se consideran marcas completas; un cierre forzado del sistema no permite recuperar una sesión en memoria.
- Avisos de confirmación centrados y compactos: salida, reinicio, finalización parcial, eliminación y decisiones de importación; los cambios reversibles no requieren confirmación adicional.
- Práctica y Recital: recuperación de la duración restante de una nota atacada tarde, sin puntos de ataque; una nota futura no puede reutilizarse. El laboratorio comparte el motor y los récords rítmicos anteriores se mantienen separados.
- Piano táctil: reducción opcional por mano (superior derecha, inferior izquierda, o ambas), registro adaptado a los objetivos y acompañamiento de notas restantes. Marcas diferenciadas; MIDI y micrófono conservan las notas completas.
- Acompañamiento expresivo por defecto en Práctica y Recital, con opción de desactivarlo. Suaviza el piano e infiere pedal armónico conservador solo si no existe pedal escrito.

## 1.1.87

- Modo noche: contraste coherente en tarjetas, Continuar práctica, ajustes, biblioteca, diálogos y resultados. Se mantiene la presentación de partitura y teclado, sin modificar Arcade.

## 1.1.86

- Biblioteca y selección de partituras: modo lista adaptado a la altura útil, cabecera y acciones fijas, desplazamiento exclusivo de la tabla y acceso a filtros, carpetas, libros y selección por lote mediante un panel de opciones.
- Asistencia de teclado: explicación visible junto a los controles de práctica y ajustes, vinculada también a lectores de pantalla.

## 1.1.85

- Práctica y recital: desaparece la franja «Interpretación finalizada», manteniendo la breve cola musical y pasando automáticamente a la pantalla de puntuación. La navegación superior permanece fija también en configuración, referencia y resultados cuando está visible.
- Arcade: reinicio y salida mediante iconos compactos, con confirmación y reloj/audio en pausa mientras se decide. Cancelar reanuda la partida; confirmar reinicio vuelve a la cuenta previa de la misma obra, sin guardar marcas parciales.
- AR6: ataque fuera de ventana pierde sus puntos y la racha, pero permite recuperar solo el sostenimiento restante antes del final objetivo. No se puntúa staccato tardío ni se pueden reusar notas. Retos dorados excepcionales por densidad, velocidad y saltos respecto a la melodía completa; no se fuerzan dorados en partituras uniformes. AR1–AR5 conservados e independientes de AR6.

## 1.1.84

- Práctica Lab: banco de puntuación separado del historial y rankings. Comparación de reglas de Solo notas, Ritmo y Completa/Recital en entradas táctil, MIDI y eventos acústicos etiquetados. Ejercicios originales, captura táctil y MIDI cuando disponible, simulación de fallos, resultados por nota, resumen y exportación JSON/CSV. Tres ejercicios × tres entradas × tres modos × tres exigencias: 81 ejecuciones ideales al 100 % y 81 omisiones detectadas. No mide la precisión acústica real.
- El motor de evaluación de producción se extrae de index.html sin modificar sus reglas, compartido con el laboratorio; las pruebas existentes cargan el mismo módulo.

## 1.1.83

- Arcade: efectos de contacto por capas, cañones de confeti con física y acabado metálico, estrellas doradas de racha y récord; presupuesto adaptativo de partículas y movimiento reducido. No cambian criterios de puntuación, audio ni controles.
- Cabeceras de menús fijas, acciones adaptables y descripciones contextuales para ratón y foco de teclado.

# Cambios de Práctica

## 1.1.82

- Ficha de partitura: cabecera adaptable y compacta con Practicar, Escuchar, Editar, Compartir y Más, originales y exportaciones agrupadas, eliminación confirmada, zoom y vista de lectura recuperable. En pantallas amplias expone controles adicionales. Se preservan las acciones existentes, sus permisos y el foco accesible.
- Editor: controles compactos de navegación, grabación, edición, manos y propiedades; iconos y etiquetas adaptables, inspector con ayuda plegable y exportación/guardado separados.
- Reproductor: transporte y opciones visuales diferenciados, barras sin recortes en móviles y controles táctiles accesibles. Se preservan práctica, recital y Arcade, así como sus puntuaciones y motores musicales.

## 1.1.81

- Pianista acompañante en Práctica y Recital de piano cuando el archivo contiene parte de piano identificada y un instrumento solista afinado. Selección de la parte y manos originales, acompañamiento activado al elegir el papel, mezclador existente y aviso según entrada táctil o MIDI. Respeta las notas, transposición, marcas y preferencias previas; no cambia Arcade ni Reproductor.

## 1.1.80

- Viento: nuevas vistas Barras horizontales y Mixta (partitura, barras, diagrama opcional), con registro estable, nombre de nota escrita, punto de afinación real y cents transpuestos. Preferencias por instrumento, sin alterar Partitura convencional, Piano, Voz ni Arcade.
- Solo notas en Barras/Mixta sin acompañamiento: sostenimiento progresivo de la afinación según la duración de la figura, dificultad, articulación y reataque de notas repetidas; aceptación conservadora de vibrato regular centrado. Cuando hay acompañamiento se conserva la espera musical existente.
- Ritmo, práctica completa y recital en Barras/Mixta: análisis gráfico de afinación posterior con desplazamiento y zoom, huecos sin detección fiable, trazo de altura real y clasificación del centro de vibrato reconocido. Se mantiene la puntuación cronometrada existente.

## 1.1.79

- Mis interpretaciones: vista Partitura sincronizada cuando la edición original coincide; colores de evaluación y notas reales, alternativa Barras siempre disponible. Exportación a Grabador para practicar la interpretación propia o compartida, sin inventar finales de notas.

- Importación y reproducción multinstrumental: identidad independiente de pistas MusicXML/MIDI, programas y velocidades MIDI, percusión como acompañamiento sin puntuación, selección de parte principal en práctica, recital, voz, reproductor y Arcade; mezclador por pista, con silencio, solo y volumen. Los timbres y percusión del conjunto utilizan el sonido de la aplicación.
- Piano a cuatro manos: selección independiente de Primo/Secondo (manos separadas o juntas), partitura nativa de la parte elegida y otra parte como acompañamiento. El editor permite crear ambas partes, grabar y editar cada mano por separado y guardar la obra conjunta en MusicXML o MSCZ. Compás y tempo común configurados al crear; se mantienen en cada editor individual.
- Conservación de la selección y del mezclador por obra/perfil, sin cambiar las reglas de puntuación de Arcade para obras ordinarias. Los recitales guardan el acompañamiento multinstrumental utilizado.

## 1.1.78

- Recital: grabación opcional de interpretaciones desde MIDI, teclado táctil o micrófono, con eventos reales, velocity, pedal, afinación detectada y audio comprimido cuando el navegador lo permite y el usuario lo activa expresamente.
- Biblioteca Mis interpretaciones: reproducción de tomas y acompañamiento, barras de referencia y ejecución, exportar/importar .record, exportar MIDI de eventos fiables, cuantizar una copia sin modificar original. Copias de seguridad incluyen los bytes de audio y los datos de grabación; sin subida a la nube.

## 1.1.77

- Partituras: selección múltiple, exportación de lotes portables e importación con revisión de duplicados. Conserva originales, metadatos y decisiones de tempo, sin incluir perfiles ni puntuaciones; las copias nuevas no sustituyen obras existentes.
- Editor de instrumento monofónico: grabación por micrófono con entrada previa, metrónomo, tempo de grabación y cuantización en compases vacíos. Conserva alturas escritas y silencios detectados, avisa de detecciones dudosas y permite corregir y deshacer, sin inventar finales no detectados.

## 1.1.76

- Salida MIDI opcional desde Ajustes > Sonido para un piano compatible: Reproductor y acompañamiento de práctica/recital envían las notas al dispositivo seleccionado, con velocidad y pedal escrito disponibles. La salida interna sigue siendo el valor inicial y el respaldo ante desconexiones; detener, desplazar o cambiar de usuario libera todas las notas y el pedal. Arcade y entrada/evaluación sin cambios.

## 1.1.75

- Importación MusicXML/MuseScore: si hay indicaciones metronómicas incompatibles en el mismo punto, se pide elegir la velocidad efectiva antes de importar. Se conservan las indicaciones originales, la figura visible, tempo exacto y los cambios de tempo. La decisión viaja en los libros y las copias.
- Arcade: acompañamiento expresivo opcional, activado por defecto. Atenúa los ataques y añade sostenido acústico prudente al detectar armonías compatibles sin pedal escrito. Respeta las articulaciones, el pedal original, los ataques del acompañamiento, las notas, el ritmo, las marcas y las reglas de puntuación.

## 1.1.74

- Lectura y digitación: opciones de nombres de notas, digitaciones, nombres y pentagramas sobre teclas, letra, etiquetas vocales y digitaciones en cascada, según instrumento. Los cambios se guardan por perfil.
- Copias del dispositivo: exportación total o parcial, originales de partituras importadas, restauración con combinación o sustitución y confirmación; borrado exclusivo de historial/puntuaciones y restablecimiento total con confirmación escrita. Restauración disponible también en la pantalla inicial sin usuario.

## 1.1.73

- Arcade únicamente en móviles: el formato horizontal muestra un aviso para girar el dispositivo. Si se gira durante la partida, se detiene sin guardar puntuaciones parciales; en vertical vuelve al reto. Tablets y escritorio conservan ambas orientaciones; resto de Práctica y reglas AR5 intactos.

- Catálogo: se retira el botón «Descargar MIDI de prueba», sin afectar al ejercicio original ni a la importación/exportación MIDI.

## 1.1.72

- Arcade: récord de la partitura y de las reglas vigentes visible arriba a la derecha; se vuelve dorado cuando la puntuación actual supera la mejor marca. Sin cambiar las reglas, los efectos, la puntuación ni el guardado al finalizar.

## 1.1.71

- Reproductor: elimina la paleta fija que sobrescribía los colores de las teclas. Cascada, partitura y teclado comparten los colores elegidos, incluso en pausa y en notas simultáneas de ambas manos.

- Grabador: las barras ascendentes y descendentes y las teclas iluminadas comparten la paleta elegida, con colores de ambas manos en unísonos. Arcade no se modifica.

## 1.1.70

- Piano: las teclas que se mantienen pulsadas conservan el color de la barra correspondiente hasta soltarlas, incluso sin asistencia o al avanzar en Solo notas. Respeta las tres preferencias de color y los unísonos de ambas manos; ajuste puramente visual.

## 1.1.69

- Auditoría de interfaz: controles táctiles de referencia de 48 px, contraste del visor, iconos diferenciados, temas claro/oscuro/automático, texto ajustable y opciones de accesibilidad. Ajustes de editor y grabador adaptados a pantalla.
- Arcade: mismo juego táctil para todos los perfiles; el timbre de las teclas se adapta al instrumento, con piano de referencia en Voz. Mismo catálogo compatible, acompañamiento de piano, tiempos, AR5 y récords compartidos por reto.
- Resultados Arcade: mensaje según rendimiento, puntos destacados y «Ver detalles» plegable. Reglas de preparación resumidas. El movimiento reducido controla los efectos decorativos.

## 1.1.68

- Arcade: ocultar el identificador técnico del reto en la preparación y los resultados. El código AR5, las normas, los récords y la comparación al compartir permanecen intactos.

## 1.1.67

- Arcade (AR5): blancas, redondas y última nota válidas al mantener el 85 % de la duración objetivo, conservando la racha. La duración sigue puntuando proporcionalmente hasta el 100 %; notas cortas, staccato, saltos y ausencia de descuentos sin cambios. Récords AR1–AR4 conservados por separado.

## 1.1.66

- Arcade (AR4): las pulsaciones incorrectas adicionales no descuentan puntos ya ganados; no aportan precisión y rompen la racha. Se mantiene la puntuación proporcional de ataque y duración y el máximo de 10.000. Récords AR1, AR2 y AR3 se conservan en grupos separados.

## 1.1.65

- Arcade (AR3): ataque y sostenimiento independientes; la duración puntúa proporcionalmente al tiempo completo objetivo, incluso después de superar el umbral de acierto del 50 % de las notas cortas. Blancas, redondas y finales conservan su criterio más exigente; staccato sigue siendo un ataque. Saltos de al menos una quinta: recorte visual y de duración objetivo de 65–185 ms cuando no hay descanso suficiente, limitado al 25 % de la nota; sin modificar ataques ni acompañamiento. Si la anacrusa deja un único pulso (incluido 2/2 con blanca), la cuenta añade un compás completo. Récords AR1 y AR2 siguen disponibles aparte.

## 1.1.64

- Arcade (reglas AR2): 8.500 puntos de precisión (5.100 ataques inmediatos y 3.400 duración progresiva) ponderada según densidad de ataques del jugador por compás/segundo y cercanía entre ataques, 1.500 por proporción de mejor racha, penalización de notas extra. Dos o tres compases más densos se marcan dorados cuando la pieza lo permite, con peso adicional y máximo de 10.000. Récords AR1 conservados aparte. Separación negra adaptativa de barras repetidas, sin recortar el tiempo evaluado. Racha destacada arriba, foco blanco-dorado con partículas finas y anillos, confeti lateral cada 10 y destellos dorados superiores cada 30; mantienen el botón FX.

## 1.1.63

- Arcade: efectos intensos opcionales (botón ✦ FX), barras de neón con relieve y reflejos, iluminación local en la línea de contacto al mantener la tecla, chispas continuas, destellos de acierto y anillos de luz, celebración de rachas de cinco en cinco. Partículas limitadas y opción clásica sin alterar reglas, sonido, posición de teclas ni puntuación; se recuerda por usuario. El modo clásico es el inicial si el sistema solicita reducir movimiento.

## 1.1.62

- Modo Arcade de piano: acceso junto a Práctica y Recital, catálogo compartido, melodía superior de la mano derecha con acompañamiento automático a tempo original, cascada y registro táctil sin ayudas anticipadas. Cuenta previa métrica con compás adicional cuando la espera de anacrusa es menor que medio compás. Reglas fijas, ataque y 50 % de duración en figuras cortas, casi duración completa en blancas, redondas y última nota (staccato al toque), puntuación de 10.000, rachas y mejores marcas locales por partitura y edición. Comparte resultado con código de reto; copias de usuario incluyen marcas Arcade.

## 1.1.61

- Piano: asistencia de teclado opcional en Ajustes y en la vista de práctica. Al desactivarla desaparecen los resaltados anticipados y las digitaciones anticipadas de las teclas; las pulsaciones reales siguen iluminándose. El reproductor, el sonido y la evaluación no cambian. Preferencia por usuario, incluida en las copias de seguridad.

## 1.1.60

- Inicio: cuadrícula de ancho común con márgenes de cabecera, contenido y pie alineados, tarjetas de práctica y recital equivalentes, continuación a ancho completo y grupos de herramientas alineados por filas. Dos grupos por fila en pantallas amplias con accesos internos adaptables, y una columna en móvil vertical. Cabecera y presentación compactas en horizontal de poca altura. Sin cambios en los flujos.

## 1.1.59

- Piano: las miniaturas usan la clave escrita y la mano seleccionada, con un plan precargado desde la notación original. Con una mano muestran una sola clave y respetan cambios de clave; con ambas manos el límite se ajusta solo cuando una nota escrita lo necesita. Unísonos escritos en ambas claves pueden mostrar las dos, manteniendo el dibujo nativo y la legibilidad.

## 1.1.58

- Voz: Grabador en Escuchar y tocar, modo libre con micrófono, barras horizontales, alturas MIDI y tiempos reales (segundos y milisegundos), traza de afinación observada y metadatos. Guardado local e importación/exportación .record sin guardar audio. Profesor puede corregir alturas dudosas y confirmar finales por separado; alumno imita con octava flexible o exacta, tres niveles de exigencia y puntuación experimental. Se conserva el flujo de viento.

## 1.1.57

- Pentagramas de teclas: emplean los glifos vectoriales originales del motor MuseScore integrado para claves, redondas y proporciones. Se mide el espacio real de cada miniatura y conserva el centrado sin deformar la notación. Do central mantiene ambas claves, junto con nombres opcionales y ocultación automática cuando no son legibles.

## 1.1.56

- Editor piano: grabación cuantizada mediante MIDI USB o teclado táctil, una mano por toma, inicio de pieza o posición seleccionada, compás previo y metrónomo al tempo de grabación independiente del tempo escrito. Rejilla de negras, corcheas, semicorcheas, fusas y tresillos; evita microhuecos involuntarios, conserva silencios intencionados y acordes. Incorpora barras editables con confirmación de voz adicional, deshacer único y exportación MusicXML/MuseScore.

## 1.1.55

- Escuchar y tocar: Reproductor y Grabador (Modo libre). El piano táctil y USB MIDI registran ataques y liberaciones sin cuantizar, barras ascendentes, manos propuestas y editables, reproducción y práctica descendente a velocidad ajustable. Guarda e importa/exporta .record con tiempos de alta resolución, metadatos, intensidad y pedal MIDI cuando disponibles. Grabaciones por perfil; puntuación separada del ranking de partituras.

## 1.1.54

- Piano: ayuda opcional de minipentagramas con redondas en las teclas blancas, claves de sol y fa para Do central, octavas en extremos. Centrado en el área libre, combinado con nombres opcionales. Se oculta el ajuste y la ayuda cuando el tamaño de pantalla o teclas no permite leerla; conserva preferencias sin alterar las zonas táctiles.

## 1.1.53

- Piano: registro centrado en mano seleccionada; ambas manos siempre en automático, sin perder el tamaño manual de una mano. En tablet con partitura, arrastrar separador activa modo manual, con altura de hasta 66% del espacio útil y reserva para el sistema de piano. Restablecer devuelve ajuste automático. Calibración prioriza ancho de las teclas si el alto debe reducirse. Separador negro con fieltro rojo.

## 1.1.52

- Presentación de la pieza: recuadro azul aumenta su ancho según el título y el espacio disponible. En iPad y ordenador se mantiene una línea cuando cabe, con salto de línea seguro para textos largos. Centrado vertical y horizontal, respetando límites y áreas seguras.

## 1.1.51

- Inicio: Modo Práctica y Modo Recital como acciones independientes, con Seguir practicando arriba solo si hay sesión anterior; recupera pieza y configuración y abre directamente la presentación o el afinador. Tu espacio conserva Partituras, Editor, Reproductor, Ranking, Grabaciones, Ajustes e instalación, agrupados por finalidad. Elimina la ruta y sus pasos ficticios. Una columna en móvil vertical y distribución amplia adaptable. Sin cambios en datos ni puntuaciones.

## 1.1.50

- Preparación de práctica en móvil: el único botón Empezar práctica permanece fijo abajo con margen de área segura, y los ajustes/visor se desplazan sin quedar tapados. En pantallas amplias Opciones adicionales queda antes del botón de inicio. No afecta al recital activo ni práctica activa.

## 1.1.49

- Voz: durante introducciones y compases de espera anticipa la siguiente letra real con estilo discreto y aviso Próxima entrada. Al cantar vuelve el resaltado sincronizado; los melismas sin texto y el final instrumental quedan sin letra inventada.

## 1.1.48

- Recital: vuelve a verse Escuchar guía en la preparación, con pausa, continuación y parada. Sigue oculto durante la interpretación.

## 1.1.47

- Voz: nueva vista de barras glass predeterminada, con la altura cantada sobre la referencia, relleno progresivo solo en intervalos medidos y destellos discretos de afinación; los fallos permanecen en su altura. Ajuste Curva de afinación disponible por perfil en preparación y Vista y ayudas; revisión final mantiene la curva. Sin cambios de evaluación. Inspiración visual: UltraStar Deluxe, implementación original.

## 1.1.46

- Voz: continuidad visual entre alturas medidas cuando falta una lectura breve y hay señal acústica, hasta 180 ms. Los silencios, pausas largas y los picos aislados no se unen; la puntuación y las muestras originales se conservan. Se aplica también a la revisión final.

## 1.1.45

- Preparación de práctica: un único botón de inicio de ancho completo bajo Entrada; ajustes adicionales plegables sin repetir modos, guía junto a nombres de notas con pausa y reanudación. Etiquetas adaptables al espacio.
- Biblioteca: añadir solo en la sección Partituras; Editor en Tu espacio (crear, importar o editar del repertorio). Se retira el desplegable Cómo funciona la ruta.
- Importar para editar abre un borrador MusicXML/MuseScore o MIDI reconstruido; no se incorpora al repertorio hasta guardar con confirmación de duplicados.

## 1.1.44

- Resultados: detalle por nota sobre la partitura continua independiente, colores de acierto, fallo y corrección según el intento real. Precisión por compás con barras y porcentaje alineados a la notación. Para grabaciones o notación no verificable se conserva el detalle textual.
- Mejores marcas en tabla con cabecera fija y primera columna de fecha fija durante desplazamiento horizontal; conserva criterios y puntuaciones.

## 1.1.43

- Añadir partitura y Editor alineados a la derecha del título de la biblioteca. Iconos compactos de 44 px en móvil y texto en pantallas amplias, con acceso directo a ambos diálogos.

## 1.1.42

- Nombres de notas de partitura: tamaño proporcional al pentagrama y comparable a la letra cantada. Se reserva espacio para acordes, alteraciones y digitaciones incluso con letra visible; se amplía la separación únicamente en la vista con ayudas y se mantiene intacta la partitura original.

## 1.1.41

- Vista continua y cuatro compases: la llave del gran pentagrama de piano reutiliza el trazado y las proporciones nativas de MuseScore, también al mantener fija la clave. Sin duplicados ni recortes iniciales.

## 1.1.40

- Vista Partitura: título más grande en Arial Black (alternativa negrita de sistema si no está instalada), adaptado a la escala musical y al espacio disponible. Autor alineado al borde de la barra de compás final del sistema, preservando la distribución musical y sistemas finales cortos.

## 1.1.39

- Volumen interno 0–100%, con migración de la escala anterior. Ajuste automático opcional hacia −5 dBFS y limitador de seguridad justo por debajo de 0 dBFS. Medición real de señal estéreo y reducción de ganancia, sin utilizar el micrófono ni modificar la grabación o el volumen físico del dispositivo.

## 1.1.38

- Resumen: actividad de hoy por fecha local y últimos intentos cronológicos si no hay prácticas hoy. Incluye intentos que no son récord; Ranking conserva mejores marcas y comparaciones por configuración. Historial y evolución se mantienen.
- Filtros de ranking plegables con indicación del contexto activo; pestañas y resultados priorizados.

## 1.1.37

- Biblioteca de Partituras reorganizada: acciones, búsqueda, colecciones, carpetas, filtros y selector de vista. Vista Lista alternativa con cabecera fija y columnas adaptables de título, autor, carpeta/libro, nivel y favoritas. Tarjetas o lista en Partituras, práctica, recital y reproductor; preferencia por perfil. Navegación independiente de Todas, Carpetas, Libros, Favoritas y Recientes, con filtros y gestión desplegables.
- Ajustes reorganizados por categorías: menú de secciones en móvil y panel lateral en pantallas amplias, controles agrupados y guardado accesible.

## 1.1.36

- Volumen general por dispositivo, 150% de referencia y rango 0–200%, accesible en Ajustes y durante la interpretación. Limitador suave para picos de mezcla sin añadir latencia de búfer; la captura y exportación conservan sus niveles.
- Opción de reproducción en modo silencio mediante Audio Session cuando el navegador lo permite; conserva la sesión de grabación durante el uso del micrófono.

## 1.1.35

- Caché local de partituras ya procesadas por MuseScore (vista de práctica, recital, reproductor y biblioteca). Caduca siete días después del último uso; máximo 24 MiB y 32 variantes, con eliminación de las menos recientes. Nunca elimina los originales ni puntuaciones. Las ediciones y ajustes de diseño tienen claves independientes. El motor versionado también se conserva entre actualizaciones.

## 1.1.34

- Legato de reproducción: enlace de notas distintas y contiguas de una misma voz dentro de una ligadura, con ataques suaves para vientos y cuerdas sostenidas y final breve sin dobles ataques; el piano conserva el ataque del martillo. Respeta silencios, notas repetidas, articulaciones, ligaduras de unión y duración escrita.
- El reproductor prepara audio con mayor antelación para evitar retrasos ocasionales; pausa, búsqueda, tempo y bucles cancelan los eventos pendientes.

## 1.1.33

- Vista Partitura: distribución automática o cantidad fija de compases por sistema, únicamente cuando la partitura importada no contiene saltos explícitos. Respeta las indicaciones originales y guarda la preferencia por perfil.
- Alineación de los márgenes derechos de los sistemas justificados sin eliminar la sangría inicial ni estirar los sistemas que deben ser cortos.

## 1.1.32

- Editor: inserción mediante doble toque o doble clic en la celda musical exacta, incluso con zoom y desplazamiento. Elección contextual de acorde o segunda voz independiente, sin mezclar manos.
- Inserción de cambios de clave, compás y tempo en el punto de la rejilla elegido; exportación MusicXML con voces y cambios conservados, verificada con MuseScore.

## 1.1.31

- Resumen automático de todos los instrumentos tras una breve pausa; mensajes motivadores y recomendaciones según las métricas realmente evaluadas. Los finales naturales cuentan como interpretación completa.
- Voz: revisión interactiva de la interpretación con alturas y afinación medidas, colores y zoom táctil o por ratón; sin guardar audio ni alterar la puntuación.

## 1.1.30

- Voz: seguimiento visual estable con filtro de picos aislados sin alterar la evaluación, indicador de afinación en todos los modos temporizados y repetición que reinicia la entrada y el reloj de audio.

## 1.1.29

- Adaptación automática de partituras a cualquier instrumento compatible: notas escritas y altura de concierto, registro técnico, octavas uniformes, tonalidad cercana con aviso cuando no cabe, armaduras y alteraciones correctas, exportación de la edición adaptada.

## 1.1.28

- Biblioteca organizada en carpetas y subcarpetas, libros ordenados, etiquetas y disponibilidad por instrumentos; descripciones de lección antes de practicar.
- Libros portátiles y lecciones individuales con archivos musicales, metadatos y control de integridad; importación segura sin resultados personales ni sustituciones automáticas.
- Ranking por tabla, resumen Top 5, fechas y horas, récord, medias comparables y estrella de dominio por encima del 95%.

## 1.1.27

- Piano manual: barra táctil de altura y desplazamiento lateral, proporciones constantes, sincronía de carriles y teclado, rango persistente. El tamaño calibrado en automático deriva del ancho y respeta el espacio disponible.
- Exportación local de vídeo y MIDI: partitura, cascada y teclado configurables, 720p/1080p vertical/horizontal, título y fundido de cinco segundos, música sincronizada, MP4 compatible o WebM con verificación de formato.

## 1.1.26

- El reproductor mantiene la posición del transporte y de las barras al pausar, buscar y continuar.
- El cursor de la partitura interpola su altura entre columnas de notas y conserva separación de la tinta real.
- Vista Partitura: título, subtítulo y autor desplazables; las dobles barras del piano conectan ambos pentagramas sin alterar las repeticiones.
- Hasta cuatro compases por grupo según el tamaño de lectura; ajuste de tamaño del pentagrama con remaquetación nativa; distribución horizontal más compacta basada en notas y sílabas reales.
- Proyección de visualización conservadora de partes de piano totalmente silenciosas, manteniendo las indicaciones globales de tempo compatibles y el original intacto.


## 1.1.25
- Voz: eje de altura centrado en el registro completo e inmóvil durante la canción, punto grande de afinación instantánea y zona de tolerancia visual en Solo notas.
- Partituras con letra: introducciones y pasajes instrumentales no se exigen como notas cantadas, se conservan melismas explícitos y acompañamiento. El reloj rítmico sigue durante la introducción e indica la próxima entrada vocal.

## 1.1.24
- Voz, Solo notas: mantener la afinación 350 ms dentro del margen elegido y esperar un silencio acústico de 100 ms; indicación visual, correcciones sin límite de tiempo, referencia audible protegida y nuevos criterios de ranking.
- iPhone/iPad: botón Añadir a pantalla de inicio y guía para activar Abrir como app web y confirmar la instalación. Android conserva el aviso nativo.

## 1.1.23
- Nuevo instrumento Voz: canto y solfeo por micrófono, barras horizontales y altura vocal en directo, letra MusicXML y selección de la melodía con acompañamiento opcional. Tres exigencias de afinación, octava libre o exacta, zoom y umbral ajustables, preferencias y puntuaciones separadas.

## 1.1.22
- Vista Partitura: maquetación nativa por sistemas adaptada al ancho real del visor aunque la fuente no contenga escala ni saltos de sistema. Se normalizan únicamente las unidades y los datos de maquetación de la vista, no la partitura original; la distribución se recalcula al cambiar orientación o ancho disponible.

## 1.1.21
- Instrumentos melódicos: las partituras de piano compatibles se ofrecen como reducción provisional a una voz (mano derecha, nota más aguda de cada acorde; mano izquierda si la derecha está vacía). Desplazamiento por octavas centrado en el registro escrito del instrumento; si la extensión es excesiva, ajuste adicional por octava con aviso explícito. Se conservan el archivo original, el catálogo y las sesiones de piano; la notación de práctica se genera a partir de las notas seleccionadas y conserva el mapa métrico y de tempo.
- Solo notas (micrófono normal): ataque distinto estable en legato, nuevo ataque acústico para notas repetidas; los transitorios posteriores a un acierto se descartan o se confirman si persisten. No cambia la evaluación de Ritmo, Recital ni del MIDI.
- Editor de digitaciones: el zoom mantiene el centro del gráfico y permite desplazarlo después; se elimina el salto lateral por la barra de desplazamiento.

## 1.1.20
- Cursor de partitura: conserva la altura habitual y se separa de las notas agudas y su tinta nativa; se reconocen las cabezas con líneas adicionales por sistema, sin perder el alineado horizontal al superar el pentagrama.
- Vista por sistemas: ajuste automático a anchura disponible, escala de referencia común sin agrandar el último compás corto, recorte del gráfico original para no duplicar elementos de otros sistemas; zoom manual proporcional.
- Sistema activo centrado en el área vertical real del visor de partitura, recalculado al cambiar orientación, teclado, zoom o navegación. En alturas reducidas ajusta proporcionalmente el sistema para que no quede debajo del piano.

## 1.1.19
- Piano: botón Letra en la vista de partitura (opciones de Vista y ayudas durante la práctica y el reproductor). Permite ocultar letras y recalcular la notación horizontal con MuseScore, sin modificar la partitura original, sus notas, los nombres de notas ni la exportación. Guarda la elección por usuario.
- Reproductor expresivo: dinámica explícita, reguladores, acentos, staccato/staccatissimo, tenuto, legato, ligaduras de unión y pedal explícito (sustain binario). Conserva velocidades y duraciones MIDI y utiliza los cambios de tempo escritos, con reproducción de fuentes anteriores cuando el original sigue disponible. El nivel relativo de volumen y las articulaciones son una interpretación digital, no una garantía de igualdad acústica; sin medio pedal. La puntuación no cambia.

## 1.1.18
- Importación y práctica de piano: se ignoran exclusivamente las partes de plantilla sin notas (incluidas las ocultas). El original queda intacto, con sus indicaciones globales; las partituras ya importadas funcionan sin volver a importarlas.
- Piano táctil: legato Arcade con duración mínima del 25% sin exigencia de enlace en Fácil; margen hasta 100 ms en Intermedio y 60 ms en Avanzado, limitado según la duración de la nota. Los ataques, omisiones, notas extra, ligaduras de unión y tenuto siguen evaluándose. MIDI y micrófono conservan sus criterios. Los nuevos récords táctiles se separan de los anteriores.
- Teclado táctil: ancho mínimo preferente de 32 píxeles en registro automático, centrado y sin desplazamiento durante la partida. En pantallas amplias, calibración visual de la tecla blanca a 23,5 mm, con aproximación al número de teclas que cabe sin ocultar notas. Preferencia guardada en el perfil; se puede desactivar.

## 1.1.17
- Revisión asistida OMR: las notas y ritmos discrepantes se señalan en rojo en el editor; los compases con eventos no concordantes se marcan sin añadir notas automáticamente. Navegación a avisos, confirmación por nota y compás, bloqueo de importación hasta completar la revisión.
- Revisión conservadora de partituras complejas con edición de alturas compatibles cuando el editor de barras no admite su estructura; no modifica ritmos ni notas ligadas. Las marcas no se guardan en MusicXML.
- El motor de reconocimiento admite también la aplicación local en Mac/PC servida en el puerto 8780.

## 1.1.16
- Reconocimiento de precisión: dos lecturas independientes de PDF/fotos con Audiveris, original y preparado sin eliminar símbolos; elección según cobertura y consistencia rítmica, comparación y aviso de diferencias, miniaturas privadas del original y borrador.
- Piano: reunificación conservadora de fragmentos de pentagramas falsamente separados y verificados, sin inferir notas, conservando la lectura sin unir. Validación MusicXML 4.0 local y exportación MuseScore.
- El motor local de PC/Mac debe actualizarse; GitHub Pages no ejecuta Audiveris. No se incluyen partituras de usuarios ni se almacenan en el servidor.

## 1.1.15
- Reproductor: progreso fino bajo la barra de controles, ampliado al manipularlo; tiempo real proporcional a cambios de tempo, botones de compás anterior/siguiente y acceso directo a metrónomo y velocidad.
- En pausa, navegación de partitura y selección de notas con teclado sincronizado. Se iluminan todas las notas sostenidas de ambas manos, no solo el ataque seleccionado.
- Do central marcado discretamente y digitaciones importadas de la próxima pulsación en el teclado si el ajuste está activo; no se generan dedos inventados.

## 1.1.14
- Editor: indicadores metronómicos en posiciones exactas del compás, con figura de pulso y puntillo; visibles en la línea de tiempo y editables. Conserva armadura, clave y compás.
- Ritmo y Completa respetan las variaciones originales de tempo a la velocidad de práctica seleccionada; Recital y Reproductor mantienen su reloj original. Solo notas con acompañamiento conserva el pulso elegido.
- MusicXML mantiene la posición exacta. WebMscore reconoce el tempo de negra con puntillo, pero puede ajustar la posición de una indicación dentro de una nota sostenida al exportar a MuseScore; se avisa en el editor.

## 1.1.13
- Editor de barras: doble toque en hueco para añadir figura seleccionada (negra por defecto), pulsación prolongada para abrir el menú, clic derecho para borrar directamente en ordenador y deshacer disponible; protegidos los eventos con vínculos.
- Zoom direccional: pellizco horizontal para tiempo, vertical para altura, diagonal para ambos, con anclaje al punto medio, selector de eje y restablecimiento.

## 1.1.12
- Trompa simple en Fa de tres cilindros y tuba Si♭ de cuatro válvulas sin compensación. Diagramas vectoriales propios basados en las tablas oficiales Yamaha, alternativas identificadas, afinador, grabación experimental, editor y posiciones personalizables. Trompa suena una quinta justa inferior; tuba usa notación en clave de fa a altura real.
- Se preservan las preferencias y perfiles existentes. Las digitaciones de otras variantes de trompa/tuba pueden diferir y deben ajustarse; la frecuencia más grave por debajo de aproximadamente 26 Hz queda fuera del detector actual.

## 1.1.11
- Editor melódico horizontal para instrumentos de una sola voz: crear y abrir partituras existentes, edición por barras sin manos, clave/transposición del perfil; la práctica sigue usando partitura. Se preserva el original y se guardan ediciones como copias.
- Grupos irregulares 3:2, 5:4 y 7:4: rejilla exacta, notas o silencios explícitos por posición y conversión de selecciones compatibles sin alterar el tiempo total. MusicXML 4.0 conserva duración real, figura escrita, time-modification y corchete/número. Los grupos importados vinculados se protegen. Se comprobó importación y exportación nativa MSCX con WebMscore; se conserva nuestro XML exacto para evitar redondeos de conversiones.
- Piano táctil en iPhone/iPad: margen de seguridad inferior junto al indicador de inicio, únicamente en práctica/recital con entrada táctil. MIDI, micrófono, Android y reproductor no cambian de posición. No se pueden desactivar los gestos del sistema desde la web.
- Editar usuario: foco inicial en título accesible; el teclado aparece solo al tocar el nombre.

## 1.1.10
- Reproductor de viento en móvil vertical: partitura y diagrama en mitades iguales, con diagrama centrado aprovechando ancho y alto, desde antes de Play. Añadir partitura ofrece Crear en el editor (nuevo piano).
- Piano táctil y MIDI: Fácil (25%), Intermedio (50%) y Avanzado (75%) de duración mínima para notas ordinarias en Ritmo, Práctica completa y Recital. Mantiene exigencia de ataques, ritmo y duración excesiva; las marcas de criterios previos se conservan separadas.
- Staccato: admite ataques breves, penaliza sostenimiento excesivo. Legato: margen de unión adaptativo con referencias de 60 ms táctil y 25 ms MIDI; conserva evaluación de tenuto y ligaduras de unión. Micrófono de instrumentos de viento: se mantiene el criterio acústico y articulaciones.
- Feedback y evaluación final comparten el mismo criterio; se indica el umbral mínimo en el detalle. Las mediciones físicas del micrófono y del teclado quedan pendientes de ensayo con dispositivos reales.

## 1.1.9
- Segunda fase del informe: la pantalla de viento en móvil vertical reparte el espacio disponible entre partitura y digitación, ambas centradas; con la digitación oculta la partitura recupera la altura. Se conserva la distribución horizontal.
- Menús y funciones de ajustes en móvil vertical en una columna, con botones anchos; no reorganiza los controles de interpretación en una columna. Controles de transporte y edición accesibles con tamaños útiles.
- Piano táctil: ajuste automático evita ampliar el registro innecesariamente si empequeñece las teclas; conserva el rango de la pieza centrado y respeta el orden visual de teclas negras/blancas. Mejora el tratamiento de bordes y resaltado durante pulsaciones simultáneas. En registros excepcionalmente anchos el ancho depende del dispositivo; no se eliminan notas.
- Editor de digitación con lista de teclas de tamaño accesible, zoom, guardado visible, y mejor uso del espacio. Presentación espera a que la partitura esté lista y permite reintentar; avisos, ayuda y cierre de ajustes más claros.

## 1.1.8
- Ocarina alto en Do de 12 agujeros: registro acústico La4–Fa6, tabla de 21 posiciones cromáticas contrastadas con el fabricante STL, gráfico editable, afinador, calentamiento y timbre individual. Se distingue altura escrita de real.
- Grabaciones libres (experimental) en perfiles de viento: registra notas monofónicas y tiempos reales por micrófono, conserva finales inciertos como tales, barras horizontales con nombres de notas y teclado vertical. Escuchar, practicar imitación, corregir, guardar, importar y exportar el archivo libre propio. Sin partitura convencional ni audio almacenado; puntuación experimental independiente del ranking y exportación de seguridad propia.
- No se cambia el repertorio ni los datos existentes. Se necesitan pruebas físicas para medir precisión de micrófono en instrumentos reales.

## 1.1.7
- Editor continuo de piano: rejilla ajustada al zoom hasta semifusas cuando la resolución MusicXML lo admite; avance por subdivisiones exactas, previsualización ajustada a la misma rejilla de la edición, ampliación hasta 500 % sin estirar indefinidamente las alturas. Los bordes de la barra seleccionada permiten acortar y alargar.
- Botones Derecha/Izquierda asignan la nota seleccionada a la mano elegida, manteniendo altura, duración y ataque, incluso al separar un acorde. Se busca una voz compatible y no se sobrescriben notas existentes. Las ligaduras/grupos irregulares protegidos exigen revisión.
- Borrar, Deshacer y Rehacer accesibles en la barra superior; atajos de teclado en ordenador, historial de cambios y selección resaltada.
- Conserva originales y demás modos. La aplicación publicada utiliza el archivo base más las actualizaciones de código versionadas en GitHub.

## 1.1.6
- Fiabilidad (fase 1): detector monofónico multirregistro, ventana rápida para la mayor parte del registro y ventana larga decimada para graves, comprobación de energía fundamental ante armónicos; conserva marcas acústicas de ataque/final. Umbral adaptativo independiente de la frecuencia de frames.
- Afinación experta en instrumentos de viento y cuerda frotada: desviación mediana, margen de 8 cents, hasta un 10% de diferencia en puntos; sin puntuación negativa por datos no medidos, y récord comparable solo con cobertura suficiente. Criterio nuevo y separado del anterior. El detalle distingue entrada correcta de duración/articulación insuficiente.
- Copias: incluye el estado de sensibilidad automática, admite hasta 12 MiB, mayor límite de registros y aviso en caso de cuota, sin truncamiento silencioso. El intento y la mejor marca se guardan juntos a partir del estado reciente, con Web Locks si están disponibles; clasificación general local optativa y evolución separada por perfil.
- MIDI: cierre del puerto propio al cancelar o finalizar, incluido al cancelar mientras todavía se abre. No se altera un puerto abierto por otro consumidor.
- Sin cambios de repertorio, interfaz de partitura, editor, cascada ni grabación MIDI avanzada. La precisión física del micrófono y del teclado conectado requiere prueba de dispositivo.

## 1.1.5
- Anacrusas: el metrónomo cuenta los tiempos que faltan hasta completar el compás de entrada, mantiene el acento en los límites escritos y respeta anacrusas fraccionarias. Las guías de cascada y las luces de pulso muestran la misma fase métrica; recital conserva solo la entrada.

## 1.1.4
- Editor de piano continuo: ambas manos en una única línea de tiempo horizontal, teclado fijo a la izquierda, guías de compás/tiempo/subdivisión, edición de barras por arrastre y ambos extremos, zoom y desplazamiento táctiles.
- Crear partituras de piano vacías, introducir figuras y añadir compases, abrir archivos, guardar copias en el repertorio, exportar MusicXML/MuseScore y guardar en la ubicación que permita el navegador. Eliminar ediciones importadas con aviso y confirmación; se conservan los originales externos.
- Digitaciones habituales por usuario, instrumento y nota, con editor gráfico ampliable, guardado y restauración del estándar. Las posiciones específicas de cada partitura conservan prioridad; las habituales se incluyen en la copia de usuario.
- Controles rápidos adaptables al espacio disponible, respetando instrumento y modo, con opciones secundarias accesibles en pantallas pequeñas.
- Metrónomo de práctica y guías de pulso: respetan los cambios de compás y tiempos fuertes, también en fragmentos y al variar el denominador.
- Ritmo y recital en piano táctil/MIDI: las notas ordinarias en niveles flexible/equilibrado obtienen crédito completo de duración desde el 50% escrito; el ataque, la duración excesiva, el experto, las ligaduras, articulaciones y evaluación acústica conservan sus criterios. Los récords con otro criterio se conservan separados.

## 1.1.3
- Solo notas con acompañamiento: cada nota de la otra mano conserva su duración completa y su ataque original aunque haya varias pulsaciones del alumno durante ella; no se reinician las voces al avanzar. Se mantienen los silencios, las repeticiones escritas y la espera hasta el siguiente ataque.

## 1.1.2
- Editor de barras para piano de dos pentagramas: manos independientes, acordes y voces, subida/bajada de alturas, desplazamiento y duración cuando hay espacio en la voz.
- Claves de sol o fa por pentagrama, tonalidad mayor/menor, compás y tempo desde el compás seleccionado; escritura enarmónica y alteraciones accidentales adaptadas a la armadura.
- Guardado como copia independiente del MusicXML importado. Las estructuras ligadas o rítmicas complejas se conservan protegidas; los cambios incompatibles no recortan eventos.
- Editor gráfico de digitaciones: fragmento real de la partitura, selección de nota, gráficos de viento pulsables y posiciones de cuerda; aplicar a una ocurrencia o a todas las iguales de la partitura, restauración independiente del archivo original.
- Distribución adaptable del editor, navegación directa de manos y controles avanzados agrupados.

## 1.1.1
- Tamaño de pentagramas ajustable por gesto de pellizco o deslizador en Vista y ayudas, con límites relativos al área útil, centrado y preferencia guardada por usuario e instrumento.
- Nombres de notas con separación horizontal calculada por el motor de notación; las etiquetas se ajustan a su columna y la partitura se desplaza si necesita más anchura.
- Restablecimiento inmediato y conservación de la posición musical al ajustar el tamaño.

## 1.1.0
- Rediseño Ruta de inicio, biblioteca, preparación, reproductor, ranking/resultados, perfiles, ajustes, visor/editor y Práctica Lab. Controles esenciales agrupados y ajustes avanzados separados, con vistas adaptadas a móvil, tablet y escritorio.
- Teclado proporcional compartido entre partitura, cascada y reproductor, con registro adaptado a la orientación y altura disponible; conserva todas las notas y la posición de las teclas negras.
- Reproductor con bucle A–B, progreso, saltos y pantalla enfocada. Biblioteca con favoritas, recientes, selector único de importación y visor ampliable. Editor de una voz con modo de barras editable.
- Preserva perfiles, archivos, puntuaciones y motores de reconocimiento existentes.

## 1.0.48
- En el reproductor, los controles de reproducción se sitúan encima de la cascada y de su regla de compases, sin interponerse entre las barras y el teclado. Se conserva el acceso a los controles en pantalla completa y la opción de ocultar el teclado.

## 1.0.47
- Corrige una excepción al reaparecer la clave fija cuando la partitura comienza a desplazarse en continuo. El seguimiento sigue funcionando al cruzar el centro y reduce las actualizaciones innecesarias de la cabecera.

## 1.0.46
- En continuo, la partitura empieza en su posición natural a la izquierda. El cursor avanza hasta el centro, donde permanece mientras el papel se desplaza suavemente. La posición ya no cambia al pulsar Play y se recupera al reiniciar.

## 1.0.45
- En móviles horizontales, los controles de instrumentos monofónicos se sitúan en una barra superior compacta, como en piano. La partitura se centra en el área restante y las posiciones permanecen a la izquierda; los controles pueden desplazarse horizontalmente si no caben.

## 1.0.44
- Centrado vertical de los pentagramas en el espacio real de lectura del móvil en vertical, con o sin posiciones, teclado o afinador. Las vistas continua, cuatro compases y por sistemas se recolocan cuando cambia la altura disponible, sin desplazar innecesariamente la nota activa.

## 1.0.43
- El borde degradado de la clave fija se detiene antes del primer ataque. Se calculan los límites reales de la cabeza de nota (incluidos acordes) y se limita el guardado blanco y el fundido para no ocultar la nota inicial. El fundido de las notas ya recorridas se conserva.

## 1.0.42
- Recupera el tamaño de lectura en móviles verticales con una separación objetivo de 9 px entre líneas (10 px en piano), sin comprimir los compases densos. Si un sistema no cabe, permite desplazamiento horizontal y sigue la nota activa.
- Las posiciones y el teclado conservan su propio espacio; la partitura dispone de una fila flexible y mantiene las ayudas de lectura y marcas. Las vistas continua y de cuatro compases mantienen su seguimiento. La vista por sistemas respeta la preferencia del cursor (triángulo en Solo notas por defecto, línea opcional).

## 1.0.41
- Reproductor independiente con seguimiento de partitura, reproducción, pausa, detener, inicio, búsqueda, ajuste del tempo original y teclado iluminado opcional en piano. No guarda puntuaciones.
- Posiciones sincronizadas opcionales para los instrumentos de catálogo: gráficas de viento (referencia por modelo y registro), cuerda y traste, posiciones básicas de violín/violonchelo y láminas de xilófono/marimba. Edición local por nota y partitura. Se muestran únicamente posiciones documentadas o sugerencias compatibles. Flauta dulce soprano barroca. Créditos en fingering-guide/SOURCES.md.
- Tablatura continua de guitarra, con seis cuerdas y trastes, línea de ataque y evaluación de notas/ritmo sin afirmar que el micrófono distingue digitaciones. Lee cuerda/traste de nuevos MusicXML cuando coinciden con la altura.
- Partitura por sistemas en WebMscore, con desplazamiento vertical, cursor, marcas y ayudas de lectura, además de las vistas anteriores.
- Sensibilidad adaptativa opcional, activada por defecto: umbral de detección limitado según ruido y notas suaves; entrada del modelo de piano normalizada sin cambiar tiempos. Requiere validación con instrumentos físicos.

## 1.0.40
- Lector Audiveris opcional de PDF o fotos (hasta 12 páginas y 32 MB). Motor externo privado instalable en PC/Mac, compatible con servidor HTTPS autenticado; GitHub Pages y Sites estáticos no ejecutan Java. Conserva el lector local básico.
- Revisión previa en WebMscore, avisos de reconocimiento, edición de melodías compatibles, exportación MusicXML/MSCZ e incorporación por el flujo de biblioteca existente. Nunca se envían archivos hasta pulsar Reconocer; la clave queda solo en memoria, los temporales del motor se eliminan.
- Motor descargable desde la app con instrucciones. iPhone/iPad requieren un motor HTTPS accesible o transferir el MusicXML. No hay un servidor público de reconocimiento incorporado.

## 1.0.39
- Nombres Do–Si del teclado opcionales e independientes de los nombres de partitura y cascada, ocultos por defecto; centrados en la zona libre de la tecla blanca y adaptados a su anchura. Preferencia por usuario y en las copias de seguridad.

## 1.0.38
- Corregida la capa de firma fija en vista previa y repaso: las líneas de unión tienen fondo transparente, sin sombra ni superposición sobre la clave. En el primer compás se mantiene la firma original de MuseScore, sin duplicarla.
- El repaso arranca con la partitura desde su comienzo (o el tramo correspondiente), sin cursor de ejecución ni margen de centrado de notas. Al desplazar horizontalmente se conserva el contexto de clave, armadura y compás; las flechas respetan los extremos del desplazamiento. Se mantienen los colores y marcas de evaluación.
- Reproducción del defecto y comprobación con el vals 3/4 en viewport de iPhone 11, en vista continua y cuatro compases.

## 1.0.37
- Recreación visual del contacto de barras de MuseScore.com: núcleo blanco compacto justo antes de la línea, halo tenue del color de la mano y nube ascendente de partículas diminutas, dispersas y con brillo variable; persisten brevemente después de soltar. Implementación original, sin recursos ni código de terceros.
- Emisión temporal constante por tecla, límite de 180 partículas en vistas pequeñas y 420 en amplias, y comprobación de ocho notas simultáneas. Conserva los ajustes de colores, desactivación de efectos y reducción de movimiento, sin alterar reloj ni criterio de puntuación.

## 1.0.36
- Simulaciones de iPad, iPhone 11, Android (vertical y horizontal) y PC. El tirador tiene su propia franja y deja visibles las marcas de acierto y las notas; mantiene el teclado abajo y la partitura se reajusta al espacio superior.
- Cabecera compacta sin solapes en móviles estrechos; resultados recientes y mejores puntuaciones en una columna a menos de 480 px.
- Conserva las marcas de acierto, error y corrección al alternar Cascada y Partitura durante la interpretación. Un nuevo ejercicio sigue borrando su propio feedback.
- Verificación de navegador con perfil sintético: acorde, error y rectificación, arrastre, siete formatos, interrupción, recital con compás de entrada y final automático, escucha de referencia, selector de micrófono sin activarlo. No es una prueba de Safari/Android nativo ni de hardware real.

## 1.0.35
- En tablet, el piano táctil ocupa por defecto el 46 % de la altura. Un tirador independiente permite ajustar entre el 22 y el 56 %; la partitura se centra en el hueco restante y la cascada mantiene la alineación con las teclas. Preferencia por usuario, sin alterar iPhone.
- Efectos de cascada inspirados en el visor de MuseScore.com: núcleo luminoso, pequeñas partículas que ascienden durante cada nota mantenida y destello al liberar. Funciona también en la escucha de referencia, con límite de partículas, reducción de movimiento y ajuste para desactivarlo. Sin cambios en la evaluación.

## 1.0.34
- Sensibilidad ampliada a 150 %, hasta cuatro veces menor umbral que el máximo anterior. Se conserva el rango 0–100 % y la calibración automática; el umbral se muestra en dBFS.
- El detector monofónico utiliza transiciones acústicas observadas para fechar ataques y finales y distinguir reataques con silencios breves. En el conjunto sintético de 13 notas (incluye pianissimo, legato, trémolo y repetidas a 25 ms), se detectaron los 13 ataques y finales con error medio 10,9/4,2 ms. No implica medición de latencia física.
- Se distinguen finales acústicos estimados, finales no medibles y liberaciones físicas. En micrófono los finales no medibles no se penalizan ni se inventan; intentos parciales de duración quedan en historial sin nuevo récord completo. El adaptador polifónico conserva reataques confirmados próximos y marca el final truncado como incierto.
- Nuevo ajuste Exigencia rítmica (Flexible, Equilibrada, Experta) en ritmo, práctica completa y recital; ventanas de ataque/intervalo/duración, coordinación de acordes y feedback live/final adaptados. El nivel se guarda por usuario/instrumento y separa rankings; Solo notas no cambia. Una cancelación táctil externa no se interpreta como una liberación voluntaria.
- Revisión 3 únicamente para micrófono temporizado. Táctil/MIDI equilibrados conservan su criterio, todos preservan los resultados anteriores. Copias de seguridad y evolución incluyen nivel y cobertura de duración. Comparativa y evidencia: [tests/audio-precision-review-v34.md](tests/audio-precision-review-v34.md).

## 1.0.33
- Cascada con fondo azul noche más limpio, guías tenues, barras de cristal con brillo y un teclado de altura equilibrada. Las teclas no utilizadas en el tramo se atenúan de forma opcional, sin impedir tocarlas ni modificar la evaluación. Entrada táctil, MIDI y micrófono conservan sus controles y modos.
- Los nombres y digitaciones en las barras muestran la indicación escrita en MusicXML (bemoles, sostenidos, dedos), incluso en importaciones antiguas con su fuente original disponible. Las digitaciones de cascada se pueden ocultar de forma independiente de las de partitura. No se inventan digitaciones en MIDI.
- Barra fina superior y regla de progreso por compases en su propio espacio: refleja el tramo elegido y permite seleccionar compases antes de comenzar, sin saltos durante una interpretación ni en recital. Conserva los compases escritos y los cambios de compás MIDI en recital.
- Inspiración visual: Synthesia, Neothesia, Sightread, BetterThesia y PianoBooster. Conserva el motor MuseScore, la evaluación revisión 2 y los récords.
- Pruebas de navegador en escritorio y tamaños simulados de iPhone 11 (vertical/horizontal) e iPad; comprobadas las barras con alteraciones y digitaciones reales, el selector de tramo, las teclas atenuadas, el avance al acertar y la vista de partitura. Sin medición de hardware físico.

## 1.0.32
- Nuevo criterio de evaluación (revisión 2): emparejamiento uno a uno de alturas con el ataque escrito más cercano coherente; notas repetidas y subdivisiones rápidas conservan su independencia. Ventanas temporales adaptadas a la separación real entre ataques y resolución del método de entrada.
- Ritmo fijo y práctica completa/recital comparten asignación temporal para evitar aciertos fuera de la pieza o dobles aciertos. La coordinación dentro de acordes se evalúa respecto a su centro. Se distinguen omisiones, extras, adelanto/retraso, duración y articulación; los indicadores en directo son provisionales y el informe final alinea los ataques.
- Se añade ajuste residual manual del micrófono de −250 a +250 ms, por perfil e instrumento, por defecto 0 ms; únicamente modos temporizados. La corrección afecta a marca temporal, no al tempo, y el análisis diferido de Google conserva sus timestamps de captura. No equivale a medir físicamente la latencia del dispositivo.
- Resultados con precisión por compás, separando alturas, ventana temporal, duración y sincronización de acordes. La información por nota incluye margen adaptativo, desviación y coordinación. Las marcas de evaluación anterior se conservan; nuevo criterio separado de histórico y rankings/series por configuración y tempo (Ritmo y Completa). Puntos sobre 1.000, intentos interrumpidos en historial pero no en récord de pieza completa. Exportación/backup conserva nuevos datos.
- Mantiene WebMscore: centrado continuo horizontal y vertical (primera a última nota), mismo factor de posición para cursor y partitura y clave fija con puente sin reconstrucciones repetidas. Preserva opción de cuatro compases, nombres/digitaciones, ticks y gran pentagrama de piano.
- [Comparativa y método de puntuación](tests/score-precision-review.md): Synthesia histórico, Neothesia, BetterThesia, PianoBooster, Pianly y documentación Sightread. Implementación original.
- 45 suites automatizadas y comprobación de navegador con dimensiones de iPhone 11, incluyendo resultados, filtro de marcas antiguas, partitura y corrección manual de micrófono. La latencia física de dispositivo y piano sigue pendiente de prueba real.

## 1.0.31
- Cascada con fondo azul noche, carriles y teclado renovados, línea de contacto al borde de la tecla, barra superior fina y progreso discreto. Inspiración visual y técnica: Synthesia histórico, Neothesia y BetterThesia; implementación y recursos originales de Práctica.
- Ajustes de cascada: escala vertical 60–150 % independiente del tempo, guías de teclas y de pulso/compás configurables, acceso a tramos. El teclado guía puede mostrarse u ocultarse con micrófono o MIDI en cascada, por perfil, también en la vista previa; la entrada táctil conserva el teclado. La partitura tradicional y los instrumentos monofónicos no cambian.
- Easing de 120 ms para el avance visual de Solo notas sin acompañamiento, sin bloquear la detección de los ataques siguientes. Con acompañamiento y en modos rítmicos permanece el reloj musical. Partículas luminosas limitadas, color por mano/nota, respetan reducción de movimiento; cola final preservada.
- Informe de resultados con racha de ataques escritos acertados, recomendaciones de tramos de dos compases donde hubo más errores y sugerencia de aumentar el tempo un 5 % después de dominar un ejercicio rítmico. Los tramos no modifican el ranking de la pieza completa.
- Práctica Lab experimental en `dist/lab/` (también accesible desde Ajustes de piano): PitchPlease 3.2.0 continuo (MIT, pesos y WebAssembly locales), firmas acústicas entrenadas en tomas confirmadas, híbrido provisional y segunda revisión opcional con Onsets and Frames. Importación de MusicXML, MIDI y MuseScore; etiquetas corregibles manualmente o MIDI, perfiles y métricas exportables sin almacenar grabaciones. No se altera la evaluación estable ni se confunde el objetivo escrito con la interpretación real.
- Banco de pruebas FluidR3: 10 fragmentos generados con 23 ataques conocidos, separados de las tomas de entrenamiento, incluye notas incorrectas/omitidas, octavas y repetidas. El híbrido local los identifica sin extras en este conjunto pequeño; la disponibilidad estimada mediana fue 100 ms en la línea temporal del audio. No es una medición de latencia física ni garantía sobre pianos reales. El reconocimiento híbrido de Lab queda separado de la aplicación estable hasta validar sobre hardware y grabaciones independientes.
- Caché progresiva de archivos de Lab al visitar la página; Google requiere descarga inicial de pesos públicos. No se sube audio.

## 1.0.30
- En notas dobles y acordes, todos los nombres y digitaciones forman una única columna vertical por pentagrama y ataque, ordenada por altura. Incluso las cabezas desplazadas en intervalos de segunda comparten el eje de la cabeza más próxima al cursor. Para notas aisladas se mantiene la alineación con la cabeza original.
- Filas adaptativas para no perder la digitación de la otra mano cuando coinciden varios nombres y dedos; se comprueba que las ayudas no se solapen con la notación. 37 suites verificadas y partitura MusicXML de prueba con segundas simultáneas.

## 1.0.29
- Nombres de notas de piano: cada uno debajo de su propio pentagrama, alineado con el centro de su cabeza original. Los acordes tienen nombres separados y ordenados por altura; el espaciado evita solapamientos con notas, líneas adicionales y otros símbolos.
- Las digitaciones escritas en MusicXML/MuseScore aparecen encima del pentagrama correspondiente, sin duplicados. Control 1–5 y ajuste opcional cuando el archivo las incluye, guardado por perfil e instrumento y en las copias de seguridad. El triángulo se coloca por encima de las digitaciones y la línea opcional comienza debajo de ellas. El original y sus metadatos no se modifican. Posiciones ambiguas o sin espacio seguro no se adivinan.
- 37 suites superadas; comprobación en navegador con partitura de dos pentagramas, acordes, sostenidos, bemoles y digitaciones, en dimensiones de iPhone 11 vertical y horizontal.

## 1.0.28
- Ritmo, Práctica completa y Recital: información provisional de aciertos, desvíos de ataque, fallos y omisiones, con color en las notas originales o contorno de las barras. Se comprueba duración al soltar, y se conserva la evaluación completa al terminar. El micrófono polifónico diferido informa de que evalúa al finalizar, sin simular respuesta en directo.
- Línea vertical fina y centrada en modos con pulso, ajuste Automática/Siempre/Nunca. Sin acompañamiento Solo notas acepta y avanza inmediatamente a la siguiente nota; con acompañamiento respeta el intervalo escrito al tempo elegido. Entrada MIDI y micrófono comparten el reloj de salida de audio; prueba sintética con latencia de salida de 110 ms: ataques corregidos dentro de 6–14 ms, sin afirmar latencia física del dispositivo.
- Cascada: escala vertical independiente de las teclas, barras más altas y cuadrícula de pulsos con subdivisiones de compás.
- Micrófono automático de piano, Solo notas: ruta neuronal Onsets and Frames de ataques, con ventana breve adaptativa y respaldo del motor completo. 11 casos de audio de piano, 26 ataques idénticos al modelo completo; mediana CPU de inferencia 3,74 a 1,14 s, sin aumento de memoria tras 12 pruebas, no medición en iPhone. Modos rítmicos conservan el modelo completo.

## 1.0.27
- El color de evaluación modifica directamente cada cabeza de nota de la partitura original de MuseScore, sin duplicar ni superponer otro dibujo; se conserva su posición y geometría exactas.
- En Solo notas y móvil vertical continuo, la nota y el cursor permanecen centrados horizontalmente desde el primer ataque hasta el último. La clave, armadura y compás conservan su posición, con las líneas del pentagrama unidas y el fundido de las notas anteriores.

## 1.0.26
- Piano: cursor, nombres europeos y marcas de evaluación comparten las coordenadas del centro de las cabezas de nota de MuseScore, incluso en acordes y en ambas manos. Se interpola la posición entre ataques y entre compases con el mismo reloj de audio que el metrónomo, sin desplazamientos artificiales de las etiquetas.
- Las cabezas de las notas del piano se colorean como en una sola voz: verde, rojo y naranja al rectificar. Los acordes admiten feedback de las teclas individuales y el repaso final conserva los resultados por nota; al practicar una sola mano no se colorea el acompañamiento. Las posiciones ambiguas no se asignan por suposición.

## 1.0.25
- Piano: el selector Entrada ofrece Micrófono automático (detecta la configuración apropiada) y Micrófono normal (solo una nota cada vez), además de teclado táctil y MIDI. Se guarda la preferencia del usuario y se conserva en sus copias. Si la parte seleccionada contiene acordes o notas superpuestas, el modo normal avisa antes de empezar y permite elegir una mano melódica o el automático; no genera una puntuación engañosa. Otros instrumentos conservan exclusivamente el micrófono normal.

## 1.0.24
- El selector de entrada se denomina Micrófono; debajo se indica automáticamente si la parte usa el detector melódico directo o el polifónico. Evita presentar como beta un ejercicio de una sola voz.

## 1.0.23
- La partitura vuelve a mostrar las notas originales sin la nota azul superpuesta; se mantiene el triángulo, la línea opcional y las marcas de evaluación. En piano, usando el micrófono se oculta el teclado y se aprovecha su espacio en partitura y cascada. El teclado táctil y el modo MIDI conservan sus controles correspondientes.
- El micrófono del piano utiliza la detección monofónica en tiempo real para una sola línea, y Onsets and Frames únicamente con acordes o notas simultáneas de la parte o tramo seleccionado. Se actualizan las indicaciones del modo.

## 1.0.22
- Corrección exclusiva del selector de archivos de iPhone/iPad: se elimina el filtro nativo de extensiones al abrir Importar partitura, para permitir seleccionar MSCZ y MSCX incluso si iOS no reconoce sus tipos. El navegador sigue pasando el archivo al mismo importador y conversor; escritorio y Android conservan el filtro de siempre.

## 1.0.21
- La presentación de la partitura permanece visible hasta pulsar Toca para comenzar. Puede cancelarse, y no transcurre tiempo musical ni se activa el micrófono mientras se lee la ficha. La práctica guiada espera la primera nota; los modos con pulso comienzan su compás de entrada solo después de la pulsación y de preparar la entrada correspondiente.
- Comprobadas 29 baterías de pruebas y navegación real en navegador: espera sin cuenta atrás, cancelación, inicio de la lección de cuatro notas con 1.000 puntos y recital con cuenta de entrada tras la pulsación.

## 1.0.20
- Al importar una partitura, se pueden revisar y editar el título, subtítulo y autor/compositor (se proponen los metadatos de MusicXML/MuseScore si existen). Una importación cancelada no modifica el repertorio ni borra puntuaciones.
- Las fichas de Partituras permiten Editar datos de una pieza existente. Cambiar solamente sus datos de presentación conserva su identificador, música, ranking e intentos. El catálogo incorporado presenta autor y subtítulo a partir de sus atribuciones; las ediciones antiguas recuperan metadatos disponibles de la notación original, sin inventar autor.
- Presentación centrada al comienzo de todas las modalidades de lección o recital: título grande, subtítulo y autor destacado en coral. Permanece brevemente antes de comenzar la detección de notas o la cuenta de entrada; el reloj musical no empieza hasta después. Diseño adaptable, incluida orientación horizontal.
- Verificación: 29 suites; importación MusicXML con campos de origen, personalización, prueba de cuatro notas con 1.000 puntos, cambio de metadatos manteniendo el ranking al 100%, recarga y prueba de recital de Jingle Bells con presentación anterior a la cuenta de entrada. No se modifican las notas de las partituras por editar sus datos.

## 1.0.19
- Piano: si un pentagrama del archivo MuseScore o MusicXML solo contiene silencios, se practica únicamente la mano que contiene notas. La partitura original conserva su sistema de dos pentagramas; no se ofrecen una mano vacía, Ambas manos ni acompañamiento inexistente. En partituras con las dos manos sonoras se mantienen las tres modalidades.
- Importación: detección de coincidencias por contenido, nombre de archivo o título. El diálogo permite cancelar, conservar ambas ediciones (identificadores y marcas independientes) o reemplazar una edición concreta. Solo tras confirmar el reemplazo se retiran los récords, intentos, expresiones y lecciones recientes asociados a esa edición de todos los usuarios locales, incluidas marcas antiguas. No se toca el PDF/MuseScore original del dispositivo. La nueva edición queda sin resultados; si falla el guardado se conserva la anterior.
- Verificación: 27 baterías; prueba real en navegador de MusicXML y archivo nativo MSCX con un pentagrama en silencio, cuatro notas acertadas (1.000 puntos), detección de coincidencia, cancelación, conservación de dos ediciones independientes y reemplazo de la edición con dos registros, con ranking vacío para la nueva y la copia. Se conservó el resto del repertorio y sus marcas.

## 1.0.18
- Práctica se puede instalar como aplicación web en Android y navegadores compatibles, con nombre, icono original en tamaños 192/512, icono adaptable Android y acceso a pantalla de inicio de iOS. Se conserva la orientación libre y la interfaz existente.
- Botón Instalar aplicación en el menú principal cuando procede, diálogo nativo si el navegador lo admite y guía desde su menú en caso contrario. En una aplicación ya instalada se oculta. La versión pública conserva una copia de los recursos básicos para fallos de conexión; no promete uso offline de todos los modelos y sonidos. No se cachean datos personales ni se altera el almacenamiento local.

## 1.0.17
- Solo notas conserva el avance guiado y la espera hasta el siguiente ataque. Ritmo ahora avanza automáticamente al tempo elegido; evalúa intervalos y duraciones a ese tempo sin puntuar el desfase absoluto. Práctica completa y Recital siguen evaluando también el pulso absoluto; Recital respeta el tempo original.
- Los modos con reloj empiezan con una cuenta atrás audible de un compás completo, a la unidad de su denominador: dos negras en 2/4, tres en 3/4, seis corcheas en 6/8, etc. La cuenta de entrada suena incluso si se desactiva el metrónomo durante la interpretación.
- En partitura y cascada, el cursor y las barras avanzan a velocidad musical y terminan automáticamente aunque se omitan notas. El acompañamiento es continuo en Ritmo; el piano por micrófono mantiene el análisis posterior de Onsets and Frames.
- Verificación: 25 suites, compases 2/4, 3/4, 4/4, 6/8, 9/8, 12/8 y 2/2; prueba en navegador con MusicXML 6/8 a 45 negras/min (90 corcheas/min), cuenta visible, desplazamiento y seis omisiones sin pulsar, en Ritmo/partitura y Recital/cascada. Los resultados sin notas no se guardan; falta prueba física de audio.

## 1.0.16
- Desplazamiento musical a velocidad proporcional al pulso: en Solo notas y Ritmo a tu tempo, cada ataque correcto pone en marcha un tramo hasta el siguiente ataque, con duración exacta según el tempo elegido, y la vista espera allí. Las barras y la partitura usan la misma posición musical. Práctica completa, Recital y escucha de guía se sincronizan con el reloj de salida de audio.
- La partitura continua y la vista de cuatro compases interpolan las posiciones musicales entre notas, también en móvil vertical. Se mantienen la clave fija, el margen y el fundido; la nota pendiente se resalta con su propia posición, no con la del cursor durante el desplazamiento.
- El final de la última nota respeta su duración musical y la cola visual en las dos vistas. El modo de ritmo libre del piano con análisis polifónico diferido ofrece una guía a tempo (también en barras), ajustable con navegación, pero sigue evaluando la interpretación al terminar, no pretende esperar en tiempo real.
- Verificación: 24 suites; duraciones de semicorchea a ocho pulsos, cinco tempos, espera, fin, interpolación y reanclaje comprobados. En navegador, avance continuo, parada en la nota siguiente y cambio de partitura a cascada durante una lección de nueve notas (1.000 puntos). Falta prueba física en iPhone/iPad.

## 1.0.15
- Ritmo a tu tempo, Práctica completa y Recital evalúan la duración de acuerdo con la articulación escrita: staccato, staccatissimo, legato y tenuto. La conexión del legato se mide entre el final y el siguiente ataque en la misma voz; se conservan los silencios y no se confunden las ligaduras de unión con reataques.
- Las notas repetidas consecutivas admiten 25 ms adicionales de liberación y reataque sin penalizar el pulso ni inventar un ataque. Se aplica a las entradas táctil, MIDI y micrófono (estimación acústica, dependiente del dispositivo).
- El detalle de resultados incluye la nota articulada, su puntuación específica y la separación/solape. Una articulación insuficiente se señala en la partitura de revisión.
- El detector monofónico conserva pausas breves confirmadas entre alturas distintas y puede reconocer un reataque tras un silencio de 25 ms, si la resolución de audio lo permite.
- Verificación: 23 suites, incluyendo interpretación sintetizada con tres tipos de entrada en ritmo y pulso; señal de micrófono simulada con silencio de 32 ms, nota repetida y cambio ligado. Falta validar con instrumentos y dispositivos físicos.

## 1.0.14
- Acompañamiento opcional: al practicar una mano de piano, se escucha la otra. En Solo notas y ritmo libre avanza hasta el siguiente ataque al tempo elegido; en pulso y recital sigue la interpretación continua. Con micrófono se requiere confirmar auriculares; el modo de ritmo polifónico diferido no ofrece acompañamiento sincronizado. Al importar MusicXML/MuseScore con varias voces, las voces monofónicas válidas se pueden seleccionar como principal y el resto como acompañamiento. Se conserva la notación escrita de la voz seleccionada; en MIDI multipista se reconstruye la notación.
- Pantalla motivadora de finalización con una puntuación de 0 a 1.000, mensajes según la marca y botón Ver resultados. El informe detallado mantiene sus porcentajes y registros anteriores.
- Ajustes por instrumento: color de la nota resaltada; piano con colores independientes de mano derecha, izquierda y melodía sin mano asignada, compartidos entre cascada y teclas. Valores originales y restablecimiento disponibles.
- La clave fija mantiene su posición inicial y el margen izquierdo. La transición repinta únicamente las líneas del pentagrama, con franja opaca que oculta las líneas adicionales y fundido progresivo.
- Ritmo táctil: 20 ms de margen adicional en intervalos entre ataques, manteniendo la duración de las notas y el desfase real. El informe de ritmo libre separa intervalos y duración; la calibración explica su alcance y cómo verificarla. Los controles de menús bloquean el zoom por doble toque.
- Protección táctil del teclado, también antes de empezar: inhibe la selección, lupa y menú contextual nativos en la superficie de las teclas; conserva el multitáctil y la navegación del resto de la aplicación.
- Verificación: pruebas automatizadas de acompañamiento, puntuación, colores, clave, sincronización y regresiones. Prueba en navegador de una melodía de nueve notas, práctica de una mano con acompañamiento (1.000 puntos), e importación real de MusicXML con melodía y piano separado. Pendiente comprobar la lupa y el comportamiento acústico en iPhone/iPad físicos.

## 1.0.13
- Calibración del piano táctil: diferencia explícita entre valor guardado y pendiente; comprobación independiente del ajuste guardado, con desfase observado, residual estimado y dispersión. Los resultados muestran la corrección realmente aplicada, la desviación media y su sentido. Se conservan las marcas anteriores.
- Práctica completa y Recital táctiles: margen adicional de ±20 ms al criterio de pulso, sin modificar tiempos registrados ni la precisión de las duraciones o de otras entradas. El margen total sigue adaptándose al tempo.
- Cascada: la última barra termina de recorrer la pantalla antes de mostrar resultados, tanto en modos de espera como en pulso. La cola visual no amplía artificialmente la duración registrada de la última nota.
- Durante la práctica con piano táctil, la selección, el menú contextual y el gesto de pellizco se bloquean en el área de interpretación, sin bloquear los acordes multitáctiles ni la navegación de menús.
- Zona de clave fija: franja blanca limpia antes del fundido de las notas, con líneas del pentagrama continuas y un margen adicional para las alteraciones.
- Pruebas: 16 suites; simulación con corrección guardada −10 ms, resultado 100% en pulso y ritmo, 0 ms residuales en la pieza y ±95 ms de tolerancia total a 84 ppm; cola de la última barra verificada y seis eventos táctiles cancelados únicamente durante la práctica. Falta prueba en el iPhone físico.

## 1.0.12
- Partitura: un solo indicador de compás en la vista vertical. Triángulo superior más grande; la línea vertical se activa en Ajustes y está apagada inicialmente. En Solo notas, las cabezas de las notas pendientes se colorean en azul si su correspondencia con el grabado es fiable; la opción es configurable. Las marcas de evaluación conservan sus propios colores.
- Fundido progresivo al entrar las notas en el área fija de clave, armadura y compás. Las líneas del pentagrama se reproducen sin huecos en la zona del fundido, usando la geometría y escala originales del grabado.
- Cascada con barras de cristal, reflejos suaves en los bordes, luz de contacto en notas mantenidas y destello breve al soltarlas. Conserva los colores de manos y la alineación con las teclas; evita destellos si el dispositivo prefiere movimiento reducido.
- Piano táctil: pulsaciones y liberaciones fechadas con la marca temporal original del evento, reloj de salida Web Audio y compensación residual por usuario; el cursor y las luces de pulso siguen la referencia audible. El metrónomo utiliza programación adelantada independiente del renderizado de pantalla. Calibración optativa de ocho toques después de cuatro pulsos de entrada, con mediana y rechazo de mediciones insuficientes o dispersas. El desfase se puede corregir manualmente; Solo notas y el ritmo relativo conservan su criterio.
- Referencias técnicas: [Web Audio getOutputTimestamp](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/getOutputTimestamp) y [Event.timeStamp](https://developer.mozilla.org/en-US/docs/Web/API/Event/timeStamp). La calibración depende del dispositivo y la salida de audio: no garantiza una medición acústica exacta en hardware no probado.
- Verificación: 15 suites; en navegador, calibración simulada +35 ms con 8/8 toques, práctica de 9 notas 100% en ritmo/pulso y 0 ms de desfase medio sintético; rechazo sin toques, preferencias persistentes y resaltado de una/ambas manos.

## 1.0.11
- Teclado continuo de borde a borde, pegado al límite inferior de la ventana, tanto con registro automático como manual. Se mantiene la altura ampliada y el mínimo de notas de la pieza. En iPhone, la superficie del teclado se extiende a las zonas seguras laterales e inferior, los controles conservan sus márgenes de seguridad y las barras de la cascada siguen alineadas.
- Partitura continua en móvil vertical: escala de lectura más equilibrada, clave/armadura/compás fijos con separación, indicador de compás, cursor con punta superior y desplazamiento suave entre columnas reales. Reserva espacio delante de la nota objetivo y al final de la pieza; en archivos con anclaje aproximado se conserva el seguimiento por compás. Oculta nombres de teclas si el registro manual es demasiado estrecho para leerlos.

## 1.0.10
- Teclado de piano centrado horizontalmente tanto en automático como en manual, con teclas proporcionadas y mayor altura en móvil horizontal. Cascada alineada con el registro.
- El ancho manual no permite excluir ninguna nota de la pieza o del tramo elegido; el mínimo se calcula a partir de las alturas extremas y las octavas adicionales se reparten alrededor de ese registro. Si el registro es muy amplio, se ajusta al ancho disponible sin recortar teclas.
- Ajustes de práctica: casilla opcional para mostrar nombres de notas, sincronizada con el botón Do de la partitura y guardada por usuario. Reconoce las alteraciones originales en MusicXML cuando la asociación con el grabado es fiable.
- Verificación: doce suites, 57.792 combinaciones de registro y pruebas visuales simuladas de iPhone 11, iPad y vertical; MusicXML real de prueba mostró Do♯, Re♭, Re♯ y Mi♭.

## 1.0.9
- Piano: nueva vista de interpretación con barra superior compacta y desplazable, partitura centrada verticalmente en el espacio disponible, teclado a ras del borde inferior. Al ocultar el teclado guía la partitura se reajusta. En iPad aumenta la escala de la notación.
- Ayudas opcionales: nombres escritos Do–Si y alteraciones bajo la partitura cuando existe correspondencia fiable; marcas de evaluación en una franja propia, sin cubrir las notas (verde, rojo o naranja cuando se rectifica). Conserva la lectura de sol y fa unidos.
- Piano guía para micrófono o MIDI: ilumina las teclas de la siguiente nota o acorde; verde mano derecha y azul mano izquierda (convención de Synthesia, https://www.synthesiagame.com/support/Guide/songSetup). No se inventa una mano en archivos sin separación fiable. En ritmo polifónico diferido, navegación de guía manual y análisis al finalizar.
- Cascada alineada con las teclas, ancho automático según el registro de la pieza/tramo (mínimo una octava) o deslizador manual de 1–7 octavas. Las preferencias se conservan por usuario.
- Entrada USB MIDI exclusiva de piano, con selector de dispositivo, acordes, pulsación/liberación y desconexión segura. Compatible en navegadores que exponen Web MIDI y con permiso; no envía MIDI de salida al instrumento. En Safari sin Web MIDI permanecen táctil y micrófono. Instrumentos de una voz siguen con micrófono y partitura.
- Pruebas: 12 suites automáticas; tamaños iPhone 11 e iPad simulados, guía, rango, cascada, ocultación, perfil de violín; MIDI simulado completa la pieza de dos manos con 14 aciertos/100 %, marca naranja tras rectificación y cancela al desconectar. No sustituye una prueba con dispositivos físicos.

## 1.0.8
- Ajustes de sensibilidad del micrófono (0–100 %, predeterminado 50 %) por usuario e instrumento, con prueba local del nivel y umbral visual. Guardar o cancelar; restauración del valor predeterminado y copia de seguridad.
- Umbral de detección adaptable en instrumentos monofónicos y afinador; en piano Onsets and Frames, umbral de ataque y liberación guiados y ajuste de nivel de entrada sin saturación, también en análisis diferido. El 50 % conserva el comportamiento anterior. No modifica la ganancia física ni garantiza el reconocimiento de todos los acordes.
- Ajuste automático en dos pasos: mide el silencio ambiental durante 2 s y notas suaves durante 4 s; recomienda un valor revisable antes de Guardar. No cambia la sensibilidad si las señales no se separan de forma fiable.
- La prueba no registra puntuaciones ni guarda audio; se detiene al cerrar o cambiar de pestaña.

## 1.0.7
- Piano: selección de mano derecha, izquierda o ambas en Lección y Recital; notas de cada pentagrama y rankings por mano, sin modificar marcas anteriores. Las partituras con dos pentagramas conservan sol y fa unidos por la llave y las barras comunes; MIDI sin separación explícita conserva sus pistas.
- Entrada de micrófono polifónico beta con [Onsets and Frames de Google](https://magenta.withgoogle.com/oaf-js), biblioteca Magenta.js 1.23.1 local (Apache 2.0) y checkpoint oficial cuantizado descargado bajo demanda. Audio transitorio en el dispositivo, sin subir grabaciones. Solo notas analiza nota/acorde por nota/acorde; Ritmo, Práctica completa y Recital analizan al final. No se garantiza respuesta en tiempo real; si falla el análisis, no guarda una marca. El reto de expresión de una sola voz conserva el detector anterior.
- En móvil horizontal con micrófono de piano, pentagrama doble centrado, controles compactos y estado visible. Vista táctil y otros instrumentos conservados.
- Validación: reconocimiento real de dos acordes de 2/3 notas, repetición y melodía (11/11 alturas de las muestras FluidR3; no equivale a una prueba física). Latencia de inferencia en navegador de pruebas de varios segundos; pruebas de captura simulada, cancelación, guardado y transcripción al final. No probado en iPhone físico.

## 1.0.6
- Jingle Bells (estrofa y estribillo, do mayor, nivel fácil) y Carol of the Bells / Shchedryk (melodía de Leontovych, sol menor, nivel intermedio): arreglos monofónicos sin letra, disponibles en Partituras, Lección, Recital y Ranking.
- Fuentes: [Jingle Bells, melodía de dominio público](https://www.mobilehymns.org/PDF/Jingle_Bells.pdf) y [Shchedryk, partitura original de Leontovych](https://imslp.org/wiki/Carol_of_the_Bells_(Leontovych,_Mykola)). La versión didáctica de Práctica usa una sola pasada y la línea melódica del compositor; no utiliza el arreglo ni las letras inglesas de Wilhousky.

## 1.0.5
- Instrumentos distintos del piano en móvil horizontal: partitura centrada verticalmente, a toda anchura, con una única barra inferior de controles y afinación compacta.
- Una nota corregida aparece naranja con ✓ durante la práctica y en el repaso. El fallo inicial sigue contando; verde ✓ identifica el acierto a la primera y rojo × el fallo sin corregir u omisión. En ritmo se conserva su criterio de puntuación.

## 1.0.4
- Piano en horizontal: solo una barra superior, la zona musical a toda anchura y el teclado abajo. La partitura encaja los dos pentagramas en altura sin deformarlos, incluso en las pantallas apaisadas más bajas.

## 1.0.3
- Piano táctil en horizontal: teclas centradas y proporcionadas, encabezado en una línea y controles debajo. La partitura conserva el ancho disponible y la cascada queda alineada con las teclas.

## 1.0.2
- Solo notas sigue esperando el acierto, pero distingue los aciertos a la primera, los fallos (aunque se corrijan) y las notas no tocadas. El repaso y el detalle conservan los errores sin penalizar varias veces la misma nota.
- Los recuentos se ven en el historial y el ranking y se guardan en la copia del perfil. Las marcas anteriores se conservan sin recalcular.

## 1.0.1
- Solo notas espera cada acierto sin mostrar tempo, metrónomo ni indicador de pulso. Ritmo a tu tempo y Práctica completa conservan el metrónomo opcional. El compás de entrada del Recital no cambia.

## 1.0.0
- Primera versión de distribución estática de Práctica.
- Usuarios locales con instrumento habitual, cambio, edición y borrado con confirmación; conserva el historial previo sin adjudicar marcas.
- Copias JSON de usuarios, estadísticas y ajustes, restauradas sin fusionar perfiles.
- Repertorio compatible y rankings por instrumento; la cascada y el piano táctil solo aparecen con Piano.
- Incluye lección, recital, escáner y editor, lectura MuseScore y reto de expresión.
