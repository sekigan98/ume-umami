# Ume Umami · Web y panel 1.2

Sitio independiente de Wix, preparado para Netlify. Incluye código completo, fotos y logo recuperados del sitio original, tipografías locales, panel de contenido y almacenamiento compartido.

## Qué incluye

- Inicio con nueva presentación y acceso a las experiencias.
- Animaciones de entrada y aparición progresiva de secciones al desplazarse.
- Flores y pétalos de ume cayendo, con menor cantidad en celulares y botón para pausarlos. Se respeta la preferencia de reducir movimiento del dispositivo.
- Firma en el footer: “Diseño y desarrollo por Tomás Romeo”, con enlace a su perfil de LinkedIn.
- Experiencias, historia, equipo y galería ampliable con fotos y videos.
- Agenda con filtros por categoría, eventos destacados, horarios, ciudad, lugar y valor opcional.
- Eventos publicados o en borrador; disponibilidad abierta, completa o cancelada. Los eventos anteriores pasan a un archivo consultable.
- Novedades con lectura ampliada. Esta sección aparece cuando hay una publicación.
- Reservas y consultas por WhatsApp. La reserva se confirma en la conversación; la web no cobra ni asigna cupos.
- Panel en `/admin` para editar todas esas secciones y los datos de contacto.
- Subida de fotos, conversión a WebP y reducción a 1600 px. El servidor acepta hasta 2 MB por imagen.
- Videos subidos desde celular o PC: MP4, WebM y MOV compatibles, hasta 16 MB y 2 minutos.
- Portada automática o elegida, progreso de carga y cancelación.
- Galería con marcos de proporción uniforme; fotos y videos completos, sin estirarlos ni recortarlos.
- Respaldo e importación JSON de textos y referencias a fotos y videos.
- Sesiones de 8 horas con cookies HttpOnly y protección del servidor para cada escritura.
- Guardado con control de versión: dos pestañas no pisan cambios sin avisar.

## Primera publicación: recomendado con un repositorio

1. Descomprimí el ZIP. La raíz del proyecto es la carpeta que contiene `package.json` y `netlify.toml`.
2. Subí el contenido a un repositorio de GitHub. Conservá `package-lock.json`. No subas `.env`, `node_modules` ni `.local-data`.
3. En Netlify importá ese repositorio como un proyecto nuevo.
4. Los ajustes están en `netlify.toml`. Si Netlify los pregunta, usá:

| Ajuste | Valor |
| --- | --- |
| Base directory | Vacío, si `package.json` está en la raíz |
| Build command | `npm run build` |
| Publish directory | `dist` |
| Functions directory | `netlify/functions` |
| Node.js | 22 o superior |

5. Antes de usar el panel, agregá estas variables en **Project configuration → Environment variables**, con disponibilidad para **Functions**. Si tu interfaz no ofrece scopes, dejalas disponibles para todos los scopes.

| Variable | Valor |
| --- | --- |
| `ADMIN_USERNAME` | El usuario elegido. Si se omite, se usa `admin` |
| `ADMIN_PASSWORD` | Una contraseña propia de al menos 12 caracteres |
| `ADMIN_SESSION_SECRET` | Un valor aleatorio distinto de la contraseña, de al menos 32 caracteres |
| `CONTENT_STORE` | Opcional: `ume-umami-production`. Después del primer uso, conservá el mismo nombre |

Podés generar el secreto con Node en tu computadora:

