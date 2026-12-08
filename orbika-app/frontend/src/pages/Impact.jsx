import { useEffect, useState } from "react";
import { api } from "../services/api";
import { DEMO_MODE } from "../services/marketplace";
import { useAuth } from "../context/AuthContext";
import { StatePanel } from "../components/ui";
import { usePageTitle } from "../hooks/usePageTitle";
import { calcularImpactoPedidos, fechaLimaInput } from "./order.helpers";
import { imprimirReporteImpacto } from "./impact.pdf";

const formatoNumero = new Intl.NumberFormat("es-PE", { maximumFractionDigits: 0 });
const formatoKg = new Intl.NumberFormat("es-PE", { minimumFractionDigits: 0, maximumFractionDigits: 3 });
const formatoDinero = new Intl.NumberFormat("es-PE", {
  style: "currency", currency: "PEN", minimumFractionDigits: 2, maximumFractionDigits: 2,
});

const INDICADORES = [
  { key: "pedidos_completados", label: "Pedidos completados", icon: "✓" },
  { key: "unidades_revalorizadas", label: "Unidades revalorizadas", icon: "↗" },
  { key: "kilogramos_estimados", label: "Kilogramos estimados", icon: "kg", format: formatoKg },
  { key: "ahorro_estimado", label: "Ahorro estimado", icon: "S/", format: formatoDinero },
];

