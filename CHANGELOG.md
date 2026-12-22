# Cambios de Práctica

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
