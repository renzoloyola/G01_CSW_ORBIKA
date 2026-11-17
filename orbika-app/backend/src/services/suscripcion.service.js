import { supabaseAdmin } from "../config/supabaseClient.js";
import { AppError } from "../errors/AppError.js";

export const PLANES_PREMIUM = Object.freeze({
  mensual: {
    id: "mensual",
    nombre: "Plan Mensual",
    precio: 19.9,
    dias: 30,
    descripcion: "Destaca tus ofertas en el catálogo, obtén insignia verificada y estadísticas de ventas durante 30 días.",
  },
  trimestral: {
    id: "trimestral",
    nombre: "Plan Trimestral",
    precio: 49.9,
    dias: 90,
    descripcion: "Tres meses de visibilidad prioritaria y reportes exportables con un 16% de ahorro.",
  },
  anual: {
    id: "anual",
    nombre: "Plan Anual Circular",
    precio: 159.9,
    dias: 365,
    descripcion: "Un año completo liderando el rescate de alimentos en Tacna con un 33% de ahorro.",
  },
});

const METODOS_PAGO_PREMIUM = new Set(["yape", "plin", "transferencia", "efectivo"]);

function exigirTitular(actor) {
  if (!actor?.id || !["comprador", "vendedor"].includes(actor.rol)) {
    throw new AppError(403, "FORBIDDEN", "Se requiere una cuenta de vendedor o comprador para gestionar el Plan Premium.");
  }
}

export async function obtenerMiSuscripcion(actor, db = supabaseAdmin) {
  exigirTitular(actor);
  const { data, error } = await db.from("suscripciones_premium")
    .select("id, usuario_id, plan, precio, metodo_pago, estado, fecha_inicio, fecha_fin, fecha_cancelacion, creado_en")
    .eq("usuario_id", actor.id)
    .order("creado_en", { ascending: false })
    .limit(10);

  if (error) {
    console.error("[suscripciones:listar]", { code: error.code });
    throw new AppError(502, "SUBSCRIPTION_QUERY_FAILED", "No se pudo consultar el estado de tu suscripción.");
  }

  const historial = data || [];
  const suscripcionActiva = historial.find((s) => s.estado === "activa") || null;

  return {
    plan_premium: Boolean(actor.plan_premium),
    suscripcion_activa: suscripcionActiva,
    historial,
    planes: Object.values(PLANES_PREMIUM),
  };
}

export async function suscribirPlanPremium(actor, input, db = supabaseAdmin) {
  exigirTitular(actor);
  if (actor.activo === false) {
    throw new AppError(403, "FORBIDDEN", "La cuenta no está habilitada para suscribirse.");
  }
  if (!input || Array.isArray(input) || typeof input !== "object") {
    throw new AppError(400, "VALIDATION_ERROR", "Selecciona el plan y el método de pago.");
  }
  if (!Object.hasOwn(PLANES_PREMIUM, input.plan)) {
    throw new AppError(400, "VALIDATION_ERROR", "Selecciona un plan válido (mensual, trimestral o anual).");
  }
  const metodoPago = input.metodoPago || "yape";
  if (!METODOS_PAGO_PREMIUM.has(metodoPago)) {
    throw new AppError(400, "VALIDATION_ERROR", "Selecciona un método de pago válido.");
  }

  const { data, error } = await db.rpc("suscribir_plan_premium", {
    p_usuario_id: actor.id,
    p_plan: input.plan,
    p_metodo_pago: metodoPago,
  });

  if (error) {
    if (error.code === "P0001") {
      throw new AppError(409, "SUBSCRIPTION_REJECTED", error.message || "No se pudo activar la suscripción.");
    }
    console.error("[suscripciones:activar]", { code: error.code });
    throw new AppError(502, "SUBSCRIPTION_SAVE_FAILED", "No se pudo procesar la suscripción. Reintenta.");
  }

  return data;
}

export async function cancelarSuscripcionPremium(actor, db = supabaseAdmin) {
  exigirTitular(actor);
  const { data, error } = await db.rpc("cancelar_suscripcion_premium", {
    p_usuario_id: actor.id,
  });
  if (error) {
    if (error.code === "P0001") {
      throw new AppError(409, "SUBSCRIPTION_CANCEL_REJECTED", error.message || "No se pudo cancelar la suscripción.");
    }
    console.error("[suscripciones:cancelar]", { code: error.code });
    throw new AppError(502, "SUBSCRIPTION_CANCEL_FAILED", "No se pudo cancelar la suscripción. Reintenta.");
  }
  return data;
}
