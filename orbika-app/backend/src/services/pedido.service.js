import { supabaseAdmin } from "../config/supabaseClient.js";
import { AppError } from "../errors/AppError.js";
import { TRANSICIONES_PEDIDO, validarCalificacion, validarCambioEstado, validarCancelacion, validarCompra } from "../validation/pedido.validation.js";

function detalleDe(pedido) {
  return Array.isArray(pedido.detalle_pedidos) ? pedido.detalle_pedidos[0] : pedido.detalle_pedidos;
}

function exigirRol(actor, rol) {
  if (!actor || actor.rol !== rol) throw new AppError(403, "FORBIDDEN", `Esta acción requiere el rol ${rol}.`);
}

function conflicto(error, mensaje = "No se pudo completar la operación.") {
  if (error) console.error("[supabase]", error);
  return new AppError(409, "DATA_CONFLICT", mensaje);
}

function pedidoConfirmado(data) {
  const pedido = Array.isArray(data) ? data[0] : data;
  if (!pedido?.id) throw new AppError(502, "INVALID_ORDER_RESPONSE", "No se recibió la confirmación del pedido. Reintenta sin cambiar los datos.");
  return pedido;
}

async function procesarVencimientos(db) {
  if (typeof db?.rpc !== "function") return;
  const resultado = await db.rpc("expirar_pedidos_vencidos");
  if (resultado?.error) {
    console.error("[pedidos:vencimiento]", { code: resultado.error.code });
    throw new AppError(503, "ORDER_EXPIRY_NOT_READY", "No se pudo actualizar el plazo de recojo. Revisa que la migración 007 esté aplicada.");
  }
}

export async function crearPedido(actor, input, db = supabaseAdmin) {
  exigirRol(actor, "comprador");
  const datos = validarCompra(input);
  if (actor.activo === false) throw new AppError(403, "FORBIDDEN", "La cuenta no está habilitada para nuevas compras.");
  const funcion = datos.modalidadEntrega === "coordinada"
    ? "crear_pedido_transaccion_con_ruta"
    : "crear_pedido_transaccion";
  const { data, error } = await db.rpc(funcion, {
    p_producto_id: datos.productoId, p_comprador_id: actor.id, p_cantidad: datos.cantidad,
    p_modalidad_entrega: datos.modalidadEntrega, p_referencia_entrega: datos.referenciaEntrega,
    p_clave_idempotencia: datos.claveIdempotencia,
    ...(datos.metodoPago || datos.modalidadEntrega === "coordinada" ? {
      p_metodo_pago: datos.metodoPago || "efectivo",
      p_fecha_recojo: datos.fechaRecojo || new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    } : {}),
    ...(datos.modalidadEntrega === "coordinada" ? {
      p_destino_latitud: datos.destinoLatitud,
      p_destino_longitud: datos.destinoLongitud,
      p_acepta_servicio_mapa: datos.aceptaServiciosMapa,
    } : {}),
  });
  if (error) {
    if (error.code === "P0001") throw conflicto(error, error.message);
    throw new AppError(502, "ORDER_CREATE_FAILED", "No se pudo confirmar la compra. Reintenta sin cambiar los datos.");
  }
  return pedidoConfirmado(data);
}

export async function listarPedidosDeUsuario(usuarioId, rol, db = supabaseAdmin) {
  if (!["comprador", "vendedor"].includes(rol)) throw new AppError(403, "FORBIDDEN", "No tienes acceso a pedidos.");
  await procesarVencimientos(db);
  let query = db.from("pedidos");
  const relacion = rol === "vendedor"
    ? "*, calificaciones(*), detalle_pedidos!inner(*, productos!inner(nombre, foto_url, vendedor_id))"
    : "*, calificaciones(*), detalle_pedidos!inner(*, productos(nombre, foto_url, vendedor_id))";
  query = query.select(relacion);
  if (rol === "vendedor") query = query.eq("detalle_pedidos.productos.vendedor_id", usuarioId);
  else if (rol === "comprador") query = query.eq("comprador_id", usuarioId);
  else throw new AppError(403, "FORBIDDEN", "No tienes acceso a pedidos.");
  const { data, error } = await query.order("fecha_creacion", { ascending: false });
  if (error) {
    console.error("[pedidos:lectura]", { code: error.code });
    if (["PGRST200", "PGRST201", "42703", "42P01"].includes(error.code)) {
      throw new AppError(503, "ORDER_SCHEMA_NOT_READY", "El historial de pedidos no está disponible temporalmente. Contacta al administrador para revisar la configuración del servicio.");
    }
    throw new AppError(502, "ORDER_QUERY_FAILED", "No se pudieron cargar los pedidos. Reintenta en unos momentos.");
  }
  return (data || []).map((pedido) => ({
    ...pedido,
    productos: { ...detalleDe(pedido)?.productos,
      nombre: detalleDe(pedido)?.nombre_producto_compra || detalleDe(pedido)?.productos?.nombre },
  }));
}

