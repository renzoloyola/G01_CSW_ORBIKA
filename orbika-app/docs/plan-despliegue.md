# Plan de despliegue de ÓrbiKa

**Objetivo:** publicar una versión académica accesible desde un navegador, con catálogo, cuentas y pedidos persistidos. El equipo compartirá la URL HTTPS del frontend. La API tendrá su propia URL y ambos servicios usarán el proyecto Supabase existente.

## Decisión

Usar un **Static Site** y un **Web Service Free** en Render. Las carpetas `frontend` y `backend` ya tienen sus propios comandos y archivos de bloqueo. Se pueden desplegar desde la misma rama y administrar en un panel. Supabase conserva los usuarios, imágenes, datos y tareas programadas. El costo previsto es cero para una demostración dentro de las cuotas gratuitas. Revisar en ambos paneles el plan activo y el consumo.

Azure App Service queda como alternativa si el curso exige Azure o el equipo dispone de créditos para mantener la API activa. El plan gratuito F1 de Linux tiene 60 minutos diarios de CPU compartida y carece de SLA. Para este alcance, agregar Vercel o Cloudflare solo para publicar los archivos de React agregaría otro panel.

## 1. Preparar la versión y comprobar Supabase

1. Usar el repositorio GitHub del equipo y elegir la rama con la versión que se presentará. Esta copia local carece de metadatos Git. Comparar en GitHub el código, los dos `package-lock.json` de las aplicaciones y la migración 009 antes de conectar Render. Mantener los `.env` fuera de Git. Anotar el commit desplegado.
2. Node 24.22.3 es la versión usada para la comprobación local. Para reproducirla desde un clon limpio, ejecutar en `backend` los comandos `npm ci` y `npm test`. En `frontend`, ejecutar `npm ci`, `npm test` y `npm run build`. Si el equipo usa PowerShell puede usar `npm.cmd`.
3. En el Supabase existente, contrastar los cambios aplicados con `supabase/migrations/001…009`. Si se usó SQL Editor, comprobar también los objetos creados porque puede faltar historial de CLI. Obtener una copia de seguridad antes de cualquier cambio pendiente y aplicar únicamente los archivos pendientes en orden. Comprobar las coordenadas y la RPC de entrega de 009 y el bucket público `orbika-productos` creado por 003.
4. En Supabase Cron, comprobar que el trabajo `orbika-expirar-pedidos-vencidos` esté activo y tenga ejecuciones correctas cada minuto. Si falta, habilitar `pg_cron` y aplicar `supabase/cron/007_expirar_pedidos.sql` después de la migración 007. El trabajo corre en PostgreSQL incluso con Express dormido.
5. Preparar cuentas de prueba con roles comprador y vendedor y una oferta disponible en la fecha de la exposición. Si la base ya tiene las cuentas con contraseñas de ejemplo publicadas en el README, cambiar esas contraseñas antes de compartir el enlace.

## 2. Crear los dos servicios en Render

Conectar la misma rama a ambos servicios. Los nombres que asigne Render determinan las URL finales. Las rutas y comandos de la tabla son relativos al directorio raíz seleccionado.

| Campo de Render | API | Web |
| --- | --- | --- |
| Tipo | Web Service, Node, instancia Free | Static Site |
| Root Directory | `backend` | `frontend` |
| Build Command | `npm ci --omit=dev` | `npm ci --include=dev && npm run build` |
| Start Command | `npm start` | — |
| Publish Directory | — | `dist` |
| Health Check Path | `/api/salud` | — |
| NODE_VERSION | `24.22.3` | `24.22.3` |

Crear primero la API con las variables de Supabase. Su comando de inicio ejecuta `node src/server.js`; Render asigna `PORT` y el servidor ya lo lee. Copiar la URL emitida. Crear después el sitio estático e introducir sus variables antes de compilar. Con la URL definitiva del sitio, completar `FRONTEND_URL` en la API y aplicar el cambio.

| Servicio | Variable | Valor |
| --- | --- | --- |
| API | `SUPABASE_URL` | URL HTTPS del proyecto Supabase existente |
| API | `SUPABASE_SERVICE_ROLE_KEY` | Clave secreta de servidor o `service_role`, solo en este servicio |
| API | `FRONTEND_URL` | Origen HTTPS exacto del sitio web, sin ruta ni barra final |
| Web | `VITE_API_URL` | URL HTTPS del Web Service seguida de `/api` |
| Web | `VITE_SUPABASE_URL` | URL del mismo proyecto Supabase |
| Web | `VITE_SUPABASE_ANON_KEY` | Clave pública publishable o `anon` del proyecto |
| Web | `VITE_DEMO_MODE` | `false` para operar con datos persistidos |

