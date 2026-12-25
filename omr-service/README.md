# Práctica · Motor privado de reconocimiento (Audiveris + Práctica)

La versión web de Práctica se publica en GitHub Pages, un servidor de archivos estáticos que no ejecuta Java. Este motor recibe una partitura que tú decidas procesar, ejecuta Audiveris en tu ordenador y devuelve MusicXML. El modo precisión de Práctica realiza dos lecturas independientes: PDF original e imagen gris de contraste conservador, manteniendo las dimensiones y sin borrar ni inventar símbolos; conserva el original salvo cobertura de páginas claramente superior o, con idéntica estructura y un inventario comparable, una reducción marcada de las advertencias rítmicas. Compara los compases y marca desacuerdos en notas, ritmos, voces, articulaciones, claves, armaduras, compases, matices y barras. No fusiona lecturas ni completa música que no haya detectado. Si el usuario marca que es piano, también puede reunir automáticamente falsas separaciones estrictamente verificables (un piano establecido, dos fragmentos de pentagramas genéricos con claves compatibles, coincidentes y sin solapamiento). Conserva todas las alturas y duraciones reconocidas y permite descargar la lectura anterior a esa unificación. Práctica usa su motor WebMscore para mostrarlo y exportar a `.mscz`; no envía tus partituras a GitHub.

## Windows y macOS: instalación local

1. Instala Audiveris desde su [repositorio oficial](https://github.com/Audiveris/audiveris/releases) (versión probada: 5.11.0). Comprueba que se abre correctamente. Si tu instalación ofrece `Audiveris.exe` y `Audiveris-console.exe`, usa el ejecutable de consola.
2. Instala Python 3.11 o posterior desde [python.org](https://www.python.org/downloads/). Descomprime este paquete.
3. Abre Terminal o PowerShell en la carpeta y ejecuta:

   Windows: `py -m pip install -r requirements.txt`

   macOS: `python3 -m pip install -r requirements.txt`

4. Arranca el servicio, indicando la ruta real al ejecutable de Audiveris:

   Windows: `py server.py --audiveris "C:\Program Files\Audiveris\Audiveris-console.exe"`

   macOS: `python3 server.py --audiveris "/Applications/Audiveris.app/Contents/MacOS/Audiveris"`

   Son rutas orientativas; modifica la ruta según tu instalación. En Linux, si `audiveris` está en PATH: `python3 server.py`.
5. Deja esa ventana abierta. Mostrará la dirección `http://127.0.0.1:8765` y un código aleatorio. En Práctica, **Partituras → Audiveris**, pega ambos datos, prueba la conexión y elige PDF o fotos. Por defecto está activada la lectura de precisión; desactívala si prefieres una única lectura rápida. Si ya tenías una versión antigua del motor, sustitúyela por este paquete. La casilla de revisión es obligatoria antes de incorporar el borrador o exportar a MuseScore.

Si el navegador no permite la conexión desde GitHub Pages, abre `http://127.0.0.1:8765` en el mismo ordenador. El motor local tiene su propio formulario; descarga MusicXML y úsalo en Práctica. No modifica ningún repertorio automáticamente.

## iPhone o iPad

Audiveris no se ejecuta en Safari. Puedes convertir en el ordenador y transferir el MusicXML/MSCZ por Archivos, iCloud o AirDrop. Para convertir directamente desde Práctica en el móvil, el motor debe estar encendido en un ordenador/servidor y exponerse con **HTTPS válido**, mediante una configuración privada y autenticada. El código de acceso no se guarda en el navegador; nunca lo publiques ni lo envíes en la URL. No es un servicio público hospedado por Práctica.

La opción `--host 0.0.0.0` exige definir una variable de entorno `PRACTICA_OMR_TOKEN` de al menos 16 caracteres; no uses HTTP abierto para enviar partituras por internet. Configura TLS mediante un proxy privado y limita el acceso a tu red o VPN. No se debe exponer el servicio sin autenticación. Puedes ampliar los orígenes permitidos con `--allow-origin https://tu-dominio`, sin comodines.

## Límites y revisión

Un PDF de 1–12 páginas o 1–12 fotos en orden, máximo 32 MB. JPG, PNG, WEBP, TIFF, BMP; para HEIC exporta una copia JPG. Texto, compases, repeticiones, ligaduras, dinámica, pedal y acordes pueden contener errores de OMR. Audiveris crea un borrador, no una transcripción garantizada; los avisos no sustituyen la comparación nota a nota. Práctica permite ver el borrador, editar piezas monofónicas y descargar MSCZ para editar piezas de piano en MuseScore. Archivos y resultados permanecen en una carpeta temporal privada durante cada lectura y se eliminan al terminar. No hay telemetría ni almacenamiento de partituras en el servicio. Solo se procesa un archivo/lote simultáneamente. La segunda lectura puede duplicar el tiempo; cada lectura tiene un límite propio. La coincidencia entre lecturas no es una medida de precisión ni garantiza fidelidad. La vista comparativa muestra miniaturas del original y el borrador (pueden tener paginaciones distintas). El servicio no guarda ni entrena con tus partituras.

Audiveris es software independiente de código abierto (AGPL-3.0). No se redistribuye su binario aquí. El puente invoca el ejecutable instalado por el usuario; no modifica su código.

Si el resultado advierte que no se inicializó el OCR de texto, comprueba los datos de idioma de Tesseract que utiliza Audiveris. El paquete oficial de idioma completo (no `tessdata_fast`) está en [tesseract-ocr/tessdata](https://github.com/tesseract-ocr/tessdata). Sigue la configuración oficial de Audiveris; revisa siempre los textos.

## Validación MusicXML
El motor valida localmente contra el esquema MusicXML 4.0 de W3C (archivos bajo `schema/`), sin acceder a Internet para leer un PDF. La validez del esquema no certifica que las notas coincidan con el papel. El esquema se distribuye con su aviso de autoría; procede de https://github.com/w3c/musicxml/tree/v4.0/schema, con rutas de importación locales.

## Revisión de notas e instalación local de Práctica
En la lectura de precisión, las notas que discrepan entre las dos lecturas se señalan en rojo en el editor. Los compases donde la otra lectura propone eventos ausentes se indican para revisión, sin añadirlos automáticamente. Confirma los compases y notas antes de incorporar. Las marcas son temporales y no se escriben en MusicXML. Si una partitura compleja no puede abrirse en el editor de barras, se ofrece una revisión por notas y compases con edición conservadora de altura; las duraciones, voces complejas y ligaduras deben corregirse en MuseScore si es necesario.

La edición local de Práctica en `http://127.0.0.1:8780` también se puede conectar a este motor usando su código. Para evitar problemas del Python del sistema en macOS, usa `python3 -m venv .venv`, después `.venv/bin/python -m pip install -r requirements.txt` y ejecuta `.venv/bin/python server.py --audiveris "/Applications/Audiveris.app/Contents/MacOS/Audiveris"` (ajusta la ruta si es distinta).