```sh
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

No uses prefijos `VITE_` para estas variables. No hay contraseña de producción dentro del ZIP. No compartas estos valores ni los pongas en HTML o JavaScript público.

6. Ejecutá un nuevo despliegue después de configurar o cambiar las variables.
7. Entrá en el sitio y agregá `/admin` a su dirección. Ingresá con el usuario y la contraseña que definiste.
8. Cargá un primer evento, aplicalo al borrador y pulsá **Guardar cambios**. Abrí el sitio en otra pestaña para comprobarlo.

Netlify Blobs se utiliza desde las Functions con las credenciales de ejecución del propio sitio. No requiere crear una base de datos aparte ni poner un token de Netlify en el frontend. Los datos se conservan al volver a desplegar el mismo proyecto. Aplican los límites y la facturación de tu cuenta de Netlify.

**No alcanza con arrastrar únicamente `dist` a Netlify Drop.** Ese método publica el diseño, pero no compila ni despliega las Functions del panel. Usá el repositorio o el CLI.

## Alternativa: Netlify CLI

Instalá Node.js 22 o superior. Desde la carpeta del proyecto:

```sh
npm ci
npx netlify-cli login
npx netlify-cli init
```

Configurá las variables desde el panel de Netlify y desplegá:

```sh
npx netlify-cli deploy --build --prod
```

No se incluye ni se necesita un token personal dentro de los archivos del sitio. El CLI gestiona el acceso en tu computadora.

## Usar el panel

1. Abrí `/admin` e ingresá.
2. Elegí una sección: Eventos, Novedades, Experiencias, Galería o Equipo.
3. Agregá o editá el elemento. Los nuevos contenidos empiezan como **Borrador**.
4. Para mostrarlo a visitantes, elegí **Publicado**.
5. Presioná **Aplicar al borrador** para aceptar la edición en el panel.
6. Presioná **Guardar cambios** en la barra superior para escribir en el almacenamiento y publicar.

El panel avisa si salís con cambios sin guardar. Si detecta cambios de otra pestaña, no los sobrescribe: exportá tu borrador desde Respaldo, recargá y aplicá las correcciones sobre la versión actual.

**Textos y contacto** permite cambiar el WhatsApp en un único lugar. Todos los enlaces de consulta y reserva toman ese número. Ingresalo en formato internacional, solo números; para móviles argentinos, por ejemplo `5491134083465`.

Al marcar un evento como **Completo**, la consulta ofrece lista de espera. Al marcarlo como **Cancelado**, la ficha lo informa y propone consultar otras experiencias. Las fechas se evalúan según el día en Argentina.

Eliminar un elemento lo quita del borrador y se aplica al guardar. Si solo querés ocultarlo, cambialo a Borrador. Las fotos y los videos completados no se borran automáticamente cuando quitás una publicación, para no romper otras referencias.

## Videos y galería · Versión 1.2

1. En **Galería**, presioná **Agregar archivo** o editá uno existente.
2. Completá título y categoría, y usá **Elegir foto o video**. Se puede seleccionar desde la computadora o la galería del celular.
3. Para un video, el panel prepara una portada y muestra el progreso. Podés detener la carga desde **Cancelar carga**.
4. Si querés otra portada, usá **Cambiar portada** para seleccionar una foto.
5. Esperá a que termine, elegí Publicado o Borrador, presioná **Aplicar al borrador** y luego **Guardar cambios**.

Durante una carga se bloquea guardar o cambiar de sección, para evitar publicar referencias incompletas. Si falla o se cancela, el archivo anterior del elemento se conserva. El servidor comprueba que el video esté completo antes de aceptar su referencia en el contenido.

### Tamaños y formatos

- **Fotos:** JPG, PNG o WebP de hasta 15 MB antes de optimizar. Se reducen a un máximo de 1600 px manteniendo su proporción; el resultado debe pesar hasta 2 MB.
- **Videos:** máximo 16 MiB (aproximadamente 16 MB en la interfaz) y 120 segundos. Se admiten MP4/M4V, WebM y MOV que el navegador pueda leer.
- El panel verifica que pueda obtener las dimensiones, duración y una portada antes de iniciar la carga del video.
- El formato del archivo y el códec son cosas distintas: un MOV o MP4 con un códec que el navegador no puede leer debe exportarse como MP4 compatible, por ejemplo H.264. No se garantiza cualquier códec por tener extensión MP4/MOV.
- Los videos no se convierten, comprimen ni deforman en el servidor: se guardan sus bytes originales. Para un archivo que excede el límite, exportalo más pequeño o recortalo antes de cargar.
- La web no descarga ni reproduce todos los videos al entrar. Las tarjetas usan portadas y un indicador de video; el reproductor se crea al abrir la ficha, tiene controles y no arranca automáticamente.

### Proporciones y diseño

Todas las tarjetas de la galería mantienen un marco 4:5. Tanto las fotos como las portadas se ajustan completas con `object-fit: contain`, con espacio libre cuando sus proporciones no coinciden con el marco. No se estiran ni se recortan para llenar ese espacio.

Al abrir un elemento, la foto o el video se ajusta al ancho y alto disponibles de la pantalla conservando su proporción original. El contenedor tiene altura acotada para que un video vertical no empuje el resto del diseño. Al cerrar la ficha o pasar a otro archivo, el reproductor se detiene y se libera.

Los videos se habilitan en **Galería**. Las fotos de portada del sitio, experiencias, eventos y equipo siguen siendo imágenes.

### Guardado en Netlify

La subida envía partes de 1 MiB, por separado, y solo publica la referencia cuando todas están verificadas. La lectura admite `Range` y `HEAD` para permitir buscar posiciones del video sin enviarlo entero cada vez; una lectura parcial devuelve hasta 2 MiB. Sin `Range`, la respuesta usa streaming y el tamaño completo permitido queda por debajo del límite de respuesta streaming documentado por Netlify.

El almacenamiento sigue siendo Netlify Blobs. No hace falta crear otro servicio, añadir variables ni instalar FFmpeg para ejecutar la web. El espacio y la transferencia de los videos consumen los recursos de tu cuenta, igual que los demás archivos.

Cancelar una carga invalida esa sesión y elimina sus partes. Las cargas interrumpidas al cerrar abruptamente la pestaña vencen a las 2 horas; sus objetos pueden requerir limpieza en el almacenamiento. Los videos ya completados no se eliminan al quitar una publicación, para conservar otras referencias y respaldos.

### Actualizar desde 1.1

Si usás el ZIP de **solo modificados**, fusioná sus carpetas con la raíz de la versión 1.1 y conservá los demás archivos. Volvé a desplegar con el build habitual. La actualización incluye las Functions, `netlify.toml`, el panel y los archivos generados: no subas solamente `dist`.

Mantené el mismo proyecto de Netlify y el mismo `CONTENT_STORE`. Las fotos y los textos ya guardados siguen siendo compatibles, sin migración manual.

## Novedades de la versión 1.1

- Entradas escalonadas en la portada y en las tarjetas al llegar a cada sección.
- Movimiento suave del sello de la portada y transiciones al abrir fotografías o fichas.
- Caída decorativa de flores y pétalos dibujados en canvas, sin nuevas dependencias ni descargas externas.
- Efecto limitado a 13 partículas en celulares, 20 en pantallas intermedias y 28 en escritorio, con dibujo a un máximo aproximado de 30 cuadros por segundo.
- El efecto se pausa cuando la pestaña está oculta o al abrir una foto o una ficha; también se puede pausar desde el botón Pétalos. La elección se recuerda durante la sesión del navegador.
- Cuando el dispositivo solicita reducir movimiento, se desactivan los pétalos y las entradas, y todo el contenido permanece visible.
- Crédito en el footer con enlace `https://www.linkedin.com/in/tomasromeo/`, que abre en otra pestaña.

