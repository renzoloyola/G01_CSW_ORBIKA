import { supabaseAdmin } from "../config/supabaseClient.js";
import { AppError } from "../errors/AppError.js";
import { texto } from "../validation/common.validation.js";

const MOTIVOS = new Set([
  "informacion_incorrecta",
  "producto_no_disponible",
  "contenido_inapropiado",
  "otro",
]);

function idProducto(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new AppError(400, "VALIDATION_ERROR", "Producto inválido.");
  }
  return id;
}

export async function reportarProducto(productoId, actor, input, db = supabaseAdmin) {
  if (!actor?.id || actor.activo === false || !["comprador", "vendedor"].includes(actor.rol)) {
    throw new AppError(403, "FORBIDDEN", "Se requiere una cuenta habilitada para reportar publicaciones.");
  }
  const id = idProducto(productoId);
  if (!input || Array.isArray(input) || typeof input !== "object") {
    throw new AppError(400, "VALIDATION_ERROR", "Indica el motivo del reporte.");
  }
  if (!MOTIVOS.has(input.motivo)) {
    throw new AppError(400, "VALIDATION_ERROR", "Selecciona un motivo válido para el reporte.");
  }
  if (input.descripcion != null && typeof input.descripcion !== "string") {
    throw new AppError(400, "VALIDATION_ERROR", "La descripción del reporte debe ser texto.");
  }
  const descripcion = texto(input.descripcion, "descripción", { requerido: false, max: 500 });
  const { data, error } = await db.rpc("reportar_producto", {
    p_reportante_id: actor.id,
    p_producto_id: id,
    p_motivo: input.motivo,
    p_descripcion: descripcion,
  });
  if (error?.code === "23505") {
    throw new AppError(409, "DUPLICATE_PRODUCT_REPORT", "Ya reportaste esta publicación.");
  }
  if (error) {
    if (error.code === "P0001") {
      throw new AppError(409, "PRODUCT_REPORT_REJECTED", error.message || "No se pudo registrar el reporte.");
    }
    console.error("[reportes:crear]", { code: error.code });
    throw new AppError(502, "PRODUCT_REPORT_FAILED", "No se pudo registrar el reporte. Reintenta.");
  }
  return Array.isArray(data) ? data[0] : data;
}
