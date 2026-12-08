const formatoNumero = new Intl.NumberFormat("es-PE", { maximumFractionDigits: 0 });
const formatoKg = new Intl.NumberFormat("es-PE", { maximumFractionDigits: 3 });
const formatoDinero = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function escaparHtml(valor) {
  return String(valor ?? "").replace(/[&<>"']/g, (caracter) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[caracter]);
}

function numero(valor) {
  const parsed = Number(valor || 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function fechaLegible(valor) {
  if (!valor) return "Sin límite";
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return escaparHtml(valor);
  return new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    dateStyle: "long",
  }).format(fecha);
}

function fechaGeneracion(valor = new Date()) {
  return new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    dateStyle: "long",
    timeStyle: "short",
  }).format(new Date(valor));
}

function tarjeta(titulo, valor, detalle) {
  return `<article class="metric"><span>${escaparHtml(titulo)}</span><strong>${escaparHtml(valor)}</strong><small>${escaparHtml(detalle)}</small></article>`;
}

function coberturaDatos(reporte) {
  const items = [
    ["Peso de alimentos", "unidades_con_peso", "unidades_peso_desconocido"],
    ["Precio original histórico", "unidades_con_precio_historico", "unidades_precio_desconocido"],
  ].filter(([, conocidos, desconocidos]) => conocidos in reporte || desconocidos in reporte);

  if (!items.length) return "";
  return `<section class="section"><h2>Transparencia de datos históricos</h2><div class="coverage">${items.map(([titulo, conocidos, desconocidos]) => {
    const conDato = numero(reporte[conocidos]);
    const sinDato = numero(reporte[desconocidos]);
    const total = conDato + sinDato;
    const porcentaje = total ? Math.round((conDato / total) * 100) : 0;
    return `<article><strong>${escaparHtml(titulo)}</strong><p>${formatoNumero.format(conDato)} con dato · ${formatoNumero.format(sinDato)} sin dato</p><div class="bar"><span style="width:${porcentaje}%"></span></div><small>${total ? `${porcentaje}% de cobertura histórica` : "Sin registros para calcular cobertura"}</small></article>`;
  }).join("")}</div><p class="note">El peso y el ahorro estimados solo consideran pedidos que conservan sus datos históricos; los valores faltantes no se reconstruyen con información actual.</p></section>`;
}

function seccionPersonal(personal, rol) {
  if (!personal) return "";
  const sujeto = rol === "vendedor" ? "ventas completadas" : "compras completadas";
  return `<section class="section"><h2>Tu impacto personal</h2><p class="section-intro">Cálculo basado en tus ${sujeto} y en los valores históricos disponibles.</p><div class="metrics">
    ${tarjeta("Pedidos completados", formatoNumero.format(numero(personal.pedidosCompletados)), "pedidos")}
    ${tarjeta(rol === "vendedor" ? "Unidades colocadas" : "Unidades rescatadas", formatoNumero.format(numero(personal.unidadesRevalorizadas)), "unidades")}
    ${tarjeta("Peso estimado", `${formatoKg.format(numero(personal.kilogramosEstimados))} kg`, `${formatoNumero.format(numero(personal.unidadesConPeso))} unidades con peso guardado`)}
    ${tarjeta(rol === "vendedor" ? "Ahorro generado" : "Ahorro estimado", formatoDinero.format(numero(personal.ahorroEstimado)), `${formatoNumero.format(numero(personal.unidadesConAhorro))} unidades con precio original guardado`)}
    ${tarjeta("Importe de pedidos", formatoDinero.format(numero(personal.montoTotal)), "pedidos completados")}
  </div></section>`;
}

