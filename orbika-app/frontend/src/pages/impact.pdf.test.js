import { describe, expect, it } from "vitest";
import { generarHtmlReporteImpacto } from "./impact.pdf.js";

describe("reporte PDF de impacto", () => {
  it("incluye métricas y desglose de categorías de la respuesta del período", () => {
    const html = generarHtmlReporteImpacto({
      reporte: {
        pedidos_completados: 3,
        unidades_revalorizadas: 5,
        kilogramos_estimados: 2.5,
        ahorro_estimado: 18,
        rango: { desde: "2026-10-01T05:00:00.000Z", hasta: "2026-11-16T04:59:59.999Z" },
        por_categoria: [{
          categoria: "Panadería",
          pedidos_completados: 3,
          unidades_revalorizadas: 5,
          kilogramos_estimados: 2.5,
          ahorro_estimado: 18,
        }],
      },
      generadoEn: new Date("2026-11-17T15:00:00.000Z"),
    });

    expect(html).toContain("Reporte detallado de impacto");
    expect(html).toContain("Panadería");
    expect(html).toContain("2.5 kg");
    expect(html).toContain("Desglose por categoría");
  });

  it("incluye cobertura histórica y métricas personales en el resumen", () => {
    const html = generarHtmlReporteImpacto({
      reporte: {
        pedidos_completados: 2,
        unidades_revalorizadas: 4,
        kilogramos_estimados: 1.5,
        ahorro_estimado: 12,
        unidades_con_peso: 3,
        unidades_peso_desconocido: 1,
        unidades_con_precio_historico: 2,
        unidades_precio_desconocido: 2,
      },
      personal: {
        pedidosCompletados: 1,
        unidadesRevalorizadas: 2,
        kilogramosEstimados: 1,
        unidadesConPeso: 2,
        ahorroEstimado: 8,
        unidadesConAhorro: 2,
        montoTotal: 12,
      },
      rol: "comprador",
    });

    expect(html).toContain("Transparencia de datos históricos");
    expect(html).toContain("Tu impacto personal");
    expect(html).toContain("Importe de pedidos");
  });

  it("escapa valores externos insertados en el documento", () => {
    const html = generarHtmlReporteImpacto({
      reporte: {
        rango: { desde: "2026-10-01T05:00:00.000Z", hasta: "2026-10-02T04:59:59.999Z" },
        por_categoria: [{ categoria: "<img src=x onerror=alert(1)>", unidades_revalorizadas: 1 }],
      },
    });

    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(html).not.toContain("<img src=x onerror=alert(1)>");
  });
});
