import { supabaseAdmin } from "../config/supabaseClient.js";
import { AppError } from "../errors/AppError.js";
import { texto } from "../validation/common.validation.js";

function exigirAdmin(actor) {
  if (!actor?.id || actor.rol !== "administrador" || actor.activo === false) {
    throw new AppError(403, "FORBIDDEN", "Esta acción requiere una cuenta de administrador habilitada.");
  }
}

function idCuenta(value) {
  if (typeof value !== "string"
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new AppError(400, "VALIDATION_ERROR", "El identificador de cuenta no es válido.");
  }
  return value;
}

function idReporte(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new AppError(400, "VALIDATION_ERROR", "El identificador del reporte no es válido.");
  }
  return id;
}

function errorBase(error, fallback, status = 502) {
  if (error?.code === "P0001") return new AppError(409, "ADMIN_ACTION_REJECTED", error.message || fallback);
  console.error("[admin]", { code: error?.code });
  return new AppError(status, "ADMIN_DATA_UNAVAILABLE", fallback);
}

export async function listarCuentas(actor, { pagina = 1, limite = 100 } = {}, db = supabaseAdmin) {
  exigirAdmin(actor);
  const page = Number(pagina);
  const size = Number(limite);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(size) || size < 1 || size > 200) {
    throw new AppError(400, "VALIDATION_ERROR", "La página o el límite no son válidos.");
  }
  const desde = (page - 1) * size;
  const { data, error } = await db.from("perfiles")
    .select("id, nombre, correo, rol, activo, creado_en")
    .in("rol", ["comprador", "vendedor"])
    .order("creado_en", { ascending: false })
    .range(desde, desde + size - 1);
  if (error) throw errorBase(error, "No se pudieron cargar las cuentas.");
  return data || [];
}

export async function cambiarEstadoCuenta(actor, cuentaId, activo, db = supabaseAdmin) {
  exigirAdmin(actor);
  const id = idCuenta(cuentaId);
  if (typeof activo !== "boolean") {
    throw new AppError(400, "VALIDATION_ERROR", "El estado de la cuenta debe ser activo o suspendido.");
  }
  const { data, error } = await db.rpc("admin_cambiar_estado_cuenta", {
    p_admin_id: actor.id,
    p_cuenta_id: id,
    p_activo: activo,
  });
  if (error) throw errorBase(error, "No se pudo cambiar el estado de la cuenta.");
  return data;
}

