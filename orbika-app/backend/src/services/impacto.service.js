import { supabaseAdmin } from "../config/supabaseClient.js";
import { AppError } from "../errors/AppError.js";

function parsearFechaFiltro(valor, finDeDia = false) {
  if (valor == null || valor === "") return null;
  if (typeof valor !== "string") {
    throw new AppError(400, "VALIDATION_ERROR", "El filtro de fecha no es válido.");
  }
  const limpio = valor.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(limpio)) {
    const check = new Date(`${limpio}T00:00:00Z`);
    if (Number.isNaN(check.getTime()) || check.toISOString().slice(0, 10) !== limpio) {
      throw new AppError(400, "VALIDATION_ERROR", "El filtro de fecha no es una fecha válida.");
    }
  }
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(limpio)
    ? `${limpio}T${finDeDia ? "23:59:59.999" : "00:00:00.000"}-05:00`
    : limpio;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) {
    throw new AppError(400, "VALIDATION_ERROR", "El filtro de fecha no tiene un formato válido.");
  }
  return new Date(ms).toISOString();
}

export async function obtenerResumenImpacto(db = supabaseAdmin) {
  const { data, error } = await db.rpc("resumen_impacto");
  if (error || !data || typeof data !== "object") {
    console.error("[impacto:resumen]", { code: error?.code });
    throw new AppError(503, "IMPACT_SUMMARY_UNAVAILABLE", "No se pudo cargar el resumen de impacto.");
  }
  return data;
}

export async function obtenerReporteImpacto(filtros = {}, db = supabaseAdmin) {
  const desde = parsearFechaFiltro(filtros.desde, false);
  const hasta = parsearFechaFiltro(filtros.hasta, true);
  if (desde && hasta && Date.parse(desde) > Date.parse(hasta)) {
    throw new AppError(400, "VALIDATION_ERROR", "La fecha inicial no puede ser posterior a la fecha final.");
  }

  const { data, error } = await db.rpc("reporte_impacto", {
    p_desde: desde,
    p_hasta: hasta,
  });
  if (error || !data || typeof data !== "object") {
    console.error("[impacto:reporte]", { code: error?.code });
    throw new AppError(503, "IMPACT_REPORT_UNAVAILABLE", "No se pudo generar el reporte de impacto.");
  }
  return {
    ...data,
    rango: { desde, hasta },
    generado_en: new Date().toISOString(),
  };
}

function escaparCsv(valor) {
  const str = String(valor ?? "");
  const seguro = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return /[",\n\r]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
}

export function formatearReporteImpactoCsv(reporte) {
  const filas = [
    ["seccion", "categoria_o_indicador", "pedidos_completados", "unidades_revalorizadas", "kilogramos_estimados", "ahorro_estimado_pen"],
    [
      "resumen_general",
      "Total plataforma",
      Number(reporte?.pedidos_completados || 0),
      Number(reporte?.unidades_revalorizadas || 0),
      Number(reporte?.kilogramos_estimados || 0),
      Number(reporte?.ahorro_estimado || 0),
    ],
  ];

  for (const item of reporte?.por_categoria || []) {
    filas.push([
      "por_categoria",
      item.categoria || "Sin categoría",
      Number(item.pedidos_completados || 0),
      Number(item.unidades_revalorizadas || 0),
      Number(item.kilogramos_estimados || 0),
      Number(item.ahorro_estimado || 0),
    ]);
  }

  return filas.map((f) => f.map(escaparCsv).join(",")).join("\n");
}