export async function cancelarPedido(pedidoId, actor, motivo, db = supabaseAdmin) {
  exigirRol(actor, "comprador");
  const id = Number(pedidoId);
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, "VALIDATION_ERROR", "Pedido inválido.");
  const datos = validarCancelacion({ motivo });
  const { data, error } = await db.rpc("cancelar_pedido_transaccion", {
    p_pedido_id: id, p_comprador_id: actor.id, p_motivo: datos.motivo,
  });
  if (error) throw conflicto(error, "Este pedido no puede cancelarse.");
  return pedidoConfirmado(data);
}

function errorCambioEstadoRpc(error) {
  if (error.code !== "P0001") {
    return new AppError(502, "ORDER_UPDATE_FAILED", "No se pudo actualizar el pedido. Reintenta.");
  }
  const mensaje = String(error.message || "");
  if (mensaje.includes("Pedido no encontrado")) {
    return new AppError(404, "ORDER_NOT_FOUND", "Pedido no encontrado.");
  }
  if (mensaje.includes("no pertenece") || mensaje.includes("Solo el comprador") || mensaje.includes("Solo el vendedor")) {
    return new AppError(403, "FORBIDDEN", mensaje);
  }
  if (mensaje.includes("No se puede pasar")) {
    return new AppError(409, "INVALID_TRANSITION", mensaje);
  }
  return conflicto(error, mensaje || "No se pudo actualizar el pedido.");
}

export async function actualizarEstadoPedido(pedidoId, actor, nuevoEstado, db = supabaseAdmin) {
  if (!["comprador", "vendedor"].includes(actor?.rol)) throw new AppError(403, "FORBIDDEN", "No tienes acceso a pedidos.");
  const id = Number(pedidoId);
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, "VALIDATION_ERROR", "Pedido inválido.");
  const { estado } = validarCambioEstado({ estado: nuevoEstado });
  if (estado === "completado" && actor.rol !== "comprador") {
    throw new AppError(403, "FORBIDDEN", "Solo el comprador puede confirmar la recepción.");
  }
  if (estado !== "completado" && actor.rol !== "vendedor") {
    throw new AppError(403, "FORBIDDEN", "Solo el vendedor del pedido puede preparar o marcar la entrega.");
  }
  await procesarVencimientos(db);
  if (typeof db.rpc === "function") {
    const resultado = await db.rpc("cambiar_estado_pedido_transaccion", {
      p_pedido_id: id,
      p_actor_id: actor.id,
      p_rol: actor.rol,
      p_estado: estado,
    });
    if (resultado != null) {
      const { data, error } = resultado;
      if (error) throw errorCambioEstadoRpc(error);
      const pedidoActualizado = pedidoConfirmado(data);
      if (pedidoActualizado.estado !== estado) {
        throw new AppError(409, "ORDER_EXPIRED", "Venció el plazo de 6 horas para el recojo. El pedido se canceló y el stock volvió a estar disponible.");
      }
      return pedidoActualizado;
    }
  }
  const { data: pedido, error: busquedaError } = await db.from("pedidos")
    .select("id, estado, comprador_id, fecha_expiracion, motivo_cancelacion, detalle_pedidos!inner(productos!inner(vendedor_id))")
    .eq("id", id).single();
  if (busquedaError || !pedido) throw new AppError(404, "ORDER_NOT_FOUND", "Pedido no encontrado.");
  if (pedido.estado === "cancelado" && pedido.motivo_cancelacion?.startsWith("Cancelado automáticamente:")) {
    throw new AppError(409, "ORDER_EXPIRED", "Venció el plazo de 6 horas para el recojo. El pedido se canceló y el stock volvió a estar disponible.");
  }
  if (estado === "completado") {
    if (actor.rol !== "comprador" || pedido.comprador_id !== actor.id) {
      throw new AppError(403, "FORBIDDEN", "Solo el comprador puede confirmar la recepción.");
    }
  } else if (actor.rol !== "vendedor" || detalleDe(pedido)?.productos?.vendedor_id !== actor.id) {
    throw new AppError(403, "FORBIDDEN", "Solo el vendedor del pedido puede preparar o marcar la entrega.");
  }
  if (!TRANSICIONES_PEDIDO[pedido.estado]?.includes(estado)) {
    throw new AppError(409, "INVALID_TRANSITION", `No se puede pasar de ${pedido.estado} a ${estado}.`);
  }
  const cambios = { estado };
  if (estado === "completado") cambios.fecha_finalizacion = new Date().toISOString();
  let actualizacion = db.from("pedidos").update(cambios)
    .eq("id", id).eq("estado", pedido.estado);
  const estaPendienteDeRecojo = ["creado", "preparando", "listo_para_entrega"].includes(pedido.estado);
  if (estaPendienteDeRecojo && pedido.fecha_expiracion && typeof actualizacion.gt === "function") {
    actualizacion = actualizacion.gt("fecha_expiracion", new Date().toISOString());
  }
  const { data, error } = await actualizacion.select().single();
  if (error || !data) {
    if (estaPendienteDeRecojo && pedido.fecha_expiracion
        && Date.parse(pedido.fecha_expiracion) <= Date.now()) {
      await procesarVencimientos(db);
      throw new AppError(409, "ORDER_EXPIRED", "Venció el plazo de 6 horas para el recojo. El pedido se canceló y el stock volvió a estar disponible.");
    }
    throw conflicto(error, "El pedido cambió de estado. Recarga e intenta nuevamente.");
  }
  return data;
}