## Contenido inicial y revisión

- La base incluye la identidad y material del sitio Wix indicado por Tomi.
- WhatsApp inicial: `5491134083465`, tomado del sitio anterior. Revisalo antes de publicar.
- Instagram inicial: `ume.umami`, tomado del sitio anterior.
- El correo está vacío porque el sitio anterior mostraba una dirección pero enlazaba otra. Agregá el correo correcto desde el panel.
- No hay fechas de eventos, precios ni novedades inventadas. La agenda muestra una invitación a consultar mientras no haya próximos eventos.
- Las imágenes están dentro del proyecto y no dependen de que Wix siga activo. Conservá los derechos necesarios sobre las fotos y el logo.

## Guardado y respaldos

El contenido publicado y los archivos subidos se guardan en un store compartido de **Netlify Blobs**. No se usa `localStorage` como base de datos. Un cambio guardado se ve al volver a cargar el sitio desde otro navegador.

El respaldo JSON contiene textos, publicaciones y enlaces a fotos y videos; no incluye los bytes de esos archivos. Las partes de los videos y sus manifiestos también pertenecen al store y deben copiarse para una migración completa. Para una migración a otro proyecto de Netlify, exportá también el store desde las herramientas de Netlify o copiá sus objetos. Los archivos de `public/images` ya vienen incluidos en este ZIP.

