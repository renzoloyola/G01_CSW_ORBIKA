# ÓrbiKa

Mercado web circular de alimentos perecibles para Tacna, Perú. Conecta comercios vendedores con compradores para rescatar alimentos aptos para el consumo antes de su vencimiento a precios con descuento, reduciendo el desperdicio orgánico.

## Arquitectura y tecnologías

El proyecto está organizado como una aplicación cliente-servidor desacoplada sobre servicios administrados de Supabase:

- **Frontend (`frontend/`)**: React 18, Vite 8, Tailwind CSS 4, React Router DOM 7, React Hook Form, Axios y `@supabase/supabase-js`.
- **Backend (`backend/`)**: API REST en Node.js (ESM) con Express 4, CORS, `dotenv` y `@supabase/supabase-js` usando clave de servicio en servidor (`SUPABASE_SERVICE_ROLE_KEY` o `sb_secret_...`).
- **Base de datos, autenticación y almacenamiento (`supabase/`)**:
  - **PostgreSQL (Supabase)** con Row-Level Security (RLS), vistas y funciones RPC `SECURITY DEFINER` para operaciones transaccionales.
  - **Supabase Auth** para registro, inicio de sesión y recuperación de contraseña mediante JWT validado en cada petición protegida del backend.
  - **Supabase Storage** con buckets públicos `orbika-productos` y `orbika-perfiles` (carga validada únicamente a través de la API).
- *Nota arquitectónica:* No utiliza ORM Sequelize, Cloudinary, hashing `bcrypt` local ni proveedor SMTP propio.

## Funcionalidades implementadas

### 1. Autenticación, roles y perfil de usuario
- **Registro e inicio de sesión (`/registrarse`, `/iniciar-sesion`)**: registro público con rol `comprador` o `vendedor` (creación automática de perfil mediante trigger en `auth.users`). El rol `administrador` no está disponible en el registro público y se asigna únicamente en base de datos.
- **Recuperación de contraseña (`/recuperar-contrasena`, `/actualizar-contrasena`)**: flujo conectado a Supabase Auth con cierre de sesiones al actualizar la clave.
- **Gestión de perfil (`/mi-perfil`, `GET/PATCH /api/perfil`, `POST /api/perfil/foto`)**: edición de nombre, teléfono, dirección y fotografía opcional (JPG/PNG hasta 5 MB en `orbika-perfiles`). Los vendedores pueden actualizar además el nombre y ubicación de su negocio.
- **Control de acceso en API**: verificación de token JWT (`requireAuth`), control por rol (`requireRole`) y bloqueo de acciones para cuentas suspendidas (`requireActive`).

### 2. Catálogo público, búsqueda y publicaciones
- **Catálogo (`/catalogo`, `/productos`, `GET /api/productos`)**: consulta la vista `productos_con_descuento`, calculando el estado (`disponible`, `proximo_a_vencer`, `vendido`, `no_disponible`) y el porcentaje de descuento con precisión de un decimal (`descuento_pct`). Solo expone productos publicados, con stock positivo, categoría y vendedor activos, y fecha de vencimiento posterior al día actual en zona horaria `America/Lima`.
- **Filtros y ordenamiento**: búsqueda por nombre, filtro por categoría, zona y precio máximo, y orden por recientes, menor precio o mayor descuento.
- **Detalle del producto (`/productos/:id`, `GET /api/productos/:id`)**: ficha completa de la oferta con reputación calculada del vendedor (promedio y total de calificaciones sobre pedidos completados).
- **Publicación y edición de ofertas (`/publicar`, `/productos/:id/editar`, `POST /api/productos`, `PUT /api/productos/:id`, `POST /api/imagenes`)**: exclusivo para vendedores habilitados. Permite subir imágenes JPG/PNG de hasta 5 MB (validando firma binaria y tamaño) o usar una URL HTTP/HTTPS externa. En edición se protegen como inmutables la categoría, la fecha de vencimiento y el peso unitario, con control optimista sobre el stock.