function seccionCategorias(categorias = []) {
  const filas = categorias.map((categoria) => {
    const pedidos = numero(categoria.pedidos_completados);
    const unidades = numero(categoria.unidades_revalorizadas);
    const kg = numero(categoria.kilogramos_estimados);
    const ahorro = numero(categoria.ahorro_estimado);
    return `<tr><td>${escaparHtml(categoria.categoria || "Sin categoría")}</td><td>${formatoNumero.format(pedidos)}</td><td>${formatoNumero.format(unidades)}</td><td>${formatoKg.format(kg)} kg</td><td>${formatoDinero.format(ahorro)}</td></tr>`;
  }).join("");

  const maxUnidades = Math.max(1, ...categorias.map((categoria) => numero(categoria.unidades_revalorizadas)));
  const barras = categorias.map((categoria) => {
    const unidades = numero(categoria.unidades_revalorizadas);
    const porcentaje = Math.round((unidades / maxUnidades) * 100);
    return `<div class="category-bar"><div><strong>${escaparHtml(categoria.categoria || "Sin categoría")}</strong><span>${formatoNumero.format(unidades)} unidades</span></div><div class="bar"><span style="width:${porcentaje}%"></span></div></div>`;
  }).join("");

  return `<section class="section"><h2>Desglose por categoría</h2>${categorias.length
    ? `<div class="category-chart">${barras}</div><div class="table-wrap"><table><thead><tr><th>Categoría</th><th>Pedidos</th><th>Unidades</th><th>Peso estimado</th><th>Ahorro estimado</th></tr></thead><tbody>${filas}</tbody></table></div>`
    : '<p class="empty">No se registraron pedidos completados en el período consultado.</p>'}</section>`;
}

