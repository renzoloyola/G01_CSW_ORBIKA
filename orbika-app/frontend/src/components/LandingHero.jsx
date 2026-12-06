import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

const showcaseSlides = [
  {
    id: "pan",
    category: "Panadería · Pocollay",
    title: "Pan recién hecho para compartir",
    description: "Bolsa surtida del día",
    image: "https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=1200&q=85",
    imageAlt: "Panes artesanales recién horneados",
    discount: "-50%",
    stock: "2 bolsas de ejemplo",
    price: "S/ 4.50",
    originalPrice: "S/ 9.00",
    savings: "S/ 4.50 menos",
  },
  {
    id: "huerto",
    category: "Huerto local · Tacna",
    title: "Una canasta llena de temporada",
    description: "Verduras frescas del día",
    image: "https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=1200&q=85",
    imageAlt: "Ensalada fresca con verduras de temporada",
    discount: "-40%",
    stock: "Cosecha de ejemplo",
    price: "S/ 6.00",
    originalPrice: "S/ 10.00",
    savings: "S/ 4.00 menos",
  },
  {
    id: "fruta",
    category: "Frutas · Tacna",
    title: "Fruta madura, lista para disfrutar",
    description: "Selección de fruta de estación",
    image: "https://images.unsplash.com/photo-1464965911861-746a04b4bca6?auto=format&fit=crop&w=1200&q=85",
    imageAlt: "Fresas frescas de temporada",
    discount: "-35%",
    stock: "Selección de ejemplo",
    price: "S/ 5.20",
    originalPrice: "S/ 8.00",
    savings: "S/ 2.80 menos",
  },
  {
    id: "comida",
    category: "Cocina local · Tacna",
    title: "Un almuerzo rico, sin desperdicio",
    description: "Preparación del día",
    image: "https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=1200&q=85",
    imageAlt: "Plato preparado con ingredientes frescos",
    discount: "-30%",
    stock: "Plato de ejemplo",
    price: "S/ 8.40",
    originalPrice: "S/ 12.00",
    savings: "S/ 3.60 menos",
  },
];

