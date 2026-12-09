import { supabaseAdmin } from "../config/supabaseClient.js";
import { AppError } from "../errors/AppError.js";
import { texto } from "../validation/common.validation.js";

function exigirParticipante(actor) {
  if (!actor?.id || !["comprador", "vendedor"].includes(actor.rol)) {
    throw new AppError(403, "FORBIDDEN", "Inicia sesión como comprador o vendedor para acceder a los mensajes.");
  }
}

function exigirCuentaActiva(actor) {
  exigirParticipante(actor);
  if (actor.activo === false) {
    throw new AppError(403, "FORBIDDEN", "Tu cuenta está suspendida y no puede enviar nuevos mensajes.");
  }
}

function validarProductoId(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new AppError(400, "VALIDATION_ERROR", "El identificador del producto no es válido.");
  }
  return id;
}

function validarUuidOpcional(value) {
  if (value == null || value === "") return null;
  if (typeof value !== "string"
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new AppError(400, "VALIDATION_ERROR", "El identificador del destinatario no es válido.");
  }
  return value;
}

export async function listarMensajes(actor, filtros = {}, db = supabaseAdmin) {
  exigirParticipante(actor);
  let query = db.from("mensajes_contacto")
    .select("id, producto_id, comprador_id, vendedor_id, remitente_id, mensaje, leido, creado_en");

  if (typeof query.or === "function") {
    query = query.or(`comprador_id.eq.${actor.id},vendedor_id.eq.${actor.id}`);
  } else if (actor.rol === "vendedor") {
    query = query.eq("vendedor_id", actor.id);
  } else {
    query = query.eq("comprador_id", actor.id);
  }

  if (filtros.productoId != null && filtros.productoId !== "") {
    query = query.eq("producto_id", validarProductoId(filtros.productoId));
  }

  const { data: mensajes, error } = await query.order("creado_en", { ascending: true });
  if (error) {
    console.error("[mensajes:listar]", { code: error.code });
    throw new AppError(502, "MESSAGES_QUERY_FAILED", "No se pudieron cargar los mensajes.");
  }
  const lista = mensajes || [];
  if (!lista.length) return [];

  const productoIds = [...new Set(lista.map((m) => m.producto_id))];
  const usuarioIds = [...new Set(lista.flatMap((m) => [m.comprador_id, m.vendedor_id, m.remitente_id]).filter(Boolean))];

  const [productosRes, perfilesRes] = await Promise.all([
    db.from("productos").select("id, nombre, foto_url, precio_actual, zona, vendedor_id").in("id", productoIds),
    db.from("perfiles").select("id, nombre, nombre_negocio, rol, telefono, ubicacion").in("id", usuarioIds),
  ]);

  if (productosRes.error || perfilesRes.error) {
    console.error("[mensajes:relaciones]", { code: (productosRes.error || perfilesRes.error)?.code });
    throw new AppError(502, "MESSAGES_QUERY_FAILED", "No se pudieron cargar los detalles de las conversaciones.");
  }

  const productosMap = new Map((productosRes.data || []).map((p) => [p.id, p]));
  const perfilesMap = new Map((perfilesRes.data || []).map((u) => [u.id, u]));

  return lista.map((m) => ({
    ...m,
    producto: productosMap.get(m.producto_id) || null,
    comprador: perfilesMap.get(m.comprador_id) || null,
    vendedor: perfilesMap.get(m.vendedor_id) || null,
    remitente: perfilesMap.get(m.remitente_id) || null,
  }));
}

export async function enviarMensaje(actor, input, db = supabaseAdmin) {
  exigirCuentaActiva(actor);
  if (!input || Array.isArray(input) || typeof input !== "object") {
    throw new AppError(400, "VALIDATION_ERROR", "Indica el producto y el mensaje a enviar.");
  }
  const productoId = validarProductoId(input.productoId);
  if (typeof input.mensaje !== "string") {
    throw new AppError(400, "VALIDATION_ERROR", "El mensaje debe ser texto.");
  }
  const mensaje = texto(input.mensaje, "mensaje", { requerido: true, max: 1000 });
  const compradorId = validarUuidOpcional(input.compradorId);

  const { data, error } = await db.rpc("enviar_mensaje_contacto", {
    p_remitente_id: actor.id,
    p_producto_id: productoId,
    p_mensaje: mensaje,
    p_comprador_id: compradorId,
  });

  if (error) {
    if (error.code === "P0001") {
      throw new AppError(409, "MESSAGE_REJECTED", error.message || "No se pudo enviar el mensaje.");
    }
    console.error("[mensajes:enviar]", { code: error.code });
    throw new AppError(502, "MESSAGE_SEND_FAILED", "No se pudo enviar el mensaje. Reintenta.");
  }

  return Array.isArray(data) ? data[0] : data;
}