### 3. Flujo transaccional de pedidos, recojo y expiración
- **Compra atómica (`POST /api/pedidos` → `crear_pedido_transaccion`)**:
  - Bloquea la fila del producto (`FOR UPDATE`), valida disponibilidad, stock y vigencia, descuenta inventario y crea pedido, detalle y notificación al vendedor dentro de la misma transacción.
  - Utiliza una **clave UUID de idempotencia** (`clave_idempotencia`) para evitar compras duplicadas ante reintentos de red.
  - Registra snapshots históricos en `detalle_pedidos` (`nombre_producto_compra`, `precio_original_compra`, `peso_unidad_kg_compra`, `precio_unitario`).
  - Registra el **método de pago acordado** (`efectivo`, `yape`, `plin` o `transferencia` — solo informativo para coordinación; ÓrbiKa no procesa cobros electrónicos) y una **hora de recojo** dentro de un plazo máximo de **6 horas** (`fecha_expiracion`).
- **Ciclo de estados (`PATCH /api/pedidos/:id/estado` → `cambiar_estado_pedido_transaccion`)**:
  - Flujo secuencial: `creado → preparando → listo_para_entrega → entregado → completado` (además de `cancelado`).
  - El vendedor avanza los tres primeros pasos (`preparando`, `listo_para_entrega`, `entregado`); únicamente el comprador titular confirma la recepción pasando a `completado`.
- **Cancelación controlada (`PATCH /api/pedidos/:id/cancelar` → `cancelar_pedido_transaccion`)**: el comprador puede cancelar pedidos en estado `creado` o `preparando` indicando un motivo, reponiendo el stock y notificando al vendedor de forma idempotente.
- **Expiración automática a las 6 horas (`expirar_pedidos_vencidos()` / `cancelar_pedido_por_vencimiento()`)**: si un pedido pendiente supera `fecha_expiracion` sin ser entregado, se cancela automáticamente, devuelve el stock y notifica a comprador y vendedor. Se ejecuta al consultar pedidos o cambiar estados desde el backend, y de forma periódica mediante `pg_cron` (`supabase/cron/007_expirar_pedidos.sql`). En `/mis-pedidos`, el comprador visualiza un contador regresivo del plazo.
- **Calificación (`POST /api/pedidos/:id/calificacion`)**: el comprador puede calificar con puntaje de 1 a 5 y comentario opcional una sola vez cuando el pedido está `completado`.

### 4. Impacto medible, reportes y gobernanza administrativa
- **Resumen público de impacto (`/impacto`, `GET /api/impacto` → `resumen_impacto()`)**: calcula pedidos completados, unidades revalorizadas, kilogramos rescatados estimados y ahorro económico estimado a partir de los snapshots históricos de `detalle_pedidos`, diferenciando registros con y sin peso/precio histórico conocido.
- **Reporte de publicaciones (`POST /api/productos/:id/reportes` → `reportar_producto()`)**: compradores y vendedores habilitados pueden reportar una publicación una única vez indicando motivo (`informacion_incorrecta`, `producto_no_disponible`, `contenido_inapropiado`, `otro`) y descripción opcional.
- **Panel de administración (`/administracion`, `/api/admin/*`)**: exclusivo para cuentas con rol `administrador` activo:
  - Listar cuentas de compradores y vendedores y suspenderlas o reactivarlas (`admin_cambiar_estado_cuenta`).
  - Revisar reportes pendientes para retirar la publicación reportada o descartar el reporte (`admin_moderar_reporte`).
  - Consultar el registro de auditoría (`auditoria_administrativa`), donde cada acción administrativa queda registrada en la misma transacción.

### 5. Modo demostración aislado
- Activando `VITE_DEMO_MODE=true` en el frontend, la aplicación funciona en modo de solo lectura con datos ficticios locales (`frontend/src/data/mockProducts.js`), deshabilitando compras, publicaciones, ediciones y cambios de estado.