En el Static Site, abrir **Redirects/Rewrites** y añadir origen `/*`, destino `/index.html`, acción **Rewrite**. Esto permite entrar por un enlace directo del catálogo o de recuperación. Cada cambio de una variable `VITE_*` requiere reconstruir el sitio.

## 3. Configurar los correos de Auth

En Supabase → Authentication → URL Configuration, establecer **Site URL** en el origen HTTPS público del sitio y añadir a **Redirect URLs** ese origen seguido de `/actualizar-contrasena`. Configurar la expiración del enlace en 1800 segundos según el requisito RN-09 del proyecto. Probar el ciclo desde el correo hasta el nuevo inicio de sesión.

Para una exposición con cuentas existentes, comprobar que ambas ya están confirmadas y pueden ingresar desde incógnito. Para abrir registro y recuperación a correos externos, configurar y probar un proveedor SMTP en Supabase Auth. El remitente predeterminado limita los destinatarios a integrantes del equipo Supabase.

## 4. Aceptar la publicación

| Comprobación | Resultado esperado |
| --- | --- |
| Abrir la URL de la API seguida de `/api/salud`; después, `/api/productos` | Salud devuelve `ok: true`; productos devuelve HTTP 200 y los datos esperados. La segunda petición comprueba también la lectura en Supabase. |
| Abrir el sitio en incógnito y recargar `/catalogo` | El catálogo carga desde la API pública y la recarga mantiene la ruta. |
| Ingresar como vendedor y publicar una oferta de prueba con una imagen JPG o PNG de hasta 5 MB | El comprador puede abrir la oferta y ver la imagen después de recargar. |
| Comprar una unidad y consultar el mismo pedido con las dos cuentas | El stock baja una unidad y los cambios de estado del vendedor son visibles para el comprador. En entrega coordinada, comprobar los pines y la ruta con consentimiento. |
| Recuperar una contraseña con un correo habilitado para las pruebas | El enlace abre el dominio público, permite actualizar la contraseña y la nueva contraseña permite ingresar. |
| Revisar en Supabase una ejecución reciente del trabajo de expiración | El trabajo registra una ejecución exitosa; en un pedido de prueba vencido se comprueban cancelación y reposición de stock. |

### Antes de la exposición

Render Free puede suspender Express después de 15 minutos de inactividad. Arrancar de nuevo puede tomar cerca de un minuto; el cliente de ÓrbiKa espera 15 segundos. Abrir `/api/salud` uno o dos minutos antes y esperar `ok: true`. Luego abrir el catálogo desde el dispositivo que se usará para presentar. Si el catálogo tarda, esperar a que responda salud y volver a cargar.

### Si hay que volver atrás

Registrar el último commit aprobado y conservar el listado de variables configuradas sin sus valores secretos. Si falla una nueva versión, volver a desplegar el commit funcional en los servicios afectados y repetir las comprobaciones de salud, catálogo y sesión. Volver a una versión de la web o la API deja la base en la versión de esquema aplicada. Si el cambio fue SQL, comprobar compatibilidad y preparar una migración correctiva o una restauración desde la copia previa, teniendo en cuenta los pedidos posteriores.

## Verificación previa realizada

El 9 de diciembre de 2026, con Node 24.22.3 y las dependencias instaladas en la copia local, pasaron 188 pruebas del backend y 58 del frontend. Vite completó la compilación de producción en una carpeta temporal. La instalación limpia en Render, el estado del Supabase remoto y las pruebas con las URL públicas se verifican al ejecutar el plan.

## Referencias oficiales

- [Sitios estáticos y CDN de Render](https://render.com/docs/static-sites) · [Directorios para monorepos](https://render.com/docs/monorepo-support) · [Rewrites](https://render.com/docs/redirects-rewrites)
- [Límites de Render Free](https://render.com/docs/free) · [Versión de Node](https://render.com/docs/node-version)
- [Planes de Supabase](https://supabase.com/pricing) · [URLs de Auth](https://supabase.com/docs/guides/auth/redirect-urls) · [Correo de Auth y SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
- [Límites y precios de Azure App Service para Linux](https://azure.microsoft.com/es-mx/pricing/details/app-service/linux/)
