import { describe, expect, it, vi } from "vitest";
import { agregarFavorito, eliminarFavorito, listarFavoritos } from "../../src/services/favorito.service.js";
import { enviarMensaje, listarMensajes } from "../../src/services/mensaje.service.js";
import { cancelarSuscripcionPremium, obtenerMiSuscripcion, suscribirPlanPremium } from "../../src/services/suscripcion.service.js";
import { actualizarCategoriaAdmin, crearCategoriaAdmin, listarCategoriasAdmin } from "../../src/services/admin.service.js";
import { formatearReporteImpactoCsv, obtenerReporteImpacto } from "../../src/services/impacto.service.js";
import { obtenerEstadisticasVentas } from "../../src/services/pedido.service.js";
import { buscarProductos } from "../../src/services/producto.service.js";

const buyer = { id: "22222222-2222-4222-8222-222222222222", rol: "comprador", activo: true };
const seller = { id: "11111111-1111-4111-8111-111111111111", rol: "vendedor", activo: true };
const admin = { id: "44444444-4444-4444-8444-444444444444", rol: "administrador", activo: true };
const suspended = { id: "33333333-3333-4333-8333-333333333333", rol: "comprador", activo: false };

describe("CU-15: servicio de favoritos", () => {
  it("exige cuenta habilitada para agregar favoritos y traduce P0001 a 409", async () => {
    const db = { rpc: vi.fn() };
    await expect(agregarFavorito(suspended, 1, db)).rejects.toMatchObject({ status: 403 });
    await expect(agregarFavorito(buyer, "invalido", db)).rejects.toMatchObject({ status: 400 });
    expect(db.rpc).not.toHaveBeenCalled();

    db.rpc.mockResolvedValueOnce({ data: { id: 10, usuario_id: buyer.id, producto_id: 5 }, error: null });
    await expect(agregarFavorito(buyer, 5, db)).resolves.toMatchObject({ id: 10, producto_id: 5 });

    db.rpc.mockResolvedValueOnce({ data: null, error: { code: "P0001", message: "El producto no está disponible" } });
    await expect(agregarFavorito(buyer, 5, db)).rejects.toMatchObject({ status: 409 });
  });

  it("lista favoritos cruzando con productos publicados y permite eliminarlos", async () => {
    const db = {
      from: vi.fn((table) => {
        if (table === "favoritos") {
          return {
            select: () => ({
              eq: () => ({
                order: async () => ({
                  data: [{ id: 1, producto_id: 5, creado_en: "2026-11-16T10:00:00Z" }, { id: 2, producto_id: 6, creado_en: "2026-11-16T09:00:00Z" }],
                  error: null,
                }),
              }),
            }),
          };
        }
        return {
          select: () => ({
            in: async () => ({
              data: [
                { id: 5, nombre: "Pan artesanal", estado_publicacion: "publicado" },
                { id: 6, nombre: "Producto retirado", estado_publicacion: "retirado" },
              ],
              error: null,
            }),
          }),
        };
      }),
      rpc: vi.fn(async () => ({ data: true, error: null })),
    };

    const lista = await listarFavoritos(buyer, db);
    expect(lista).toHaveLength(1);
    expect(lista[0].producto.nombre).toBe("Pan artesanal");

    const eliminado = await eliminarFavorito(buyer, 5, db);
    expect(eliminado).toEqual({ ok: true, eliminado: true, producto_id: 5 });
  });
});