export async function calificarPedido(pedidoId, actor, puntaje, comentario, db = supabaseAdmin) {
  exigirRol(actor, "comprador");
  const id = Number(pedidoId);
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, "VALIDATION_ERROR", "Pedido inválido.");
  const datos = validarCalificacion({ puntaje, comentario });
  const { data: pedido, error: busquedaError } = await db.from("pedidos")
    .select("estado, comprador_id").eq("id", id).single();
  if (busquedaError || !pedido) throw new AppError(404, "ORDER_NOT_FOUND", "Pedido no encontrado.");
  if (pedido.comprador_id !== actor.id) throw new AppError(403, "FORBIDDEN", "Este pedido no te pertenece.");
  if (pedido.estado !== "completado") throw conflicto(null, "Solo se puede calificar un pedido completado.");
  const { data, error } = await db.from("calificaciones").insert({ pedido_id: id, ...datos }).select().single();
  if (error?.code === "23505") throw conflicto(error, "Este pedido ya fue calificado.");
  if (error || !data) throw new AppError(502, "RATING_SAVE_FAILED", "No se pudo guardar la calificación. Reintenta.");
  return data;
}

function parsearFechaEstadistica(valor, finDeDia = false) {
  if (valor == null || valor === "") return null;
  if (typeof valor !== "string") {
    throw new AppError(400, "VALIDATION_ERROR", "El filtro de fecha no es válido.");
  }
  const limpio = valor.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(limpio)) {
    const check = new Date(`${limpio}T00:00:00Z`);
    if (Number.isNaN(check.getTime()) || check.toISOString().slice(0, 10) !== limpio) {
      throw new AppError(400, "VALIDATION_ERROR", "El filtro de fecha no es válido.");
    }
  }
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(limpio)
    ? `${limpio}T${finDeDia ? "23:59:59.999" : "00:00:00.000"}-05:00`
    : limpio;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) {
    throw new AppError(400, "VALIDATION_ERROR", "El filtro de fecha no es válido.");
  }
  return new Date(ms).toISOString();
}

export async function obtenerEstadisticasVentas(actor, filtros = {}, db = supabaseAdmin) {
  exigirRol(actor, "vendedor");
  const desde = parsearFechaEstadistica(filtros.desde, false);
  const hasta = parsearFechaEstadistica(filtros.hasta, true);
  if (desde && hasta && Date.parse(desde) > Date.parse(hasta)) {
    throw new AppError(400, "VALIDATION_ERROR", "La fecha inicial no puede ser mayor que la fecha final.");
  }

  await procesarVencimientos(db);
  const { data, error } = await db.rpc("estadisticas_ventas_vendedor", {
    p_vendedor_id: actor.id,
    p_desde: desde,
    p_hasta: hasta,
  });
  if (error || !data || typeof data !== "object") {
    console.error("[pedidos:estadisticas]", { code: error?.code });
    throw new AppError(502, "SALES_STATS_FAILED", "No se pudieron cargar las estadísticas de ventas.");
  }
  const totales = Number(data.pedidos_totales || 0);
  const completados = Number(data.pedidos_completados || 0);
  const tasaConversion = totales > 0 ? Math.round((completados / totales) * 1000) / 10 : 0;

  return {
    ...data,
    tasa_conversion_pct: tasaConversion,
    rango: { desde, hasta },
  };
}

