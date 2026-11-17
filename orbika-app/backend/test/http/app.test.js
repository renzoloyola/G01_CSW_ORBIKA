import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

const db = vi.hoisted(() => ({ auth: { getUser: vi.fn() }, from: vi.fn(), rpc: vi.fn(), storage: { from: vi.fn() } }));
vi.mock("../../src/config/supabaseClient.js", () => ({ supabaseAdmin: db }));
import { createApp } from "../../src/app.js";
const app = createApp();
const clave = "a2000000-0000-4000-8000-000000000001";
function query(data) {
  const q = { select: () => q, eq: () => q, update: vi.fn(() => q), single: async () => ({ data, error: null }) };
  return q;
}
beforeEach(() => {
  vi.resetAllMocks();
  db.auth.getUser.mockImplementation(async (token) => ({ data: { user: { id: token } }, error: null }));
  db.from.mockImplementation((table) => table === "perfiles"
    ? { select() { return this; }, eq(_field, id) { this.id = id; return this; }, async single() { return { data: { id: this.id, rol: this.id === "admin" ? "administrador" : this.id === "seller" ? "vendedor" : "comprador", activo: this.id !== "suspended" }, error: null }; } }
    : query({ id: 1, comprador_id: "buyer", estado: "entregado", detalle_pedidos: [{ productos: { vendedor_id: "seller" } }] }));
});
describe("API HTTP con autenticación y persistencia controladas", () => {
  it("el perfil exige sesión y no admite una identidad ajena ni cambios de rol", async () => {
    expect((await request(app).patch("/api/perfil").send({ nombre: "Nombre" })).status).toBe(401);
    for (const input of [{ id: "other", nombre: "Nombre" }, { rol: "administrador" }]) {
      expect((await request(app).patch("/api/perfil").set("Authorization", "Bearer buyer").send(input)).status).toBe(400);
    }
    expect((await request(app).patch("/api/perfil/other").set("Authorization", "Bearer buyer").send({ nombre: "Nombre" })).status).toBe(404);
  });
  it("comprar sin sesión devuelve 401", async () => {
    expect((await request(app).post("/api/pedidos").send({})).status).toBe(401);
    expect(db.rpc).not.toHaveBeenCalled();
  });
  it("S7: el resumen público usa la consulta agregada persistida", async () => {
    const resumen = { pedidos_completados: 2, unidades_revalorizadas: 3, kilogramos_estimados: 1, ahorro_estimado: 10 };
    db.rpc.mockResolvedValue({ data: resumen, error: null });
    const response = await request(app).get("/api/impacto");
    expect(response.status).toBe(200);
    expect(response.body).toEqual(resumen);
    expect(db.rpc).toHaveBeenCalledWith("resumen_impacto");
  });
  it("S8: el reporte exige cuenta activa y registra un solo motivo", async () => {
    db.rpc.mockResolvedValue({ data: { id: 12, producto_id: 1, estado: "pendiente" }, error: null });
    const response = await request(app).post("/api/productos/1/reportes")
      .set("Authorization", "Bearer buyer")
      .send({ motivo: "contenido_inapropiado", descripcion: "Revisar oferta" });
    expect(response.status).toBe(201);
    expect(db.rpc).toHaveBeenCalledWith("reportar_producto", {
      p_reportante_id: "buyer", p_producto_id: 1,
      p_motivo: "contenido_inapropiado", p_descripcion: "Revisar oferta",
    });
    db.rpc.mockClear();
    const suspendido = await request(app).post("/api/productos/1/reportes")
      .set("Authorization", "Bearer suspended").send({ motivo: "otro" });
    expect(suspendido.status).toBe(403);
    expect(db.rpc).not.toHaveBeenCalled();
  });
  it("S8: solo un administrador puede usar los endpoints administrativos", async () => {
    const denegado = await request(app).get("/api/admin/cuentas").set("Authorization", "Bearer buyer");
    expect(denegado.status).toBe(403);
    expect(db.rpc).not.toHaveBeenCalled();
    const id = "55555555-5555-4555-8555-555555555555";
    db.rpc.mockResolvedValue({ data: { id, nombre: "Cuenta", rol: "comprador", activo: false }, error: null });
    const autorizado = await request(app).patch(`/api/admin/cuentas/${id}/estado`)
      .set("Authorization", "Bearer admin").send({ activo: false });
    expect(autorizado.status).toBe(200);
    expect(db.rpc).toHaveBeenCalledWith("admin_cambiar_estado_cuenta", {
      p_admin_id: "admin", p_cuenta_id: id, p_activo: false,
    });
  });
  it("foto de perfil: exige sesión y valida formato y tamaño para compradores", async () => {
    expect((await request(app).post("/api/perfil/foto").set("Content-Type", "image/png").send(Buffer.from("fake"))).status).toBe(401);
    expect((await request(app).post("/api/perfil/foto").set("Authorization", "Bearer buyer").set("Content-Type", "image/png").send(Buffer.from("fake"))).status).toBe(400);
    expect((await request(app).post("/api/perfil/foto").set("Authorization", "Bearer buyer").set("Content-Type", "image/png").send(Buffer.alloc(5 * 1024 * 1024 + 1))).status).toBe(413);
  });
  it("un comprador no puede publicar", async () => {
    expect((await request(app).post("/api/productos").set("Authorization", "Bearer buyer").send({})).status).toBe(403);
  });
  it("la API devuelve 409 cuando la compra no se registra", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    db.rpc.mockResolvedValue({ data: null, error: { code: "P0001", message: "Stock insuficiente" } });
    const response = await request(app).post("/api/pedidos").set("Authorization", "Bearer buyer")
      .send({ productoId: 1, cantidad: 1, modalidadEntrega: "recojo", claveIdempotencia: clave });
    expect(response.status).toBe(409);
    expect(response.body).toEqual({ error: "Stock insuficiente", code: "DATA_CONFLICT" });
    vi.restoreAllMocks();
  });
  it("RF-07: responde 201 con el pedido persistido y no acepta precios del cliente", async () => {
    db.rpc.mockResolvedValue({ data: { id: 9, estado: "creado", monto_total: 8 }, error: null });
    const response = await request(app).post("/api/pedidos").set("Authorization", "Bearer buyer")
      .send({ productoId: 1, cantidad: 2, modalidadEntrega: "recojo", claveIdempotencia: clave,
        precio: 0.01, monto_total: 0.02, comprador_id: "intruso" });
    expect(response.status).toBe(201);
    expect(response.body).toEqual({ id: 9, estado: "creado", monto_total: 8 });
    expect(db.rpc).toHaveBeenCalledWith("crear_pedido_transaccion", {
      p_producto_id: 1, p_comprador_id: "buyer", p_cantidad: 2, p_modalidad_entrega: "recojo",
      p_referencia_entrega: null, p_clave_idempotencia: clave,
    });
  });
  it.each([true, [1], 2147483648])("RF-07: cantidad inválida %j responde 400 sin escribir", async (cantidad) => {
    const response = await request(app).post("/api/pedidos").set("Authorization", "Bearer buyer")
      .send({ productoId: 1, cantidad, modalidadEntrega: "recojo", claveIdempotencia: clave });
    expect(response.status).toBe(400);
    expect(db.rpc).not.toHaveBeenCalled();
  });
  it("el vendedor no puede completar y el comprador sí confirma la recepción", async () => {
    const denied = await request(app).patch("/api/pedidos/1/estado").set("Authorization", "Bearer seller").send({ estado: "completado" });
    expect(denied.status).toBe(403);
    const accepted = await request(app).patch("/api/pedidos/1/estado").set("Authorization", "Bearer buyer").send({ estado: "completado" });
    expect(accepted.status).toBe(200);
  });

  it("valida rol antes de usar RPC y traduce P0001 o expiración en PATCH /api/pedidos/:id/estado", async () => {
    const wrongRole = await request(app).patch("/api/pedidos/1/estado").set("Authorization", "Bearer buyer").send({ estado: "preparando" });
    expect(wrongRole.status).toBe(403);
    expect(db.rpc).not.toHaveBeenCalled();

    db.rpc.mockImplementation(async (fn) => {
      if (fn === "expirar_pedidos_vencidos") return { data: 0, error: null };
      if (fn === "cambiar_estado_pedido_transaccion") {
        return { data: null, error: { code: "P0001", message: "El pedido no pertenece a este vendedor" } };
      }
      return { data: null, error: null };
    });
    const forbidden = await request(app).patch("/api/pedidos/1/estado").set("Authorization", "Bearer seller").send({ estado: "preparando" });
    expect(forbidden.status).toBe(403);

    db.rpc.mockImplementation(async (fn) => {
      if (fn === "expirar_pedidos_vencidos") return { data: 1, error: null };
      if (fn === "cambiar_estado_pedido_transaccion") {
        return { data: { id: 1, estado: "cancelado", motivo_cancelacion: "Cancelado automáticamente: venció el plazo de 6 horas para el recojo" }, error: null };
      }
      return { data: null, error: null };
    });
    const expired = await request(app).patch("/api/pedidos/1/estado").set("Authorization", "Bearer buyer").send({ estado: "completado" });
    expect(expired.status).toBe(409);
    expect(expired.body.code).toBe("ORDER_EXPIRED");

    db.rpc.mockImplementation(async (fn) => {
      if (fn === "expirar_pedidos_vencidos") return { data: 0, error: null };
      if (fn === "cambiar_estado_pedido_transaccion") return { data: { id: 1, estado: "completado" }, error: null };
      return { data: null, error: null };
    });
    const ok = await request(app).patch("/api/pedidos/1/estado").set("Authorization", "Bearer buyer").send({ estado: "completado" });
    expect(ok.status).toBe(200);
    expect(ok.body.estado).toBe("completado");
  });
  it("rechaza una imagen falsa y una que excede 5 MB", async () => {
    expect((await request(app).post("/api/imagenes").set("Authorization", "Bearer seller").set("Content-Type", "image/png").send(Buffer.from("texto"))).status).toBe(400);
    expect((await request(app).post("/api/imagenes").set("Authorization", "Bearer seller").set("Content-Type", "image/png").send(Buffer.alloc(5 * 1024 * 1024 + 1))).status).toBe(413);
    expect(db.storage.from).not.toHaveBeenCalled();
  });
  it("rechaza JSON inválido sin devolver un error interno", async () => {
    const response = await request(app).post("/api/productos").set("Content-Type", "application/json").send("{");
    expect(response.status).toBe(400);
    expect(response.body.code).toBe("INVALID_JSON");
  });

  it("CU-15: gestiona favoritos mediante /api/favoritos con sesión activa", async () => {
    expect((await request(app).post("/api/favoritos").send({ productoId: 1 })).status).toBe(401);
    db.rpc.mockResolvedValueOnce({ data: { id: 1, usuario_id: "buyer", producto_id: 1 }, error: null });
    const added = await request(app).post("/api/favoritos").set("Authorization", "Bearer buyer").send({ productoId: 1 });
    expect(added.status).toBe(201);
    expect(db.rpc).toHaveBeenCalledWith("agregar_favorito", { p_usuario_id: "buyer", p_producto_id: 1 });

    db.rpc.mockResolvedValueOnce({ data: true, error: null });
    const removed = await request(app).delete("/api/favoritos/1").set("Authorization", "Bearer buyer");
    expect(removed.status).toBe(200);
    expect(removed.body).toMatchObject({ ok: true, eliminado: true });
  });

  it("CU-16: envía mensaje al vendedor en /api/mensajes exigiendo cuenta activa", async () => {
    expect((await request(app).post("/api/mensajes").set("Authorization", "Bearer suspended").send({ productoId: 1, mensaje: "Hola" })).status).toBe(403);
    db.rpc.mockResolvedValueOnce({ data: { id: 5, producto_id: 1, mensaje: "Hola" }, error: null });
    const sent = await request(app).post("/api/mensajes").set("Authorization", "Bearer buyer").send({ productoId: 1, mensaje: "Hola" });
    expect(sent.status).toBe(201);
    expect(db.rpc).toHaveBeenCalledWith("enviar_mensaje_contacto", {
      p_remitente_id: "buyer", p_producto_id: 1, p_mensaje: "Hola", p_comprador_id: null,
    });
  });

  it("CU-20: permite crear y actualizar categorías únicamente al administrador", async () => {
    expect((await request(app).post("/api/admin/categorias").set("Authorization", "Bearer buyer").send({ nombre: "Nueva" })).status).toBe(403);
    db.rpc.mockResolvedValueOnce({ data: { id: 8, nombre: "Nueva", activa: true }, error: null });
    const created = await request(app).post("/api/admin/categorias").set("Authorization", "Bearer admin").send({ nombre: "Nueva" });
    expect(created.status).toBe(201);
    expect(db.rpc).toHaveBeenCalledWith("admin_crear_categoria", {
      p_admin_id: "admin", p_nombre: "Nueva", p_descripcion: null,
    });
  });

  it("CU-21: suscribe y cancela el plan premium en /api/suscripciones", async () => {
    db.rpc.mockResolvedValueOnce({ data: { plan_premium: true, suscripcion: { id: 1, plan: "mensual", estado: "activa" } }, error: null });
    const sub = await request(app).post("/api/suscripciones").set("Authorization", "Bearer seller").send({ plan: "mensual", metodoPago: "yape" });
    expect(sub.status).toBe(201);
    expect(sub.body.plan_premium).toBe(true);

    db.rpc.mockResolvedValueOnce({ data: { plan_premium: false, suscripcion: null }, error: null });
    const cancel = await request(app).post("/api/suscripciones/cancelar").set("Authorization", "Bearer seller");
    expect(cancel.status).toBe(200);
    expect(cancel.body.plan_premium).toBe(false);
  });

  it("CU-09 y CU-12: expone estadísticas de ventas para vendedor y reporte CSV de impacto", async () => {
    expect((await request(app).get("/api/pedidos/estadisticas").set("Authorization", "Bearer buyer")).status).toBe(403);
    db.rpc.mockImplementation(async (fn) => {
      if (fn === "expirar_pedidos_vencidos") return { data: 0, error: null };
      if (fn === "estadisticas_ventas_vendedor") return { data: { pedidos_totales: 2, pedidos_completados: 2, ingresos_totales: 20, productos: [] }, error: null };
      if (fn === "reporte_impacto") return { data: { pedidos_completados: 2, unidades_revalorizadas: 4, kilogramos_estimados: 1.5, ahorro_estimado: 12, por_categoria: [] }, error: null };
      return { data: null, error: null };
    });

    const stats = await request(app).get("/api/pedidos/estadisticas").set("Authorization", "Bearer seller");
    expect(stats.status).toBe(200);
    expect(stats.body.tasa_conversion_pct).toBe(100);

    const csv = await request(app).get("/api/impacto/reporte?formato=csv");
    expect(csv.status).toBe(200);
    expect(csv.headers["content-type"]).toContain("text/csv");
    expect(csv.text).toContain("Total plataforma");
  });
});