export async function listarReportesPendientes(actor, db = supabaseAdmin) {
  exigirAdmin(actor);
  const { data, error } = await db.from("reportes_productos")
    .select("id, producto_id, reportante_id, motivo, descripcion, estado, creado_en")
    .eq("estado", "pendiente")
    .order("creado_en", { ascending: true })
    .limit(200);
  if (error) throw errorBase(error, "No se pudieron cargar los reportes.");
  const reportes = data || [];
  if (!reportes.length) return [];

  const productoIds = [...new Set(reportes.map((r) => r.producto_id))];
  const reportanteIds = [...new Set(reportes.map((r) => r.reportante_id).filter(Boolean))];
  const [productosResult, perfilesResult] = await Promise.all([
    db.from("productos").select("id, nombre, estado_publicacion, foto_url, precio_actual")
      .in("id", productoIds),
    reportanteIds.length
      ? db.from("perfiles").select("id, nombre, rol").in("id", reportanteIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (productosResult.error || perfilesResult.error) {
    throw errorBase(productosResult.error || perfilesResult.error, "No se pudieron cargar los reportes.");
  }
  const productos = new Map((productosResult.data || []).map((item) => [item.id, item]));
  const perfiles = new Map((perfilesResult.data || []).map((item) => [item.id, item]));
  return reportes.map((reporte) => ({
    ...reporte,
    producto: productos.get(reporte.producto_id) || null,
    reportante: perfiles.get(reporte.reportante_id) || null,
  }));
}

export async function moderarReporte(actor, reporteId, input, db = supabaseAdmin) {
  exigirAdmin(actor);
  const id = idReporte(reporteId);
  if (!input || !["retirar", "descartar"].includes(input.accion)) {
    throw new AppError(400, "VALIDATION_ERROR", "Selecciona una acción de moderación válida.");
  }
  if (input.resolucion != null && typeof input.resolucion !== "string") {
    throw new AppError(400, "VALIDATION_ERROR", "La resolución debe ser texto.");
  }
  const resolucion = texto(input.resolucion, "resolución", { requerido: false, max: 500 });
  const { data, error } = await db.rpc("admin_moderar_reporte", {
    p_admin_id: actor.id,
    p_reporte_id: id,
    p_accion: input.accion,
    p_resolucion: resolucion,
  });
  if (error) throw errorBase(error, "No se pudo resolver el reporte.");
  return data;
}

export async function listarAuditoria(actor, limite = 100, db = supabaseAdmin) {
  exigirAdmin(actor);
  const size = Number(limite);
  if (!Number.isInteger(size) || size < 1 || size > 200) {
    throw new AppError(400, "VALIDATION_ERROR", "El límite de auditoría no es válido.");
  }
  const { data, error } = await db.from("auditoria_administrativa")
    .select("id, actor_id, accion, objeto_tipo, objeto_id, resultado, detalle, creado_en")
    .order("creado_en", { ascending: false }).limit(size);
  if (error) throw errorBase(error, "No se pudo cargar el registro de auditoría.");
  return data || [];
}

function idCategoria(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new AppError(400, "VALIDATION_ERROR", "El identificador de la categoría no es válido.");
  }
  return id;
}

export async function listarCategoriasAdmin(actor, db = supabaseAdmin) {
  exigirAdmin(actor);
  const { data, error } = await db.from("categorias")
    .select("id, nombre, descripcion, activa, creado_en")
    .order("id", { ascending: true });
  if (error) throw errorBase(error, "No se pudieron cargar las categorías.");
  return data || [];
}

export async function crearCategoriaAdmin(actor, input, db = supabaseAdmin) {
  exigirAdmin(actor);
  if (!input || Array.isArray(input) || typeof input !== "object") {
    throw new AppError(400, "VALIDATION_ERROR", "Indica el nombre de la categoría.");
  }
  if (typeof input.nombre !== "string") {
    throw new AppError(400, "VALIDATION_ERROR", "El nombre de la categoría debe ser texto.");
  }
  if (input.descripcion != null && typeof input.descripcion !== "string") {
    throw new AppError(400, "VALIDATION_ERROR", "La descripción de la categoría debe ser texto.");
  }
  const nombre = texto(input.nombre, "nombre", { requerido: true, max: 80 });
  const descripcion = texto(input.descripcion, "descripción", { requerido: false, max: 300 });

  const { data, error } = await db.rpc("admin_crear_categoria", {
    p_admin_id: actor.id,
    p_nombre: nombre,
    p_descripcion: descripcion,
  });
  if (error) throw errorBase(error, "No se pudo crear la categoría.");
  return data;
}

export async function actualizarCategoriaAdmin(actor, categoriaId, input, db = supabaseAdmin) {
  exigirAdmin(actor);
  const id = idCategoria(categoriaId);
  if (!input || Array.isArray(input) || typeof input !== "object" || !Object.keys(input).length) {
    throw new AppError(400, "VALIDATION_ERROR", "Indica los cambios para la categoría.");
  }
  const camposPermitidos = new Set(["nombre", "descripcion", "activa"]);
  const campoInvalido = Object.keys(input).find((k) => !camposPermitidos.has(k));
  if (campoInvalido) {
    throw new AppError(400, "VALIDATION_ERROR", `No se permite modificar el campo ${campoInvalido}.`);
  }
  if (input.nombre != null && typeof input.nombre !== "string") {
    throw new AppError(400, "VALIDATION_ERROR", "El nombre de la categoría debe ser texto.");
  }
  if (input.descripcion != null && typeof input.descripcion !== "string") {
    throw new AppError(400, "VALIDATION_ERROR", "La descripción de la categoría debe ser texto.");
  }
  if (input.activa != null && typeof input.activa !== "boolean") {
    throw new AppError(400, "VALIDATION_ERROR", "El estado de la categoría debe ser booleano.");
  }
  const nombre = input.nombre != null ? texto(input.nombre, "nombre", { requerido: true, max: 80 }) : null;
  const descripcion = Object.hasOwn(input, "descripcion")
    ? (input.descripcion === null ? "" : (texto(input.descripcion, "descripción", { requerido: false, max: 300 }) ?? ""))
    : null;
  const activa = typeof input.activa === "boolean" ? input.activa : null;

  const { data, error } = await db.rpc("admin_actualizar_categoria", {
    p_admin_id: actor.id,
    p_categoria_id: id,
    p_nombre: nombre,
    p_descripcion: descripcion,
    p_activa: activa,
  });
  if (error) throw errorBase(error, "No se pudo actualizar la categoría.");
  return data;
}
