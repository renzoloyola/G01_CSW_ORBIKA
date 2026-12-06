# ÓrbiKa

Mercado web de alimentos perecibles para Tacna. El repositorio contiene el núcleo
de 12 de los 21 casos de uso del SRS y módulos iniciales de impacto, reportes y
administración para otros cuatro casos. El alcance continúa parcial: no se declara
cumplimiento total ni validación en producción.

La arquitectura implementada es React 18 + Vite + Tailwind, una API REST
Node.js/Express y Supabase Auth, PostgreSQL y Storage. No se utiliza Sequelize,
Cloudinary, bcrypt local ni un proveedor SMTP propio.

El registro técnico actualizado está en
[estado-implementacion.md](docs/estado-implementacion.md). Este registro y este
README describen el código actual; los documentos académicos anteriores
contienen afirmaciones de alcance que deben sustituirse en una próxima entrega.

## Instalación

1. Crear un proyecto Supabase para desarrollo o pruebas.
2. Ejecutar las migraciones **una sola vez y en este orden** desde SQL Editor:
   - `supabase/migrations/001_init_schema.sql`
   - `supabase/migrations/002_security_and_order_transactions.sql`
   - `supabase/migrations/003_srs_integrity_and_images.sql`
   - `supabase/migrations/004_discount_precision.sql`
   - `supabase/migrations/005_profile_contact.sql`
   - `supabase/migrations/006_impact_admin_governance.sql`
   - `supabase/migrations/007_pickup_payment_expiry.sql`
   - `supabase/migrations/008_favoritos_mensajes_categorias_premium.sql`
   - `supabase/migrations/009_delivery_coordinates.sql`
3. Ejecutar opcionalmente `supabase/seed.sql` para cargar categorías.
4. Copiar los archivos `.env.example` a `.env` en frontend y backend y completar
   las variables del proyecto. La clave `service_role` se usa solo en el backend.

En PowerShell, iniciar dos terminales:

```powershell
cd backend
Copy-Item .env.example .env
npm install
npm run dev
```

```powershell
cd frontend
Copy-Item .env.example .env
npm install
npm run dev
```

API: `http://localhost:4000/api`; frontend: `http://localhost:5173`.
Si PowerShell bloquea `npm.ps1` por la política de ejecución, usa `npm.cmd`
en esos comandos (por ejemplo, `npm.cmd install` y `npm.cmd run dev`); no es
necesario cambiar la política del equipo.

Si la base ya tiene migraciones aplicadas, comprobar cuáles están pendientes y
ejecutar solo las siguientes en orden; nunca repetir una migración ya aplicada.
La migración 003 cambia la relación producto/pedido y la firma de la RPC de
compra. Debe coordinarse con la actualización del backend y frontend.
En una base con datos importantes, obtener una copia de seguridad y comprobar
primero la migración en un entorno de pruebas. La migración es transaccional:
si encuentra más de un detalle para un pedido, la restricción de unicidad aborta
el cambio para que esos registros puedan revisarse sin eliminar historial.

La migración 004 añade el descuento con un decimal conservando permisos y
dependencias de la vista. `descuento_pct` pasa a ser decimal; la columna anterior
se conserva como `descuento_pct_entero` para dependencias SQL existentes.

La migración 006 se aplica después de 005. Añade el resumen de impacto sobre
pedidos completados, reportes de publicaciones y acciones administrativas
auditables. No modifica los pedidos ni reconstruye snapshots históricos faltantes.
Para habilitar el panel, asignar el rol `administrador` desde un proceso confiable
a una cuenta existente; el registro público no permite elegir ese rol.

La migración 007 se aplica después de 006. Guarda método de pago, hora de recojo
y vencimiento a seis horas para los pedidos nuevos. Para que Supabase cancele
pedidos vencidos aunque nadie visite la aplicación, habilitar Supabase Cron/`pg_cron`
y ejecutar una vez `supabase/cron/007_expirar_pedidos.sql`. El historial también
procesa vencimientos al abrirse y las transiciones de estado verifican el plazo.

