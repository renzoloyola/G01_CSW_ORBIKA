import { datoInvalido, enteroPositivo, texto } from "./common.validation.js";

export const METODOS_PAGO = Object.freeze(["efectivo", "yape", "plin", "transferencia"]);
const MAX_TIEMPO_RECOJO_MS = 6 * 60 * 60 * 1000;

export const TRANSICIONES_PEDIDO = Object.freeze({
  creado: ["preparando"],
  preparando: ["listo_para_entrega"],
  listo_para_entrega: ["entregado"],
  entregado: ["completado"],
  completado: [],
  cancelado: [],
});

export function validarCompra(input) {
  for (const campo of ["productoId", "cantidad"]) {
    const valor = input?.[campo];
    if (!["number", "string"].includes(typeof valor) || !Number.isSafeInteger(Number(valor))
      || Number(valor) <= 0 || (campo === "cantidad" && Number(valor) > 2147483647)) {
      throw datoInvalido(`El campo ${campo === "productoId" ? "producto" : campo} debe ser un entero positivo válido.`);
    }
  }
  const modalidadEntrega = input?.modalidadEntrega;
  if (!["recojo", "coordinada"].includes(modalidadEntrega)) {
    throw datoInvalido("La modalidad de entrega no es válida.");
  }
  const referenciaEntrega = texto(input?.referenciaEntrega, "referencia de entrega", {
    requerido: modalidadEntrega === "coordinada",
    max: 300,
  });
  let aceptaServiciosMapa = false;
  let destinoLatitud = null;
  let destinoLongitud = null;
  if (modalidadEntrega === "coordinada") {
    if (input?.aceptaServiciosMapa !== true) {
      throw datoInvalido("Acepta el uso de servicios externos de mapas para calcular la ruta.");
    }
    destinoLatitud = input?.destinoLatitud;
    destinoLongitud = input?.destinoLongitud;
    if (typeof destinoLatitud !== "number" || !Number.isFinite(destinoLatitud)
        || destinoLatitud < -90 || destinoLatitud > 90
        || typeof destinoLongitud !== "number" || !Number.isFinite(destinoLongitud)
        || destinoLongitud < -180 || destinoLongitud > 180) {
      throw datoInvalido("Confirma un pin válido para la dirección de entrega.");
    }
    aceptaServiciosMapa = true;
  }
  const incluyeMetodoPago = input?.metodoPago != null;
  const incluyeFechaRecojo = input?.fechaRecojo != null;
  if (incluyeMetodoPago !== incluyeFechaRecojo) {
    throw datoInvalido("Debes indicar tanto el método de pago como la hora de recojo.");
  }
  const metodoPago = incluyeMetodoPago ? input.metodoPago : "efectivo";
  if (!METODOS_PAGO.includes(metodoPago)) {
    throw datoInvalido("Selecciona un método de pago válido.");
  }
  const fechaRecojoRecibida = incluyeFechaRecojo
    ? input.fechaRecojo
    : new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const fechaRecojoMs = typeof fechaRecojoRecibida === "string"
    && /(?:Z|[+-]\d{2}:\d{2})$/i.test(fechaRecojoRecibida)
    ? Date.parse(fechaRecojoRecibida)
    : Number.NaN;
  const ahora = Date.now();
  if (!Number.isFinite(fechaRecojoMs) || fechaRecojoMs <= ahora
      || fechaRecojoMs > ahora + MAX_TIEMPO_RECOJO_MS) {
    throw datoInvalido("El recojo debe programarse dentro de las próximas 6 horas.");
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input?.claveIdempotencia || "")) {
    throw datoInvalido("La clave de confirmación de compra no es válida.");
  }
  return {
    claveIdempotencia: input.claveIdempotencia,
    productoId: enteroPositivo(input?.productoId, "producto"),
    cantidad: enteroPositivo(input?.cantidad, "cantidad"),
    modalidadEntrega,
    referenciaEntrega,
    ...(modalidadEntrega === "coordinada" ? {
      aceptaServiciosMapa,
      destinoLatitud,
      destinoLongitud,
    } : {}),
    ...(incluyeMetodoPago ? {
      metodoPago,
      fechaRecojo: new Date(fechaRecojoMs).toISOString(),
    } : {}),
  };
}

export function validarCancelacion(input) {
  return { motivo: texto(input?.motivo, "motivo de cancelación", { max: 300 }) };
}

export function validarCambioEstado(input) {
  const estado = input?.estado;
  if (!Object.hasOwn(TRANSICIONES_PEDIDO, estado) || estado === "creado" || estado === "cancelado") {
    throw datoInvalido("El estado solicitado no es válido.");
  }
  return { estado };
}

export function validarCalificacion(input) {
  if (!["number", "string"].includes(typeof input?.puntaje)) throw datoInvalido("El puntaje debe ser un entero entre 1 y 5.");
  const puntaje = enteroPositivo(input?.puntaje, "puntaje");
  if (puntaje > 5) throw datoInvalido("El puntaje debe estar entre 1 y 5.");
  return {
    puntaje,
    comentario: texto(input?.comentario, "comentario", { requerido: false, max: 1000 }),
  };
}
