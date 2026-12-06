import { supabaseAdmin } from "../config/supabaseClient.js";
import { AppError } from "../errors/AppError.js";
import { fechaHoyLima } from "../validation/common.validation.js";
import { validarEdicionProducto, validarProductoNuevo } from "../validation/producto.validation.js";

function exigirVendedor(actor) {
  if (!actor || actor.rol !== "vendedor" || actor.activo === false) throw new AppError(403, "FORBIDDEN", "Esta acción requiere el rol vendedor.");
}

function idValido(value, nombre = "identificador") {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, "VALIDATION_ERROR", `${nombre} inválido.`);
  return id;
}

function aColumnas(datos) {
  const mapa = {
    categoriaId: "categoria_id", precioOriginal: "precio_original", precioActual: "precio_actual",
    fechaVencimiento: "fecha_vencimiento", pesoUnidadKg: "peso_unidad_kg",
    modalidadEntrega: "modalidad_entrega", fotoUrl: "foto_url",
  };
  return Object.fromEntries(Object.entries(datos).map(([key, value]) => [mapa[key] || key, value]));
}

export async function buscarProductos(filtros = {}, db = supabaseAdmin, hoy = fechaHoyLima()) {
  for (const campo of ["busqueda", "zona", "orden"]) {
    if (filtros[campo] != null && typeof filtros[campo] !== "string") {
      throw new AppError(400, "VALIDATION_ERROR", "Los filtros de búsqueda no son válidos.");
    }
  }
  if (filtros.busqueda?.trim().length > 80 || filtros.zona?.trim().length > 100) {
    throw new AppError(400, "VALIDATION_ERROR", "La búsqueda admite hasta 80 caracteres y la zona hasta 100.");
  }
  if (filtros.categoriaId != null && typeof filtros.categoriaId === "object"
    || filtros.maxPrecio != null && typeof filtros.maxPrecio === "object") {
    throw new AppError(400, "VALIDATION_ERROR", "Categoría o precio máximo inválidos.");
  }
  let query = db.from("productos_con_descuento")
    .select("*, categorias(nombre), perfiles!productos_vendedor_id_fkey(nombre_negocio, plan_premium)")
    .in("estado", ["disponible", "proximo_a_vencer"])
    .gt("stock", 0)
    .gt("fecha_vencimiento", hoy);
  if (filtros.busqueda?.trim()) query = query.ilike("nombre", `%${filtros.busqueda.trim().slice(0, 80)}%`);
  if (filtros.categoriaId) query = query.eq("categoria_id", idValido(filtros.categoriaId, "Categoría"));
  if (filtros.zona?.trim()) query = query.ilike("zona", filtros.zona.trim().slice(0, 100));
  if (filtros.maxPrecio != null && filtros.maxPrecio !== "") {
    const max = Number(filtros.maxPrecio);
    if (!Number.isFinite(max) || max <= 0) throw new AppError(400, "VALIDATION_ERROR", "Precio máximo inválido.");
    query = query.lte("precio_actual", max);
  }
  const ordenamientos = {
    recientes: { column: "creado_en", ascending: false },
    precio_asc: { column: "precio_actual", ascending: true },
    mayor_descuento: { column: "descuento_pct", ascending: false },
  };
  const orden = ordenamientos[filtros.orden] || ordenamientos.recientes;
  const { data, error } = await query.order(orden.column, { ascending: orden.ascending });
  if (error) throw new AppError(500, "PRODUCT_QUERY_FAILED", "No se pudo cargar el catálogo.");
  const productos = data || [];
  if (!filtros.orden || filtros.orden === "recientes") {
    return [...productos].sort((a, b) => Number(Boolean(b.perfiles?.plan_premium)) - Number(Boolean(a.perfiles?.plan_premium)));
  }
  return productos;
}

