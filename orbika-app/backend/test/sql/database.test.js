import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { beforeAll, beforeEach, afterEach, afterAll, describe, expect, it } from "vitest";
import { buscarProductos } from "../../src/services/producto.service.js";

// PostgreSQL real en memoria; auth y storage se reducen a las tablas/funciones
// externas que necesita el esquema. No sustituye las pruebas de PostgREST o Auth remoto.
let db, productoId, legacyPedido;
const seller = "11111111-1111-4111-8111-111111111111";
const buyer = "22222222-2222-4222-8222-222222222222";
const other = "33333333-3333-4333-8333-333333333333";
const admin = "44444444-4444-4444-8444-444444444444";
const key = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
async function buy(id = productoId, cantidad = 1, clave = key) {
  const result = await db.query("select * from public.crear_pedido_transaccion($1,$2,$3,'recojo',null,$4)", [id, buyer, cantidad, clave]);
  return result.rows[0];
}
async function stock(id = productoId) {
  return Number((await db.query("select stock from public.productos where id=$1", [id])).rows[0].stock);
}
beforeAll(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage;
    create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create function auth.role() returns text language sql stable as $$select current_setting('request.jwt.claim.role',true)$$;
    grant usage on schema public,auth to anon,authenticated,service_role;
    grant execute on all functions in schema auth to anon,authenticated,service_role;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
  `);
  for (const file of ["001_init_schema.sql", "002_security_and_order_transactions.sql"]) {
    await db.exec(readFileSync(new URL(`../../../supabase/migrations/${file}`, import.meta.url), "utf8"));
  }
  await db.query("insert into auth.users(id,email,raw_user_meta_data) values ($1,'seller@example.test','{\"rol\":\"vendedor\"}'),($2,'buyer@example.test','{}'),($3,'other@example.test','{}'),($4,'admin@example.test','{}')", [seller, buyer, other, admin]);
  await db.exec("insert into public.categorias(nombre) values('Panadería');");
  const expired = await db.query("insert into public.productos(vendedor_id,categoria_id,nombre,precio_original,precio_actual,fecha_vencimiento,stock) values($1,1,'Oferta antigua',10,5,(now() at time zone 'America/Lima')::date,2) returning id", [seller]);
  const legacy = await db.query("insert into public.pedidos(comprador_id,producto_id,cantidad,monto_total,modalidad_entrega) values($1,$2,1,5,'recojo') returning id", [buyer, expired.rows[0].id]);
  legacyPedido = legacy.rows[0].id;
  await db.exec(readFileSync(new URL("../../../supabase/migrations/003_srs_integrity_and_images.sql", import.meta.url), "utf8"));
  await db.exec("create view public.descuentos_compatibilidad as select id,descuento_pct from public.productos_con_descuento; grant select on public.productos_con_descuento to authenticated;");
  await db.exec(readFileSync(new URL("../../../supabase/migrations/004_discount_precision.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../../../supabase/migrations/005_profile_contact.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../../../supabase/migrations/006_impact_admin_governance.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../../../supabase/migrations/007_pickup_payment_expiry.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../../../supabase/migrations/008_favoritos_mensajes_categorias_premium.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../../../supabase/migrations/009_delivery_coordinates.sql", import.meta.url), "utf8"));
  await db.query("update public.perfiles set rol='administrador' where id=$1", [admin]);
  await db.exec("grant select,update on public.perfiles to authenticated; grant select on public.pedidos,public.detalle_pedidos,public.productos to authenticated;");
}, 30000);
beforeEach(async () => {
  await db.exec("begin;");
  const result = await db.query("insert into public.productos(vendedor_id,categoria_id,nombre,precio_original,precio_actual,fecha_vencimiento,stock,peso_unidad_kg) values($1,1,'Pan',10,5,(now() at time zone 'America/Lima')::date+5,3,0.5) returning id", [seller]);
  productoId = result.rows[0].id;
});
afterEach(async () => { await db.exec("rollback;"); });
afterAll(async () => { if (db) await db.close(); });

describe("migraciones ejecutadas en PostgreSQL", () => {
  it("RF-05: ejecuta los filtros combinados del servicio sobre ofertas persistidas", async () => {
    await db.query("update productos set zona='Tacna' where id=$1", [productoId]);
    await db.query(`insert into productos(vendedor_id,categoria_id,nombre,precio_original,precio_actual,fecha_vencimiento,stock,zona)
      values($1,1,'Pan caro',10,7,'2099-01-01',3,'Tacna'),($1,1,'Pan vecino',10,4,'2099-01-01',3,'Pocollay'),
        ($1,1,'Galletas',10,4,'2099-01-01',3,'Tacna')`, [seller]);
    // Adaptador de lectura: traduce los operadores emitidos por el servicio a SQL.
    // PostgreSQL aplica los filtros a filas reales; no se preselecciona la respuesta.
    const adapter = { from(table) {
      const where = [], values = [];
      const condition = (column, op, value) => { values.push(value); where.push(`${column} ${op} $${values.length}`); return q; };
      const q = { select: () => q, eq: (c,v) => condition(c,"=",v), gt: (c,v) => condition(c,">",v),
        lte: (c,v) => condition(c,"<=",v), ilike: (c,v) => condition(c,"ilike",v),
        in(c,v) { values.push(v); where.push(`${c} = any($${values.length}::text[])`); return q; },
        async order(c, { ascending }) { const r = await db.query(`select * from ${table} where ${where.join(" and ")} order by ${c} ${ascending ? "asc" : "desc"}`, values); return { data: r.rows, error: null }; },
      }; return q;
    } };
    const filtros = { busqueda: "pAn", categoriaId: 1, zona: "tacna", maxPrecio: 5.25, orden: "precio_asc" };
    const result = await buscarProductos(filtros, adapter);
    expect(result.map((p) => p.id)).toEqual([productoId]);
    expect(await buscarProductos({ ...filtros, maxPrecio: 1 }, adapter)).toEqual([]);
    const ordered = await buscarProductos({ ...filtros, maxPrecio: 10 }, adapter);
    expect(ordered.map((p) => Number(p.precio_actual))).toEqual([5, 7]);
  });
  it("calcula el descuento con un decimal sin eliminar la vista ni sus dependencias", async () => {
    await db.query("update productos set precio_original=7,precio_actual=4 where id=$1", [productoId]);
    const row = (await db.query("select descuento_pct,descuento_pct_entero,estado from productos_con_descuento where id=$1", [productoId])).rows[0];
    expect(Number(row.descuento_pct)).toBe(42.9);
    expect(Number(row.descuento_pct_entero)).toBe(43);
    expect(row.estado).toBe("disponible");
    const legacy = (await db.query("select descuento_pct from descuentos_compatibilidad where id=$1", [productoId])).rows[0];
    expect(Number(legacy.descuento_pct)).toBe(43);
    expect((await db.query("select has_table_privilege('authenticated','public.productos_con_descuento','select') as permitido")).rows[0].permitido).toBe(true);
    expect((await db.query("select reloptions from pg_class where oid='public.productos_con_descuento'::regclass")).rows[0].reloptions).toContain("security_invoker=true");
    await db.query("update productos set precio_original=80,precio_actual=39.96 where id=$1", [productoId]);
    expect(Number((await db.query("select descuento_pct from productos_con_descuento where id=$1", [productoId])).rows[0].descuento_pct)).toBe(50.1);
  });
  it("migra pedidos existentes sin inventar precio original ni peso históricos", async () => {
    const result = await db.query("select * from detalle_pedidos where pedido_id=$1", [legacyPedido]);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].producto_id).toBeTruthy();
    expect(result.rows[0].precio_original_compra).toBeNull();
    expect(result.rows[0].peso_unidad_kg_compra).toBeNull();
    const columns = await db.query("select column_name from information_schema.columns where table_schema='public' and table_name='pedidos'");
    expect(columns.rows.map((r) => r.column_name)).not.toContain("producto_id");
    expect(columns.rows.map((r) => r.column_name)).toContain("producto_id_legacy");
    const original = (await db.query("select producto_id_legacy from pedidos where id=$1", [legacyPedido])).rows[0];
    expect(original.producto_id_legacy).toBe(result.rows[0].producto_id);
  });
  it("una confirmación repetida crea un pedido, descuenta una vez y notifica una vez", async () => {
    const first = await buy(); const retry = await buy();
    expect(retry.id).toBe(first.id);
    expect(await stock()).toBe(2);
    expect(Number((await db.query("select count(*) as n from pedidos where clave_idempotencia=$1", [key])).rows[0].n)).toBe(1);
    expect(Number((await db.query("select count(*) as n from notificaciones")).rows[0].n)).toBe(1);
  });
  it("RF-07: usa el precio vigente y persiste el pedido con estado creado", async () => {
    await db.query("update productos set precio_actual=4 where id=$1", [productoId]);
    const pedido = await buy(productoId, 2);
    expect(pedido.estado).toBe("creado");
    expect(Number(pedido.monto_total)).toBe(8);
    expect(await stock()).toBe(1);
    const detalle = (await db.query("select precio_unitario,subtotal from detalle_pedidos where pedido_id=$1", [pedido.id])).rows[0];
    expect(Number(detalle.precio_unitario)).toBe(4);
    expect(Number(detalle.subtotal)).toBe(8);
  });
  it("RF-07: pedir más unidades que el stock no deja escrituras parciales", async () => {
    await db.exec("savepoint compra;");
    await expect(buy(productoId, 4)).rejects.toThrow("stock suficiente");
    await db.exec("rollback to savepoint compra;");
    expect(await stock()).toBe(3);
    expect(Number((await db.query("select count(*) as n from pedidos where clave_idempotencia=$1", [key])).rows[0].n)).toBe(0);
    expect(Number((await db.query("select count(*) as n from detalle_pedidos where producto_id=$1", [productoId])).rows[0].n)).toBe(0);
  });
  it("RF-07: un fallo al final revierte pedido, detalle, stock y notificación", async () => {
    await db.exec(`create function public.fallar_aviso_prueba() returns trigger language plpgsql as $$
      begin raise exception 'Fallo inducido de notificación'; end; $$;
      create trigger fallo_aviso before insert on notificaciones for each row execute function fallar_aviso_prueba();
      savepoint compra;`);
    await expect(buy(productoId, 2)).rejects.toThrow("Fallo inducido");
    await db.exec("rollback to savepoint compra;");
    expect(await stock()).toBe(3);
    expect(Number((await db.query("select count(*) as n from pedidos where clave_idempotencia=$1", [key])).rows[0].n)).toBe(0);
    expect(Number((await db.query("select count(*) as n from detalle_pedidos where producto_id=$1", [productoId])).rows[0].n)).toBe(0);
    expect(Number((await db.query("select count(*) as n from notificaciones")).rows[0].n)).toBe(0);
  });
  it("conserva los valores históricos después de editar los precios", async () => {
    const pedido = await buy();
    await db.query("update productos set nombre='Pan editado',precio_original=12,precio_actual=6 where id=$1", [productoId]);
    const detail = (await db.query("select * from detalle_pedidos where pedido_id=$1", [pedido.id])).rows[0];
    expect(Number(detail.precio_original_compra)).toBe(10);
    expect(Number(detail.precio_unitario)).toBe(5);
    expect(Number(detail.peso_unidad_kg_compra)).toBe(0.5);
    expect(detail.nombre_producto_compra).toBe("Pan");
  });
  it("rechaza cambiar el contenido de una confirmación usada", async () => {
    await buy();
    await expect(buy(productoId, 2)).rejects.toThrow("otros datos");
  });
  it("cancelar dos veces devuelve las unidades y crea el aviso una sola vez", async () => {
    const pedido = await buy(productoId, 2);
    for (let i = 0; i < 2; i++) await db.query("select * from cancelar_pedido_transaccion($1,$2,'Cambio de planes')", [pedido.id, buyer]);
    expect(await stock()).toBe(3);
    expect(Number((await db.query("select count(*) as n from notificaciones")).rows[0].n)).toBe(2);
  });
  it.each(["creado", "preparando"])("S5: cancela %s con fecha y motivo trazables", async estado => {
    const pedido = await buy(productoId, 2);
    await db.query("update pedidos set estado=$1 where id=$2", [estado, pedido.id]);
    const result = await db.query("select * from cancelar_pedido_transaccion($1,$2,'No podré recogerlo')", [pedido.id, buyer]);
    expect(result.rows[0]).toMatchObject({ estado: "cancelado", motivo_cancelacion: "No podré recogerlo" });
    expect(result.rows[0].fecha_cancelacion).toBeTruthy();
    expect(await stock()).toBe(3);
  });
  it("S5: rechaza cancelar entregado sin reponer stock", async () => {
    const pedido = await buy(productoId, 2);
    await db.query("update pedidos set estado='entregado' where id=$1", [pedido.id]);
    await db.exec("savepoint cancelacion");
    await expect(db.query("select * from cancelar_pedido_transaccion($1,$2,'Motivo')", [pedido.id, buyer])).rejects.toThrow();
    await db.exec("rollback to savepoint cancelacion");
    expect(await stock()).toBe(1);
  });
  it("S6: la base impide dos calificaciones del mismo pedido", async () => {
    const pedido = await buy();
    await db.query("update pedidos set estado='completado' where id=$1", [pedido.id]);
    await db.query("insert into calificaciones(pedido_id,puntaje) values($1,5)", [pedido.id]);
    await expect(db.query("insert into calificaciones(pedido_id,puntaje) values($1,4)", [pedido.id])).rejects.toThrow();
  });
  it("S6: la política permite editar el propio perfil y excluye el ajeno", async () => {
    await db.exec("set local role authenticated");
    await db.query("select set_config('request.jwt.claim.sub',$1,true)", [buyer]);
    expect((await db.query("update perfiles set nombre='Nuevo nombre' where id=$1 returning id", [buyer])).rows).toHaveLength(1);
    expect((await db.query("update perfiles set nombre='Intruso' where id=$1 returning id", [seller])).rows).toHaveLength(0);
  });
  it("cancelar no reactiva una publicación retirada", async () => {
    const pedido = await buy();
    await db.query("update productos set estado_publicacion='retirado' where id=$1", [productoId]);
    await db.query("select * from cancelar_pedido_transaccion($1,$2,'Cambio de planes')", [pedido.id, buyer]);
    const row = (await db.query("select estado,stock from productos_con_descuento where id=$1", [productoId])).rows[0];
    expect(row.estado).toBe("no_disponible"); expect(Number(row.stock)).toBe(3);
  });
  it("cancelar un pedido antiguo de un producto vencido mantiene su indisponibilidad", async () => {
    await db.query("select * from cancelar_pedido_transaccion($1,$2,'Cambio de planes')", [legacyPedido, buyer]);
    const row = (await db.query("select estado from productos_con_descuento where nombre='Oferta antigua'")).rows[0];
    expect(row.estado).toBe("no_disponible");
  });
  it("un producto agotado vuelve a estar disponible al reponer unidades", async () => {
    await buy(productoId, 3);
    expect((await db.query("select estado from productos_con_descuento where id=$1", [productoId])).rows[0].estado).toBe("no_disponible");
    await db.query("update productos set stock=5 where id=$1", [productoId]);
    expect((await db.query("select estado from productos_con_descuento where id=$1", [productoId])).rows[0].estado).toBe("disponible");
  });
  it("no permite publicar en el día de vencimiento", async () => {
    await expect(db.query("insert into productos(vendedor_id,categoria_id,nombre,precio_original,precio_actual,fecha_vencimiento,stock) values($1,1,'Vence hoy',10,5,(now() at time zone 'America/Lima')::date,2)", [seller])).rejects.toThrow("vencimiento");
  });
  it("impide comprar una categoría inactiva", async () => {
    await db.exec("update categorias set activa=false where id=1;");
    await expect(buy()).rejects.toThrow("no disponible");
  });
  it("impide nuevas compras de una cuenta suspendida", async () => {
    await db.query("update perfiles set activo=false where id=$1", [buyer]);
    await expect(buy()).rejects.toThrow("no está habilitada");
  });
  it("no deja cancelar un pedido listo para entrega", async () => {
    const pedido = await buy();
    await db.query("update pedidos set estado='listo_para_entrega' where id=$1", [pedido.id]);
    await expect(db.query("select * from cancelar_pedido_transaccion($1,$2,'Cambio de planes')", [pedido.id, buyer])).rejects.toThrow("ya no puede cancelarse");
  });
  it("el comprador ajeno no puede cancelar", async () => {
    const pedido = await buy();
    await expect(db.query("select * from cancelar_pedido_transaccion($1,$2,'Cambio de planes')", [pedido.id, other])).rejects.toThrow("no te pertenece");
  });
  it("las políticas de lectura permiten a los participantes y excluyen a terceros sin recursión", async () => {
    const pedido = await buy();
    await db.exec("set local role authenticated;");
    await db.query("select set_config('request.jwt.claim.sub',$1,true)", [buyer]);
    expect((await db.query("select id from pedidos where id=$1", [pedido.id])).rows).toHaveLength(1);
    expect((await db.query("select id from detalle_pedidos where pedido_id=$1", [pedido.id])).rows).toHaveLength(1);
    await db.query("select set_config('request.jwt.claim.sub',$1,true)", [other]);
    expect((await db.query("select id from pedidos where id=$1", [pedido.id])).rows).toHaveLength(0);
    expect((await db.query("select id from detalle_pedidos where pedido_id=$1", [pedido.id])).rows).toHaveLength(0);
  });
  it("una cuenta pública no puede habilitarse premium", async () => {
    await db.exec("set local role authenticated; select set_config('request.jwt.claim.role','authenticated',true);");
    await db.query("select set_config('request.jwt.claim.sub',$1,true)", [buyer]);
    await expect(db.query("update perfiles set plan_premium=true where id=$1", [buyer])).rejects.toThrow("premium");
  });
  it("S7 / CP-S07-01: resume solo pedidos completados y expone snapshots faltantes", async () => {
    const completado = await buy(productoId, 2, key);
    await db.query("update pedidos set estado='completado' where id=$1", [completado.id]);
    const cancelado = await buy(productoId, 1, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
    await db.query("select * from cancelar_pedido_transaccion($1,$2,'No podré recogerlo')", [cancelado.id, buyer]);
    await buy(productoId, 1, "cccccccc-cccc-4ccc-8ccc-cccccccccccc"); // Permanece pendiente.
    await db.query("update pedidos set estado='completado' where id=$1", [legacyPedido]);

    const resumen = (await db.query("select public.resumen_impacto() as resumen")).rows[0].resumen;
    expect(Number(resumen.pedidos_completados)).toBe(2);
    expect(Number(resumen.unidades_revalorizadas)).toBe(3);
    expect(Number(resumen.kilogramos_estimados)).toBe(1);
    expect(Number(resumen.unidades_con_peso)).toBe(2);
    expect(Number(resumen.unidades_peso_desconocido)).toBe(1);
    expect(Number(resumen.ahorro_estimado)).toBe(10);
    expect(Number(resumen.unidades_precio_desconocido)).toBe(1);
  });
  it("S8 / CP-S08-01: cada cambio de cuenta confirma actor, objeto y estado en auditoría", async () => {
    await db.exec("savepoint accion_no_autorizada");
    await expect(db.query("select public.admin_cambiar_estado_cuenta($1,$2,false)", [buyer, other]))
      .rejects.toThrow("administrador habilitado");
    await db.exec("rollback to savepoint accion_no_autorizada");

    const suspendida = (await db.query("select public.admin_cambiar_estado_cuenta($1,$2,false) as cuenta", [admin, buyer])).rows[0].cuenta;
    expect(suspendida.activo).toBe(false);
    const reactivada = (await db.query("select public.admin_cambiar_estado_cuenta($1,$2,true) as cuenta", [admin, buyer])).rows[0].cuenta;
    expect(reactivada.activo).toBe(true);
    const eventos = (await db.query("select actor_id,accion,objeto_tipo,objeto_id,resultado from auditoria_administrativa order by id")).rows;
    expect(eventos).toHaveLength(2);
    expect(eventos[0]).toMatchObject({ actor_id: admin, accion: "suspender_cuenta", objeto_tipo: "cuenta", objeto_id: buyer, resultado: "completado" });
    expect(eventos[1]).toMatchObject({ actor_id: admin, accion: "reactivar_cuenta", objeto_tipo: "cuenta", objeto_id: buyer, resultado: "completado" });
  });
  it("S8: limita el reporte duplicado y retira la publicación con auditoría atómica", async () => {
    const reporte = (await db.query("select * from public.reportar_producto($1,$2,'contenido_inapropiado','Revisión de prueba')", [buyer, productoId])).rows[0];
    await db.exec("savepoint reporte_duplicado");
    await expect(db.query("select * from public.reportar_producto($1,$2,'otro',null)", [buyer, productoId]))
      .rejects.toThrow("duplicate key");
    await db.exec("rollback to savepoint reporte_duplicado");

    const resolucion = (await db.query("select public.admin_moderar_reporte($1,$2,'retirar','Incumple las reglas') as resolucion", [admin, reporte.id])).rows[0].resolucion;
    expect(resolucion.estado).toBe("atendido");
    const producto = (await db.query("select estado_publicacion,estado from productos_con_descuento where id=$1", [productoId])).rows[0];
    expect(producto).toMatchObject({ estado_publicacion: "retirado", estado: "no_disponible" });
    const evento = (await db.query("select actor_id,accion,objeto_tipo,objeto_id,resultado,detalle from auditoria_administrativa")).rows[0];
    expect(evento).toMatchObject({ actor_id: admin, accion: "retirar_publicacion_reportada", objeto_tipo: "publicacion", objeto_id: String(productoId), resultado: "completado" });
    expect(Number(evento.detalle.reporte_id)).toBe(Number(reporte.id));
    expect((await db.query("select has_table_privilege('anon','public.auditoria_administrativa','select') as acceso")).rows[0].acceso).toBe(false);
    expect((await db.query("select has_function_privilege('authenticated','public.admin_moderar_reporte(uuid,bigint,text,text)','execute') as acceso")).rows[0].acceso).toBe(false);
  });
  it("las funciones de compra no pueden ejecutarse como anon", async () => {
    await db.exec("set local role anon;");
    await expect(buy()).rejects.toThrow("permission denied");
  });
  it("crea el bucket público limitado a JPG/PNG de 5 MB", async () => {
    const bucket = (await db.query("select * from storage.buckets where id='orbika-productos'")).rows[0];
    expect(bucket.public).toBe(true);
    expect(Number(bucket.file_size_limit)).toBe(5242880);
    expect(bucket.allowed_mime_types).toEqual(["image/jpeg", "image/png"]);
  });

  it("007: registra pago y ventana de 6 horas, avanza estados por rol y expira pedidos vencidos devolviendo stock", async () => {
    const producto = (await db.query(
      `select p.id, p.vendedor_id, p.stock
       from public.productos p
       join public.categorias c on c.id = p.categoria_id
       join public.perfiles v on v.id = p.vendedor_id
       where p.estado_publicacion = 'publicado'
         and p.stock >= 2
         and p.fecha_vencimiento > (now() at time zone 'America/Lima')::date
         and p.modalidad_entrega in ('recojo', 'ambas')
         and c.activa = true
         and v.activo = true
         and v.rol = 'vendedor'
       order by p.id asc
       limit 1`
    )).rows[0];
    const comprador = (await db.query(
      "select id from public.perfiles where rol = 'comprador' and activo = true limit 1"
    )).rows[0];
    expect(producto).toBeTruthy();
    expect(comprador).toBeTruthy();

    await db.exec("savepoint sp_pago;");
    await expect(db.query(
      "select * from public.crear_pedido_transaccion($1, $2, 1, 'recojo', 'En tienda', 'c7000000-0000-4000-8000-000000000001'::uuid, 'tarjeta_credito', now() + interval '1 hour')",
      [producto.id, comprador.id]
    )).rejects.toThrow(/pago|método|efectivo|yape|plin/i);
    await db.exec("rollback to savepoint sp_pago;");

    await db.exec("savepoint sp_ventana;");
    await expect(db.query(
      "select * from public.crear_pedido_transaccion($1, $2, 1, 'recojo', 'En tienda', 'c7000000-0000-4000-8000-000000000002'::uuid, 'yape', now() + interval '7 hours')",
      [producto.id, comprador.id]
    )).rejects.toThrow(/6 horas|plazo|recojo/i);
    await db.exec("rollback to savepoint sp_ventana;");

    const stockInicial = Number(producto.stock);
    const pedido1 = (await db.query(
      "select * from public.crear_pedido_transaccion($1, $2, 1, 'recojo', 'Mostrador', 'c7000000-0000-4000-8000-000000000003'::uuid, 'yape', now() + interval '2 hours')",
      [producto.id, comprador.id]
    )).rows[0];
    expect(pedido1.metodo_pago).toBe("yape");
    expect(pedido1.fecha_expiracion).toBeTruthy();

    await db.exec("savepoint sp_rol_comprador;");
    await expect(db.query(
      "select * from public.cambiar_estado_pedido_transaccion($1, $2, 'comprador', 'preparando')",
      [pedido1.id, comprador.id]
    )).rejects.toThrow(/vendedor/i);
    await db.exec("rollback to savepoint sp_rol_comprador;");

    await db.query("select * from public.cambiar_estado_pedido_transaccion($1, $2, 'vendedor', 'preparando')", [pedido1.id, producto.vendedor_id]);
    await db.query("select * from public.cambiar_estado_pedido_transaccion($1, $2, 'vendedor', 'listo_para_entrega')", [pedido1.id, producto.vendedor_id]);
    await db.query("select * from public.cambiar_estado_pedido_transaccion($1, $2, 'vendedor', 'entregado')", [pedido1.id, producto.vendedor_id]);

    await db.exec("savepoint sp_rol_vendedor;");
    await expect(db.query(
      "select * from public.cambiar_estado_pedido_transaccion($1, $2, 'vendedor', 'completado')",
      [pedido1.id, producto.vendedor_id]
    )).rejects.toThrow(/comprador/i);
    await db.exec("rollback to savepoint sp_rol_vendedor;");

    const completado = (await db.query(
      "select * from public.cambiar_estado_pedido_transaccion($1, $2, 'comprador', 'completado')",
      [pedido1.id, comprador.id]
    )).rows[0];
    expect(completado.estado).toBe("completado");

    const pedido2 = (await db.query(
      "select * from public.crear_pedido_transaccion($1, $2, 1, 'recojo', 'Mostrador', 'c7000000-0000-4000-8000-000000000004'::uuid, 'efectivo', now() + interval '2 hours')",
      [producto.id, comprador.id]
    )).rows[0];
    await db.query("update public.pedidos set fecha_recojo = now() - interval '10 minutes', fecha_expiracion = now() - interval '5 minutes' where id = $1", [pedido2.id]);

    const expirados = (await db.query("select public.expirar_pedidos_vencidos() as total")).rows[0].total;
    expect(Number(expirados)).toBe(1);
    const idempotente = (await db.query("select public.expirar_pedidos_vencidos() as total")).rows[0].total;
    expect(Number(idempotente)).toBe(0);

    const pedidoExpirado = (await db.query("select estado, motivo_cancelacion from public.pedidos where id = $1", [pedido2.id])).rows[0];
    expect(pedidoExpirado.estado).toBe("cancelado");
    expect(pedidoExpirado.motivo_cancelacion).toMatch(/^Cancelado automáticamente:/);

    const stockActual = (await db.query("select stock from public.productos where id = $1", [producto.id])).rows[0].stock;
    expect(Number(stockActual)).toBe(stockInicial - 1);

    const notifs = (await db.query(
      "select usuario_id, mensaje from public.notificaciones where mensaje like $1",
      [`El pedido N.° ${pedido2.id} se canceló%`]
    )).rows;
    expect(notifs.map((n) => n.usuario_id).sort()).toEqual([comprador.id, producto.vendedor_id].sort());
  });

  it("008 / CU-15: agrega y elimina favoritos de forma idempotente y rechaza productos retirados", async () => {
    const fav1 = (await db.query("select * from public.agregar_favorito($1, $2)", [buyer, productoId])).rows[0];
    const fav2 = (await db.query("select * from public.agregar_favorito($1, $2)", [buyer, productoId])).rows[0];
    expect(fav1.id).toBe(fav2.id);
    expect(fav1.producto_id).toBe(productoId);

    const eliminado = (await db.query("select public.eliminar_favorito($1, $2) as ok", [buyer, productoId])).rows[0].ok;
    expect(eliminado).toBe(true);
    const eliminadoOtraVez = (await db.query("select public.eliminar_favorito($1, $2) as ok", [buyer, productoId])).rows[0].ok;
    expect(eliminadoOtraVez).toBe(false);

    await db.query("update public.productos set estado_publicacion='retirado' where id=$1", [productoId]);
    await expect(db.query("select * from public.agregar_favorito($1, $2)", [buyer, productoId]))
      .rejects.toThrow(/disponible|favoritos/i);
  });

  it("008 / CU-16: registra mensajes entre comprador y vendedor y genera notificaciones", async () => {
    const msgComprador = (await db.query(
      "select * from public.enviar_mensaje_contacto($1, $2, '¿Tienen pan integral disponible hoy?')",
      [buyer, productoId]
    )).rows[0];
    expect(msgComprador.comprador_id).toBe(buyer);
    expect(msgComprador.vendedor_id).toBe(seller);
    expect(msgComprador.remitente_id).toBe(buyer);

    const msgVendedor = (await db.query(
      "select * from public.enviar_mensaje_contacto($1, $2, 'Sí, tenemos 3 unidades frescas.', $3)",
      [seller, productoId, buyer]
    )).rows[0];
    expect(msgVendedor.comprador_id).toBe(buyer);
    expect(msgVendedor.vendedor_id).toBe(seller);
    expect(msgVendedor.remitente_id).toBe(seller);

    const avisos = (await db.query("select usuario_id, enlace_destino from public.notificaciones where enlace_destino='/mensajes'")).rows;
    expect(avisos).toHaveLength(2);
  });

  it("008 / CU-20: permite al administrador crear, editar y desactivar categorías con auditoría", async () => {
    await db.exec("savepoint sp_cat_no_admin;");
    await expect(db.query("select public.admin_crear_categoria($1, 'Lácteos', 'Quesos y yogures')", [buyer]))
      .rejects.toThrow(/administrador/i);
    await db.exec("rollback to savepoint sp_cat_no_admin;");

    const creada = (await db.query(
      "select public.admin_crear_categoria($1, 'Lácteos Artesanales', 'Quesos y derivados') as cat",
      [admin]
    )).rows[0].cat;
    expect(creada.nombre).toBe("Lácteos Artesanales");
    expect(creada.activa).toBe(true);

    const desactivada = (await db.query(
      "select public.admin_actualizar_categoria($1, $2, 'Lácteos de Tacna', 'Actualizada', false) as cat",
      [admin, creada.id]
    )).rows[0].cat;
    expect(desactivada.nombre).toBe("Lácteos de Tacna");
    expect(desactivada.activa).toBe(false);

    const eventos = (await db.query(
      "select accion, objeto_tipo, objeto_id from public.auditoria_administrativa where objeto_tipo='categoria' order by id"
    )).rows;
    expect(eventos.map((e) => e.accion)).toEqual(["crear_categoria", "desactivar_categoria"]);
  });

  it("008 / CU-21: suscribe y cancela plan premium actualizando el perfil de forma segura", async () => {
    const res = (await db.query(
      "select public.suscribir_plan_premium($1, 'mensual', 'yape') as data",
      [seller]
    )).rows[0].data;
    expect(res.plan_premium).toBe(true);
    expect(res.suscripcion.plan).toBe("mensual");
    expect(Number(res.suscripcion.precio)).toBe(19.9);
    expect(res.suscripcion.estado).toBe("activa");

    const perfilActivo = (await db.query("select plan_premium from public.perfiles where id=$1", [seller])).rows[0];
    expect(perfilActivo.plan_premium).toBe(true);

    const cancelado = (await db.query("select public.cancelar_suscripcion_premium($1) as data", [seller])).rows[0].data;
    expect(cancelado.plan_premium).toBe(false);
    expect(cancelado.suscripcion.estado).toBe("cancelada");
  });

  it("008 / CU-09 y CU-12: calcula estadísticas de ventas por vendedor y reporte de impacto por categoría", async () => {
    const pedido = await buy(productoId, 2, key);
    await db.query("update public.pedidos set estado='completado', fecha_finalizacion=now() where id=$1", [pedido.id]);
    await db.query("insert into public.calificaciones(pedido_id, puntaje, comentario) values($1, 5, 'Excelente')", [pedido.id]);

    const stats = (await db.query("select public.estadisticas_ventas_vendedor($1) as stats", [seller])).rows[0].stats;
    expect(Number(stats.pedidos_completados)).toBe(1);
    expect(Number(stats.unidades_vendidas)).toBe(2);
    expect(Number(stats.ingresos_totales)).toBe(10);
    expect(Number(stats.kilogramos_rescatados)).toBe(1);
    expect(Number(stats.calificacion_promedio)).toBe(5);
    expect(stats.productos).toHaveLength(1);

    const reporte = (await db.query("select public.reporte_impacto() as rep")).rows[0].rep;
    expect(Number(reporte.pedidos_completados)).toBe(1);
    expect(Array.isArray(reporte.por_categoria)).toBe(true);
    expect(reporte.por_categoria[0].categoria).toBe("Panadería");
  });

  it("009: guarda la ruta estimada como snapshot y protege el reintento del pedido", async () => {
    await db.query("update public.perfiles set ubicacion_latitud=-18.0146, ubicacion_longitud=-70.2536 where id=$1", [seller]);
    await db.query("update public.productos set modalidad_entrega='coordinada' where id=$1", [productoId]);
    const fechaRecojo = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const compraConRuta = (latitud, longitud) => db.query(
      `select * from public.crear_pedido_transaccion_con_ruta(
        $1,$2,1,'coordinada','Dirección de prueba',$3::uuid,'yape',$4,$5,$6,true
      )`,
      [productoId, buyer, "d9000000-0000-4000-8000-000000000001", fechaRecojo, latitud, longitud]
    );

    const primero = (await compraConRuta(-18.02, -70.24)).rows[0];
    expect(primero).toMatchObject({
      origen_latitud: -18.0146,
      origen_longitud: -70.2536,
      destino_latitud: -18.02,
      destino_longitud: -70.24,
    });
    expect(primero.mapa_consentido_at).toBeTruthy();

    await db.query("update public.perfiles set ubicacion_latitud=-17.9, ubicacion_longitud=-70.1 where id=$1", [seller]);
    const reintento = (await compraConRuta(-18.02, -70.24)).rows[0];
    expect(reintento.id).toBe(primero.id);
    expect(reintento.origen_latitud).toBe(-18.0146);

    await db.exec("savepoint ruta_otro_destino;");
    await expect(compraConRuta(-18.03, -70.24)).rejects.toThrow("otros datos");
    await db.exec("rollback to savepoint ruta_otro_destino;");
    expect(Number((await db.query("select count(*) as total from public.pedidos where clave_idempotencia=$1", ["d9000000-0000-4000-8000-000000000001"])).rows[0].total)).toBe(1);
  });

  it("009: no crea una entrega coordinada sin consentimiento o pin del negocio", async () => {
    await db.query("update public.productos set modalidad_entrega='coordinada' where id=$1", [productoId]);
    const fechaRecojo = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    await db.exec("savepoint ruta_sin_consentimiento;");
    await expect(db.query(
      `select * from public.crear_pedido_transaccion_con_ruta(
        $1,$2,1,'coordinada','Dirección de prueba',$3::uuid,'yape',$4,-18.02,-70.24,false
      )`,
      [productoId, buyer, "d9000000-0000-4000-8000-000000000002", fechaRecojo]
    )).rejects.toThrow("aceptar");
    await db.exec("rollback to savepoint ruta_sin_consentimiento;");

    await db.exec("savepoint ruta_sin_origen;");
    await expect(db.query(
      `select * from public.crear_pedido_transaccion_con_ruta(
        $1,$2,1,'coordinada','Dirección de prueba',$3::uuid,'yape',$4,-18.02,-70.24,true
      )`,
      [productoId, buyer, "d9000000-0000-4000-8000-000000000003", fechaRecojo]
    )).rejects.toThrow("ubicación");
    await db.exec("rollback to savepoint ruta_sin_origen;");
    expect(await stock()).toBe(3);
    expect((await db.query("select id from public.pedidos where clave_idempotencia in ($1,$2)", [
      "d9000000-0000-4000-8000-000000000002",
      "d9000000-0000-4000-8000-000000000003",
    ])).rows).toHaveLength(0);
  });

  it("009: limita la nueva RPC a service_role y valida los rangos de coordenadas", async () => {
    const firma = "public.crear_pedido_transaccion_con_ruta(bigint,uuid,integer,text,text,uuid,text,timestamptz,double precision,double precision,boolean)";
    const permisos = (await db.query(
      "select has_function_privilege('authenticated',$1,'execute') as autenticado, has_function_privilege('service_role',$1,'execute') as servicio",
      [firma]
    )).rows[0];
    expect(permisos).toEqual({ autenticado: false, servicio: true });

    await db.exec("savepoint coordenada_invalida;");
    await expect(db.query(
      "update public.perfiles set ubicacion_latitud=91, ubicacion_longitud=-70 where id=$1",
      [seller]
    )).rejects.toThrow("perfil_ubicacion_coordenadas_validas");
    await db.exec("rollback to savepoint coordenada_invalida;");
  });
});