describe("CU-16: servicio de contacto con vendedor", () => {
  it("valida mensaje y producto antes de invocar enviar_mensaje_contacto", async () => {
    const db = { rpc: vi.fn() };
    await expect(enviarMensaje(suspended, { productoId: 1, mensaje: "Hola" }, db)).rejects.toMatchObject({ status: 403 });
    await expect(enviarMensaje(buyer, { productoId: 1, mensaje: "   " }, db)).rejects.toMatchObject({ status: 400 });
    expect(db.rpc).not.toHaveBeenCalled();

    db.rpc.mockResolvedValueOnce({
      data: { id: 20, producto_id: 1, comprador_id: buyer.id, vendedor_id: seller.id, remitente_id: buyer.id, mensaje: "¿Sigue disponible?" },
      error: null,
    });
    const enviado = await enviarMensaje(buyer, { productoId: 1, mensaje: " ¿Sigue disponible? " }, db);
    expect(enviado.mensaje).toBe("¿Sigue disponible?");
    expect(db.rpc).toHaveBeenCalledWith("enviar_mensaje_contacto", {
      p_remitente_id: buyer.id,
      p_producto_id: 1,
      p_mensaje: "¿Sigue disponible?",
      p_comprador_id: null,
    });
  });

  it("enriquece la lista de mensajes con producto y perfiles participantes", async () => {
    const orSpy = vi.fn();
    const db = {
      from: vi.fn((table) => {
        if (table === "mensajes_contacto") {
          const q = {
            select: () => q,
            eq: () => q,
            or: (expr) => { orSpy(expr); return q; },
            order: async () => ({
              data: [{ id: 1, producto_id: 5, comprador_id: buyer.id, vendedor_id: seller.id, remitente_id: buyer.id, mensaje: "Consulta", creado_en: "2026-11-16T12:00:00Z" }],
              error: null,
            }),
          };
          return q;
        }
        if (table === "productos") {
          return { select: () => ({ in: async () => ({ data: [{ id: 5, nombre: "Pan integral" }], error: null }) }) };
        }
        return {
          select: () => ({
            in: async () => ({
              data: [
                { id: buyer.id, nombre: "Comprador", rol: "comprador" },
                { id: seller.id, nombre: "Vendedor", nombre_negocio: "Panadería", rol: "vendedor" },
              ],
              error: null,
            }),
          }),
        };
      }),
    };

    const mensajes = await listarMensajes(buyer, { productoId: 5 }, db);
    expect(mensajes).toHaveLength(1);
    expect(mensajes[0].producto.nombre).toBe("Pan integral");
    expect(mensajes[0].vendedor.nombre_negocio).toBe("Panadería");
    expect(orSpy).toHaveBeenCalledWith(`comprador_id.eq.${buyer.id},vendedor_id.eq.${buyer.id}`);

    await listarMensajes(seller, {}, db);
    expect(orSpy).toHaveBeenLastCalledWith(`comprador_id.eq.${seller.id},vendedor_id.eq.${seller.id}`);
  });
});

describe("CU-20: gestión administrativa de categorías", () => {
  it("exige rol administrador y valida nombre antes de crear o actualizar categorías", async () => {
    const db = { rpc: vi.fn(), from: vi.fn() };
    await expect(listarCategoriasAdmin(buyer, db)).rejects.toMatchObject({ status: 403 });
    await expect(crearCategoriaAdmin(admin, { nombre: "   " }, db)).rejects.toMatchObject({ status: 400 });
    expect(db.rpc).not.toHaveBeenCalled();

    db.rpc.mockResolvedValueOnce({ data: { id: 7, nombre: "Bebidas Naturales", activa: true }, error: null });
    const creada = await crearCategoriaAdmin(admin, { nombre: " Bebidas Naturales ", descripcion: "Jugos y néctares" }, db);
    expect(creada.nombre).toBe("Bebidas Naturales");

    db.rpc.mockResolvedValueOnce({ data: { id: 7, nombre: "Bebidas Naturales", activa: false }, error: null });
    const actualizada = await actualizarCategoriaAdmin(admin, 7, { activa: false }, db);
    expect(actualizada.activa).toBe(false);
  });
});

