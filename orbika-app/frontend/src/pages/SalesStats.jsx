import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { DEMO_MODE, marketplace, mensajeError } from "../services/marketplace";
import { Button, StatePanel } from "../components/ui";
import { usePageTitle } from "../hooks/usePageTitle";
import { fechaLimaInput } from "./order.helpers";

const formatoMoneda = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
  minimumFractionDigits: 2,
});

export default function SalesStats() {
  usePageTitle("Estadísticas de ventas");
  const hoy = fechaLimaInput();
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [stats, setStats] = useState(null);
  const [cargando, setCargando] = useState(!DEMO_MODE);
  const [error, setError] = useState("");
  const solicitudRef = useRef(0);

  const cargar = useCallback(async (filtros = {}) => {
    if (DEMO_MODE) return;
    const actual = ++solicitudRef.current;
    setCargando(true);
    setError("");
    try {
      const data = await marketplace.obtenerEstadisticasVentas(filtros);
      if (actual === solicitudRef.current) setStats(data);
    } catch (err) {
      if (actual === solicitudRef.current) {
        setError(mensajeError(err, "No se pudieron cargar las estadísticas de ventas."));
      }
    } finally {
      if (actual === solicitudRef.current) setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar();
    return () => { solicitudRef.current++; };
  }, [cargar]);

  function aplicarPeriodo(event) {
    event.preventDefault();
    if (desde && hasta && hasta < desde) {
      setError("La fecha final no puede ser anterior a la fecha inicial.");
      return;
    }
    cargar({
      ...(desde ? { desde } : {}),
      ...(hasta ? { hasta } : {}),
    });
  }

  function exportarCsv() {
    if (!stats) return;
    const filas = [
      ["producto_id", "nombre", "pedidos_completados", "unidades_vendidas", "ingresos_pen", "kilogramos_rescatados"],
      ...(stats.productos || []).map((p) => [
        p.producto_id,
        `"${String(p.nombre || "").replace(/"/g, '""')}"`,
        Number(p.pedidos_completados || 0),
        Number(p.unidades_vendidas || 0),
        Number(p.ingresos || 0).toFixed(2),
        Number(p.kilogramos || 0),
      ]),
    ];
    const csv = filas.map((f) => f.join(",")).join("\n");
    const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "orbika-estadisticas-ventas.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="max-w-6xl mx-auto px-4 py-10 sm:py-14">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <span className="text-xs font-bold uppercase tracking-[0.18em] text-moss">
            Analítica del Comercio
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-forest-deep mt-1">
            Estadísticas de ventas
          </h1>
          <p className="text-ink-soft mt-2 max-w-2xl">
            Analiza el rendimiento de tus publicaciones, ingresos por pedidos completados, unidades rescatadas y calificación de tus clientes.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            to="/mis-pedidos"
            className="px-4 py-2.5 rounded-xl border border-sage/60 bg-paper-warm text-forest-deep text-sm font-semibold hover:bg-sage/30 transition-colors"
          >
            Ver pedidos
          </Link>
          {stats && (
            <Button variant="secondary" size="sm" onClick={exportarCsv}>
              Exportar ventas CSV
            </Button>
          )}
        </div>
      </div>

      {/* Filtro por rango de fechas */}
      <form
        onSubmit={aplicarPeriodo}
        className="bg-card border border-sage/40 rounded-2xl p-4 sm:p-5 mb-8 flex flex-col sm:flex-row sm:items-end gap-4 shadow-xs"
      >
        <div>
          <label htmlFor="stats-desde" className="block text-xs font-semibold uppercase text-ink-soft mb-1">
            Desde
          </label>
          <input
            id="stats-desde"
            type="date"
            value={desde}
            max={hoy}
            onChange={(e) => {
              const nuevaDesde = e.target.value;
              setDesde(nuevaDesde);
              if (nuevaDesde && hasta && nuevaDesde > hasta) setHasta(nuevaDesde);
            }}
            className="border border-sage rounded-xl px-3 py-2 text-sm bg-white"
          />
        </div>
        <div>
          <label htmlFor="stats-hasta" className="block text-xs font-semibold uppercase text-ink-soft mb-1">
            Hasta
          </label>
          <input
            id="stats-hasta"
            type="date"
            value={hasta}
            min={desde || undefined}
            max={hoy}
            onChange={(e) => setHasta(e.target.value)}
            className="border border-sage rounded-xl px-3 py-2 text-sm bg-white"
          />
        </div>
        <div className="flex gap-2">
          <Button type="submit" size="sm" disabled={DEMO_MODE}>
            Filtrar período
          </Button>
          {(desde || hasta) && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setDesde("");
                setHasta("");
                cargar();
              }}
            >
              Limpiar
            </Button>
          )}
        </div>
      </form>

      {DEMO_MODE && (
        <StatePanel
          type="info"
          title="Estadísticas disponibles en el entorno real"
          description="La demostración usa datos ficticios de solo lectura y no calcula analíticas de ventas."
        />
      )}

      {cargando && (
        <div role="status" className="py-16 text-center text-ink-soft">
          Calculando estadísticas de ventas…
        </div>
      )}

      {error && (
        <StatePanel
          type="error"
          title="No se pudieron cargar las estadísticas"
          description={error}
          actionLabel="Reintentar"
          onAction={() => cargar({ ...(desde ? { desde } : {}), ...(hasta ? { hasta } : {}) })}
        />
      )}

      {!cargando && !error && stats && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <article className="bg-card border border-sage/40 rounded-2xl p-5 shadow-xs">
              <p className="text-xs font-semibold uppercase text-ink-soft">Ingresos completados</p>
              <p className="font-serif text-3xl font-bold text-forest-deep mt-2">
                {formatoMoneda.format(Number(stats.ingresos_totales || 0))}
              </p>
              <p className="text-xs text-moss mt-1 font-medium">
                {Number(stats.pedidos_completados || 0)} pedidos completados ({Number(stats.tasa_conversion_pct || 0)}% efectividad)
              </p>
            </article>

            <article className="bg-card border border-sage/40 rounded-2xl p-5 shadow-xs">
              <p className="text-xs font-semibold uppercase text-ink-soft">Unidades vendidas</p>
              <p className="font-serif text-3xl font-bold text-forest-deep mt-2">
                {Number(stats.unidades_vendidas || 0)} unid.
              </p>
              <p className="text-xs text-ink-soft mt-1">
                ~{Number(stats.kilogramos_rescatados || 0)} kg de alimentos rescatados
              </p>
            </article>

            <article className="bg-card border border-sage/40 rounded-2xl p-5 shadow-xs">
              <p className="text-xs font-semibold uppercase text-ink-soft">Estado de pedidos</p>
              <p className="font-serif text-3xl font-bold text-forest-deep mt-2">
                {Number(stats.pedidos_totales || 0)} total
              </p>
              <p className="text-xs text-ink-soft mt-1">
                {Number(stats.pedidos_activos || 0)} en curso · {Number(stats.pedidos_cancelados || 0)} cancelados
              </p>
            </article>

            <article className="bg-card border border-sage/40 rounded-2xl p-5 shadow-xs">
              <p className="text-xs font-semibold uppercase text-ink-soft">Reputación del negocio</p>
              <p className="font-serif text-3xl font-bold text-forest-deep mt-2">
                {stats.calificacion_promedio != null ? `★ ${Number(stats.calificacion_promedio).toFixed(1)}` : "Sin reseñas"}
              </p>
              <p className="text-xs text-ink-soft mt-1">
                {Number(stats.total_calificaciones || 0)} calificaciones recibidas
              </p>
            </article>
          </div>

          <div className="bg-card border border-sage/40 rounded-2xl p-6 shadow-xs">
            <h2 className="font-serif text-2xl font-bold text-forest-deep mb-4">
              Rendimiento por producto
            </h2>
            {(!stats.productos || stats.productos.length === 0) ? (
              <p className="text-sm text-ink-soft py-4">
                Aún no hay ventas completadas en el período seleccionado.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-sage/40 text-xs uppercase text-ink-soft">
                      <th className="py-3 pr-4">Producto</th>
                      <th className="py-3 px-4">Pedidos completados</th>
                      <th className="py-3 px-4">Unidades</th>
                      <th className="py-3 px-4">Peso estimado</th>
                      <th className="py-3 pl-4 text-right">Ingresos</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sage/20">
                    {stats.productos.map((prod) => (
                      <tr key={prod.producto_id}>
                        <td className="py-3 pr-4 font-semibold text-forest-deep">{prod.nombre}</td>
                        <td className="py-3 px-4">{prod.pedidos_completados}</td>
                        <td className="py-3 px-4">{prod.unidades_vendidas}</td>
                        <td className="py-3 px-4">{Number(prod.kilogramos || 0)} kg</td>
                        <td className="py-3 pl-4 text-right font-serif font-bold text-forest-deep">
                          {formatoMoneda.format(Number(prod.ingresos || 0))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
