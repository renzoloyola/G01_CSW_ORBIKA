import { supabaseAdmin } from "../config/supabaseClient.js";
import { AppError } from "../errors/AppError.js";
import { texto, datoInvalido } from "../validation/common.validation.js";

export async function actualizarPerfil(actor, input, db = supabaseAdmin) {
  if (!actor?.id) throw new AppError(401, "UNAUTHORIZED", "Inicia sesión para editar tu perfil.");
  if (actor.activo === false) throw new AppError(403, "FORBIDDEN", "La cuenta no está habilitada para editar el perfil.");
  const campos = { nombre: 100, telefono: 30, direccion: 300, foto_url: 2000 };
  if (actor.rol === "vendedor") Object.assign(campos, {
    nombre_negocio: 150, ubicacion: 200,
    ubicacion_latitud: null, ubicacion_longitud: null,
  });
  if (!input || Array.isArray(input) || typeof input !== "object" || !Object.keys(input).length) {
    throw datoInvalido("Indica los datos que deseas actualizar.");
  }
  const incluyeLatitud = Object.hasOwn(input, "ubicacion_latitud");
  const incluyeLongitud = Object.hasOwn(input, "ubicacion_longitud");
  if (incluyeLatitud !== incluyeLongitud) {
    throw datoInvalido("Debes indicar ambas coordenadas del negocio.");
  }
  const cambios = {};
  for (const [campo, valor] of Object.entries(input)) {
    if (!Object.hasOwn(campos, campo)) throw datoInvalido(`No se permite modificar el campo ${campo}.`);
    if (campo === "ubicacion_latitud" || campo === "ubicacion_longitud") {
      if (valor !== null && (typeof valor !== "number" || !Number.isFinite(valor))) {
        throw datoInvalido("Las coordenadas del negocio deben ser números válidos.");
      }
      const limite = campo === "ubicacion_latitud" ? 90 : 180;
      if (valor !== null && (valor < -limite || valor > limite)) {
        throw datoInvalido("Las coordenadas del negocio están fuera del rango permitido.");
      }
      cambios[campo] = valor;
      continue;
    }
    if (typeof valor !== "string" && valor !== null) throw datoInvalido(`El campo ${campo} debe ser texto.`);
    cambios[campo] = texto(valor, campo, { requerido: campo === "nombre" || campo === "nombre_negocio", max: campos[campo] });
    if (campo === "foto_url" && cambios[campo]) {
      const { data } = db.storage.from("orbika-perfiles").getPublicUrl(`${actor.id}/`);
      if (!cambios[campo].startsWith(data.publicUrl) || /\.\.|%2e|%2f/i.test(cambios[campo])) throw datoInvalido("La fotografía debe pertenecer a tu perfil.");
    }
    if (campo === "telefono" && cambios[campo] && !/^[+\d\s()-]{6,30}$/.test(cambios[campo])) throw datoInvalido("El teléfono no es válido.");
  }
  if (incluyeLatitud && ((cambios.ubicacion_latitud === null) !== (cambios.ubicacion_longitud === null))) {
    throw datoInvalido("Debes indicar ambas coordenadas del negocio o limpiar ambas.");
  }
  const { data, error } = await db.from("perfiles").update(cambios).eq("id", actor.id).eq("rol", actor.rol).select().single();
  if (error) {
    const detalleError = `${error.message || ""} ${error.details || ""}`;
    if (["PGRST204", "42703"].includes(error.code) && /ubicacion_(latitud|longitud)/i.test(detalleError)) {
      throw new AppError(
        503,
        "PROFILE_COORDINATES_MIGRATION_REQUIRED",
        "Supabase no reconoce las columnas de ubicación. Verifica que aplicaste la migración 009_delivery_coordinates.sql y vuelve a intentar."
      );
    }
    console.error("[perfil] Error al guardar cambios en Supabase:", error.code || "UNKNOWN");
    throw new AppError(502, "PROFILE_UPDATE_FAILED", "No se pudo guardar el perfil. Reintenta.");
  }
  if (!data) throw new AppError(502, "PROFILE_UPDATE_FAILED", "No se pudo guardar el perfil. Reintenta.");
  return data;
}
