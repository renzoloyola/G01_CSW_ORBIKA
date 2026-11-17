import { useEffect, useState } from "react";
import { api } from "../services/api";
import { DEMO_MODE } from "../services/marketplace";
import { useAuth } from "../context/AuthContext";
import { StatePanel } from "../components/ui";
import { usePageTitle } from "../hooks/usePageTitle";
import { calcularImpactoPedidos, generarCsvImpacto } from "./order.helpers";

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
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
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

  const descargarCsv = () => {
    if (!resumen) return;
    const csv = generarCsvImpacto(reporteDetallado || resumen, impactoPersonal, perfil?.rol);
    const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = "orbika-impacto.csv";
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    URL.revokeObjectURL(url);
  };

  async function generarReportePeriodo(event) {
    if (event) event.preventDefault();
    if (DEMO_MODE || cargandoReporte) return;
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
    <section className="max-w-6xl mx-auto px-4 py-10 sm:py-14">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-8">
        <div className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-moss mb-2">Alimentos rescatados en Tacna</p>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-forest-deep">El impacto de ÓrbiKa</h1>
          <p className="text-ink-soft mt-3">Resumen acumulado calculado a partir de pedidos completados y sus datos históricos guardados.</p>
        </div>
        {!cargando && !error && resumen && (
          <button
            type="button"
            onClick={descargarCsv}
            className="self-start sm:self-auto px-4 py-2.5 rounded-xl border border-sage/60 bg-card text-forest-deep text-sm font-semibold hover:border-forest hover:bg-paper-warm transition-colors cursor-pointer shrink-0"
          >
            Descargar resumen CSV
          </button>
        )}
      </div>

      {cargando && <div role="status" className="py-16 text-center text-ink-soft">Cargando indicadores…</div>}
      {error && <StatePanel type="error" title="No se pudo cargar el impacto" description={error}
        actionLabel="Reintentar" onAction={() => setIntento((n) => n + 1)} />}

      {!cargando && !error && resumen && <>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {INDICADORES.map((item) => {
            const formato = item.format || formatoNumero;
            return <article key={item.key} className="bg-card border border-sage/40 rounded-2xl p-5 shadow-xs transition-transform duration-200 hover:-translate-y-0.5">
              <div className="w-10 h-10 rounded-xl bg-moss/10 text-forest flex items-center justify-center font-bold mb-4" aria-hidden="true">{item.icon}</div>
              <p className="font-serif text-3xl sm:text-4xl font-bold text-forest-deep">
                {formato.format(Number(resumen[item.key] || 0))}
              </p>
              <h2 className="text-sm font-semibold text-ink-soft mt-2">{item.label}</h2>
            </article>;
          })}
        </div>

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-4">
          <article className="bg-paper-warm border border-sage/40 rounded-2xl p-5">
            <h2 className="font-serif text-xl font-semibold text-forest-deep">Cobertura de peso</h2>
            <p className="text-sm text-ink-soft mt-1">
              {formatoNumero.format(Number(resumen.unidades_con_peso || 0))} unidades tienen peso histórico;
              {" "}{formatoNumero.format(Number(resumen.unidades_peso_desconocido || 0))} no lo tienen.
            </p>
          </article>
          <article className="bg-paper-warm border border-sage/40 rounded-2xl p-5">
            <h2 className="font-serif text-xl font-semibold text-forest-deep">Cobertura de precios</h2>
            <p className="text-sm text-ink-soft mt-1">
              {formatoNumero.format(Number(resumen.unidades_con_precio_historico || 0))} unidades conservan el precio original;
              {" "}{formatoNumero.format(Number(resumen.unidades_precio_desconocido || 0))} no tienen ese dato histórico.
            </p>
          </article>
        </div>

        <p className="text-xs text-ink-soft mt-6 max-w-4xl">
          Los kilogramos y el ahorro se estiman solo donde el pedido conserva peso y precio originales. Los pedidos cancelados o pendientes no cuentan. Los registros históricos sin esos datos se muestran como desconocidos y no se completan con valores actuales.
        </p>

        {/* CU-12: Generador de reporte detallado por período y categoría */}
        <section className="mt-8 bg-card border border-sage/40 rounded-2xl p-6 shadow-xs" aria-labelledby="reporte-periodo-titulo">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
            <div>
              <h2 id="reporte-periodo-titulo" className="font-serif text-2xl font-bold text-forest-deep">
                Generar reporte de impacto por período
              </h2>
              <p className="text-xs text-ink-soft mt-0.5">
                Consulta el desglose por categoría de alimento en un rango de fechas y exporta el reporte en CSV.
              </p>
            </div>
          </div>

          <form onSubmit={generarReportePeriodo} className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div>
              <label htmlFor="impacto-desde" className="block text-xs font-semibold uppercase text-ink-soft mb-1">
                Fecha inicial
              </label>
              <input
                id="impacto-desde"
                type="date"
                value={desde}
                onChange={(e) => setDesde(e.target.value)}
                className="border border-sage rounded-xl px-3 py-2 text-sm bg-white"
              />
            </div>
            <div>
              <label htmlFor="impacto-hasta" className="block text-xs font-semibold uppercase text-ink-soft mb-1">
                Fecha final
              </label>
              <input
                id="impacto-hasta"
                type="date"
                value={hasta}
                onChange={(e) => setHasta(e.target.value)}
                className="border border-sage rounded-xl px-3 py-2 text-sm bg-white"
              />
            </div>
            <button
              type="submit"
              disabled={cargandoReporte}
              className="px-4 py-2.5 rounded-xl bg-forest text-white text-sm font-semibold hover:bg-forest-deep transition-colors cursor-pointer"
            >
              {cargandoReporte ? "Generando…" : "Generar reporte detallado"}
            </button>
          </form>

          {errorReporte && (
            <p role="alert" className="text-sm text-terra mt-3 font-medium">
              {errorReporte}
            </p>
          )}

          {reporteDetallado && (
            <div className="mt-6 pt-5 border-t border-sage/30 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-serif text-lg font-bold text-forest-deep">
                  Resultados del reporte ({formatoNumero.format(Number(reporteDetallado.pedidos_completados || 0))} pedidos completados)
                </h3>
                <button
                  type="button"
                  onClick={descargarCsv}
                  className="text-xs font-bold text-moss hover:text-forest underline cursor-pointer"
                >
                  Exportar este reporte en CSV
                </button>
              </div>

              {Array.isArray(reporteDetallado.por_categoria) && reporteDetallado.por_categoria.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-sage/40 text-xs uppercase text-ink-soft">
                        <th className="py-2.5 pr-4">Categoría</th>
                        <th className="py-2.5 px-4">Pedidos</th>
                        <th className="py-2.5 px-4">Unidades</th>
                        <th className="py-2.5 px-4">Peso estimado</th>
                        <th className="py-2.5 pl-4 text-right">Ahorro estimado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sage/20">
                      {reporteDetallado.por_categoria.map((cat, idx) => (
                        <tr key={cat.categoria_id || idx}>
                          <td className="py-2.5 pr-4 font-semibold text-forest-deep">{cat.categoria}</td>
                          <td className="py-2.5 px-4">{formatoNumero.format(Number(cat.pedidos_completados || 0))}</td>
                          <td className="py-2.5 px-4">{formatoNumero.format(Number(cat.unidades_revalorizadas || 0))}</td>
                          <td className="py-2.5 px-4">{formatoKg.format(Number(cat.kilogramos_estimados || 0))} kg</td>
                          <td className="py-2.5 pl-4 text-right font-serif font-bold text-forest-deep">
                            {formatoDinero.format(Number(cat.ahorro_estimado || 0))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-ink-soft">
                  No se registraron pedidos completados en el período consultado.
                </p>
              )}
            </div>
          )}
        </section>

        {impactoPersonal && (
          <section className="mt-8 bg-card border border-sage/40 rounded-2xl p-6 shadow-xs" aria-labelledby="impacto-personal-titulo">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
              <div>
                <h2 id="impacto-personal-titulo" className="font-serif text-2xl font-bold text-forest-deep">
                  Tu impacto personal
                </h2>
                <p className="text-xs text-ink-soft mt-0.5">
                  {perfil?.rol === "vendedor"
                    ? "Calculado con tus ventas completadas y sus valores históricos guardados."
                    : "Calculado con tus compras completadas y sus valores históricos guardados."}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <div className="bg-paper-warm border border-sage/30 rounded-xl p-4">
                <p className="text-xs font-semibold text-ink-soft uppercase">Pedidos completados</p>
                <p className="font-serif text-2xl font-bold text-forest-deep mt-1">
                  {formatoNumero.format(impactoPersonal.pedidosCompletados)}
                </p>
              </div>
              <div className="bg-paper-warm border border-sage/30 rounded-xl p-4">
                <p className="text-xs font-semibold text-ink-soft uppercase">
                  {perfil?.rol === "vendedor" ? "Unidades colocadas" : "Unidades rescatadas"}
                </p>
                <p className="font-serif text-2xl font-bold text-forest-deep mt-1">
                  {formatoNumero.format(impactoPersonal.unidadesRevalorizadas)}
                </p>
              </div>
              <div className="bg-paper-warm border border-sage/30 rounded-xl p-4">
                <p className="text-xs font-semibold text-ink-soft uppercase">Peso estimado</p>
                <p className="font-serif text-2xl font-bold text-forest-deep mt-1">
                  {impactoPersonal.unidadesConPeso > 0
                    ? `${formatoKg.format(impactoPersonal.kilogramosEstimados)} kg`
                    : "Sin datos de peso"}
                </p>
              </div>
              <div className="bg-paper-warm border border-sage/30 rounded-xl p-4">
                <p className="text-xs font-semibold text-ink-soft uppercase">
                  {perfil?.rol === "vendedor" ? "Ahorro generado" : "Ahorro estimado"}
                </p>
                <p className="font-serif text-2xl font-bold text-forest-deep mt-1">
                  {impactoPersonal.unidadesConAhorro > 0
                    ? formatoDinero.format(impactoPersonal.ahorroEstimado)
                    : "Sin precio histórico"}
                </p>
              </div>
            </div>
          </section>
        )}
      </>}
    </section>
  );
}