Un store site-wide se comparte entre despliegues del mismo proyecto. Si probás Deploy Previews y querés datos separados, configurá `CONTENT_STORE` con otro nombre en el contexto de prueba mediante las variables de Netlify. No cambies el store de producción para probar: aparecería sin los datos guardados anteriores.

El archivo `src/seed.json` es la base inicial. Después del primer guardado, manda el contenido de Blobs; cambiar el seed o volver a subir el código no sobreescribe lo editado en el panel.

## Desarrollo local

```sh
npm ci
```

Copiá `.env.example` como `.env`, completá contraseña y secreto, y ejecutá:

```sh
npm run dev
```

Abrí `http://localhost:3000`. El servidor local usa archivos en `.local-data` y cookies sin Secure únicamente en este entorno de desarrollo. Es un adaptador de prueba; Netlify usa el adaptador de Blobs. No subas `.local-data` ni `.env` al repositorio.

Para reconstruir los archivos visuales después de editar:

```sh
npm run build
```

El proyecto no requiere un framework de frontend. HTML, CSS y módulos JavaScript; backend Node.js en Netlify Functions.

## Archivos principales

| Archivo | Función |
| --- | --- |
| `src/site.js` | Sitio público y fichas de eventos/novedades |
| `src/admin.js` | Panel de contenido |
| `src/seed.json` | Contenido inicial |
| `public/styles.css`, `public/admin.css` | Diseño responsive |
| `server/app.mjs` | API de contenido y archivos |
| `server/video.mjs` | Subida por partes y lectura de videos |
| `src/uploads.js`, `src/media-config.js` | Preparación de archivos, portadas y límites compartidos |
| `server/auth.mjs` | Acceso y sesiones |
| `server/schema.mjs` | Validación de contenido |
| `netlify/functions/` | Adaptadores de Netlify y limitación de intentos de ingreso |
| `netlify.toml` | Configuración de build, rutas y cabeceras |
| `dist/` | Sitio visual ya generado; se regenera en cada build |

## Verificación realizada

- Build del sitio, compilación de las Functions para Node 22 y comprobación de sintaxis de los módulos.
- **39 pruebas automáticas:** las 14 originales y 25 verificaciones adicionales de videos, rangos HTTP, cancelación, reintentos, tamaño máximo, referencias de contenido y compatibilidad de las galerías anteriores.
- Se subieron y recuperaron archivos reales MP4 vertical y horizontal, WebM y MOV mediante la API de prueba, con igualdad de bytes. FFprobe confirmó las dimensiones originales de las muestras. Las muestras en `tests/fixtures` son sintéticas y no aparecen en la galería pública.
- En la base 1.0 se realizó una revisión visual de escritorio y de ventanas móviles de 390 px, con un ajuste de desbordamiento del panel.
- En la versión 1.2 se verificaron build, sintaxis, API y archivos. La revisión visual en navegador del nuevo reproductor y del formulario de subida queda pendiente.
- Prueba de interfaz: crear un evento, aplicarlo, guardar, verlo en la web y revisar su enlace de WhatsApp.
- Las pruebas de interfaz usaron exclusivamente datos locales de prueba. Esos datos y las credenciales locales están excluidos del ZIP.

**Pendiente en tu cuenta:** primer despliegue y comprobación real de Netlify Functions/Blobs con tus variables. El código no fue publicado en tu Netlify ni reemplazó el sitio Wix.

## Referencias técnicas

- [Netlify Functions: configuración](https://docs.netlify.com/build/functions/configuration/)
- [Netlify Functions: respuestas streaming](https://docs.netlify.com/build/functions/api/)
- [Netlify Blobs](https://docs.netlify.com/build/data-and-storage/netlify-blobs/)
- [Limitación de solicitudes](https://docs.netlify.com/manage/security/secure-access-to-sites/rate-limiting/)

Tipografías DM Sans y Playfair Display: licencias SIL Open Font License incluidas en `LICENSES/`.
