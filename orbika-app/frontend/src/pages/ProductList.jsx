import { useEffect, useState, useMemo, useRef } from "react";
import { marketplace, mensajeError } from "../services/marketplace";
import ProductCard from "../components/ProductCard";
import { serializarFiltros } from "./product.helpers";
import { Button, Badge, Modal, StatePanel, SkeletonGrid } from "../components/ui";
import { usePageTitle } from "../hooks/usePageTitle";
const filtrosIniciales = {
  busqueda: "",
  categoriaId: "",
  zona: "",
  maxPrecio: "",
  orden: "recientes",
};

export default function ProductList() {
  usePageTitle("Catálogo de alimentos");
  const [productos, setProductos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [filtros, setFiltros] = useState(filtrosIniciales);
  const [aplicados, setAplicados] = useState(filtrosIniciales);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [errorCategorias, setErrorCategorias] = useState("");
  const [reintento, setReintento] = useState(0);
  const solicitud = useRef(0);
  const [modalFiltrosAbierto, setModalFiltrosAbierto] = useState(false);

  useEffect(() => {
    let vigente = true;
    setErrorCategorias("");
    marketplace.listarCategorias().then((datos) => { if (vigente) setCategorias(datos); })
      .catch((err) => { if (vigente) setErrorCategorias(mensajeError(err, "No se pudieron cargar las categorías.")); });
    return () => { vigente = false; };
  }, [reintento]);

  function cargarCatalogo() {
    const actual = ++solicitud.current;
    setCargando(true);
    setError("");
    marketplace.listarProductos(serializarFiltros(aplicados))
      .then((datos) => { if (actual === solicitud.current) setProductos(datos); })
      .catch((err) => {
        if (actual !== solicitud.current) return;
        setProductos([]);
        setError(mensajeError(err, "No se pudo cargar el catálogo."));
      })
      .finally(() => { if (actual === solicitud.current) setCargando(false); });
  }

  useEffect(() => {
    cargarCatalogo();
    return () => { solicitud.current++; };
  }, [aplicados, reintento]);

  function cambiar(event) {
    const { name, value } = event.target;
    setFiltros((actual) => ({ ...actual, [name]: value }));
  }

  function aplicarFiltros(event) {
    if (event) event.preventDefault();
    setAplicados(filtros);
    setModalFiltrosAbierto(false);
  }

  function limpiarFiltros() {
    setFiltros(filtrosIniciales);
    setAplicados(filtrosIniciales);
    setModalFiltrosAbierto(false);
  }

  function seleccionarCategoria(catId) {
    const categoriaId = String(catId);
    setFiltros((actual) => ({ ...actual, categoriaId }));
    setAplicados((actual) => ({ ...actual, categoriaId }));
  }

  const cantidadFiltrosActivos = useMemo(() => {
    let count = 0;
    if (aplicados.busqueda?.trim()) count++;
    if (aplicados.categoriaId) count++;
    if (aplicados.zona?.trim()) count++;
    if (aplicados.maxPrecio) count++;
    return count;
  }, [aplicados]);

  return (
    <div className="min-w-0">
      <section className="relative overflow-hidden border-b border-sage/30 bg-paper-warm text-forest-deep">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-20 bg-[radial-gradient(#8B9A74_0.7px,transparent_0.7px)] [background-size:20px_20px]" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-32 h-80 w-80 rounded-[45%_55%_60%_40%] bg-amber/20 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-36 left-[30%] h-72 w-72 rounded-full bg-sage/25 blur-3xl" />
        <div className="relative mx-auto flex max-w-6xl items-end justify-between gap-8 px-4 pb-16 pt-10 sm:pb-20 sm:pt-12">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-moss/15 bg-card/80 px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.13em] text-forest shadow-sm">
              <span className="h-2 w-2 rounded-full bg-terra" />
              Mercado circular · Tacna
            </span>
            <h1 className="mt-3 font-serif text-3xl font-bold tracking-tight text-forest-deep sm:text-4xl lg:text-5xl">
              Catálogo de alimentos
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-soft sm:text-base">
              Encuentra y rescata alimentos en perfecto estado a precios reducidos, publicados por comercios de la ciudad.
            </p>
          </div>
          <div className="hidden shrink-0 items-center gap-3 rounded-full border border-sage/40 bg-card/80 px-4 py-3 shadow-sm md:flex">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-amber/25 text-forest">
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M12 21c-4-2-7-6-7-10a7 7 0 0 1 14 0c0 4-3 8-7 10Z" />
                <path d="M12 11v6" />
              </svg>
            </span>
            <span>
              <span className="block text-sm font-semibold text-forest-deep">Compra local</span>
              <span className="block text-xs text-ink-soft">Rescata alimentos de Tacna</span>
            </span>
          </div>
        </div>
      </section>

      {/* Contenedor de filtros y productos */}
      <div id="catalogo-alimentos" className="max-w-6xl mx-auto px-4 -mt-7 pb-10 relative z-10">
        {/* Barra superior de Búsqueda y Botón Filtros Móvil */}
        <div className="bg-card border border-white/80 rounded-3xl p-4 sm:p-6 shadow-xl shadow-forest/10 mb-8">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="font-serif text-xl sm:text-2xl font-bold text-forest-deep">
                Encuentra tu próxima oportunidad
              </h2>
              <p className="text-xs sm:text-sm text-ink-soft mt-1">
                Busca por alimento, zona o precio.
              </p>
            </div>
            <span className="hidden sm:inline-flex items-center gap-2 rounded-full bg-sage/25 text-forest px-3 py-1.5 text-xs font-semibold shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-moss" />
              Ofertas de Tacna
            </span>
          </div>

          <form onSubmit={aplicarFiltros} className="flex flex-col gap-3">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-ink-soft/50">
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                </span>
                <input
                  type="search"
                  name="busqueda"
                  value={filtros.busqueda}
                  onChange={cambiar}
                  placeholder="Buscar productos (ej. pan, yogurt, paltas)…"
                  className="w-full pl-9 pr-4 py-3 bg-white border border-sage/50 rounded-xl text-sm placeholder:text-ink-soft/50 focus:outline-none focus:ring-2 focus:ring-moss/30 focus:border-moss transition-shadow"
                  aria-label="Buscar producto por nombre"
                />
              </div>

              {/* Botón Filtros en Móvil */}
              <span className="lg:hidden">
                <button
                  type="button"
                  onClick={() => setModalFiltrosAbierto(true)}
                  className="flex items-center gap-1.5 bg-paper-warm border border-sage/60 text-forest-deep px-3 py-2.5 rounded-xl text-sm font-semibold hover:bg-sage/30 transition-colors focus-visible:ring-2 focus-visible:ring-moss focus:outline-none shrink-0"
                  aria-label="Abrir panel de filtros"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
                  </svg>
                  <span>Filtros</span>
                  {cantidadFiltrosActivos > 0 && (
                    <span className="bg-forest text-white text-[11px] font-bold w-5 h-5 rounded-full flex items-center justify-center">
                      {cantidadFiltrosActivos}
                    </span>
                  )}
                </button>
              </span>

              <span className="hidden lg:inline-flex">
                <Button
                  type="submit"
                  variant="primary"
                  className="rounded-xl px-6"
                >
                  Buscar
                </Button>
              </span>

              <span className="lg:hidden">
                <Button
                  type="submit"
                  variant="primary"
                  className="!px-3 shrink-0"
                  aria-label="Buscar productos"
                  title="Buscar productos"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                </Button>
              </span>
            </div>

            {/* Filtros integrados en Escritorio */}
            <div className="hidden lg:grid grid-cols-4 gap-3 pt-3 border-t border-sage/20">
              <div>
                <label className="block text-[11px] font-semibold text-ink-soft uppercase mb-1">
                  Categoría
                </label>
                <select
                  name="categoriaId"
                  value={filtros.categoriaId}
                  onChange={(event) => seleccionarCategoria(event.target.value)}
                  className="w-full bg-white border border-sage/50 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-moss/30 focus:border-moss"
                >
                  <option value="">Todas las categorías</option>
                  {categorias.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-ink-soft uppercase mb-1">
                  Zona / Distrito
                </label>
                <input
                  type="text"
                  name="zona"
                  value={filtros.zona}
                  onChange={cambiar}
                  placeholder="Ej. Cercado, Pocollay"
                  className="w-full bg-white border border-sage/50 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-moss/30 focus:border-moss"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-ink-soft uppercase mb-1">
                  Precio máximo (S/)
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  name="maxPrecio"
                  value={filtros.maxPrecio}
                  onChange={cambiar}
                  placeholder="Sin límite"
                  className="w-full bg-white border border-sage/50 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-moss/30 focus:border-moss"
                />
              </div>

              <div className="flex items-end gap-2">
                <Button
                  type="submit"
                  variant="primary"
                  fullWidth
                >
                  Aplicar filtros
                </Button>

                {cantidadFiltrosActivos > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={limpiarFiltros}
                    title="Restablecer todos los filtros"
                    className="shrink-0"
                  >
                    Limpiar
                  </Button>
                )}
              </div>
            </div>

            {/* Chips rápidos de categorías */}
            {categorias.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto pt-3 pb-1 text-xs no-scrollbar">
                <span className="text-ink-soft/70 font-semibold shrink-0 mr-1 hidden sm:inline">
                  Categorías:
                </span>
                <button
                  type="button"
                  onClick={() => seleccionarCategoria("")}
                  aria-pressed={!aplicados.categoriaId}
                  className={`px-3.5 py-1.5 rounded-full border transition-all shrink-0 font-semibold ${
                    !aplicados.categoriaId
                      ? "bg-forest text-white border-forest shadow-sm"
                      : "bg-paper-warm border-sage/50 text-forest-deep hover:bg-sage/30 hover:border-moss/40"
                  }`}
                >
                  Todas
                </button>
                {categorias.map((c) => {
                  const activa = aplicados.categoriaId === String(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => seleccionarCategoria(c.id)}
                      aria-pressed={activa}
                      className={`px-3.5 py-1.5 rounded-full border transition-all shrink-0 font-semibold ${
                        activa
                          ? "bg-forest text-white border-forest shadow-sm"
                          : "bg-paper-warm border-sage/50 text-forest-deep hover:bg-sage/30 hover:border-moss/40"
                      }`}
                    >
                      {c.nombre}
                    </button>
                  );
                })}
              </div>
            )}
          </form>
        </div>

        {/* Modal Accesible de Filtros Móviles */}
        <Modal
          isOpen={modalFiltrosAbierto}
          onClose={() => setModalFiltrosAbierto(false)}
          title="Filtrar catálogo"
          description="Ajusta tus preferencias para encontrar productos cercanos."
        >
          <form onSubmit={aplicarFiltros} className="space-y-4 mt-2">
            <div>
              <label className="block text-xs font-semibold text-ink-soft uppercase mb-1">
                Buscar por nombre
              </label>
              <input
                type="text"
                name="busqueda"
                value={filtros.busqueda}
                onChange={cambiar}
                placeholder="Nombre del alimento…"
                className="w-full border border-sage/50 rounded-xl px-3 py-2.5 bg-white focus:outline-none focus:ring-2 focus:ring-moss/30 focus:border-moss"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-soft uppercase mb-1">
                Categoría
              </label>
              <select
                name="categoriaId"
                value={filtros.categoriaId}
                onChange={cambiar}
                className="w-full border border-sage/50 rounded-xl px-3 py-2.5 bg-white focus:outline-none focus:ring-2 focus:ring-moss/30 focus:border-moss"
              >
                <option value="">Todas las categorías</option>
                {categorias.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-soft uppercase mb-1">
                Zona o distrito
              </label>
              <input
                type="text"
                name="zona"
                value={filtros.zona}
                onChange={cambiar}
                placeholder="Ej. Pocollay, Cono Sur, Centro…"
                className="w-full border border-sage/50 rounded-xl px-3 py-2.5 bg-white focus:outline-none focus:ring-2 focus:ring-moss/30 focus:border-moss"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-soft uppercase mb-1">
                Precio máximo en soles
              </label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                name="maxPrecio"
                value={filtros.maxPrecio}
                onChange={cambiar}
                placeholder="Sin tope de precio"
                className="w-full border border-sage/50 rounded-xl px-3 py-2.5 bg-white focus:outline-none focus:ring-2 focus:ring-moss/30 focus:border-moss"
              />
            </div>

            <div className="flex gap-2 pt-4 border-t border-sage/30">
              <Button
                type="button"
                variant="secondary"
                onClick={limpiarFiltros}
                className="flex-1"
              >
                Limpiar
              </Button>
              <Button
                type="submit"
                variant="primary"
                className="flex-1"
              >
                Aplicar filtros
              </Button>
            </div>
          </form>
        </Modal>

        {/* Encabezado de Resultados y Ordenamiento */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pb-4 border-b border-sage/30">
          <div className="flex items-center gap-2">
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-forest-deep">
              Catálogo disponible
            </h2>
            {!cargando && !error && !errorCategorias && (
              <Badge variant="neutral" size="sm">
                {productos.length} {productos.length === 1 ? "producto" : "productos"}
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <label htmlFor="ordenar-por" className="text-xs font-medium text-ink-soft shrink-0">
              Ordenar por:
            </label>
            <select
              id="ordenar-por"
              name="orden"
              value={filtros.orden}
              onChange={(e) => {
                cambiar(e);
                setAplicados((a) => ({ ...a, orden: e.target.value }));
              }}
              className="bg-card border border-sage/50 rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold text-forest-deep focus:outline-none focus:ring-2 focus:ring-moss/30 focus:border-moss"
            >
              <option value="recientes">Más recientes</option>
              <option value="mayor_descuento">Mayor descuento</option>
              <option value="precio_asc">Menor precio</option>
            </select>
          </div>
        </div>

        {/* Estados de Carga, Error, Vacío y Lista */}
        {cargando && <SkeletonGrid count={8} />}

        {(error || errorCategorias) && (
          <StatePanel
            type="error"
            title="Ocurrió un inconveniente"
            description={error || errorCategorias}
            actionLabel="Reintentar carga"
            onAction={() => setReintento((n) => n + 1)}
          />
        )}

        {!cargando && !error && !errorCategorias && productos.length === 0 && (
          <StatePanel
            type="empty"
            title="No se encontraron productos"
            description={
              cantidadFiltrosActivos > 0
                ? "Prueba cambiando los términos de búsqueda o eliminando los filtros activos."
                : "Aún no hay productos publicados en el mercado. Vuelve pronto para descubrir nuevas oportunidades."
            }
            actionLabel={cantidadFiltrosActivos > 0 ? "Restablecer filtros" : undefined}
            onAction={cantidadFiltrosActivos > 0 ? limpiarFiltros : undefined}
          />
        )}

        {!cargando && !error && !errorCategorias && productos.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6">
            {productos.map((producto) => (
              <ProductCard key={producto.id} producto={producto} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
