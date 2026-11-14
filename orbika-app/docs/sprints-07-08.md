# Sprints 7 y 8: impacto y gobernanza

Alcance implementado el 12/11/2026 a partir de los requisitos RF-10 y RF-11,
los casos CP-S07-01 y CP-S08-01 y las tareas de las páginas 4, 5, 9 y 10 de
`Planificacion_Sprints_Orbika_G01.pdf`.

## Sprint 7 — Impacto medible

Se agregó `GET /api/impacto` y la página pública `/impacto`. La consulta SQL
agrega una sola fila de detalle por pedido completado, cuenta unidades y calcula
kg y ahorro con `peso_unidad_kg_compra`, `precio_original_compra` y
`precio_unitario`. La restricción de detalle único por pedido evita duplicar
pedidos en el resumen.

Los pedidos pendientes y cancelados no contribuyen. Los snapshots históricos
desconocidos permanecen vacíos: la pantalla muestra por separado unidades con
peso/precio conocido y desconocido, y no usa datos actuales del producto para
completar el historial. El modo de demostración no presenta estas cifras porque
sus pedidos son ficticios y no contienen snapshots persistidos.

## Sprint 8 — Gobernanza e incremento integrado

Se agregó un reporte de publicación disponible para compradores y vendedores
con cuenta habilitada. Cada persona puede reportar una misma publicación una
vez; se solicitan un motivo y un detalle opcional.

El panel protegido `/administracion` permite revisar reportes, retirar una
publicación reportada o descartar el reporte, y suspender/reactivar cuentas de
compradores y vendedores. No permite alterar la cuenta administradora desde el
panel. El catálogo y el detalle público dejan de exponer una publicación retirada.

Las funciones PostgreSQL verifican el rol y estado del administrador y realizan
cada cambio junto con su registro de auditoría en una sola transacción. El
registro conserva actor, fecha, objeto, resultado y detalle de resolución; sus
tablas no son accesibles para `anon` ni `authenticated`. La API también bloquea
la edición del perfil de una cuenta suspendida. Las operaciones ya existentes
de pedidos conservan las reglas previas de cierre/cancelación.

## Instalación y habilitación

1. Comprobar el estado actual de la base. No repetir migraciones ya aplicadas.
2. Aplicar `005_profile_contact.sql` si aún no está aplicada y luego
   `006_impact_admin_governance.sql`, una sola vez y en ese orden.
3. En Supabase Auth, crear una cuenta individual para la persona administradora.
   Un operador de base confiable debe asignarle `rol = 'administrador'` en
   `public.perfiles`. El registro público solo crea compradores o vendedores.
4. Reiniciar la API y el frontend. La ruta `/administracion` y sus endpoints
   requieren sesión de administrador habilitada.

En SQL Editor, el operador puede asignar el rol a la cuenta verificada usando su
UUID real de Supabase Auth:

```sql
update public.perfiles
set rol = 'administrador'
where id = '<UUID_DE_LA_CUENTA_ADMIN>'::uuid
  and activo = true;
```

La cuenta administradora no se crea en la migración ni se habilita mediante una
variable del navegador. La clave `service_role` permanece solo en el backend.

## Validación local

- Backend: `npm test` — 153 pruebas aprobadas. Incluye 45 comprobaciones de SQL
  y HTTP para las migraciones 001–006, resumen con pedidos completados,
  cancelados y pendientes, snapshots faltantes, reportes duplicados, control de
  rol, suspensión/reactivación y auditoría.
- Frontend: `npm test` — 50 pruebas aprobadas.
- Frontend: `npm run build` — compilación de producción correcta.
- Navegador: `npm run test:browser` y `npm run test:sprints56` — regresión local
  de los flujos previos aprobada.
- Sprint 7–8: `npm run test:sprints78` — recorrido de impacto, reporte, bloqueo
  administrativo por rol, cambios de cuenta y auditoría aprobado.

Las capturas con datos ficticios están en
[`evidencias/sprints-07-08`](evidencias/sprints-07-08): impacto, reporte,
cuentas, auditoría y resumen del recorrido. Los recorridos de navegador simulan
API/Auth; PGlite no valida PostgREST, Storage, sesiones ni concurrencia en Supabase.

## Aceptación remota pendiente

Las migraciones 005 y 006 aún no se aplicaron al proyecto Supabase remoto. La
validación local no sustituye la comprobación con cuentas y datos de prueba en
ese entorno ni la captura de aceptación remota de CP-S07-01 y CP-S08-01.
