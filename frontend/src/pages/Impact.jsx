import { useEffect, useState } from "react";
import { api } from "../services/api";
import { DEMO_MODE } from "../services/marketplace";
import { StatePanel } from "../components/ui";
import { usePageTitle } from "../hooks/usePageTitle";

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
  const [resumen, setResumen] = useState(null);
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

  if (DEMO_MODE) {
    return <div className="max-w-4xl mx-auto px-4 py-12">
      <StatePanel type="info" title="Impacto disponible en el entorno real"
        description="La demostración usa pedidos ficticios sin snapshots históricos; por eso no muestra cifras de impacto." />
    </div>;
  }

  return (
    <section className="max-w-6xl mx-auto px-4 py-10 sm:py-14">
      <div className="max-w-3xl mb-8">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-moss mb-2">Alimentos rescatados en Tacna</p>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-forest-deep">El impacto de ÓrbiKa</h1>
        <p className="text-ink-soft mt-3">Resumen acumulado calculado a partir de pedidos completados y sus datos históricos guardados.</p>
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
      </>}
    </section>
  );
}