## Alcance pendiente

Según el registro técnico en `docs/estado-implementacion.md`, permanecen fuera del alcance actual:
- Exportación de reportes de impacto (CU-12).
- Lista de favoritos (CU-15).
- Mensajería interna entre comprador y vendedor (CU-16).
- Gestión administrativa de categorías (CU-20).
- Suscripciones o planes premium (CU-21).
- Estadísticas avanzadas por período y pruebas integrales de aceptación en entorno remoto con datos y correo real.

## Estructura del repositorio

```text
orbika-app/
├── backend/
│   ├── scripts/          # Diagnóstico remoto (check:data), seed demo y pruebas de concurrencia PG
│   ├── src/
│   │   ├── config/       # Cliente Supabase de servidor
│   │   ├── controllers/  # Controladores HTTP (productos, pedidos, impacto, admin)
│   │   ├── middlewares/  # Auth JWT, roles, cuenta activa y manejo de errores
│   │   ├── routes/       # /api/productos, /api/pedidos, /api/perfil, /api/imagenes, /api/admin
│   │   ├── services/     # Lógica de negocio y llamadas RPC
│   │   └── validation/   # Validación de entradas y fechas en zona America/Lima
│   └── test/             # Pruebas unitarias, HTTP y SQL con PGlite (Vitest)
├── frontend/
│   ├── src/
│   │   ├── components/   # Componentes UI, Navbar, modales, tarjetas y acciones de pedido
│   │   ├── context/      # AuthContext y ToastContext
│   │   ├── pages/        # Vistas públicas y protegidas (Home, catálogo, detalle, perfil, pedidos, impacto, admin)
│   │   └── services/     # Cliente Axios, Supabase Auth/Storage y capa marketplace (live/demo)
│   └── test/             # Pruebas unitarias (Vitest) y E2E/rendimiento en navegador (Playwright)
├── supabase/
│   ├── migrations/       # Migraciones secuenciales 001 a 007
│   ├── cron/             # Programación pg_cron para expiración automática (007_expirar_pedidos.sql)
│   └── seed.sql          # Categorías iniciales
└── docs/                 # Informes de sprints, estado de implementación y evidencias
```

## Puesta en marcha

1. Crear un proyecto en Supabase y ejecutar en **SQL Editor**, una sola vez y en orden, las migraciones de `supabase/migrations/`:
   - `001_init_schema.sql`
   - `002_security_and_order_transactions.sql`
   - `003_srs_integrity_and_images.sql`
   - `004_discount_precision.sql`
   - `005_profile_contact.sql`
   - `006_impact_admin_governance.sql`
   - `007_pickup_payment_expiry.sql`
2. Ejecutar `supabase/seed.sql` para cargar las categorías iniciales.
3. *(Opcional)* Habilitar la extensión `pg_cron` en Supabase y ejecutar `supabase/cron/007_expirar_pedidos.sql` para expirar pedidos vencidos cada minuto en segundo plano.
4. Configurar `backend/.env` y `frontend/.env` a partir de sus respectivos `.env.example` (nunca exponer `SUPABASE_SERVICE_ROLE_KEY` en el frontend).
5. Iniciar backend y frontend en terminales separadas:

```powershell
cd backend
npm install
npm run dev
```

```powershell
cd frontend
npm install
npm run dev
```

- API local: `http://localhost:4000/api` (health check en `GET /api/salud`)
- Frontend local: `http://localhost:5173`

## Comandos útiles de verificación y pruebas

```powershell
# Backend
cd backend
npm test              # Pruebas unitarias, HTTP y SQL en memoria (PGlite)
npm run check:data    # Diagnóstico de solo lectura contra el Supabase configurado

# Frontend
cd frontend
npm test              # Pruebas unitarias de helpers y servicios
npm run build         # Compilación de producción
npm run test:browser  # Pruebas de interfaz en navegador con Playwright
```