La migración 009 añade coordenadas de negocio y entrega y una función transaccional
para conservar ambos puntos en cada pedido. El vendedor configura el pin desde
su perfil. Las entregas coordinadas requieren un pin de destino y consentimiento
del comprador para calcular la ruta.

El mapa usa teselas de OpenStreetMap, búsquedas puntuales de Nominatim y rutas de
la instancia pública de OSRM. La búsqueda solo envía una dirección tras marcar
su consentimiento y pulsar «Buscar»; el cálculo de ruta comparte coordenadas
solo con el consentimiento de la compra. Los servicios públicos no ofrecen SLA
ni son adecuados para producción con tráfico relevante: sustituirlos por una
instancia propia o proveedor contratado antes de desplegar a escala. La duración
es una estimación de conducción, no considera tráfico ni rastrea al repartidor
en vivo. Los pedidos históricos sin coordenadas conservan su comportamiento y
no muestran una ruta.

## Operaciones reales y demostración

El valor predeterminado es `VITE_DEMO_MODE=false`. Un catálogo o historial vacío
permanece vacío, los errores de conexión son visibles y una compra o publicación
solo se confirma después de una respuesta exitosa de la API.

Para mostrar una demostración aislada, iniciar Vite con:

```powershell
$env:VITE_DEMO_MODE="true"
npm run dev
```

La demostración muestra un aviso visible y una cuenta ficticia de comprador.
Usa exclusivamente productos y pedidos locales de ejemplo. Compra, publicación,
calificación y cambios de estado están deshabilitados. No sustituye una prueba
de integración. Para volver al modo real, quitar la variable de entorno o ponerla
en `false` y reiniciar Vite; en una compilación, reconstruir el frontend.

## Imágenes

Se aceptan archivos JPG/PNG de hasta 5 MB. El frontend muestra una vista previa,
envía los bytes a `POST /api/imagenes` y guarda la URL devuelta por Supabase
Storage. La API exige un vendedor habilitado y valida tipo, firma y tamaño.
La migración 003 crea el bucket público `orbika-productos`; las escrituras solo
se realizan desde el backend. También se admite una URL HTTP/HTTPS externa.

## Reglas del flujo de pedidos

`creado → preparando → listo_para_entrega → entregado → completado`

El vendedor realiza los primeros tres avances; únicamente el comprador del pedido
confirma la recepción y lo completa. Solo se permite cancelar desde `creado` o
`preparando`; una cancelación repetida no devuelve stock nuevamente.

La compra lleva una clave UUID de confirmación, conservada ante un reintento con
los mismos datos. La función SQL crea pedido, detalle, descuento de stock y aviso
en la misma transacción. Reutilizar una clave con otros datos se rechaza.
Cada compra nueva registra el método de pago elegido y una fecha/hora de recojo
dentro de las seis horas siguientes. El plazo máximo empieza al confirmar el
pedido; si no se recoge antes de vencer, se cancela, se repone stock y se notifica
a ambas partes. El cliente ve un contador en «Mis pedidos». Los métodos de pago
solo se registran para coordinar entre comprador y vendedor; la aplicación no
procesa cobros.

La disponibilidad considera publicación, categoría y vendedor habilitados,
stock positivo y vencimiento posterior al día actual de Lima. No se vende desde
el inicio del día de vencimiento. Reponer stock no reactiva productos retirados
o vencidos. Categoría, vencimiento y peso originales no se editan: una oferta
diferente requiere una publicación nueva.

Cada pedido tiene un detalle con el producto y valores históricos de nombre,
precio original, precio de compra y peso. En pedidos anteriores a 003, el precio
original y peso históricos quedan desconocidos; no se reconstruyen con valores
actuales ni deben usarse para afirmar impacto medido. Los importes representan
el valor de los pedidos, no pagos electrónicos acreditados por ÓrbiKa.

## Recuperación de contraseña