export default function LandingHero() {
  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocusWithin, setIsFocusWithin] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const slide = showcaseSlides[activeSlide];
  const autoRotate = !isPaused && !isHovered && !isFocusWithin && !prefersReducedMotion;

  useEffect(() => {
    const mediaQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!mediaQuery) return undefined;

    const updatePreference = () => setPrefersReducedMotion(mediaQuery.matches);
    updatePreference();
    mediaQuery.addEventListener?.("change", updatePreference);
    return () => mediaQuery.removeEventListener?.("change", updatePreference);
  }, []);

  useEffect(() => {
    if (!autoRotate) return undefined;

    const timer = window.setInterval(() => {
      setActiveSlide((current) => (current + 1) % showcaseSlides.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [autoRotate]);

  function moveSlide(direction) {
    setActiveSlide((current) => (
      current + direction + showcaseSlides.length
    ) % showcaseSlides.length);
  }

  return (
    <section
      className="relative isolate min-h-[760px] overflow-hidden border-b border-forest-deep bg-forest text-paper sm:min-h-[700px] lg:min-h-[600px]"
      role="region"
      aria-roledescription="carrusel"
      aria-label="Escaparate de ofertas ilustrativas de ÓrbiKa"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocusCapture={() => setIsFocusWithin(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setIsFocusWithin(false);
        }
      }}
    >
      <img
        key={slide.id}
        src={slide.image}
        alt={slide.imageAlt}
        className="carousel-image-reveal absolute inset-0 h-full w-full object-cover object-center"
      />
      <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-b from-forest-deep/75 via-forest-deep/75 to-forest-deep/95 lg:bg-gradient-to-r lg:from-forest-deep/95 lg:via-forest-deep/75 lg:to-forest-deep/20" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-15 bg-[radial-gradient(#E7C77E_0.7px,transparent_0.7px)] [background-size:22px_22px]" />

      <button
        type="button"
        className="absolute right-4 top-4 z-20 inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/35 bg-forest-deep/60 text-white shadow-sm backdrop-blur-sm transition-colors hover:bg-forest-deep/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber disabled:cursor-not-allowed disabled:opacity-50 sm:right-6 sm:top-6"
        onClick={() => setIsPaused((paused) => !paused)}
        disabled={prefersReducedMotion}
        aria-label={
          prefersReducedMotion
            ? "Carrusel detenido por preferencia de movimiento reducido"
            : isPaused
              ? "Reanudar carrusel"
              : "Pausar carrusel"
        }
        title={
          prefersReducedMotion
            ? "Movimiento reducido activado"
            : isPaused
              ? "Reanudar carrusel"
              : "Pausar carrusel"
        }
      >
        {isPaused ? (
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M8 5v14l11-7z" />
          </svg>
        ) : (
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M7 5h4v14H7zm6 0h4v14h-4z" />
          </svg>
        )}
      </button>

      <div className="relative z-10 mx-auto grid min-h-[760px] max-w-7xl items-center gap-8 px-5 pb-24 pt-16 sm:min-h-[700px] sm:px-12 lg:min-h-[600px] lg:grid-cols-12 lg:gap-12 lg:px-16 lg:py-16">
        <div className="lg:col-span-7">
          <span className="inline-flex items-center gap-2 rounded-full border border-amber/35 bg-amber/15 px-3.5 py-2 text-xs font-bold uppercase tracking-[0.13em] text-amber shadow-sm backdrop-blur-sm">
            <span className="h-2 w-2 rounded-full bg-amber" />
            Un mercado vivo en Tacna
          </span>

          <h1 className="mt-5 max-w-2xl font-serif text-[2.7rem] font-bold leading-[1.02] tracking-tight text-white sm:text-6xl lg:text-[4.35rem]">
            Rescata lo bueno.
            <span className="mt-1 block font-medium italic text-amber">Disfruta el ahorro.</span>
          </h1>

          <p className="mt-5 max-w-xl text-sm leading-7 text-sage-pale sm:text-base lg:text-lg">
            Encuentra alimentos de panaderías, huertos y tiendas de barrio. Buenos productos, precios especiales y menos desperdicio para nuestra comunidad.
          </p>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Link
              to="/catalogo"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-amber px-6 py-3.5 font-bold text-forest-deep shadow-[0_8px_24px_rgba(217,140,43,0.24)] transition-all hover:-translate-y-0.5 hover:bg-amber-deep hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-forest"
            >
              <span>Explorar alimentos</span>
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </Link>
            <Link
              to="/registrarse"
              className="inline-flex items-center justify-center gap-2 rounded-full border border-white/35 bg-forest-deep/50 px-5 py-3.5 font-semibold text-white backdrop-blur-sm transition-colors hover:border-white/60 hover:bg-forest-deep/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber"
            >
              Vender excedentes de mi negocio
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </Link>
          </div>

          <div className="mt-7 flex flex-wrap gap-x-5 gap-y-3 text-xs font-medium text-white/90">
            <span className="inline-flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-moss/80 text-white">✓</span>
              Negocios de Tacna
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-moss/80 text-white">✓</span>
              Ahorro que se disfruta
            </span>
          </div>
        </div>

        <aside className="relative lg:col-span-5 lg:justify-self-end">
          <div className="absolute -right-3 -top-4 z-10 rotate-6 rounded-full bg-terra px-4 py-2 text-sm font-bold text-white shadow-lg sm:-right-5 sm:-top-5 sm:text-base">
            {slide.discount} OFF
          </div>
          <div className="rounded-[2rem_2rem_2rem_0.65rem] border border-white/25 bg-forest-deep/55 p-5 text-white shadow-[0_18px_55px_rgba(10,25,18,0.28)] backdrop-blur-md sm:p-6">
            <span className="inline-flex rounded-full bg-card/95 px-3 py-1.5 text-xs font-bold text-forest-deep shadow-sm">
              {slide.category}
            </span>
            <h2 className="mt-4 font-serif text-2xl font-bold leading-tight sm:text-3xl">
              {slide.title}
            </h2>
            <p className="mt-1 text-sm text-white/80">{slide.description}</p>
            <div className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-2">
              <span className="font-serif text-3xl font-bold sm:text-4xl">{slide.price}</span>
              <span className="text-sm text-white/70 line-through">{slide.originalPrice}</span>
              <span className="rounded-full bg-amber px-3 py-1.5 text-xs font-bold text-forest-deep">
                Ahorras {slide.savings.replace(" menos", "")}
              </span>
            </div>
            <p className="mt-3 text-[10px] text-white/70">
              Oferta referencial · {slide.stock}
            </p>
          </div>
        </aside>
      </div>

      <div className="absolute inset-x-4 bottom-4 z-20 flex items-center justify-between lg:hidden">
        <button
          type="button"
          className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-card/90 text-forest-deep shadow-md transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber"
          onClick={() => moveSlide(-1)}
          aria-label="Ver oferta anterior"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
        <div className="flex items-center gap-2 rounded-full border border-white/20 bg-forest-deep/60 px-3 py-2 backdrop-blur-sm" role="group" aria-label="Seleccionar imagen del carrusel">
          {showcaseSlides.map((item, index) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveSlide(index)}
              className={`h-2.5 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber ${
                index === activeSlide ? "w-7 bg-amber" : "w-2.5 bg-white/70 hover:bg-white"
              }`}
              aria-label={`Mostrar imagen ${index + 1}: ${item.category}`}
              aria-current={index === activeSlide ? "true" : undefined}
            />
          ))}
        </div>
        <button
          type="button"
          className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-card/90 text-forest-deep shadow-md transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber"
          onClick={() => moveSlide(1)}
          aria-label="Ver oferta siguiente"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      </div>

      <div className="absolute left-6 top-1/2 z-20 hidden -translate-y-1/2 lg:block">
        <button
          type="button"
          className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/35 bg-forest-deep/50 text-white shadow-md backdrop-blur-sm transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber"
          onClick={() => moveSlide(-1)}
          aria-label="Ver oferta anterior"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
      </div>
      <div className="absolute right-6 top-1/2 z-20 hidden -translate-y-1/2 lg:block">
        <button
          type="button"
          className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/35 bg-forest-deep/50 text-white shadow-md backdrop-blur-sm transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber"
          onClick={() => moveSlide(1)}
          aria-label="Ver oferta siguiente"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      </div>

      <div className="absolute bottom-5 left-1/2 z-20 hidden -translate-x-1/2 items-center gap-2 lg:flex" role="group" aria-label="Seleccionar imagen del carrusel">
        {showcaseSlides.map((item, index) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveSlide(index)}
            className={`h-2.5 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber focus-visible:ring-offset-2 focus-visible:ring-offset-forest ${
              index === activeSlide ? "w-7 bg-amber" : "w-2.5 bg-white/70 hover:bg-white"
            }`}
            aria-label={`Mostrar imagen ${index + 1}: ${item.category}`}
            aria-current={index === activeSlide ? "true" : undefined}
          />
        ))}
        <span className="ml-1 text-[10px] font-mono font-semibold tracking-wider text-white/80" aria-hidden="true">
          {String(activeSlide + 1).padStart(2, "0")} / {String(showcaseSlides.length).padStart(2, "0")}
        </span>
      </div>
    </section>
  );
}