export default function Impact() {
  const { usuario, perfil } = useAuth();
  const [resumen, setResumen] = useState(null);
  const [impactoPersonal, setImpactoPersonal] = useState(null);
  const [reporteDetallado, setReporteDetallado] = useState(null);
  const hoy = fechaLimaInput();
  const [desde, setDesde] = useState(hoy);
  const [hasta, setHasta] = useState(hoy);
  const [cargandoReporte, setCargandoReporte] = useState(false);
  const [errorReporte, setErrorReporte] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(!DEMO_MODE);
  const [intento, setIntento] = useState(0);
  usePageTitle("Impacto ÓrbiKa");

  useEffect(() => {
    if (DEMO_MODE) return;
    let vigente = true;
    setCargando(true);
    setError("");
    api.get("/impacto")
      .then(({ data }) => { if (vigente) setResumen(data); })
      .catch((err) => {
        if (vigente) setError(err.response?.data?.error || "No se pudo cargar el resumen de impacto.");
      })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [intento]);

  useEffect(() => {
    if (DEMO_MODE || !usuario || !["comprador", "vendedor"].includes(perfil?.rol)) {
      setImpactoPersonal(null);
      return;
    }
    let vigente = true;
    api.get("/pedidos")
      .then(({ data }) => {
        if (vigente) setImpactoPersonal(calcularImpactoPedidos(Array.isArray(data) ? data : []));
      })
      .catch(() => {
        if (vigente) setImpactoPersonal(null);
      });
    return () => { vigente = false; };
  }, [usuario, perfil?.rol, intento]);

  const descargarPdf = () => {
    if (!resumen) return;
    try {
      imprimirReporteImpacto({
        reporte: reporteDetallado || resumen,
        personal: impactoPersonal,
        rol: perfil?.rol,
      });
    } catch (err) {
      setErrorReporte(err.message || "No se pudo preparar el PDF.");
    }
  };

  async function generarReportePeriodo(event) {
    if (event) event.preventDefault();
    if (DEMO_MODE || cargandoReporte) return;
    if (desde < hoy || hasta < hoy) {
      setErrorReporte("Las fechas no pueden ser anteriores al día actual.");
      return;
    }
    if (hasta < desde) {
      setErrorReporte("La fecha final no puede ser anterior a la fecha inicial.");
      return;
    }
    setCargandoReporte(true);
    setErrorReporte("");
    try {
      const { data } = await api.get("/impacto/reporte", {
        params: {
          ...(desde ? { desde } : {}),
          ...(hasta ? { hasta } : {}),
        },
      });
      setReporteDetallado(data);
    } catch (err) {
      setErrorReporte(err.response?.data?.error || "No se pudo generar el reporte detallado.");
    } finally {
      setCargandoReporte(false);
    }
  }

  if (DEMO_MODE) {
    return <div className="max-w-4xl mx-auto px-4 py-12">
      <StatePanel type="info" title="Impacto disponible en el entorno real"
        description="La demostración usa pedidos ficticios sin snapshots históricos; por eso no muestra cifras de impacto." />
    </div>;
  }

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:py-12">
      <header className="relative isolate mb-7 overflow-hidden rounded-[2rem] bg-gradient-to-br from-forest to-forest-deep px-6 py-7 text-paper-warm shadow-[0_20px_50px_rgba(30,58,43,0.16)] sm:px-9 sm:py-9">
        <div aria-hidden="true" className="absolute -right-20 -top-28 h-80 w-80 rounded-full border border-white/10" />
        <div aria-hidden="true" className="absolute -right-5 -top-16 h-64 w-64 rounded-full border border-amber/15" />
        <div className="relative grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_230px]">
          <div className="max-w-2xl">
            <p className="mb-3 inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em] text-amber">
              <span className="h-1.5 w-1.5 rounded-full bg-amber" />
              El impacto de ÓrbiKa · Tacna
            </p>
            <h1 className="max-w-2xl font-serif text-4xl font-bold leading-[1.03] tracking-tight text-white sm:text-5xl">
              Lo bueno no se desperdicia. <span className="font-normal italic text-amber">Se rescata.</span>
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-paper-warm/80">
              Cada cifra nace de pedidos completados y de sus datos históricos guardados. Así contamos el cambio, sin inventar lo que no sabemos.
            </p>
            {!cargando && !error && resumen && (
              <button
                type="button"
                onClick={descargarPdf}
                className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-full bg-amber px-5 py-2.5 text-xs font-bold text-forest-deep shadow-sm transition hover:-translate-y-0.5 hover:bg-amber-deep hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-forest"
              >
                <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4" aria-hidden="true">
                  <path d="M10 2.8v9.4m0 0 3.5-3.5M10 12.2 6.5 8.7M3.5 13.5v2.2c0 .8.6 1.4 1.4 1.4h10.2c.8 0 1.4-.6 1.4-1.4v-2.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {reporteDetallado ? "Exportar reporte PDF" : "Exportar resumen PDF"}
              </button>
            )}
          </div>
          <div className="hidden justify-self-center lg:block" aria-hidden="true">
            <svg viewBox="0 0 230 210" fill="none" className="w-52 text-paper-warm">
              <circle cx="115" cy="104" r="91" stroke="currentColor" strokeOpacity=".13" />
              <circle cx="115" cy="104" r="72" stroke="#D98C2B" strokeOpacity=".28" strokeDasharray="3 7" />
              <path d="M48 119h134l-14 54H63l-15-54Z" fill="#D98C2B" fillOpacity=".15" stroke="#D98C2B" strokeWidth="3" strokeLinejoin="round" />
              <path d="m52 120 18-38h90l20 38M79 87l-7 32m31-37-2 37m32-37 5 37m-47 20 5 31m28-31 2 31m-49-31 2 31" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
              <path d="M83 79c-1-18 10-29 29-34 2 18-7 30-29 34Zm34-6c8-17 22-21 39-16-7 16-20 22-39 16Zm-26 1c-12-11-12-25-3-39 13 10 16 24 3 39Z" fill="#D98C2B" fillOpacity=".78" />
              <path d="M115 73c-3-13-2-22 2-31" stroke="#FBF9F2" strokeWidth="2.5" strokeLinecap="round" />
              <path d="M61 185h108" stroke="currentColor" strokeOpacity=".4" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <p className="-mt-1 text-center text-[10px] font-bold uppercase tracking-[0.18em] text-sage">Una ciudad que aprovecha</p>
          </div>
        </div>
      </header>

      {cargando && (
        <div role="status" className="rounded-3xl border border-sage/40 bg-card px-6 py-16 text-center text-ink-soft shadow-sm">
          <span className="mx-auto mb-3 block h-8 w-8 animate-pulse rounded-full bg-amber/60" />
          Cargando el impacto de la comunidad…
        </div>
      )}
      {error && (
        <StatePanel
          type="error"
          title="No se pudo cargar el impacto"
          description={error}
          actionLabel="Reintentar"
          onAction={() => setIntento((n) => n + 1)}
        />
      )}

      {!cargando && !error && resumen && <>
        <section aria-label="Indicadores de impacto" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {INDICADORES.map((item, index) => {
            const formato = item.format || formatoNumero;
            const valor = formato.format(Number(resumen[item.key] || 0));
            if (index === 0) {
              return (
                <article key={item.key} className="relative isolate overflow-hidden rounded-[1.75rem] border border-amber/35 bg-[#eee8d5] p-5 shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-md sm:p-6 xl:col-span-2">
                  <div aria-hidden="true" className="absolute -right-9 -top-12 h-40 w-40 rounded-full border border-amber/25" />
                  <div className="relative flex h-full items-start justify-between gap-4">
                    <div>
                      <span className="inline-flex items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-moss">
                        <span className="text-amber-deep" aria-hidden="true">{item.icon}</span>
                        Rescate en comunidad
                      </span>
                      <p className="mt-5 font-serif text-5xl font-bold leading-none text-forest-deep sm:text-6xl">{valor}</p>
                      <h2 className="mt-2 text-sm font-bold text-forest-deep">{item.label}</h2>
                      <p className="mt-2 max-w-xs text-xs leading-relaxed text-ink-soft">
                        Pedidos que llegaron a completarse; los pendientes y cancelados no se suman.
                      </p>
                    </div>
                    <span className="mt-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-forest text-xl font-bold text-amber shadow-sm" aria-hidden="true">
                      {item.icon}
                    </span>
                  </div>
                </article>
              );
            }
            const tonos = [
              "bg-card border-sage/40",
              "bg-card border-sage/40",
              "bg-forest text-paper-warm border-forest",
            ];
            const tono = tonos[index - 1];
            const oscuro = index === 3;
            return (
              <article key={item.key} className={`relative isolate flex min-h-44 flex-col justify-between overflow-hidden rounded-[1.75rem] border p-5 shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-md sm:p-6 ${tono}`}>
                <div aria-hidden="true" className={`absolute -right-8 -top-10 h-28 w-28 rounded-full border ${oscuro ? "border-white/10" : "border-sage/35"}`} />
                <div className="relative flex items-center justify-between gap-3">
                  <span className={`flex h-10 w-10 items-center justify-center rounded-2xl text-sm font-bold ${oscuro ? "bg-white/10 text-amber" : "bg-sage/30 text-forest"}`} aria-hidden="true">
                    {item.icon}
                  </span>
                  <span className={`text-[9px] font-bold uppercase tracking-[0.17em] ${oscuro ? "text-sage" : "text-moss"}`}>
                    {index === 1 ? "Unidades" : index === 2 ? "Alimentos" : "Valor local"}
                  </span>
                </div>
                <div className="relative mt-5">
                  <p className={`font-serif text-3xl font-bold leading-tight sm:text-4xl ${oscuro ? "text-white" : "text-forest-deep"}`}>{valor}</p>
                  <h2 className={`mt-1 text-xs font-semibold ${oscuro ? "text-paper-warm/80" : "text-ink-soft"}`}>{item.label}</h2>
                </div>
              </article>
            );
          })}
        </section>

        <section className="mt-7" aria-labelledby="cobertura-datos-titulo">
          <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-moss">Transparencia del registro</p>
              <h2 id="cobertura-datos-titulo" className="mt-1 font-serif text-2xl font-bold text-forest-deep">Lo que sabemos, y lo que no.</h2>
            </div>
            <p className="text-[11px] text-ink-soft">Los datos incompletos no se rellenan con estimaciones actuales.</p>
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            {[
              {
                id: "peso",
                titulo: "Peso de los alimentos",
                conocidos: Number(resumen.unidades_con_peso || 0),
                desconocidos: Number(resumen.unidades_peso_desconocido || 0),
                conocidosLabel: "con peso histórico",
                desconocidosLabel: "sin dato de peso",
              },
              {
                id: "precio",
                titulo: "Precio original",
                conocidos: Number(resumen.unidades_con_precio_historico || 0),
                desconocidos: Number(resumen.unidades_precio_desconocido || 0),
                conocidosLabel: "con precio guardado",
                desconocidosLabel: "sin precio histórico",
              },
            ].map((dato) => {
              const total = dato.conocidos + dato.desconocidos;
              const porcentaje = total ? Math.round((dato.conocidos / total) * 100) : 0;
              return (
                <article key={dato.id} className="rounded-[1.5rem] border border-sage/35 bg-card p-5 shadow-sm sm:p-6">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h3 className="font-serif text-xl font-bold text-forest-deep">{dato.titulo}</h3>
                      <p className="mt-1 text-xs text-ink-soft">
                        {formatoNumero.format(dato.conocidos)} {dato.conocidosLabel} · {formatoNumero.format(dato.desconocidos)} {dato.desconocidosLabel}
                      </p>
                    </div>
                    <span className="rounded-full bg-amber/15 px-3 py-1.5 font-mono text-xs font-bold text-amber-deep">
                      {total ? `${porcentaje}%` : "—"}
                    </span>
                  </div>
                  <div
                    className="mt-4 h-2 overflow-hidden rounded-full bg-sage/30"
                    role="progressbar"
                    aria-label={`Cobertura histórica de ${dato.titulo}`}
                    aria-valuemin="0"
                    aria-valuemax="100"
                    aria-valuenow={porcentaje}
                  >
                    <div className="h-full rounded-full bg-forest transition-[width] duration-500" style={{ width: `${porcentaje}%` }} />
                  </div>
                  <p className="mt-2 text-[10px] text-ink-soft">
                    {total ? `${porcentaje}% de las unidades completadas tienen este dato histórico.` : "Aún no hay registros completados para calcular esta cobertura."}
                  </p>
                </article>
              );
            })}
          </div>
          <p className="mt-3 max-w-4xl text-[11px] leading-relaxed text-ink-soft">
            Los kilogramos y el ahorro se estiman solo donde el pedido conserva peso y precio originales. Los pedidos cancelados o pendientes no cuentan.
          </p>
        </section>

        <section className="mt-8 overflow-hidden rounded-[2rem] border border-sage/35 bg-card shadow-sm" aria-labelledby="reporte-periodo-titulo">
          <div className="grid lg:grid-cols-[minmax(240px,0.8fr)_minmax(0,1.35fr)]">
            <div className="relative isolate overflow-hidden bg-forest px-5 py-6 text-paper-warm sm:px-7 sm:py-8">
              <div aria-hidden="true" className="absolute -bottom-16 -right-12 h-44 w-44 rounded-full border border-amber/20" />
              <div className="relative">
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber">Explora el detalle</span>
                <h2 id="reporte-periodo-titulo" className="mt-3 font-serif text-2xl font-bold leading-tight text-white sm:text-3xl">
                  Una fecha. Una historia de rescate.
                </h2>
                <p className="mt-3 max-w-sm text-xs leading-relaxed text-paper-warm/75">
                  Filtra por período y descubre qué categorías participaron en el impacto local.
                </p>
                <div aria-hidden="true" className="mt-5 flex items-center gap-2 text-amber">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-8 w-8">
                    <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
                    <path d="M7.5 3.5v3m9-3v3M4 9h16m-11 4 2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span className="text-[10px] font-bold uppercase tracking-widest">Reporte por período</span>
                </div>
              </div>
            </div>
            <div className="p-5 sm:p-7">
              <p className="mb-5 text-sm leading-relaxed text-ink-soft">
                Elige un rango de fechas. Después podrás revisar el desglose y exportarlo como PDF.
              </p>
              <form onSubmit={generarReportePeriodo} className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="impacto-desde" className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-ink-soft">
                    Fecha inicial
                  </label>
                  <input
                    id="impacto-desde"
                    type="date"
                    value={desde}
                    min={hoy}
                    onChange={(e) => {
                      const nuevaDesde = e.target.value;
                      setDesde(nuevaDesde);
                      if (nuevaDesde && nuevaDesde > hasta) setHasta(nuevaDesde);
                    }}
                    className="min-h-12 w-full rounded-2xl border border-sage/60 bg-white px-4 py-3 text-sm text-ink outline-none transition hover:border-sage focus:border-moss focus:ring-4 focus:ring-moss/10"
                  />
                </div>
                <div>
                  <label htmlFor="impacto-hasta" className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-ink-soft">
                    Fecha final
                  </label>
                  <input
                    id="impacto-hasta"
                    type="date"
                    value={hasta}
                    min={desde || hoy}
                    onChange={(e) => setHasta(e.target.value)}
                    className="min-h-12 w-full rounded-2xl border border-sage/60 bg-white px-4 py-3 text-sm text-ink outline-none transition hover:border-sage focus:border-moss focus:ring-4 focus:ring-moss/10"
                  />
                </div>
                <button
                  type="submit"
                  disabled={cargandoReporte}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-forest px-5 py-3 text-sm font-bold text-white transition hover:bg-forest-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-moss focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:col-span-2 sm:justify-self-start"
                >
                  {cargandoReporte ? "Generando…" : "Generar reporte detallado"}
                  {!cargandoReporte && <span aria-hidden="true">→</span>}
                </button>
              </form>
              {errorReporte && (
                <p role="alert" className="mt-4 rounded-xl border border-terra/25 bg-terra-pale/60 px-4 py-3 text-sm font-medium text-terra">
                  {errorReporte}
                </p>
              )}
            </div>
          </div>

          {reporteDetallado && (
            <div className="border-t border-sage/30 bg-paper-warm/50 p-5 sm:p-7">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-moss">Resultado del período</p>
                  <h3 className="mt-1 font-serif text-xl font-bold text-forest-deep">
                    {formatoNumero.format(Number(reporteDetallado.pedidos_completados || 0))} pedidos completados
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={descargarPdf}
                  className="rounded-full border border-forest/20 bg-card px-4 py-2 text-xs font-bold text-forest-deep transition hover:bg-sage/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-moss"
                >
                  Exportar PDF
                </button>
              </div>
              {Array.isArray(reporteDetallado.por_categoria) && reporteDetallado.por_categoria.length > 0 ? (
                <div className="overflow-x-auto rounded-2xl border border-sage/35 bg-card">
                  <table className="w-full min-w-[690px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-sage/35 bg-paper-warm/70 text-[10px] uppercase tracking-wider text-ink-soft">
                        <th className="px-4 py-3">Categoría</th>
                        <th className="px-4 py-3">Pedidos</th>
                        <th className="px-4 py-3">Unidades</th>
                        <th className="px-4 py-3">Peso estimado</th>
                        <th className="px-4 py-3 text-right">Ahorro estimado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sage/20">
                      {reporteDetallado.por_categoria.map((cat, idx) => (
                        <tr key={cat.categoria_id || idx} className="transition-colors hover:bg-paper-warm/50">
                          <td className="px-4 py-3 font-semibold text-forest-deep">{cat.categoria}</td>
                          <td className="px-4 py-3 text-ink-soft">{formatoNumero.format(Number(cat.pedidos_completados || 0))}</td>
                          <td className="px-4 py-3 text-ink-soft">{formatoNumero.format(Number(cat.unidades_revalorizadas || 0))}</td>
                          <td className="px-4 py-3 text-ink-soft">{formatoKg.format(Number(cat.kilogramos_estimados || 0))} kg</td>
                          <td className="px-4 py-3 text-right font-serif font-bold text-forest-deep">{formatoDinero.format(Number(cat.ahorro_estimado || 0))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="rounded-2xl border border-sage/30 bg-card px-4 py-4 text-sm text-ink-soft">
                  No se registraron pedidos completados en el período consultado.
                </p>
              )}
            </div>
          )}
        </section>

        {impactoPersonal && (
          <section className="mt-8 rounded-[2rem] border border-amber/30 bg-[#eee8d5] p-5 shadow-sm sm:p-7" aria-labelledby="impacto-personal-titulo">
            <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-moss">Tu parte en el cambio</p>
                <h2 id="impacto-personal-titulo" className="mt-1 font-serif text-2xl font-bold text-forest-deep sm:text-3xl">Tu impacto personal</h2>
                <p className="mt-1 text-xs text-ink-soft">
                  {perfil?.rol === "vendedor"
                    ? "Calculado con tus ventas completadas y sus valores históricos guardados."
                    : "Calculado con tus compras completadas y sus valores históricos guardados."}
                </p>
              </div>
              <span className="text-xs font-semibold text-amber-deep">Cada rescate suma.</span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { label: "Pedidos completados", value: formatoNumero.format(impactoPersonal.pedidosCompletados) },
                { label: perfil?.rol === "vendedor" ? "Unidades colocadas" : "Unidades rescatadas", value: formatoNumero.format(impactoPersonal.unidadesRevalorizadas) },
                { label: "Peso estimado", value: impactoPersonal.unidadesConPeso > 0 ? `${formatoKg.format(impactoPersonal.kilogramosEstimados)} kg` : "Sin datos de peso" },
                { label: perfil?.rol === "vendedor" ? "Ahorro generado" : "Ahorro estimado", value: impactoPersonal.unidadesConAhorro > 0 ? formatoDinero.format(impactoPersonal.ahorroEstimado) : "Sin precio histórico" },
              ].map((dato) => (
                <article key={dato.label} className="rounded-2xl border border-white/70 bg-card/80 p-4 shadow-sm">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-ink-soft">{dato.label}</p>
                  <p className="mt-2 break-words font-serif text-2xl font-bold text-forest-deep">{dato.value}</p>
                </article>
              ))}
            </div>
          </section>
        )}
      </>}
    </section>
  );
}