El registro sin sesión muestra instrucciones para revisar el correo; no afirma
que se creó la cuenta porque Auth también puede ocultar un correo ya existente.
Si el registro devuelve sesión, el usuario puede continuar al catálogo. La
recuperación captura rechazos del proveedor y permite reintentar sin mostrar
un mensaje de envío exitoso en el formulario cuando falla la solicitud.

Configurar en Supabase Auth el Site URL y la URL permitida
`http://localhost:5173/actualizar-contrasena` (o su equivalente del despliegue).
Configurar la expiración del enlace de recuperación en 1800 segundos para cumplir
RN-09. El frontend exige ocho caracteres y confirmación, actualiza la contraseña
y solicita el cierre global de sesiones antes de volver al inicio de sesión.
Debe comprobarse el correo, el enlace de un uso y las sesiones contra Auth real;
los tokens de acceso emitidos pueden seguir vigentes hasta su expiración.

## Datos de prueba persistidos

Después de las migraciones 001–005, únicamente en una base de desarrollo:

```powershell
cd backend
npm run seed:demo
```

Crea ocho productos, cinco pedidos y las cuentas:

- Vendedor: `vendedor@orbika.demo` / `DemoVendedor2026!`
- Comprador: `comprador@orbika.demo` / `DemoComprador2026!`

Estas cuentas son para desarrollo. Este comando sí escribe en la base configurada
y es distinto del modo de demostración de solo lectura. Los pedidos se identifican
con claves deterministas para evitar duplicados al repetir el seeder. Las fechas,
categorías y pesos de productos existentes se conservan; repetirlo no extiende
el vencimiento de las ofertas ya creadas.

## Pruebas

```powershell
cd backend
npm test
cd ../frontend
npm test
npm run build
```

El backend prueba servicios, validaciones, rutas HTTP y las migraciones en
PostgreSQL en memoria con PGlite, incluidos idempotencia, stock y RLS. Las tablas
externas de Auth y Storage tienen una estructura de prueba mínima; no se envían
correos ni se contacta con la base remota. PGlite tiene una sola conexión, por lo
que estas pruebas no certifican concurrencia entre conexiones reales.

La prueba de navegador levanta dos servidores Vite temporales, usa un navegador
aislado y simula API/Auth para verificar la interfaz sin datos remotos:

```powershell
# npm install incorpora Playwright. En Windows se usa Edge instalado.
npm run test:browser
```

Si Playwright se proporciona mediante un runtime externo, establecer
`ORBIKA_PLAYWRIGHT_ENTRYPOINT` con la ruta absoluta a su `index.mjs`.
`ORBIKA_BROWSER_CHANNEL` permite elegir el canal (predeterminado: `msedge`).

El proyecto Supabase configurado se actualizó hasta 004 el 24/10/2026;
el 25/10 se verificaron lecturas reales de ventas, catálogo y detalle. Las
migraciones 005, 006 y 007 están pendientes en el proyecto remoto. No repetir las
migraciones ya aplicadas; comprobar primero el estado de cualquier otra base.
La aceptación de perfil, impacto y administración contra Supabase real sigue
pendiente, igual que correo, Storage y compras simultáneas con cuentas reales.
Las comprobaciones locales no acreditan disponibilidad mensual ni cumplimiento
de los 21 casos de uso.

La trazabilidad y la aceptación pendiente de los primeros sprints están en
[sprints-01-02.md](docs/sprints-01-02.md), organizadas en análisis, diseño,
implementación y pruebas.

## Sprint 3: catálogo y detalle

El [informe del sprint 3](docs/sprint-03.md) registra RF-05, RF-06 y RNF-02,
las correcciones de lectura de «Mis ventas», capturas y tiempos medidos.

```powershell
# Desde backend: solo lectura de la base configurada, sin imprimir datos personales.
npm run check:data

# Desde frontend: navegador con datos ficticios y compilación de producción aislada.
npm run test:sprint3

# Desde frontend: medición con Express local y Supabase real; solo lecturas públicas.
npm run test:performance:live
```

