# Revisión y copia portátil de interpretaciones
- Mis interpretaciones incluye un selector de partitura de referencia. Se usa
  el renderizador de MuseScore independiente que ya emplea el detalle de
  resultados; no se mueve el visor de la práctica. Se comprueba ID, parte,
  alturas, ataques y duraciones exactas con la referencia registrada y el
  mapa de tempo antes de dibujar. El cursor se desplaza sobre las posiciones
  reales de la partitura con interpolación temporal. Una partitura ausente,
  incompleta, aproximada o incompatible vuelve a Barras mostrando el motivo.
- Los resultados coloreados son las entradas de la evaluación original:
  verde acierto, naranja desajuste, rojo fallo. Se omiten cabezas ambiguas y
  las detecciones de micrófono que no tienen un inicio y final suficientemente
  fiables. No se fabrican notas extra sobre el pentagrama. La leyenda debajo
  indica los sonidos reales mantenidos; las Barras contienen los ataques
  extra y la estimación de las notas del micrófono.
- Exportar para imitar crea un nuevo .record compatible con el Grabador:
  piano/táctil o MIDI con tiempos originales en segundos y milisegundos,
  velocidades, canal, pedal CC64 y mano original cuando consta (o asignación
  automática contextual del Grabador). Instrumentos monofónicos conservan
  únicamente ataques/finales con evidencia fiable y convierten alturas
  sonoras a escritas según la transposición registrada. Una detección antigua
  sin transposición o con notas superpuestas no se inventa. No se exportan
  finales desconocidos: se avisa de cuántos se omitirán y se pide confirmación.
  Los datos originales quedan intactos; el modo libre sigue limitado a
  diez minutos según sus validadores existentes.
- Guardar para practicar permite crear la copia en el Grabador del perfil
  compatible y abre la biblioteca correspondiente. También se puede exportar
  el archivo para compartirlo o importarlo desde otro dispositivo.
- La traza de voz, cuando existe, contiene únicamente muestras reales de
  afinación y confianza del motor, no una curva inventada. En archivos más
  antiguos sin traza sólo se conservan los eventos medidos.
