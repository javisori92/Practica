# Mis interpretaciones (recital)
- Opt-in en la pantalla de preparación del recital. El grabador empieza al fijar
  el reloj musical tras la preparación y guarda eventos desde el inicio de la
  obra. El audio del micrófono es una segunda casilla explícita, desactivada por
  defecto. Usa el MediaStream que ya autorizó el usuario, no una segunda solicitud.
- MIDI y táctil conservan ataques y liberaciones físicas con milisegundos
  fraccionarios; MIDI conserva canal, velocidad de ataque y liberación cuando
  existe, y todos los valores CC64. El pedal no altera las duraciones físicas
  registradas, pero prolonga las notas al reproducir. Una nota que sigue
  pulsada al acabar se marca releaseKnown=false.
- Micrófono monofónico: registro separado de detecciones reales del motor con
  ataque estimado, última observación, final sólo si hay evidencia acústica,
  mediana de cents, confianza y marca de incertidumbre. No se fabrican
  eventos MIDI de una grabación de audio. MIDI exporta sólo las detecciones
  fiables, con una velocidad fija declarada (el micrófono no mide velocidad MIDI).
  Audio opcional: formato soportado por MediaRecorder, offset del inicio del
  contenedor, almacenamiento local; posible contaminación por acompañamiento
  si no se usan auriculares. El offset representa el reloj de software, no una
  medición garantizada de la latencia física/encoder del dispositivo.
- La copia libre conserva tempo original (mapa de tempo), compás, posición
  de los compases y acompañamiento sintetizable en el mismo reloj. Se guarda
  referencia de partitura y eventos de acompañamiento efectivamente habilitados.
  La vista es un gráfico de barras horizontales comparando eventos físicos,
  detecciones y referencia; no sustituye al visor editorial.
- Cuantizar una copia: rejilla por negras/corcheas/semicorcheas, usa el mapa
  original incluso con cambios de tempo, conserva intensidades, pedal y
  acompañamiento sin alterar la referencia. No sobrescribe el original ni
  cuantiza el audio; en la copia de micrófono se deja el audio original en
  su archivo y sólo se ajustan las detecciones suficientemente fiables.
- Archivo .record de interpretaciones v1, exportable/importable; MIDI SMF
  formato 0 exporta la interpretación (no añade el acompañamiento). La
  biblioteca está aislada por perfiles; al importar individualmente se asigna
  al perfil activo, preservando el intérprete guardado. Las copias y el
  restablecimiento total incluyen la nueva base IndexedDB; las copias anteriores
  sin este campo dejan la biblioteca intacta. Borrar historial no borra
  interpretaciones.
- Límite: 30 minutos por interpretación, 24 MiB de audio individual, 80 MiB de
  audio total, 200 registros; sin borrado automático de sesiones anteriores.
- Pruebas: lógica de captura/CC64/cuantización/estimaciones MIDI y navegación
  real en WebKit 390x844 con captura táctil y copia total. El entorno WebKit
  no incluye MediaRecorder, por lo que audio comprimido y latencia física
  real requieren verificación en dispositivo. 
