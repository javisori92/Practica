# Práctica · Estudio musical

Piano táctil, práctica de instrumentos monofónicos por micrófono, recital, partituras y ranking local. Versión inicial: **1.0.0**.

La aplicación está en `dist/`; no hay compilación ni servidor de datos. Para probarla, sirve ese directorio por HTTP en localhost o por HTTPS. El acceso al micrófono necesita un contexto seguro.

## Privacidad y copias

Los usuarios, las partituras importadas y los resultados se guardan en el navegador, separados por dominio. No se incluyen usuarios reales, copias, partituras personales ni credenciales en el repositorio. Usa **Usuarios → Exportar copia** y **Restaurar una copia** para trasladar el perfil y las estadísticas. La copia no contiene partituras ni reasigna marcas antiguas.

## Publicación

Configura **Settings → Pages → Source → GitHub Actions** una vez. El flujo valida y publica `dist/` en cada actualización de `main`.

Para una nueva versión, actualiza el código, ejecuta `node scripts/version.mjs patch` (o `minor`/`major` según el cambio), registra el cambio en CHANGELOG, comprueba los tests y sube el commit y su etiqueta `vX.Y.Z`.

## Componentes

- [WebMscore](dist/engraving/v1.2.1/SOURCE.txt), grabado de partituras. Incluye la licencia GPL y los datos de la fuente correspondiente.
- [Créditos de los sonidos](dist/sounds/ATTRIBUTION.txt), FluidR3 GM. La melodía de prueba se incluye como MIDI.

- [Práctica Lab](dist/lab/README.md): laboratorio experimental de reconocimiento polifónico local con tres motores y perfiles acústicos. Se abre desde Ajustes de piano o `/lab/`. Las firmas y las evaluaciones pertenecen al navegador del usuario; no se incluyen en el repositorio.

## Audiveris (PDF y fotos)

El lector avanzado utiliza un motor externo privado. El paquete instalable está en `dist/omr/audiveris-practica.zip` y su código en `omr-service/`. Consulta `omr-service/README.md` para conectar un ordenador o servidor HTTPS, revisar MusicXML y exportar MSCZ.

### Reproductor y posiciones (1.0.41)
Reproductor sin puntuación, tablatura de guitarra, seguimiento vertical por sistemas y guías opcionales de posiciones. Las digitaciones no son universales: consulta [fuentes y créditos](dist/fingering-guide/SOURCES.md). La adaptación del micrófono es experimental y no reemplaza las pruebas físicas de latencia y reconocimiento.