Los reportes nuevos se guardan por defecto en `frontend/test-results/sprint-03`.
Para conservarlos en otro directorio, establecer `ORBIKA_QA_OUTPUT`.
Las evidencias de esta entrega están en `docs/evidencias/sprint-03`.
El ensayo remoto se hizo con catálogo vacío y un detalle no disponible;
se debe repetir con ofertas vigentes y la carga esperada antes del piloto.

## Sprint 4: compra y stock

El [informe del sprint 4](docs/sprint-04.md) documenta RF-07: confirmación con
oferta vigente, datos de compra bloqueados durante el envío, reintentos y
consulta del stock persistido después de comprar. Incluye pruebas con dos
conexiones PostgreSQL reales y evidencias HTTP de compra y conflicto de stock.

```powershell
# Desde backend, con herramientas PostgreSQL nativas instaladas.
$env:ORBIKA_PG_BIN = 'C:\Program Files\PostgreSQL\18\bin'
npm run test:sprint4

# Desde frontend: interfaz compilada con datos ficticios.
npm run test:sprint4
```

La prueba nativa usa una base temporal local en `127.0.0.1:65439` y la apaga al
terminar. No modifica Supabase remoto. Los informes y capturas de esta entrega
están en `docs/evidencias/sprint-04`; la aceptación con cuentas reales sigue pendiente.

## Sprints 5 y 6

Cancelación controlada, calificación única y perfil editable implementados.
El sprint 6 también registra el método de pago y la hora de recojo, aplica un
límite de seis horas con cancelación automática y contador para el comprador.
Consulta [el informe y los pasos de instalación](docs/sprints-05-06.md).
La migración 005 habilita el perfil; la 007 agrega pago y vencimiento al pedido.
La 007 se aplica después de 006 y requiere configurar Cron para la cancelación
aun con la aplicación cerrada. Si la base está en 005, aplicar 006 y luego 007.

## Sprints 7 y 8

El [informe de impacto y gobernanza](docs/sprints-07-08.md) registra el resumen
calculado desde pedidos completados, el reporte de publicaciones, el panel de
administración y su registro de auditoría. La migración 006 debe ejecutarse
después de 005. El panel requiere asignar de forma segura una cuenta administradora;
no existe registro público con rol administrativo.

La validación local y los pasos pendientes de aceptación remota están en el
informe. Para repetir la cobertura dirigida: `npm run test:sprints78` en
`backend/` y `frontend/`.

## Nuevos módulos implementados (Migración 008)

- **CU-09 Estadísticas de ventas (`/estadisticas`, `GET /api/pedidos/estadisticas`):** Panel para vendedores con ingresos de pedidos completados, tasa de conversión, unidades vendidas, kilogramos rescatados, calificación promedio y desglose por producto exportable a CSV.
- **CU-12 Reportes de impacto (`/impacto`, `GET /api/impacto/reporte`):** Generación de reportes de impacto filtrables por rango de fechas, desglose por categoría de alimento y exportación oficial en formato CSV.
- **CU-15 Gestionar favoritos (`/mis-favoritos`, `GET/POST/DELETE /api/favoritos`):** Guardado idempotente y gestión de ofertas favoritas para compradores y vendedores con cuenta activa.
- **CU-16 Contactar vendedor (`/mensajes`, `GET/POST /api/mensajes`):** Consultas directas desde el detalle de producto hacia el vendedor e historial de conversación entre comprador y comercio con notificaciones.
- **CU-20 Gestionar categorías (`/administracion?seccion=categorias`, `GET/POST/PATCH /api/admin/categorias`):** Creación, edición y activación/desactivación de categorías por el administrador con registro en `auditoria_administrativa`.
- **CU-21 Suscribirse a plan premium (`/plan-premium`, `GET/POST /api/suscripciones`):** Suscripción a planes mensual, trimestral o anual, activación segura de `plan_premium` mediante RPC y sello destacado en catálogo.
