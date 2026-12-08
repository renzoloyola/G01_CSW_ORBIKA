import { describe, expect, it } from "vitest";
import { accionesPermitidas, calcularImpactoPedidos, fechaLimaInput, generarCsvImpacto } from "./order.helpers.js";

describe("fechas de Lima", () => {
  it("convierte una fecha al formato YYYY-MM-DD usado por inputs", () => {
    expect(fechaLimaInput(new Date("2026-12-08T01:30:00.000Z"))).toBe("2026-12-07");
  });
});

describe("acciones de pedido", () => {
  it.each([
    ["comprador", "creado", ["cancelar"]],
    ["comprador", "preparando", ["cancelar"]],
    ["comprador", "completado", ["calificar"]],
    ["vendedor", "creado", ["preparando"]],
    ["vendedor", "preparando", ["listo_para_entrega"]],
    ["vendedor", "listo_para_entrega", ["entregado"]],
    ["vendedor", "entregado", []],
    ["comprador", "entregado", ["completado"]],
    ["comprador", "listo_para_entrega", []],
    ["vendedor", "cancelado", []],
  ])("%s con estado %s", (rol, estado, expected) => {
    expect(accionesPermitidas(rol, estado)).toEqual(expected);
  });
});

describe("cálculo y exportación de impacto de pedidos", () => {
  it("calcula unidades, kilogramos y ahorro solo en pedidos completados con snapshots históricos", () => {
    const impacto = calcularImpactoPedidos([
      {
        estado: "completado",
        cantidad: 2,
        monto_total: 12,
        detalle_pedidos: [{ cantidad: 2, peso_unidad_kg_compra: 0.5, precio_original_compra: 10, precio_unitario: 6 }],
      },
      {
        estado: "completado",
        cantidad: 3,
        monto_total: 9,
        detalle_pedidos: { cantidad: 3, peso_unidad_kg_compra: null, precio_original_compra: null, precio_unitario: 3 },
      },
      {
        estado: "cancelado",
        cantidad: 5,
        monto_total: 25,
        detalle_pedidos: [{ cantidad: 5, peso_unidad_kg_compra: 1, precio_original_compra: 10, precio_unitario: 5 }],
      },
    ]);

    expect(impacto).toEqual({
      pedidosCompletados: 2,
      unidadesRevalorizadas: 5,
      montoTotal: 21,
      kilogramosEstimados: 1,
      unidadesConPeso: 2,
      ahorroEstimado: 8,
      unidadesConAhorro: 2,
    });
  });

  it("genera CSV seguro con métricas globales y personales", () => {
    const csv = generarCsvImpacto(
      {
        pedidos_completados: 2,
        unidades_revalorizadas: 3,
        kilogramos_estimados: 1.5,
        ahorro_estimado: 10,
        unidades_con_peso: 3,
        unidades_peso_desconocido: 0,
        unidades_con_precio_historico: 3,
        unidades_precio_desconocido: 0,
      },
      {
        pedidosCompletados: 1,
        unidadesRevalorizadas: 2,
        montoTotal: 12,
        kilogramosEstimados: 1,
        unidadesConPeso: 2,
        ahorroEstimado: 8,
        unidadesConAhorro: 2,
      },
      "=comprador",
    );

    expect(csv).toContain("ambito,indicador,valor,unidad");
    expect(csv).toContain("plataforma,Pedidos completados,2,pedidos");
    expect(csv).toContain("personal (comprador),Ahorro estimado,8,PEN");

    const csvFormula = generarCsvImpacto({ pedidos_completados: "=1+1" });
    expect(csvFormula).not.toContain(",=1+1,");
  });
});
