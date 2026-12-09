import { useCallback, useEffect, useState } from "react";
import { DEMO_MODE, marketplace, mensajeError } from "../services/marketplace";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { METODOS_PAGO } from "./order.helpers";
import { Button, Badge, ConfirmModal, StatePanel } from "../components/ui";
import { usePageTitle } from "../hooks/usePageTitle";

const PLANES_DEFAULT = [
  {
    id: "mensual",
    nombre: "Plan Mensual",
    precio: 19.9,
    dias: 30,
    etiqueta: "Flexible",
    descripcion: "Destaca tus ofertas en el catálogo, obtén insignia verificada y estadísticas de ventas durante 30 días.",
  },
  {
    id: "trimestral",
    nombre: "Plan Trimestral",
    precio: 49.9,
    dias: 90,
    etiqueta: "Ahorra 16%",
    destacado: true,
    descripcion: "Tres meses de visibilidad prioritaria y reportes exportables con un 16% de ahorro.",
  },
  {
    id: "anual",
    nombre: "Plan Anual Circular",
    precio: 159.9,
    dias: 365,
    etiqueta: "Ahorra 33%",
    descripcion: "Un año completo impulsando el rescate de alimentos en Tacna con el mayor ahorro.",
  },
];

export default function PremiumPlan() {
  usePageTitle("Plan Premium ÓrbiKa");
  const { perfil, actualizarEstadoPremium } = useAuth();
  const { toast } = useToast();

  const [estado, setEstado] = useState(null);
  const [planSeleccionado, setPlanSeleccionado] = useState("trimestral");
  const [metodoPago, setMetodoPago] = useState("yape");
  const [cargando, setCargando] = useState(!DEMO_MODE);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [modalCancelarAbierto, setModalCancelarAbierto] = useState(false);

  const cargar = useCallback(async () => {
    if (DEMO_MODE) return;
    setCargando(true);
    setError("");
    try {
      const data = await marketplace.obtenerSuscripcion();
      setEstado(data);
    } catch (err) {
      setError(mensajeError(err, "No se pudo consultar el estado de tu suscripción."));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  async function activarSuscripcion(event) {
    event.preventDefault();
    if (ocupado || DEMO_MODE) return;
    setOcupado(true);
    setError("");
    try {
      const res = await marketplace.suscribirPremium({
        plan: planSeleccionado,
        metodoPago,
      });
      actualizarEstadoPremium(res.plan_premium);
      toast.success("¡Suscripción al Plan Premium activada con éxito!");
      await cargar();
    } catch (err) {
      const msg = mensajeError(err, "No se pudo activar la suscripción.");
      setError(msg);
      toast.error(msg);
    } finally {
      setOcupado(false);
    }
  }

  async function confirmarCancelacion() {
    if (ocupado || DEMO_MODE) return;
    setOcupado(true);
    try {
      const res = await marketplace.cancelarSuscripcion();
      actualizarEstadoPremium(res.plan_premium);
      setModalCancelarAbierto(false);
      toast.info("Tu suscripción al Plan Premium ha sido cancelada.");
      await cargar();
    } catch (err) {
      toast.error(mensajeError(err, "No se pudo cancelar la suscripción."));
    } finally {
      setOcupado(false);
    }
  }

  const esPremium = Boolean(estado?.plan_premium ?? perfil?.plan_premium);
  const suscripcionActiva = estado?.suscripcion_activa;

  return (
    <section className="max-w-5xl mx-auto px-4 py-10 sm:py-14">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div className="max-w-2xl">
          <span className="text-xs font-bold uppercase tracking-[0.18em] text-amber-deep">
            Membresía de Impacto Circular
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-forest-deep mt-1">
            Plan Premium ÓrbiKa
          </h1>
          <p className="text-ink-soft mt-2">
            Impulsa la visibilidad de tus productos con sello destacado en el catálogo, prioridad de aparición y herramientas avanzadas de gestión circular.
          </p>
        </div>

        <Badge variant={esPremium ? "warning" : "neutral"} size="md" className="self-start sm:self-auto font-bold">
          {esPremium ? "★ Plan Premium Activo" : "Plan Estándar"}
        </Badge>
      </div>

      {cargando && (
        <div role="status" className="py-16 text-center text-ink-soft">
          Cargando información de planes…
        </div>
      )}

      {error && (
        <div className="mb-6">
          <StatePanel
            type="error"
            title="Inconveniente con la suscripción"
            description={error}
            actionLabel="Reintentar"
            onAction={cargar}
          />
        </div>
      )}

      {!cargando && !error && (
        <>
          {esPremium && (
            <div className="bg-amber/15 border-2 border-amber/50 rounded-3xl p-6 mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-forest-deep">
                  Suscripción vigente
                </p>
                <h2 className="font-serif text-2xl font-bold text-forest-deep mt-1">
                  Tu cuenta cuenta con beneficios Premium activos
                </h2>
                {suscripcionActiva && (
                  <p className="text-sm text-ink-soft mt-1">
                    Modalidad: <strong className="capitalize">{suscripcionActiva.plan}</strong> · Precio: S/{" "}
                    {Number(suscripcionActiva.precio).toFixed(2)} · Vigente hasta{" "}
                    <strong>
                      {new Date(suscripcionActiva.fecha_fin).toLocaleDateString("es-PE", { dateStyle: "long" })}
                    </strong>
                  </p>
                )}
              </div>
              <Button
                variant="danger"
                size="sm"
                disabled={ocupado || DEMO_MODE}
                onClick={() => setModalCancelarAbierto(true)}
              >
                Cancelar suscripción
              </Button>
            </div>
          )}

          <form onSubmit={activarSuscripcion} className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5" role="radiogroup" aria-label="Planes disponibles">
              {PLANES_DEFAULT.map((plan) => {
                const activo = planSeleccionado === plan.id;
                return (
                  <div
                    key={plan.id}
                    onClick={() => { if (!ocupado && !DEMO_MODE) setPlanSeleccionado(plan.id); }}
                    className={`rounded-3xl p-6 border-2 transition-all flex flex-col justify-between ${
                      DEMO_MODE || ocupado ? "cursor-not-allowed opacity-75" : "cursor-pointer"
                    } ${
                      activo
                        ? "bg-card border-forest shadow-card -translate-y-0.5"
                        : "bg-paper-warm/70 border-sage/40 hover:border-moss/60"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="text-xs font-bold uppercase tracking-wider text-moss">
                          {plan.etiqueta}
                        </span>
                        <input
                          type="radio"
                          name="plan"
                          value={plan.id}
                          checked={activo}
                          disabled={ocupado || DEMO_MODE}
                          onChange={() => setPlanSeleccionado(plan.id)}
                          aria-label={plan.nombre}
                          className="accent-forest w-4 h-4"
                        />
                      </div>
                      <h2 className="font-serif text-2xl font-bold text-forest-deep">
                        {plan.nombre}
                      </h2>
                      <div className="mt-3 flex items-baseline gap-1.5">
                        <span className="font-serif text-3xl font-bold text-forest-deep">
                          S/ {plan.precio.toFixed(2)}
                        </span>
                        <span className="text-xs text-ink-soft">/ {plan.dias} días</span>
                      </div>
                      <p className="text-sm text-ink-soft mt-3 leading-relaxed">
                        {plan.descripcion}
                      </p>
                    </div>

                    <ul className="mt-5 pt-4 border-t border-sage/30 space-y-2 text-xs text-forest-deep font-medium">
                      <li>✓ Sello «★ Destacado» en tus publicaciones</li>
                      <li>✓ Mayor visibilidad en el catálogo local</li>
                      <li>✓ Panel completo de estadísticas y exportación</li>
                    </ul>
                  </div>
                );
              })}
            </div>

            <div className="bg-card border border-sage/40 rounded-3xl p-6 shadow-xs flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="w-full sm:max-w-xs">
                <label htmlFor="metodo-pago-premium" className="block text-xs font-semibold uppercase text-ink-soft mb-1.5">
                  Método de pago preferido
                </label>
                <select
                  id="metodo-pago-premium"
                  value={metodoPago}
                  onChange={(e) => setMetodoPago(e.target.value)}
                  disabled={ocupado || DEMO_MODE}
                  className="w-full border border-sage rounded-xl px-3.5 py-2.5 bg-white text-sm"
                >
                  {METODOS_PAGO.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <Button
                type="submit"
                variant="amber"
                size="lg"
                loading={ocupado}
                disabled={DEMO_MODE}
              >
                {esPremium ? "Cambiar o renovar Plan Premium" : "Suscribirme al Plan Premium"}
              </Button>
            </div>
          </form>
        </>
      )}

      <ConfirmModal
        isOpen={modalCancelarAbierto}
        onClose={() => { if (!ocupado) setModalCancelarAbierto(false); }}
        onConfirm={confirmarCancelacion}
        title="Cancelar Plan Premium"
        message="¿Deseas cancelar tu suscripción activa al Plan Premium? Tus publicaciones volverán a la visualización estándar."
        confirmLabel="Confirmar cancelación"
        cancelLabel="Conservar plan"
        variant="danger"
        loading={ocupado}
      />
    </section>
  );
}
