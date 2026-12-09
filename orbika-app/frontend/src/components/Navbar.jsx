import { DEMO_MODE } from "../services/marketplace";
import { useState, useEffect } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import Badge from "./ui/Badge";
import Button from "./ui/Button";

function claseEnlaceNavegacion(activo) {
  return `inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-forest ${
    activo
      ? "bg-amber font-semibold text-forest-deep shadow-sm"
      : "text-paper/90 hover:bg-white/10 hover:text-white"
  }`;
}

function AvatarPerfil({ fotoUrl, nombre }) {
  const [imagenFallida, setImagenFallida] = useState(false);

  useEffect(() => {
    setImagenFallida(false);
  }, [fotoUrl]);

  return (
    <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-amber/30 bg-amber/15 font-serif font-bold text-amber">
      {fotoUrl && !imagenFallida ? (
        <img
          src={fotoUrl}
          alt=""
          className="h-full w-full object-cover"
          onError={() => setImagenFallida(true)}
        />
      ) : (
        nombre.charAt(0).toUpperCase()
      )}
    </span>
  );
}

export default function Navbar() {
  const { usuario, perfil, cerrarSesion } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuAbierto, setMenuAbierto] = useState(false);

  // Cerrar menú móvil al cambiar de ruta
  useEffect(() => {
    setMenuAbierto(false);
  }, [location.pathname]);

  // Cerrar con Escape
  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === "Escape" && menuAbierto) {
        setMenuAbierto(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuAbierto]);

  async function manejarSalir() {
    try {
      await cerrarSesion();
      toast.info("Has cerrado sesión. ¡Esperamos verte pronto!");
      navigate("/");
    } catch {
      toast.error("No se pudo cerrar la sesión. Inténtalo nuevamente.");
    }
  }

  const esVendedor = perfil?.rol === "vendedor";
  const esAdministrador = perfil?.rol === "administrador";
  const etiquetaRol = esAdministrador ? "Administrador" : esVendedor ? "Vendedor" : "Comprador";
  const nombreUsuario = perfil?.nombre || usuario?.email || "Usuario";
  const puedeVerPedidos = Boolean(usuario && !esAdministrador);

  return (
    <header className="sticky top-0 z-40 bg-forest text-paper border-b border-forest-deep shadow-md">
      <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
        {/* Marca / Logo */}
        <Link
          to="/"
          className="flex items-center gap-2.5 group rounded-xl p-1 -m-1 focus-visible:ring-2 focus-visible:ring-amber focus:outline-none"
          aria-label="ÓrbiKa, volver al inicio"
        >
          <span className="w-9 h-9 rounded-full bg-amber flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="#152A1F"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-5 h-5"
              aria-hidden="true"
            >
              <path d="M12 21c-4-2-7-6-7-10a7 7 0 0 1 14 0c0 4-3 8-7 10Z" />
              <path d="M12 11v6" />
            </svg>
          </span>
          <div className="flex flex-col">
            <span className="font-serif text-2xl font-bold tracking-tight text-white leading-none">
              ÓrbiKa
            </span>
            <span className="text-[10px] text-sage-pale/75 tracking-wider uppercase font-medium">
              Mercado Circular
            </span>
          </div>
        </Link>

        {/* Navegación de escritorio */}
        <nav className="hidden items-center gap-1 rounded-full border border-white/10 bg-forest-deep/35 p-1 text-sm font-medium shadow-inner md:flex">
          <Link
            to="/"
            aria-current={location.pathname === "/" ? "page" : undefined}
            className={claseEnlaceNavegacion(location.pathname === "/")}
          >
            Inicio
          </Link>

          <Link
            to="/catalogo"
            aria-current={location.pathname.startsWith("/catalogo") || location.pathname.startsWith("/productos") ? "page" : undefined}
            className={claseEnlaceNavegacion(location.pathname.startsWith("/catalogo") || location.pathname.startsWith("/productos"))}
          >
            Catálogo
          </Link>

          <Link
            to="/impacto"
            aria-current={location.pathname === "/impacto" ? "page" : undefined}
            className={claseEnlaceNavegacion(location.pathname === "/impacto")}
          >
            Impacto
          </Link>

          {esAdministrador && <Link
            to="/administracion"
            aria-current={location.pathname === "/administracion" ? "page" : undefined}
            className={claseEnlaceNavegacion(location.pathname === "/administracion")}
          >
            Administración
          </Link>}

          {esVendedor && (
            <Link
              to="/publicar"
              aria-current={location.pathname === "/publicar" ? "page" : undefined}
              className={claseEnlaceNavegacion(location.pathname === "/publicar")}
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="16" />
                <line x1="8" y1="12" x2="16" y2="12" />
              </svg>
              Publicar producto
            </Link>
          )}

          {puedeVerPedidos && (
            <>
              <Link
                to="/mis-pedidos"
                aria-current={location.pathname === "/mis-pedidos" ? "page" : undefined}
                className={claseEnlaceNavegacion(location.pathname === "/mis-pedidos")}
              >
                {esVendedor ? "Mis ventas" : "Mis compras"}
              </Link>
              {esVendedor && (
                <Link
                  to="/estadisticas"
                  aria-current={location.pathname === "/estadisticas" ? "page" : undefined}
                  className={claseEnlaceNavegacion(location.pathname === "/estadisticas")}
                >
                  Estadísticas
                </Link>
              )}
              <Link
                to="/mis-favoritos"
                aria-current={location.pathname === "/mis-favoritos" ? "page" : undefined}
                className={claseEnlaceNavegacion(location.pathname === "/mis-favoritos")}
              >
                Favoritos
              </Link>
              <Link
                to="/mensajes"
                aria-current={location.pathname === "/mensajes" ? "page" : undefined}
                className={claseEnlaceNavegacion(location.pathname === "/mensajes")}
              >
                Mensajes
              </Link>
              <Link
                to="/plan-premium"
                aria-current={location.pathname === "/plan-premium" ? "page" : undefined}
                className={claseEnlaceNavegacion(location.pathname === "/plan-premium")}
              >
                Premium
              </Link>
            </>
          )}

          {usuario ? (
            <div className="flex items-center gap-2.5 border-l border-white/15 pl-3">
              <AvatarPerfil fotoUrl={perfil?.foto_url} nombre={nombreUsuario} />
              <div className="flex min-w-0 flex-col items-start">
                <Link to="/mi-perfil" className="text-[11px] font-semibold leading-none text-amber hover:underline">Mi perfil</Link>
                <span className="mt-1 max-w-[120px] truncate text-xs font-semibold text-white">
                  {nombreUsuario}
                </span>
                <Badge
                  variant={esVendedor ? "warning" : "info"}
                  size="sm"
                  className="mt-1"
                >
                  {etiquetaRol}
                </Badge>
              </div>

              <button
                type="button"
                disabled={DEMO_MODE}
                onClick={manejarSalir}
                className="cursor-pointer rounded-full border border-paper/30 px-4 py-2 text-xs font-semibold text-paper transition-all hover:border-paper hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber"
              >
                Salir
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <Link
                to="/iniciar-sesion"
                className="text-paper/90 hover:text-white transition-colors py-1 focus-visible:ring-2 focus-visible:ring-amber rounded-md focus:outline-none"
              >
                Iniciar sesión
              </Link>
              <Link
                to="/registrarse"
                className="bg-amber hover:bg-amber-deep text-forest-deep hover:text-white font-semibold px-4 py-2 rounded-xl transition-all shadow-xs focus-visible:ring-2 focus-visible:ring-white focus:outline-none"
              >
                Registrarse
              </Link>
            </div>
          )}
        </nav>

        {/* Botón menú móvil */}
        <div className="md:hidden flex items-center gap-2">
          {usuario && (
            <Badge
              variant={esVendedor ? "warning" : "info"}
              size="sm"
            >
              {etiquetaRol}
            </Badge>
          )}
          <button
            type="button"
            onClick={() => setMenuAbierto((prev) => !prev)}
            aria-expanded={menuAbierto}
            aria-label={menuAbierto ? "Cerrar menú principal" : "Abrir menú principal"}
            className="p-2 -mr-2 text-paper hover:bg-forest-deep/50 rounded-xl transition-colors focus-visible:ring-2 focus-visible:ring-amber focus:outline-none min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
          >
            {menuAbierto ? (
              <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            ) : (
              <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="4" y1="12" x2="20" y2="12" />
                <line x1="4" y1="6" x2="20" y2="6" />
                <line x1="4" y1="18" x2="20" y2="18" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Menú desplegable móvil */}
      {menuAbierto && (
        <div className="md:hidden border-t border-forest-deep bg-forest-deep/95 backdrop-blur-md px-4 py-4 space-y-3 shadow-xl animate-in slide-in-from-top-2 duration-150">
          {usuario && (
            <div className="pb-3 border-b border-forest/60">
                <Link to="/mi-perfil" className="text-amber hover:underline" onClick={() => setMenuAbierto(false)}>Mi perfil</Link>
                <p className="text-xs text-sage-pale/80">Sesión iniciada como</p>
              <p className="font-semibold text-white truncate text-sm mt-0.5">
                {perfil?.nombre || usuario.email}
              </p>
            </div>
          )}

          <div className="flex flex-col gap-2 text-sm font-medium">
            <Link
              to="/"
              className={`p-2.5 rounded-xl transition-colors flex items-center justify-between ${
                location.pathname === "/"
                  ? "bg-forest text-amber font-semibold"
                  : "text-paper/90 hover:bg-forest"
              }`}
            >
              <span>Inicio</span>
              <svg className="w-4 h-4 opacity-60" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </Link>

            <Link
              to="/catalogo"
              className={`p-2.5 rounded-xl transition-colors flex items-center justify-between ${
                location.pathname.startsWith("/catalogo") || location.pathname.startsWith("/productos")
                  ? "bg-forest text-amber font-semibold"
                  : "text-paper/90 hover:bg-forest"
              }`}
            >
              <span>Catálogo de alimentos</span>
              <svg className="w-4 h-4 opacity-60" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </Link>

            <Link
              to="/impacto"
              className={`p-2.5 rounded-xl transition-colors flex items-center justify-between ${location.pathname === "/impacto" ? "bg-forest text-amber font-semibold" : "text-paper/90 hover:bg-forest"}`}
            >
              <span>Impacto de ÓrbiKa</span>
              <svg className="w-4 h-4 opacity-60" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="9 18 15 12 9 6" /></svg>
            </Link>

            {esAdministrador && <Link to="/administracion" className={`p-2.5 rounded-xl transition-colors flex items-center justify-between ${location.pathname === "/administracion" ? "bg-forest text-amber font-semibold" : "text-paper/90 hover:bg-forest"}`}>
              <span>Administración</span>
              <svg className="w-4 h-4 opacity-60" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="9 18 15 12 9 6" /></svg>
            </Link>}

            {esVendedor && (
              <Link
                to="/publicar"
                className={`p-2.5 rounded-xl transition-colors flex items-center justify-between ${
                  location.pathname === "/publicar"
                    ? "bg-forest text-amber font-semibold"
                    : "text-paper/90 hover:bg-forest"
                }`}
              >
                <span>Publicar producto</span>
                <svg className="w-4 h-4 opacity-60" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="9 18 15 12 9 6" />
                </svg>
              </Link>
            )}

            {puedeVerPedidos && (
              <>
                <Link
                  to="/mis-pedidos"
                  className={`p-2.5 rounded-xl transition-colors flex items-center justify-between ${
                    location.pathname === "/mis-pedidos"
                      ? "bg-forest text-amber font-semibold"
                      : "text-paper/90 hover:bg-forest"
                  }`}
                >
                  <span>{esVendedor ? "Mis ventas y pedidos" : "Mis compras y pedidos"}</span>
                  <svg className="w-4 h-4 opacity-60" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </Link>
                {esVendedor && (
                  <Link
                    to="/estadisticas"
                    className={`p-2.5 rounded-xl transition-colors flex items-center justify-between ${
                      location.pathname === "/estadisticas"
                        ? "bg-forest text-amber font-semibold"
                        : "text-paper/90 hover:bg-forest"
                    }`}
                  >
                    <span>Estadísticas de ventas</span>
                    <svg className="w-4 h-4 opacity-60" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  </Link>
                )}
                <Link
                  to="/mis-favoritos"
                  className={`p-2.5 rounded-xl transition-colors flex items-center justify-between ${
                    location.pathname === "/mis-favoritos"
                      ? "bg-forest text-amber font-semibold"
                      : "text-paper/90 hover:bg-forest"
                  }`}
                >
                  <span>Mis favoritos</span>
                  <svg className="w-4 h-4 opacity-60" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </Link>
                <Link
                  to="/mensajes"
                  className={`p-2.5 rounded-xl transition-colors flex items-center justify-between ${
                    location.pathname === "/mensajes"
                      ? "bg-forest text-amber font-semibold"
                      : "text-paper/90 hover:bg-forest"
                  }`}
                >
                  <span>Mensajes y consultas</span>
                  <svg className="w-4 h-4 opacity-60" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </Link>
                <Link
                  to="/plan-premium"
                  className={`p-2.5 rounded-xl transition-colors flex items-center justify-between ${
                    location.pathname === "/plan-premium"
                      ? "bg-forest text-amber font-semibold"
                      : "text-paper/90 hover:bg-forest"
                  }`}
                >
                  <span>Plan Premium</span>
                  <svg className="w-4 h-4 opacity-60" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </Link>
              </>
            )}
          </div>

          <div className="pt-3 border-t border-forest/60">
            {usuario ? (
              <Button
                variant="secondary"
                fullWidth
                disabled={DEMO_MODE}
                onClick={manejarSalir}
                className="text-forest-deep bg-paper"
              >
                Cerrar sesión
              </Button>
            ) : (
              <div className="flex flex-col gap-2">
                <Link
                  to="/iniciar-sesion"
                  className="text-center font-medium text-paper hover:text-white py-2.5 rounded-xl border border-paper/30 block"
                >
                  Iniciar sesión
                </Link>
                <Link
                  to="/registrarse"
                  className="text-center font-semibold bg-amber hover:bg-amber-deep text-forest-deep py-2.5 rounded-xl block"
                >
                  Crear cuenta gratis
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
