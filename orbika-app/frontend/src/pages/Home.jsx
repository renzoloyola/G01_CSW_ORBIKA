import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import LandingHero from "../components/LandingHero";
import HowItWorks from "../components/HowItWorks";
import Testimonials from "../components/Testimonials";
import ProductCard from "../components/ProductCard";
import { usePageTitle } from "../hooks/usePageTitle";
import { DEMO_MODE, marketplace, mensajeError } from "../services/marketplace";
import { SkeletonGrid, StatePanel } from "../components/ui";

export default function Home() {
  usePageTitle("Dale una segunda oportunidad a los alimentos");
  const [destacados, setDestacados] = useState([]);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    marketplace.listarProductos()
      .then((data) => setDestacados(data.slice(0, 4)))
      .catch((err) => setError(mensajeError(err, "No se pudo cargar el catálogo.")))
      .finally(() => setCargando(false));
  }, []);

  return (
    <div className="min-w-0">
      {/* Portada Hero con escaparate interactivo animado */}
      <LandingHero />

      <section className="relative overflow-hidden border-y border-sage/20 bg-paper">
        <div className="absolute -top-28 -right-20 w-72 h-72 rounded-full bg-amber/10 blur-3xl pointer-events-none" />
        <div className="relative max-w-6xl mx-auto px-4 py-14 sm:py-16">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5 mb-8">
            <div>
              <span className="inline-flex items-center gap-2 text-[11px] font-bold text-moss uppercase tracking-[0.16em]">
                <span className="w-2 h-2 rounded-full bg-amber" />
                Oportunidades del día · Tacna
              </span>
              <h2 className="font-serif text-3xl sm:text-4xl font-bold text-forest-deep mt-2">
                Alimentos disponibles hoy
              </h2>
              <p className="text-ink-soft text-sm sm:text-base mt-2 max-w-xl leading-relaxed">
                Productos frescos y preparados de negocios tacneños a precios reducidos. Listos para ser rescatados hoy mismo.
              </p>
            </div>

            <Link
              to="/catalogo"
              className="group inline-flex shrink-0 items-center gap-3 rounded-full border border-forest/10 bg-forest py-1.5 pl-5 pr-1.5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(30,58,43,0.16)] transition-all hover:-translate-y-0.5 hover:bg-forest-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-moss focus-visible:ring-offset-2"
            >
              <span>Entrar al mercado</span>
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-amber text-forest-deep transition-transform duration-300 group-hover:rotate-12">
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                  <path d="M4 12h15m-6-6 6 6-6 6" />
                </svg>
              </span>
            </Link>
          </div>

          {cargando && <SkeletonGrid count={4} />}
          {error && <StatePanel type="error" title="Catálogo no disponible" description={error} />}
          {!cargando && !error && destacados.length === 0 && (
            <StatePanel
              type="empty"
              title="Aún no hay productos disponibles"
              description="Vuelve a consultar más adelante."
            />
          )}
          {!cargando && !error && destacados.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {destacados.map((producto) => (
                <ProductCard key={producto.id} producto={producto} />
              ))}
            </div>
          )}

        </div>
      </section>

      {/* Cómo funciona el rescate circular en 3 pasos */}
      <HowItWorks />

      {/* Espacio de testimonios y experiencias reales en Tacna */}
      {DEMO_MODE && <Testimonials />}

      {/* Banner final de llamado a la acción hacia el catálogo */}
      <section className="relative isolate overflow-hidden bg-forest py-16 text-paper sm:py-24">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-15 bg-[radial-gradient(#E7C77E_0.7px,transparent_0.7px)] [background-size:22px_22px]" />
        <div aria-hidden="true" className="pointer-events-none absolute -left-36 -top-32 h-96 w-96 rounded-full bg-amber/20 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-48 right-0 h-[30rem] w-[30rem] rounded-full bg-sage/20 blur-3xl" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 sm:gap-14 lg:grid-cols-2 lg:px-8">
          <div className="relative z-10">
            <span className="inline-flex -rotate-2 items-center gap-2 rounded-full border border-amber/40 bg-amber/10 px-4 py-2 text-xs font-bold uppercase tracking-[0.14em] text-amber">
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="m12 2 2.4 6.7L21 6l-2.7 6.6L25 15l-6.7 2.4L21 24l-6.6-2.7L12 28l-2.4-6.7L3 24l2.7-6.6L-1 15l6.7-2.4L3 6l6.6 2.7L12 2Z" transform="translate(0 -3) scale(.9)" />
              </svg>
              Tacna aprovecha mejor
            </span>
            <h2 className="mt-5 max-w-xl font-serif text-4xl font-bold leading-[1.03] text-white sm:text-5xl">
              Lo bueno del día
              <span className="block font-medium italic text-amber">no se queda esperando.</span>
            </h2>
            <p className="mt-5 max-w-lg text-sm leading-7 text-sage-pale sm:text-base">
              Explora ofertas de panaderías, minimarkets y productores del valle. Encuentra algo rico cerca de ti y dale una segunda oportunidad.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-4">
            <Link
              to="/catalogo"
              className="group inline-flex items-center gap-3 rounded-full bg-amber py-1.5 pl-6 pr-1.5 font-bold text-forest-deep shadow-[0_10px_28px_rgba(10,25,18,0.24)] transition-transform hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-forest"
            >
              <span>Descubrir ofertas</span>
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-forest text-amber transition-transform duration-300 group-hover:rotate-12">
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                  <path d="M4 12h15m-6-6 6 6-6 6" />
                </svg>
              </span>
            </Link>
              <span className="text-xs font-medium text-white/75">Ofertas locales, todos los días</span>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[500px]">
            <div aria-hidden="true" className="absolute inset-5 rotate-6 rounded-[48%_52%_42%_58%] bg-amber/20" />
            <div aria-hidden="true" className="absolute -left-2 top-8 z-20 -rotate-12 rounded-full border border-white/30 bg-forest-deep/80 px-4 py-2 text-xs font-bold uppercase tracking-wider text-amber shadow-lg backdrop-blur-sm sm:-left-5">
              Mercado de barrio
            </div>
            <svg viewBox="0 0 560 440" className="relative z-10 w-full drop-shadow-[0_24px_32px_rgba(10,25,18,0.3)]" role="img" aria-label="Ilustración de una canasta con frutas y verduras rescatadas">
              <path d="M73 227c13-91 95-162 196-162 102 0 183 71 197 162-15 119-90 180-196 180S88 346 73 227Z" fill="#DDE4D2" />
              <path d="M87 246c29-82 92-124 183-124s155 42 184 124" fill="none" stroke="#1E3A2B" strokeLinecap="round" strokeWidth="11" />
              <path d="M124 235h304l-27 153H151l-27-153Z" fill="#D98C2B" stroke="#152A1F" strokeLinejoin="round" strokeWidth="9" />
              <path d="M145 274h262m-250 39h238m-224 39h210" fill="none" stroke="#A85F24" strokeLinecap="round" strokeWidth="8" />
              <path d="M183 237c-9-56 12-110 48-122 31-10 50 23 43 70l-15 52" fill="#C1502E" stroke="#152A1F" strokeLinejoin="round" strokeWidth="8" />
              <path d="M207 126c-31-16-37-43-15-58 28 1 43 20 34 47m-4 0c-5-31 13-51 37-45 12 23 2 43-25 52" fill="#55734F" stroke="#152A1F" strokeLinejoin="round" strokeWidth="7" />
              <path d="M285 235c-3-69 27-118 64-117 32 1 41 39 22 86l-13 31" fill="#E7C77E" stroke="#152A1F" strokeLinejoin="round" strokeWidth="8" />
              <path d="M329 119c-13-25-3-46 21-49 21 15 22 36 4 57m-1 0c5-28 25-41 46-29 5 24-9 40-38 42" fill="#55734F" stroke="#152A1F" strokeLinejoin="round" strokeWidth="7" />
              <circle cx="390" cy="210" r="44" fill="#C1502E" stroke="#152A1F" strokeWidth="8" />
              <path d="M389 162c-4-22 8-35 27-32 10 18 3 33-18 42m-2-2c2-20 17-30 34-23 4 17-6 29-27 31" fill="#55734F" stroke="#152A1F" strokeLinejoin="round" strokeWidth="6" />
              <path d="M145 241h268" fill="none" stroke="#152A1F" strokeLinecap="round" strokeWidth="10" />
              <path d="M83 146c20-22 41-29 63-20m280 30c23 6 38 20 46 41" fill="none" stroke="#E7C77E" strokeLinecap="round" strokeWidth="7" strokeDasharray="2 16" />
              <path d="m459 91 10 18 20 3-15 14 4 20-19-10-18 10 4-20-15-14 20-3 9-18Z" fill="#D98C2B" stroke="#152A1F" strokeLinejoin="round" strokeWidth="5" />
              <circle cx="103" cy="93" r="7" fill="#C1502E" />
              <circle cx="478" cy="232" r="6" fill="#55734F" />
            </svg>
            <span className="absolute -bottom-1 right-3 z-20 rotate-3 rounded-[1rem_1rem_1rem_0.3rem] bg-card px-4 py-3 font-serif text-sm font-bold text-forest-deep shadow-lg sm:right-0">
              Fresco, local, aprovechado.
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
