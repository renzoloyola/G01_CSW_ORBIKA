export function serializarFiltros(filtros) {
  const params = {};
  const busqueda = filtros.busqueda?.trim();
  const zona = filtros.zona?.trim();
  if (busqueda) params.busqueda = busqueda;
  if (filtros.categoriaId) params.categoriaId = Number(filtros.categoriaId);
  if (zona) params.zona = zona;
  if (filtros.maxPrecio) params.maxPrecio = Number(filtros.maxPrecio);
  if (filtros.orden) params.orden = filtros.orden;
  return params;
}

export function modalidadesDisponibles(producto) {
  if (producto?.modalidad_entrega === "ambas") return ["recojo", "coordinada"];
  return [producto?.modalidad_entrega || "recojo"];
}

export function cantidadValida(cantidad, stock) {
  return Number.isInteger(Number(cantidad)) && Number(cantidad) >= 1 && Number(cantidad) <= Number(stock);
}

export function fechaLocal(fecha) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha || "")) return "—";
  const [year, month, day] = fecha.split("-");
  return `${day}/${month}/${year}`;
}

export function validarUrlFoto(value) {
  if (!value?.trim()) return true;
  try {
    if (["http:", "https:"].includes(new URL(value.trim()).protocol)) return true;
  } catch { /* Se muestra el mismo mensaje para cualquier URL inválida. */ }
  return "La foto debe ser una URL http o https válida.";
}

/**
 * Calcula porcentaje y monto ahorrado en soles.
 */
export function calcularAhorro(precioOriginal, precioActual) {
  const orig = Number(precioOriginal) || 0;
  const act = Number(precioActual) || 0;
  if (orig <= 0 || act < 0 || act >= orig) {
    return { porcentaje: 0, montoAhorro: 0 };
  }
  const montoAhorro = Number((orig - act).toFixed(2));
  // Los precios monetarios se expresan en céntimos para que los empates de
  // redondeo coincidan con NUMERIC de PostgreSQL (por ejemplo, 50.05 → 50.1).
  const originalCentimos = Math.round(orig * 100);
  const actualCentimos = Math.round(act * 100);
  const porcentaje = originalCentimos > 0
    ? Math.round(((originalCentimos - actualCentimos) * 1000) / originalCentimos) / 10
    : 0;
  return { porcentaje, montoAhorro };
}

/**
 * Calcula días restantes de vencimiento respecto a una fecha de referencia.
 */
export function fechaHoyLima(fechaReferencia = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(fechaReferencia);
}

export function fechaMinimaVencimiento(fechaReferencia = new Date()) {
  const hoy = fechaHoyLima(fechaReferencia);
  const fecha = new Date(`${hoy}T00:00:00Z`);
  fecha.setUTCDate(fecha.getUTCDate() + 1);
  return fecha.toISOString().slice(0, 10);
}

export function diasHastaVencimiento(fechaVencimiento, fechaReferencia = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaVencimiento || "")) return null;
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit" }).format(fechaReferencia);
  return Math.round((Date.parse(`${fechaVencimiento}T00:00:00Z`) - Date.parse(`${hoy}T00:00:00Z`)) / 86400000);
}

/**
 * Determina el estado de urgencia de vencimiento.
 */
export function calcularEstadoVencimiento(fechaVencimiento, fechaReferencia = new Date()) {
  const dias = diasHastaVencimiento(fechaVencimiento, fechaReferencia);
  if (dias === null) {
    return { dias: null, tipo: "desconocido", texto: "Fecha no especificada", esCritico: false };
  }
  if (dias < 0) {
    return { dias, tipo: "vencido", texto: `Venció el ${fechaLocal(fechaVencimiento)}`, esCritico: true };
  }
  if (dias === 0) {
    return { dias, tipo: "hoy", texto: "¡Vence hoy!", esCritico: true };
  }
  if (dias === 1) {
    return { dias, tipo: "urgente", texto: "¡Vence mañana!", esCritico: true };
  }
  if (dias <= 3) {
    return { dias, tipo: "urgente", texto: `Vence en ${dias} días`, esCritico: true };
  }
  if (dias <= 7) {
    return { dias, tipo: "proximo", texto: `Vence en ${dias} días`, esCritico: false };
  }
  return { dias, tipo: "normal", texto: `Consumir antes del ${fechaLocal(fechaVencimiento)}`, esCritico: false };
}

/**
 * Calcula el estado y nivel visual de stock.
 */
export function calcularNivelStock(stock) {
  const cantidad = Number(stock);
  if (!Number.isFinite(cantidad) || cantidad <= 0) {
    return { nivel: "agotado", texto: "Sin stock disponible", esCritico: true };
  }
  if (cantidad === 1) {
    return { nivel: "critico", texto: "¡Solo queda 1 unidad!", esCritico: true };
  }
  if (cantidad <= 3) {
    return { nivel: "critico", texto: `¡Últimas ${cantidad} unidades!`, esCritico: true };
  }
  return { nivel: "disponible", texto: `${cantidad} unidades disponibles`, esCritico: false };
}