export function generarHtmlReporteImpacto({ reporte, personal = null, rol = null, generadoEn = new Date() }) {
  if (!reporte || typeof reporte !== "object") {
    throw new Error("No hay datos de impacto para generar el reporte.");
  }

  const esDetallado = Boolean(reporte.rango);
  const titulo = esDetallado ? "Reporte detallado de impacto" : "Resumen de impacto";
  const rango = esDetallado
    ? `${fechaLegible(reporte.rango.desde)} — ${fechaLegible(reporte.rango.hasta)}`
    : "Acumulado histórico de la plataforma";
  const categorias = Array.isArray(reporte.por_categoria) ? reporte.por_categoria : [];
  const marcaGeneracion = fechaGeneracion(reporte.generado_en || generadoEn);
  const descripcion = esDetallado
    ? "Desglose de pedidos completados en el período elegido, agrupados por categoría."
    : "Indicadores de rescate calculados a partir de pedidos completados y sus datos históricos guardados.";

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escaparHtml(titulo)} · ÓrbiKa</title>
  <style>
    @page { size: A4; margin: 16mm 14mm 18mm; }
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body { margin: 0; color: #23352a; background: #f4f1e6; font: 10pt/1.5 Inter, Arial, sans-serif; }
    .sheet { max-width: 900px; margin: 24px auto; padding: 32px; background: #fbf9f2; border: 1px solid #dfe3d2; border-radius: 22px; }
    .hero { padding: 26px 28px; color: #fbf9f2; background: #1e3a2b; border-radius: 18px; }
    .eyebrow { color: #e6a23c; font-size: 8pt; font-weight: 800; letter-spacing: .18em; text-transform: uppercase; }
    h1, h2 { margin: 0; font-family: Fraunces, Georgia, serif; }
    h1 { margin-top: 9px; font-size: 27pt; line-height: 1.1; }
    .hero p { max-width: 630px; margin: 11px 0 0; color: #e8e8d9; }
    .meta { display: flex; flex-wrap: wrap; gap: 8px 26px; margin-top: 21px; padding-top: 14px; border-top: 1px solid #ffffff30; color: #f4f1e6; font-size: 9pt; }
    .meta strong { color: #e6a23c; }
    .section { margin-top: 25px; break-inside: avoid; }
    h2 { margin-bottom: 12px; color: #1e3a2b; font-size: 17pt; }
    .section-intro, .note { color: #677164; font-size: 9pt; }
    .metrics { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .metric { min-height: 96px; padding: 14px 16px; border: 1px solid #dfe3d2; border-radius: 14px; background: #fffefa; break-inside: avoid; }
    .metric span, .metric small { display: block; color: #647064; }
    .metric span { font-size: 8pt; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; }
    .metric strong { display: block; margin: 7px 0 3px; color: #1e3a2b; font: 700 20pt Fraunces, Georgia, serif; }
    .metric small { font-size: 8pt; }
    .coverage { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .coverage article { padding: 14px; border-radius: 13px; background: #f0eddf; break-inside: avoid; }
    .coverage strong { color: #1e3a2b; }
    .coverage p { margin: 5px 0 9px; font-size: 9pt; }
    .coverage small { color: #677164; }
    .bar { height: 7px; overflow: hidden; margin: 8px 0; border-radius: 99px; background: #dfe3d2; }
    .bar span { display: block; height: 100%; border-radius: inherit; background: #1e3a2b; }
    .category-chart { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 18px; margin: 14px 0 18px; }
    .category-bar { break-inside: avoid; }
    .category-bar > div:first-child { display: flex; justify-content: space-between; gap: 8px; font-size: 8.5pt; }
    .category-bar span { color: #677164; white-space: nowrap; }
    .table-wrap { overflow: hidden; border: 1px solid #dfe3d2; border-radius: 12px; }
    table { width: 100%; border-collapse: collapse; font-size: 8.5pt; }
    th { padding: 10px 9px; color: #f4f1e6; background: #1e3a2b; text-align: left; }
    td { padding: 9px; border-bottom: 1px solid #e8e8dd; }
    tbody tr:nth-child(even) { background: #f3f0e5; }
    tbody tr:last-child td { border-bottom: 0; }
    .empty { padding: 14px; border: 1px solid #dfe3d2; border-radius: 12px; color: #677164; }
    .note { margin-top: 10px; }
    footer { display: flex; justify-content: space-between; gap: 20px; margin-top: 30px; padding-top: 12px; border-top: 1px solid #dfe3d2; color: #677164; font-size: 8pt; }
    @media (max-width: 600px) { .sheet { margin: 0; padding: 18px; border: 0; border-radius: 0; } .metrics, .coverage, .category-chart { grid-template-columns: 1fr; } }
    @media print { body { background: #fff; print-color-adjust: exact; -webkit-print-color-adjust: exact; } .sheet { max-width: none; margin: 0; padding: 0; border: 0; border-radius: 0; } .hero, .metric, .coverage article, .table-wrap { break-inside: avoid; } h2 { break-after: avoid; } }
  </style>
</head>
<body>
  <main class="sheet">
    <header class="hero">
      <div class="eyebrow">ÓrbiKa · Impacto local · Tacna</div>
      <h1>${escaparHtml(titulo)}</h1>
      <p>${escaparHtml(descripcion)}</p>
      <div class="meta"><span><strong>Período:</strong> ${escaparHtml(rango)}</span><span><strong>Generado:</strong> ${escaparHtml(marcaGeneracion)}</span></div>
    </header>
    <section class="section"><h2>Indicadores de rescate</h2><div class="metrics">
      ${tarjeta("Pedidos completados", formatoNumero.format(numero(reporte.pedidos_completados)), "Solo pedidos completados; se excluyen pendientes y cancelados")}
      ${tarjeta("Unidades revalorizadas", formatoNumero.format(numero(reporte.unidades_revalorizadas)), "Unidades recuperadas para consumo")}
      ${tarjeta("Alimentos rescatados", `${formatoKg.format(numero(reporte.kilogramos_estimados))} kg`, "Estimación con peso histórico disponible")}
      ${tarjeta("Ahorro estimado", formatoDinero.format(numero(reporte.ahorro_estimado)), "Calculado con precios históricos registrados")}
    </div></section>
    ${esDetallado ? seccionCategorias(categorias) : coberturaDatos(reporte)}
    ${seccionPersonal(personal, rol)}
    <footer><span>ÓrbiKa · Mercado circular de Tacna</span><span>Los indicadores reflejan únicamente datos registrados en la plataforma.</span></footer>
  </main>
</body>
</html>`;
}

export function imprimirReporteImpacto(datos) {
  const ventana = window.open("", "_blank");
  if (!ventana) throw new Error("El navegador bloqueó la ventana del PDF. Permite ventanas emergentes e inténtalo otra vez.");

  ventana.opener = null;
  ventana.document.open();
  ventana.document.write(generarHtmlReporteImpacto(datos));
  ventana.document.close();
  ventana.document.fonts.ready.then(() => {
    ventana.focus();
    ventana.print();
  });
}