export async function obtenerReputacionVendedor(vendedorId, db = supabaseAdmin) {
  if (!vendedorId || typeof db?.from !== "function") return null;
  try {
    const query = db.from("pedidos");
    if (typeof query?.select !== "function") return null;
    const seleccionado = query.select("id, calificaciones(puntaje), detalle_pedidos!inner(productos!inner(vendedor_id))");
    if (typeof seleccionado?.eq !== "function") return null;
    const porVendedor = seleccionado.eq("detalle_pedidos.productos.vendedor_id", vendedorId);
    if (typeof porVendedor?.eq !== "function") return null;
    const resultado = await porVendedor.eq("estado", "completado");
    if (resultado?.error || !Array.isArray(resultado?.data)) return null;
    const puntajes = resultado.data
      .flatMap((pedido) => {
        const califs = Array.isArray(pedido?.calificaciones)
          ? pedido.calificaciones
          : pedido?.calificaciones ? [pedido.calificaciones] : [];
        return califs.map((c) => Number(c?.puntaje));
      })
      .filter((p) => Number.isFinite(p) && p >= 1 && p <= 5);
    const total = puntajes.length;
    if (total === 0) return { promedio: null, total_calificaciones: 0 };
    const promedio = Math.round((puntajes.reduce((acc, p) => acc + p, 0) / total) * 10) / 10;
    return { promedio, total_calificaciones: total };
  } catch {
    return null;
  }
}

export async function obtenerProducto(id, db = supabaseAdmin) {
  const { data, error } = await db.from("productos_con_descuento")
    .select("*, categorias(nombre), perfiles!productos_vendedor_id_fkey(nombre, nombre_negocio, ubicacion, telefono, plan_premium, ubicacion_latitud, ubicacion_longitud)")
    .eq("id", idValido(id, "Producto")).single();
  if (error && error.code !== "PGRST116") throw new AppError(502, "PRODUCT_QUERY_FAILED", "No se pudo cargar el producto. Reintenta en unos momentos.");
  if (error || !data) throw new AppError(404, "PRODUCT_NOT_FOUND", "Producto no encontrado.");
  if (data.estado_publicacion !== "publicado") throw new AppError(404, "PRODUCT_NOT_FOUND", "Producto no encontrado.");
  const reputacion = await obtenerReputacionVendedor(data.vendedor_id, db);
  const perfilVendedor = data.perfiles || {};
  const ubicacionConfigurada = perfilVendedor.ubicacion_latitud != null
    && perfilVendedor.ubicacion_longitud != null
    && Number.isFinite(Number(perfilVendedor.ubicacion_latitud))
    && Number.isFinite(Number(perfilVendedor.ubicacion_longitud));
  const datosPublicosVendedor = { ...perfilVendedor };
  delete datosPublicosVendedor.ubicacion_latitud;
  delete datosPublicosVendedor.ubicacion_longitud;
  const producto = {
    ...data,
    perfiles: { ...datosPublicosVendedor, ubicacion_coordenadas_configuradas: ubicacionConfigurada },
  };
  return reputacion ? { ...producto, reputacion_vendedor: reputacion } : producto;
}

export async function publicarProducto(actor, input, db = supabaseAdmin) {
  exigirVendedor(actor);
  const datos = validarProductoNuevo(input);
  const { data, error } = await db.from("productos")
    .insert({ vendedor_id: actor.id, ...aColumnas(datos) }).select().single();
  if (error) throw new AppError(409, "PRODUCT_CREATE_FAILED", "No se pudo publicar el producto.");
  return data;
}

export async function editarProducto(id, actor, input, db = supabaseAdmin) {
  exigirVendedor(actor);
  const productoId = idValido(id, "Producto");
  const cambios = validarEdicionProducto(input);
  const { data: actual, error: busquedaError } = await db.from("productos")
    .select("id, vendedor_id, precio_original, precio_actual, stock, estado, estado_publicacion").eq("id", productoId).single();
  if (busquedaError || !actual) throw new AppError(404, "PRODUCT_NOT_FOUND", "Producto no encontrado.");
  if (actual.vendedor_id !== actor.id) throw new AppError(403, "FORBIDDEN", "Este producto no pertenece a tu negocio.");
  const precioOriginal = cambios.precioOriginal ?? Number(actual.precio_original);
  const precioActual = cambios.precioActual ?? Number(actual.precio_actual);
  if (precioActual > precioOriginal) throw new AppError(400, "VALIDATION_ERROR", "El precio actual no puede superar el precio original.");
  const columnas = aColumnas(cambios);
  if (cambios.stock != null && actual.estado_publicacion !== "retirado") {
    columnas.estado = cambios.stock === 0 ? "vendido" : "disponible";
  }
  const { data, error } = await db.from("productos").update(columnas)
    .eq("id", productoId).eq("vendedor_id", actor.id).eq("stock", actual.stock).select().single();
  if (error || !data) throw new AppError(409, "PRODUCT_UPDATE_FAILED", "El producto cambió o no se pudo actualizar. Recarga antes de guardar.");
  return data;
}

