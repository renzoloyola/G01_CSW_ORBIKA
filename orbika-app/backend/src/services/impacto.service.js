import { supabaseAdmin } from "../config/supabaseClient.js";
import { AppError } from "../errors/AppError.js";

export async function obtenerResumenImpacto(db = supabaseAdmin) {
  const { data, error } = await db.rpc("resumen_impacto");
  if (error || !data || typeof data !== "object") {
    console.error("[impacto:resumen]", { code: error?.code });
    throw new AppError(503, "IMPACT_SUMMARY_UNAVAILABLE", "No se pudo cargar el resumen de impacto.");
  }
  return data;
}
