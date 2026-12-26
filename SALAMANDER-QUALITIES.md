# Piano Salamander: tres calidades y descargas incrementales

El identificador histórico `salamander` sigue siendo Ligera, sin descarga adicional. `salamander-alta` y `salamander-completa` son opciones voluntarias por perfil de piano. Los tres archivos JSON conservan la misma raíz musical, 16 pitches entre MIDI 21–108; ninguna tecla queda fuera y cada transposición es como máximo de 3 semitonos.

- Ligera: original intacto, capas 4/10/14.
- Alta: añade 1/6/8/12/16.
- Completa: añade 2/3/5/7/9/11/13/15.
- Completa sigue los intervalos MIDI 1–26, 27–34, 35–36, 37–43, 44–46, 47–50, 51–56, 57–64, 65–72, 73–80, 81–88, 89–96, 97–104, 105–112, 113–120, 121–127 publicados en Data/notes.txt. Alta elige la muestra disponible más próxima. Ligera conserva su selección anterior.
- Las muestras están grabadas, no son intensidades sintetizadas. No incluye ruidos mecánicos/pedal del SFZ completo.
- No se descarga sin elección explícita, salvo recuperar la propia elección anterior. Cache Storage reutiliza archivos existentes; la aplicación comprueba estructura y SHA-256 de las extensiones nuevas. El banco anterior permanece si falla una descarga.
- La preparación empieza por una capa de referencia (16 raíces) y precarga por adelantado las combinaciones de notas e intensidades de la ventana de reproducción. Durante la primera espera de una intensidad no decodificada, se utiliza la muestra más cercana ya disponible, evitando interrupciones de sonido. Se conserva límite LRU nominal de 80 MiB de PCM por contexto, sin contar buffers de notas todavía sonando ni temporales del navegador. La decodificación tiene hasta cuatro trabajos simultáneos. No se garantiza consumo real del navegador en iPhone/iPad.
- Fuente y licencia CC BY 3.0: Alexander Holm con mapeo SFZ de kinwie, pinned `3382bf9496bba2486f5ab0de55a264d1dfc38404`. Véase `dist/sounds/ATTRIBUTION.txt`.
- Regenerar extensiones con `python scripts/build-sample-banks.py --salamander-upgrades /ruta/Samples` (o añadir argumento `alta` o `completa` para regenerar solo una).
- Pruebas: `node tests/test-sample-banks.cjs`, `python tests/verify-salamander-qualities.py URL CHROMIUM`.
