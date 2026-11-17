import { supabaseAdmin } from "../config/supabaseClient.js";
import { AppError } from "../errors/AppError.js";

function exigirCuentaActiva(actor) {
  if (!actor?.id || actor.activo === false || !["comprador", "vendedor"].includes(actor.rol)) {
    throw new AppError(403, "FORBIDDEN", "Se requiere una cuenta habilitada para gestionar favoritos.");
  }
}

function validarProductoId(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new AppError(400, "VALIDATION_ERROR", "El identificador del producto no es válido.");
  }
  return id;
}

export async function listarFavoritos(actor, db = supabaseAdmin) {
  if (!actor?.id || !["comprador", "vendedor"].includes(actor.rol)) {
    throw new AppError(403, "FORBIDDEN", "Inicia sesión para consultar tus favoritos.");
  }
  const { data: filas, error } = await db.from("favoritos")
    .select("id, producto_id, creado_en")
    .eq("usuario_id", actor.id)
    .order("creado_en", { ascending: false });
  if (error) {
    console.error("[favoritos:listar]", { code: error.code });
    throw new AppError(502, "FAVORITES_QUERY_FAILED", "No se pudieron cargar tus favoritos.");
  }
  const lista = filas || [];
  if (!lista.length) return [];

  const productoIds = [...new Set(lista.map((f) => f.producto_id))];
  const { data: productos, error: prodError } = await db.from("productos_con_descuento")
    .select("*, categorias(nombre), perfiles!productos_vendedor_id_fkey(nombre, nombre_negocio, ubicacion)")
    .in("id", productoIds);
  if (prodError) {
    console.error("[favoritos:productos]", { code: prodError.code });
    throw new AppError(502, "FAVORITES_QUERY_FAILED", "No se pudieron cargar los productos favoritos.");
  }

  const mapaProductos = new Map((productos || []).map((p) => [p.id, p]));
  return lista
    .map((fav) => {
      const producto = mapaProductos.get(fav.producto_id);
      if (!producto || producto.estado_publicacion === "retirado") return null;
      return {
        id: fav.id,
        producto_id: fav.producto_id,
        creado_en: fav.creado_en,
        producto,
      };
    })
    .filter(Boolean);
}

export async function agregarFavorito(actor, productoId, db = supabaseAdmin) {
  exigirCuentaActiva(actor);
  const id = validarProductoId(productoId);
  const { data, error } = await db.rpc("agregar_favorito", {
    p_usuario_id: actor.id,
    p_producto_id: id,
  });
  if (error) {
    if (error.code === "P0001") {
      throw new AppError(409, "FAVORITE_REJECTED", error.message || "No se pudo guardar en favoritos.");
    }
    console.error("[favoritos:agregar]", { code: error.code });
    throw new AppError(502, "FAVORITE_SAVE_FAILED", "No se pudo guardar el producto en favoritos.");
  }
  return Array.isArray(data) ? data[0] : data;
}

export async function eliminarFavorito(actor, productoId, db = supabaseAdmin) {
  if (!actor?.id || !["comprador", "vendedor"].includes(actor.rol)) {
    throw new AppError(403, "FORBIDDEN", "Se requiere iniciar sesión para gestionar favoritos.");
  }
  const id = validarProductoId(productoId);
  const { data, error } = await db.rpc("eliminar_favorito", {
    p_usuario_id: actor.id,
    p_producto_id: id,
  });
  if (error) {
    console.error("[favoritos:eliminar]", { code: error.code });
    throw new AppError(502, "FAVORITE_DELETE_FAILED", "No se pudo quitar el producto de favoritos.");
  }
  return { ok: true, eliminado: Boolean(data), producto_id: id };
}