describe("CU-21: suscripciones a plan premium", () => {
  it("valida plan y método de pago, activa suscripción y permite cancelarla", async () => {
    const db = {
      rpc: vi.fn(),
      from: vi.fn(() => ({
        select: () => ({
          eq: () => ({
            order: () => ({
              limit: async () => ({
                data: [{ id: 1, plan: "mensual", precio: 19.9, estado: "activa" }],
                error: null,
              }),
            }),
          }),
        }),
      })),
    };

    await expect(suscribirPlanPremium(suspended, { plan: "mensual", metodoPago: "yape" }, db)).rejects.toMatchObject({ status: 403 });
    await expect(suscribirPlanPremium(seller, { plan: "invalido", metodoPago: "yape" }, db)).rejects.toMatchObject({ status: 400 });
    await expect(suscribirPlanPremium(seller, { plan: "mensual", metodoPago: "cripto" }, db)).rejects.toMatchObject({ status: 400 });

    db.rpc.mockResolvedValueOnce({
      data: { plan_premium: true, suscripcion: { id: 1, plan: "mensual", estado: "activa" } },
      error: null,
    });
    const activada = await suscribirPlanPremium(seller, { plan: "mensual", metodoPago: "yape" }, db);
    expect(activada.plan_premium).toBe(true);

    const estado = await obtenerMiSuscripcion({ ...seller, plan_premium: true }, db);
    expect(estado.plan_premium).toBe(true);
    expect(estado.suscripcion_activa.plan).toBe("mensual");
    expect(estado.planes).toHaveLength(3);

    db.rpc.mockResolvedValueOnce({
      data: { plan_premium: false, suscripcion: { id: 1, plan: "mensual", estado: "cancelada" } },
      error: null,
    });
    const cancelada = await cancelarSuscripcionPremium(seller, db);
    expect(cancelada.plan_premium).toBe(false);
  });
});

describe("CU-09 y CU-12: estadísticas de ventas y reportes exportables de impacto", () => {
  it("calcula tasa de conversión y valida rango de fechas en estadísticas de ventas", async () => {
    const db = {
      rpc: vi.fn(async (fn) => {
        if (fn === "expirar_pedidos_vencidos") return { data: 0, error: null };
        return {
          data: {
            pedidos_totales: 4,
            pedidos_completados: 3,
            ingresos_totales: 45.5,
            unidades_vendidas: 6,
            productos: [{ producto_id: 1, nombre: "Pan", ingresos: 45.5 }],
          },
          error: null,
        };
      }),
    };

    await expect(obtenerEstadisticasVentas(buyer, {}, db)).rejects.toMatchObject({ status: 403 });
    await expect(obtenerEstadisticasVentas(seller, { desde: "2026-12-10", hasta: "2026-11-01" }, db))
      .rejects.toMatchObject({ status: 400 });

    const stats = await obtenerEstadisticasVentas(seller, { desde: "2026-11-01", hasta: "2026-11-30" }, db);
    expect(stats.tasa_conversion_pct).toBe(75);
    expect(stats.ingresos_totales).toBe(45.5);
  });

  it("genera reporte de impacto con desglose por categoría y formato CSV", async () => {
    const db = {
      rpc: vi.fn(async () => ({
        data: {
          pedidos_completados: 3,
          unidades_revalorizadas: 5,
          kilogramos_estimados: 2.5,
          ahorro_estimado: 18,
          por_categoria: [{ categoria: "Panadería", pedidos_completados: 3, unidades_revalorizadas: 5, kilogramos_estimados: 2.5, ahorro_estimado: 18 }],
        },
        error: null,
      })),
    };

    const reporte = await obtenerReporteImpacto({ desde: "2026-10-01", hasta: "2026-11-16" }, db);
    expect(reporte.pedidos_completados).toBe(3);
    expect(reporte.por_categoria[0].categoria).toBe("Panadería");

    const csv = formatearReporteImpactoCsv(reporte);
    expect(csv).toContain("resumen_general,Total plataforma,3,5,2.5,18");
    expect(csv).toContain("por_categoria,Panadería,3,5,2.5,18");
  });

  it("prioriza productos de vendedores con plan_premium en el orden predeterminado", async () => {
    const q = {
      select: () => q,
      in: () => q,
      gt: () => q,
      order: async () => ({
        data: [
          { id: 1, nombre: "Estándar", perfiles: { plan_premium: false } },
          { id: 2, nombre: "Destacado", perfiles: { plan_premium: true } },
        ],
        error: null,
      }),
    };
    const lista = await buscarProductos({}, { from: () => q }, "2026-11-16");
    expect(lista.map((p) => p.id)).toEqual([2, 1]);
  });
});
