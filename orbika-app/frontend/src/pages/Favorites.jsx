import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { DEMO_MODE, marketplace, mensajeError } from "../services/marketplace";
import ProductCard from "../components/ProductCard";
import { Button, Badge, StatePanel, SkeletonGrid } from "../components/ui";
import { useToast } from "../context/ToastContext";
import { usePageTitle } from "../hooks/usePageTitle";

export default function Favorites() {
  usePageTitle("Mis favoritos");
  const navigate = useNavigate();
  const { toast } = useToast();
  const [favoritos, setFavoritos] = useState([]);
  const [cargando, setCargando] = useState(!DEMO_MODE);
  const [error, setError] = useState("");
  const [eliminandoId, setEliminandoId] = useState(null);

  const cargar = useCallback(async () => {
    if (DEMO_MODE) return;
    setCargando(true);
    setError("");
    try {
      const data = await marketplace.listarFavoritos();
      setFavoritos(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(mensajeError(err, "No se pudieron cargar tus productos favoritos."));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  async function quitarFavorito(productoId, nombre) {
    if (eliminandoId || DEMO_MODE) return;
    setEliminandoId(productoId);
    try {
      await marketplace.eliminarFavorito(productoId);
      setFavoritos((actual) => actual.filter((item) => item.producto_id !== productoId));
      toast.info(`"${nombre || "Producto"}" se quitó de tus favoritos.`);
    } catch (err) {
      toast.error(mensajeError(err, "No se pudo quitar el producto de favoritos."));
    } finally {
      setEliminandoId(null);
    }
  }

  return (
    <section className="max-w-6xl mx-auto px-4 py-8 sm:py-12 min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <span className="text-xs font-bold uppercase tracking-[0.18em] text-moss">
            Selección guardada
          </span>
          <div className="flex items-center gap-3 mt-1">
            <h1 className="font-serif text-3xl sm:text-4xl font-bold text-forest-deep">
              Mis favoritos
            </h1>
            {!cargando && !error && (
              <Badge variant="neutral" size="sm">
                {favoritos.length} {favoritos.length === 1 ? "guardado" : "guardados"}
              </Badge>
            )}
          </div>
          <p className="text-ink-soft text-sm sm:text-base mt-2 max-w-2xl">
            Revisa de un vistazo los alimentos y ofertas que guardaste para rescatar antes de su fecha de vencimiento.
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={() => navigate("/catalogo")}>
          Explorar catálogo
        </Button>
      </div>

      {cargando && <SkeletonGrid count={4} />}

      {error && (
        <StatePanel
          type="error"
          title="No se pudieron cargar tus favoritos"
          description={error}
          actionLabel="Reintentar"
          onAction={cargar}
        />
      )}

      {!cargando && !error && favoritos.length === 0 && (
        <StatePanel
          type="empty"
          title="Aún no tienes productos favoritos"
          description="Explora el catálogo y pulsa «Guardar en favoritos» en las ofertas que te interesen para seguirles la pista."
          actionLabel="Ir al catálogo de alimentos"
          onAction={() => navigate("/catalogo")}
        />
      )}

      {!cargando && !error && favoritos.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {favoritos.map((fav) => (
            <div key={fav.id || fav.producto_id} className="flex flex-col gap-2">
              <ProductCard producto={fav.producto} />
              <Button
                variant="secondary"
                size="sm"
                fullWidth
                disabled={eliminandoId === fav.producto_id}
                loading={eliminandoId === fav.producto_id}
                onClick={() => quitarFavorito(fav.producto_id, fav.producto?.nombre)}
              >
                Quitar de favoritos
              </Button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
