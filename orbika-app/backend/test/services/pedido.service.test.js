import { describe, expect, it, vi } from "vitest";
import { actualizarEstadoPedido, cancelarPedido, crearPedido, listarPedidosDeUsuario } from "../../src/services/pedido.service.js";

const compra = { productoId: 1, cantidad: 1, modalidadEntrega: "recojo", claveIdempotencia: "a2000000-0000-4000-8000-000000000001" };
function queryReturning(data, error = null) {
  const result = Promise.resolve({ data, error });
  const q = {
    select: vi.fn(() => q), eq: vi.fn(() => q), update: vi.fn(() => q),
    order: vi.fn(() => result), single: vi.fn(() => result),
  };
  return q;
}
const pedido = (estado) => ({ id: 1, comprador_id: "buyer", estado, detalle_pedidos: [{ productos: { vendedor_id: "seller" } }] });

describe("servicio de pedidos", () => {
  it.each(["PGRST200", "PGRST201", "42703", "42P01"])("distingue un esquema incompatible (%s) de un historial vacío", async (code) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await expect(listarPedidosDeUsuario("seller", "vendedor", { from: () => queryReturning(null, { code }) }))
        .rejects.toMatchObject({ status: 503, code: "ORDER_SCHEMA_NOT_READY" });
    } finally { log.mockRestore(); }
  });
  it("restringe las compras y admite el detalle uno a uno", async () => {
    const q = queryReturning([{ id: 1, detalle_pedidos: { nombre_producto_compra: "Pan comprado", productos: { vendedor_id: "seller" } } }]);
    const rows = await listarPedidosDeUsuario("buyer", "comprador", { from: () => q });
    expect(q.eq).toHaveBeenCalledWith("comprador_id", "buyer");
    expect(rows[0].productos.nombre).toBe("Pan comprado");
  });
  it.each([{ id: "seller", rol: "vendedor" }, { id: "buyer", rol: "comprador", activo: false }])("impide nuevas compras a cuentas no habilitadas", async (actor) => {
    const db = { rpc: vi.fn() };
    await expect(crearPedido(actor, compra, db)).rejects.toMatchObject({ status: 403 });
    expect(db.rpc).not.toHaveBeenCalled();
  });
  it("confirma con la identidad autenticada y conserva la clave de reintento", async () => {
    const db = { rpc: vi.fn().mockResolvedValue({ data: { id: 7 }, error: null }) };
    await expect(crearPedido({ id: "buyer", rol: "comprador" }, compra, db)).resolves.toEqual({ id: 7 });
    expect(db.rpc).toHaveBeenCalledWith("crear_pedido_transaccion", expect.objectContaining({ p_comprador_id: "buyer", p_clave_idempotencia: compra.claveIdempotencia }));
  });
  it("crea entregas coordinadas con pin y consentimiento mediante el RPC de ruta", async () => {
    const datos = {
      ...compra,
      modalidadEntrega: "coordinada",
      referenciaEntrega: "Tacna",
      destinoLatitud: -18.01,
      destinoLongitud: -70.25,
      aceptaServiciosMapa: true,
    };
    const db = { rpc: vi.fn().mockResolvedValue({ data: { id: 8 }, error: null }) };
    await expect(crearPedido({ id: "buyer", rol: "comprador" }, datos, db)).resolves.toEqual({ id: 8 });
    expect(db.rpc).toHaveBeenCalledWith("crear_pedido_transaccion_con_ruta", expect.objectContaining({
      p_comprador_id: "buyer",
      p_destino_latitud: -18.01,
      p_destino_longitud: -70.25,
      p_acepta_servicio_mapa: true,
    }));
  });
  it("propaga un conflicto de stock como fracaso, sin inventar un pedido", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const db = { rpc: vi.fn().mockResolvedValue({ data: null, error: { code: "P0001", message: "Producto no disponible, vencido o sin stock suficiente" } }) };
    await expect(crearPedido({ id: "buyer", rol: "comprador" }, compra, db)).rejects.toMatchObject({ status: 409 });
    vi.restoreAllMocks();
  });
  it("normaliza la fila RPC cuando PostgREST la entrega como arreglo", async () => {
    const db = { rpc: async () => ({ data: [{ id: 7, estado: "creado" }], error: null }) };
    await expect(crearPedido({ id: "buyer", rol: "comprador" }, compra, db)).resolves.toEqual({ id: 7, estado: "creado" });
  });
  it("no confirma una respuesta vacía de persistencia", async () => {
    const db = { rpc: async () => ({ data: null, error: null }) };
    await expect(crearPedido({ id: "buyer", rol: "comprador" }, compra, db)).rejects.toMatchObject({ status: 502 });
  });
  it("cancela usando la función transaccional", async () => {
    const db = { rpc: vi.fn().mockResolvedValue({ data: { id: 7, estado: "cancelado" }, error: null }) };
    await expect(cancelarPedido(7, { id: "buyer", rol: "comprador" }, "No podré recogerlo", db)).resolves.toMatchObject({ estado: "cancelado" });
  });
  it.each([
    ["buyer", "comprador", "creado", "preparando", 403],
    ["seller", "vendedor", "entregado", "completado", 403],
    ["other", "comprador", "entregado", "completado", 403],
    ["other", "vendedor", "creado", "preparando", 403],
    ["seller", "vendedor", "creado", "entregado", 409],
    ["buyer", "comprador", "preparando", "completado", 409],
  ])("rechaza un avance indebido: %s de %s a %s", async (id, rol, estado, siguiente, status) => {
    const q = queryReturning(pedido(estado));
    await expect(actualizarEstadoPedido(1, { id, rol }, siguiente, { from: () => q })).rejects.toMatchObject({ status });
    expect(q.update).not.toHaveBeenCalled();
  });
  it.each([
    ["seller", "vendedor", "creado", "preparando"],
    ["seller", "vendedor", "preparando", "listo_para_entrega"],
    ["seller", "vendedor", "listo_para_entrega", "entregado"],
    ["buyer", "comprador", "entregado", "completado"],
  ])("permite el avance al participante correcto: %s a %s", async (id, rol, estado, siguiente) => {
    const q = queryReturning(pedido(estado));
    await actualizarEstadoPedido(1, { id, rol }, siguiente, { from: () => q });
    expect(q.update).toHaveBeenCalledWith(expect.objectContaining({ estado: siguiente }));
    expect(q.eq).toHaveBeenCalledWith("estado", estado);
    if (siguiente === "completado") expect(q.update).toHaveBeenCalledWith(expect.objectContaining({ fecha_finalizacion: expect.any(String) }));
  });
  it("acepta el detalle como objeto en una relación uno a uno de PostgREST", async () => {
    const q = queryReturning({ id: 1, comprador_id: "buyer", estado: "listo_para_entrega", detalle_pedidos: { productos: { vendedor_id: "seller" } } });
    await actualizarEstadoPedido(1, { id: "seller", rol: "vendedor" }, "entregado", { from: () => q });
    expect(q.update).toHaveBeenCalledWith({ estado: "entregado" });
  });

  it("mantiene el nombre histórico y restringe las ventas al dueño", async () => {
    const q = queryReturning([{ id: 1, detalle_pedidos: [{ nombre_producto_compra: "Nombre al comprar", productos: { nombre: "Nombre editado", vendedor_id: "seller" } }] }]);
    const rows = await listarPedidosDeUsuario("seller", "vendedor", { from: () => q });
    expect(rows[0].productos.nombre).toBe("Nombre al comprar");
    expect(q.eq).toHaveBeenCalledWith("detalle_pedidos.productos.vendedor_id", "seller");
    expect(q.select).toHaveBeenCalledWith(expect.stringContaining("productos!inner"));
  });

  it("actualiza el estado usando las funciones RPC y rechaza roles incompatibles antes de invocarlas", async () => {
    const db = {
      rpc: vi.fn(async (fn) => {
        if (fn === "expirar_pedidos_vencidos") return { data: 0, error: null };
        if (fn === "cambiar_estado_pedido_transaccion") return { data: [{ id: 1, estado: "preparando" }], error: null };
        return { data: null, error: null };
      }),
    };
    await expect(actualizarEstadoPedido(1, { id: "seller", rol: "vendedor" }, "completado", db))
      .rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
    await expect(actualizarEstadoPedido(1, { id: "buyer", rol: "comprador" }, "preparando", db))
      .rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
    expect(db.rpc).not.toHaveBeenCalled();

    const actualizado = await actualizarEstadoPedido(1, { id: "seller", rol: "vendedor" }, "preparando", db);
    expect(actualizado).toEqual({ id: 1, estado: "preparando" });
    expect(db.rpc).toHaveBeenNthCalledWith(1, "expirar_pedidos_vencidos");
    expect(db.rpc).toHaveBeenNthCalledWith(2, "cambiar_estado_pedido_transaccion", {
      p_pedido_id: 1,
      p_actor_id: "seller",
      p_rol: "vendedor",
      p_estado: "preparando",
    });
  });

  it("detecta pedido expirado o errores P0001 devueltos por cambiar_estado_pedido_transaccion", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const dbExpirado = {
        rpc: vi.fn(async (fn) => (fn === "expirar_pedidos_vencidos"
          ? { data: 1, error: null }
          : { data: { id: 1, estado: "cancelado" }, error: null })),
      };
      await expect(actualizarEstadoPedido(1, { id: "seller", rol: "vendedor" }, "listo_para_entrega", dbExpirado))
        .rejects.toMatchObject({ status: 409, code: "ORDER_EXPIRED" });

      const casosP0001 = [
        ["Pedido no encontrado", 404, "ORDER_NOT_FOUND"],
        ["El pedido no pertenece a este vendedor", 403, "FORBIDDEN"],
        ["No se puede pasar de creado a entregado", 409, "INVALID_TRANSITION"],
      ];
      for (const [message, status, code] of casosP0001) {
        const dbError = {
          rpc: vi.fn(async (fn) => (fn === "expirar_pedidos_vencidos"
            ? { data: 0, error: null }
            : { data: null, error: { code: "P0001", message } })),
        };
        await expect(actualizarEstadoPedido(1, { id: "seller", rol: "vendedor" }, "entregado", dbError))
          .rejects.toMatchObject({ status, code });
      }

      const dbExpiryError = {
        rpc: vi.fn(async () => ({ data: null, error: { code: "42883", message: "missing function" } })),
      };
      await expect(actualizarEstadoPedido(1, { id: "seller", rol: "vendedor" }, "preparando", dbExpiryError))
        .rejects.toMatchObject({ status: 503, code: "ORDER_EXPIRY_NOT_READY" });
    } finally {
      vi.restoreAllMocks();
    }
  });
});
