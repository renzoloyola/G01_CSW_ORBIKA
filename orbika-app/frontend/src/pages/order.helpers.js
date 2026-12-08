export function accionesPermitidas(rol, estado) {
  if (rol === "comprador") {
    if (["creado", "preparando"].includes(estado)) return ["cancelar"];
    if (estado === "entregado") return ["completado"];
    if (estado === "completado") return ["calificar"];
    return [];
  }
  if (rol === "vendedor") {
    return { creado: ["preparando"], preparando: ["listo_para_entrega"], listo_para_entrega: ["entregado"] }[estado] || [];
  }
  return [];
}

export const METODOS_PAGO = Object.freeze([
  { value: "efectivo", label: "Efectivo al recojo" },
  { value: "yape", label: "Yape" },
  { value: "plin", label: "Plin" },
  { value: "transferencia", label: "Transferencia bancaria" },
]);

export function fechaHoraLimaInput(date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date).reduce((result, part) => {
    if (part.type !== "literal") result[part.type] = part.value;
    return result;
  }, {});
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function fechaLimaInput(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date).reduce((result, part) => {
    if (part.type !== "literal") result[part.type] = part.value;
    return result;
  }, {});
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function fechaHoraLimaAISO(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value || "");
  if (!match) return null;
  const [, year, month, day, hour, minute] = match;
  const wallClockAsUtc = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute));
  const limaParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(wallClockAsUtc)).reduce((result, part) => {
    if (part.type !== "literal") result[part.type] = part.value;
    return result;
  }, {});
  const displayedAsUtc = Date.UTC(
    Number(limaParts.year), Number(limaParts.month) - 1, Number(limaParts.day),
    Number(limaParts.hour), Number(limaParts.minute),
  );
  const utcMilliseconds = wallClockAsUtc - (displayedAsUtc - wallClockAsUtc);
  const date = new Date(utcMilliseconds);
  if (Number.isNaN(date.getTime()) || fechaHoraLimaInput(date) !== value) return null;
  return date.toISOString();
}

export function etiquetaMetodoPago(value) {
  return METODOS_PAGO.find((metodo) => metodo.value === value)?.label || "No registrado";
}

export function tiempoRestanteTexto(milliseconds) {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const horas = Math.floor(totalSeconds / 3600);
  const minutos = Math.floor((totalSeconds % 3600) / 60);
  const segundos = totalSeconds % 60;
  return [horas, minutos, segundos].map((parte) => String(parte).padStart(2, "0")).join(":");
}

export function calcularImpactoPedidos(pedidos = []) {
  const completados = (pedidos || []).filter((pedido) => pedido?.estado === "completado");
  let unidadesRevalorizadas = 0;
  let montoTotal = 0;
  let kilogramos = 0;
  let unidadesConPeso = 0;
  let ahorro = 0;
  let unidadesConAhorro = 0;

  for (const pedido of completados) {
    const detalle = Array.isArray(pedido.detalle_pedidos)
      ? pedido.detalle_pedidos[0]
      : pedido.detalle_pedidos;
    const cantidad = Number(detalle?.cantidad ?? pedido.cantidad ?? 0);
    if (!Number.isFinite(cantidad) || cantidad <= 0) continue;

    unidadesRevalorizadas += cantidad;
    montoTotal += Number(pedido.monto_total) || 0;

    if (detalle?.peso_unidad_kg_compra != null && Number.isFinite(Number(detalle.peso_unidad_kg_compra))) {
      kilogramos += cantidad * Number(detalle.peso_unidad_kg_compra);
      unidadesConPeso += cantidad;
    }

    if (
      detalle?.precio_original_compra != null &&
      detalle?.precio_unitario != null &&
      Number.isFinite(Number(detalle.precio_original_compra)) &&
      Number.isFinite(Number(detalle.precio_unitario))
    ) {
      ahorro += Math.max(0, (Number(detalle.precio_original_compra) - Number(detalle.precio_unitario)) * cantidad);
      unidadesConAhorro += cantidad;
    }
  }

  return {
    pedidosCompletados: completados.length,
    unidadesRevalorizadas,
    montoTotal: Math.round(montoTotal * 100) / 100,
    kilogramosEstimados: Math.round(kilogramos * 1000) / 1000,
    unidadesConPeso,
    ahorroEstimado: Math.round(ahorro * 100) / 100,
    unidadesConAhorro,
  };
}

function escaparCeldaCsv(valor) {
  const texto = String(valor ?? "");
  const seguro = /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto;
  return /[",\n\r]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
}

export function generarCsvImpacto(resumen, personal = null, rol = null) {
  const filas = [
    ["ambito", "indicador", "valor", "unidad"],
    ["plataforma", "Pedidos completados", Number(resumen?.pedidos_completados || 0), "pedidos"],
    ["plataforma", "Unidades revalorizadas", Number(resumen?.unidades_revalorizadas || 0), "unidades"],
    ["plataforma", "Kilogramos estimados", Number(resumen?.kilogramos_estimados || 0), "kg"],
    ["plataforma", "Ahorro estimado", Number(resumen?.ahorro_estimado || 0), "PEN"],
    ["plataforma", "Unidades con peso historico", Number(resumen?.unidades_con_peso || 0), "unidades"],
    ["plataforma", "Unidades sin peso historico", Number(resumen?.unidades_peso_desconocido || 0), "unidades"],
    ["plataforma", "Unidades con precio historico", Number(resumen?.unidades_con_precio_historico || 0), "unidades"],
    ["plataforma", "Unidades sin precio historico", Number(resumen?.unidades_precio_desconocido || 0), "unidades"],
  ];

  if (personal) {
    const ambitoPersonal = rol === "vendedor" ? "personal (vendedor)" : "personal (comprador)";
    filas.push(
      [ambitoPersonal, "Pedidos completados", personal.pedidosCompletados, "pedidos"],
      [ambitoPersonal, "Unidades revalorizadas", personal.unidadesRevalorizadas, "unidades"],
      [ambitoPersonal, "Kilogramos estimados", personal.kilogramosEstimados, "kg"],
      [ambitoPersonal, "Ahorro estimado", personal.ahorroEstimado, "PEN"],
      [ambitoPersonal, "Importe de pedidos completados", personal.montoTotal, "PEN"],
    );
  }

  return filas.map((fila) => fila.map(escaparCeldaCsv).join(",")).join("\n");
}

