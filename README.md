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

Este repositorio conserva el código, pruebas y activos de distribución en [practica-source.zip](./practica-source.zip). El flujo de Pages extrae y publica solo `dist/`. Para trabajar con el código, extrae el ZIP, realiza el cambio y recrea el paquete completo (sin incluir datos de usuario). El archivo VERSION del repositorio y el del paquete deben coincidir.
