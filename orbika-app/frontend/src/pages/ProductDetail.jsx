import { useEffect, useState, useRef } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { DEMO_MODE, marketplace, mensajeError } from "../services/marketplace";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { fechaHoraLimaAISO, fechaHoraLimaInput, METODOS_PAGO, etiquetaMetodoPago } from "./order.helpers";
import {
  calcularAhorro,
  calcularEstadoVencimiento,
  calcularNivelStock,
  cantidadValida,
  fechaLocal,
  modalidadesDisponibles,
} from "./product.helpers";
import {
  Button,
  Badge,
  ConfirmModal,
  Modal,
  StatePanel,
  SkeletonDetail,
} from "../components/ui";
import LocationPicker from "../components/maps/LocationPicker";
import { posicionValida } from "../components/maps/leafletMap";
import { usePageTitle } from "../hooks/usePageTitle";

const ETIQUETAS_ESTADO = {
  disponible: { texto: "Disponible", variant: "success" },
  proximo_a_vencer: { texto: "Próximo a vencer", variant: "warning" },
  vendido: { texto: "Vendido", variant: "danger" },
  no_disponible: { texto: "No disponible", variant: "neutral" },
};

export default function ProductDetail() {
  const { id } = useParams();
  const { usuario, perfil } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [producto, setProducto] = useState(null);
  const solicitud = useRef(0);
  const operacion = useRef(false);
  const [verificando, setVerificando] = useState(false);
  const [requiereActualizar, setRequiereActualizar] = useState(false);
  usePageTitle(producto ? producto.nombre : "Detalle de producto");
  const [cantidad, setCantidad] = useState(1);
  const [modalidad, setModalidad] = useState("recojo");
  const [referencia, setReferencia] = useState("");
  const [destino, setDestino] = useState(null);
  const [resetPin, setResetPin] = useState(0);
  const [aceptaServiciosMapa, setAceptaServiciosMapa] = useState(false);
  const [metodoPago, setMetodoPago] = useState("efectivo");
  const [fechaRecojo, setFechaRecojo] = useState(() =>
    fechaHoraLimaInput(new Date(Date.now() + 60 * 60 * 1000))
  );
  const [enviando, setEnviando] = useState(false);
  const [mensajeExito, setMensajeExito] = useState(null);
  const [errorCompra, setErrorCompra] = useState("");
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState("");
  const [modalConfirmarAbierto, setModalConfirmarAbierto] = useState(false);
  const [compraIntento, setCompraIntento] = useState(null);
  const [modalReporteAbierto, setModalReporteAbierto] = useState(false);
  const [motivoReporte, setMotivoReporte] = useState("producto_no_disponible");
  const [descripcionReporte, setDescripcionReporte] = useState("");
  const [errorReporte, setErrorReporte] = useState("");
  const [enviandoReporte, setEnviandoReporte] = useState(false);
  const [reporteEnviado, setReporteEnviado] = useState(false);
  const envioReporte = useRef(false);
  const [esFavorito, setEsFavorito] = useState(false);
  const [guardandoFavorito, setGuardandoFavorito] = useState(false);
  const [modalMensajeAbierto, setModalMensajeAbierto] = useState(false);
  const [textoMensaje, setTextoMensaje] = useState("");
  const [errorMensaje, setErrorMensaje] = useState("");
  const [enviandoMensaje, setEnviandoMensaje] = useState(false);
  const [mensajeEnviado, setMensajeEnviado] = useState(false);
  const idCargado = useRef(null);

  function cargarDetalle() {
    const actual = ++solicitud.current;
    setCargando(true);
    setErrorCarga("");
    setProducto(null);
    setRequiereActualizar(false);
    setMensajeExito(null);
    setCompraIntento(null);
    setDestino(null);
    setAceptaServiciosMapa(false);
    setModalConfirmarAbierto(false);
    if (idCargado.current !== id) {
      setModalReporteAbierto(false);
      setReporteEnviado(false);
      setDescripcionReporte("");
      setErrorReporte("");
      setEsFavorito(false);
      setModalMensajeAbierto(false);
      setTextoMensaje("");
      setErrorMensaje("");
      setMensajeEnviado(false);
      idCargado.current = id;
    }
    marketplace.obtenerProducto(id)
      .then((data) => {
        if (actual !== solicitud.current) return;
        setProducto(data);
        setCantidad(1);
        setReferencia("");
        setDestino(null);
        setAceptaServiciosMapa(false);
        setMetodoPago("efectivo");
        setFechaRecojo(fechaHoraLimaInput(new Date(Date.now() + 60 * 60 * 1000)));
        setErrorCompra("");
        setModalidad(modalidadesDisponibles(data)[0] || "recojo");
      })
      .catch((err) => { if (actual === solicitud.current) setErrorCarga(mensajeError(err, "No se pudo cargar el producto.")); })
      .finally(() => { if (actual === solicitud.current) setCargando(false); });
  }

  useEffect(() => {
    cargarDetalle();
    return () => { solicitud.current++; };
  }, [id]);

  useEffect(() => {
    if (DEMO_MODE || !usuario || !["comprador", "vendedor"].includes(perfil?.rol)) {
      setEsFavorito(false);
      return;
    }
    let vigente = true;
    marketplace.listarFavoritos()
      .then((lista) => {
        if (!vigente || !Array.isArray(lista)) return;
        setEsFavorito(lista.some((fav) => Number(fav.producto_id) === Number(id)));
      })
      .catch(() => { });
    return () => { vigente = false; };
  }, [id, usuario, perfil?.rol]);

  async function abrirModalCompra() {
    if (operacion.current) return;
    if (!cantidadValida(cantidad, producto?.stock || 0)) {
      setErrorCompra("Por favor selecciona una cantidad válida dentro del stock.");
      return;
    }
    const fechaRecojoISO = fechaHoraLimaAISO(fechaRecojo);
    const fechaRecojoMs = fechaRecojoISO ? Date.parse(fechaRecojoISO) : Number.NaN;
    const ahora = Date.now();
    if (!Number.isFinite(fechaRecojoMs) || fechaRecojoMs <= ahora
      || fechaRecojoMs > ahora + 6 * 60 * 60 * 1000) {
      setErrorCompra("Elige una hora de recojo dentro de las próximas 6 horas.");
      return;
    }
    if (modalidad === "coordinada") {
      if (!producto?.perfiles?.ubicacion_coordenadas_configuradas) {
        setErrorCompra("El negocio aún no ha confirmado su ubicación. Elige recojo o contacta al vendedor.");
        return;
      }
      if (!referencia.trim()) {
        setErrorCompra("Completa una referencia para que el vendedor identifique la entrega.");
        return;
      }
      if (!posicionValida(destino)) {
        setErrorCompra("Busca y confirma el pin de la dirección de entrega.");
        return;
      }
      if (!aceptaServiciosMapa) {
        setErrorCompra("Debes aceptar el cálculo de ruta con servicios externos de mapas.");
        return;
      }
    }
    setErrorCompra("");
    const datos = {
      productoId: Number(id), cantidad: Number(cantidad), modalidadEntrega: modalidad,
      referenciaEntrega: referencia, metodoPago,
      fechaRecojo: fechaRecojoISO,
      ...(modalidad === "coordinada" ? {
        destinoLatitud: destino.lat,
        destinoLongitud: destino.lng,
        aceptaServiciosMapa,
      } : {}),
    };
    const firma = JSON.stringify(datos);
    if (compraIntento?.firma !== firma) {
      setCompraIntento({ firma, datos, claveIdempotencia: crypto.randomUUID(), enviada: false });
    }
    // Un reintento conserva su clave y sus datos ante una respuesta perdida.
    if (compraIntento?.firma === firma && compraIntento.enviada) {
      setModalConfirmarAbierto(true);
      return;
    }
    operacion.current = true;
    setVerificando(true);
    const vigente = solicitud.current;
    try {
      const actual = await marketplace.obtenerProducto(id);
      if (vigente !== solicitud.current) return;
      setProducto(actual);
      if (!["disponible", "proximo_a_vencer"].includes(actual.estado)
        || calcularEstadoVencimiento(actual.fecha_vencimiento).dias <= 0
        || !cantidadValida(datos.cantidad, actual.stock)) {
        setCompraIntento(null);
        setErrorCompra("La oferta cambió o no tiene stock suficiente. Revisa la cantidad disponible.");
        return;
      }
      if (!modalidadesDisponibles(actual).includes(datos.modalidadEntrega)
        || (datos.modalidadEntrega === "coordinada" && (!datos.referenciaEntrega.trim()
          || !actual.perfiles?.ubicacion_coordenadas_configuradas))) {
        setCompraIntento(null);
        setErrorCompra("Revisa la modalidad y confirma que el negocio tenga una ubicación configurada.");
        return;
      }
      setModalConfirmarAbierto(true);
    } catch (err) {
      if (vigente === solicitud.current) {
        setCompraIntento(null);
        setErrorCompra(mensajeError(err, "No se pudo verificar la oferta. Reintenta."));
      }
    } finally { operacion.current = false; setVerificando(false); }
  }

  async function ejecutarCompra() {
    if (operacion.current || !compraIntento) return;
    operacion.current = true;
    const intento = compraIntento;
    setCompraIntento({ ...intento, enviada: true });
    const vigente = solicitud.current;
    setEnviando(true);
    setErrorCompra("");
    setMensajeExito(null);

    try {
      const pedido = await marketplace.comprarProducto({
        ...intento.datos, claveIdempotencia: intento.claveIdempotencia,
      });

      if (vigente !== solicitud.current) return;
      setModalConfirmarAbierto(false);
      toast.success(`¡Pedido N.° ${pedido.id} registrado con éxito!`);
      setMensajeExito({
        id: pedido.id,
        estado: pedido.estado,
        montoTotal: pedido.monto_total,
        metodoPago: pedido.metodo_pago,
        fechaRecojo: pedido.fecha_recojo,
        fechaExpiracion: pedido.fecha_expiracion,
      });

      // El stock lo decide PostgreSQL; puede haber otras compras concurrentes.
      setRequiereActualizar(true);
      try {
        const actual = await marketplace.obtenerProducto(id);
        if (vigente === solicitud.current) {
          setProducto(actual);
          setRequiereActualizar(false);
        }
      } catch { /* Pedido confirmado; exigir recarga antes de comprar otra vez. */ }
      if (vigente !== solicitud.current) return;
      setCantidad(1);
      setCompraIntento(null);
    } catch (err) {
      if (vigente !== solicitud.current) return;
      const msg = mensajeError(err, "No se pudo completar la compra. Intenta nuevamente.");
      setErrorCompra(msg);
      toast.error(msg);
      setModalConfirmarAbierto(false);
    } finally {
      operacion.current = false;
      setEnviando(false);
    }
  }

  async function enviarReporte(event) {
    event.preventDefault();
    if (envioReporte.current || !producto) return;
    envioReporte.current = true;
    const solicitudActual = solicitud.current;
    setEnviandoReporte(true);
    setErrorReporte("");
    try {
      await api.post(`/productos/${producto.id}/reportes`, {
        motivo: motivoReporte,
        descripcion: descripcionReporte.trim() || undefined,
      });
      if (solicitudActual !== solicitud.current) return;
      setReporteEnviado(true);
      setModalReporteAbierto(false);
      setDescripcionReporte("");
      toast.success("Gracias. El equipo revisará esta publicación.");
    } catch (err) {
      if (solicitudActual === solicitud.current) setErrorReporte(mensajeError(err, "No se pudo enviar el reporte."));
    } finally {
      envioReporte.current = false;
      setEnviandoReporte(false);
    }
  }

  async function alternarFavorito() {
    if (guardandoFavorito || !producto || DEMO_MODE) return;
    setGuardandoFavorito(true);
    try {
      if (esFavorito) {
        await marketplace.eliminarFavorito(producto.id);
        setEsFavorito(false);
        toast.info("Producto quitado de tus favoritos.");
      } else {
        await marketplace.agregarFavorito(producto.id);
        setEsFavorito(true);
        toast.success("Producto guardado en tus favoritos.");
      }
    } catch (err) {
      toast.error(mensajeError(err, "No se pudo actualizar tus favoritos."));
    } finally {
      setGuardandoFavorito(false);
    }
  }

  async function enviarConsultaVendedor(event) {
    event.preventDefault();
    if (enviandoMensaje || !producto || !textoMensaje.trim() || DEMO_MODE) return;
    setEnviandoMensaje(true);
    setErrorMensaje("");
    try {
      await marketplace.enviarMensaje({
        productoId: producto.id,
        mensaje: textoMensaje.trim(),
      });
      setMensajeEnviado(true);
      setModalMensajeAbierto(false);
      setTextoMensaje("");
      toast.success("Tu consulta fue enviada al vendedor.");
    } catch (err) {
      setErrorMensaje(mensajeError(err, "No se pudo enviar el mensaje al vendedor."));
    } finally {
      setEnviandoMensaje(false);
    }
  }

  if (cargando) {
    return <SkeletonDetail />;
  }

  if (errorCarga || !producto) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12">
        <StatePanel
          type="error"
          title="Producto no disponible"
          description={errorCarga || "No encontramos el producto que buscas."}
          actionLabel="Volver al catálogo"
          onAction={() => navigate("/catalogo")}
        />
      </div>
    );
  }

  const ahorro = calcularAhorro(producto.precio_original, producto.precio_actual);
  const vencimiento = calcularEstadoVencimiento(producto.fecha_vencimiento);
  const stockInfo = calcularNivelStock(producto.stock);
  const estadoInfo = ETIQUETAS_ESTADO[producto.estado] ?? ETIQUETAS_ESTADO.disponible;
  const esVendedorDuenio = perfil?.id === producto.vendedor_id;
  const esRolVendedor = perfil?.rol === "vendedor";
  const puedeComprar = !enviando && !verificando && !requiereActualizar && !DEMO_MODE && perfil?.rol === "comprador" && perfil.activo !== false && ["disponible", "proximo_a_vencer"].includes(producto.estado) && producto.stock > 0 && vencimiento.dias > 0 && !esVendedorDuenio;
  const puedeReportar = !DEMO_MODE && usuario && perfil?.activo !== false
    && ["comprador", "vendedor"].includes(perfil?.rol) && !esVendedorDuenio;

  const totalPagar = (Number(producto.precio_actual) * Number(cantidad || 1)).toFixed(2);
  const totalAhorrado = (ahorro.montoAhorro * Number(cantidad || 1)).toFixed(2);

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 sm:py-10">
      {/* Migas de pan / Breadcrumb */}
      <nav aria-label="Ruta de navegación" className="mb-6">
        <ol className="flex items-center gap-2 text-xs sm:text-sm text-ink-soft">
          <li>
            <Link to="/" className="hover:text-forest transition-colors">
              Inicio
            </Link>
          </li>
          <li aria-hidden="true" className="text-sage">/</li>
          <li className="text-forest font-medium truncate max-w-[200px]">
            {producto.categorias?.nombre || "Alimentos"}
          </li>
          <li aria-hidden="true" className="text-sage">/</li>
          <li className="text-forest-deep font-semibold truncate max-w-[250px]" aria-current="page">
            {producto.nombre}
          </li>
        </ol>
      </nav>

      {/* Grid Principal */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-12 items-start">
        {/* Columna Izquierda: Imagen y sellos */}
        <div className="space-y-4">
          <div className="aspect-square bg-paper-warm border border-sage/40 rounded-3xl flex items-center justify-center overflow-hidden shadow-card relative">
            {producto.foto_url ? (
              <img
                src={producto.foto_url}
                alt={producto.nombre}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-ink-soft/40 p-6">
                <svg className="w-20 h-20 mb-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2">
                  <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                  <circle cx="8.5" cy="8.5" r="1.5" />
                  <polyline points="21 15 16 10 5 21" />
                </svg>
                <span className="text-sm font-medium">Fotografía referencial no disponible</span>
              </div>
            )}

            {/* Sello de Descuento grande */}
            {ahorro.porcentaje > 0 && (
              <div className="absolute top-4 right-4 bg-terra text-white px-3.5 py-1.5 rounded-full font-serif font-bold text-sm tracking-tight shadow-md flex items-center gap-1 -rotate-3">
                <span>-{ahorro.porcentaje}% OFF</span>
              </div>
            )}

            {/* Badge de Estado */}
            <div className="absolute top-4 left-4">
              <Badge
                variant={estadoInfo.variant}
                size="md"
                dot
                className="bg-card/95 backdrop-blur-xs shadow-xs font-semibold"
              >
                {estadoInfo.texto}
              </Badge>
            </div>
          </div>

          {/* Información sobre la tienda / vendedor */}
          <div className="bg-card border border-sage/40 rounded-2xl p-4 shadow-xs">
            <h2 className="text-xs font-semibold text-ink-soft uppercase tracking-wider mb-2">
              Comercio responsable
            </h2>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-forest text-paper flex items-center justify-center font-serif font-bold text-base">
                {(producto.perfiles?.nombre_negocio || producto.perfiles?.nombre || "Ó").charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-semibold text-forest-deep text-sm truncate">
                    {producto.perfiles?.nombre_negocio || producto.perfiles?.nombre || "Comercio local aliado"}
                  </p>
                  {producto.perfiles?.plan_premium && (
                    <span className="bg-amber/25 text-forest-deep text-[11px] font-bold px-2 py-0.5 rounded-full">
                      ★ Destacado
                    </span>
                  )}
                </div>
                <p className="text-xs text-ink-soft truncate flex items-center gap-1">
                  <svg className="w-3.5 h-3.5 text-moss shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                    <circle cx="12" cy="10" r="3" />
                  </svg>
                  {producto.perfiles?.ubicacion || producto.zona || "Tacna, Perú"}
                </p>
                {producto.reputacion_vendedor && (
                  <p className="text-xs text-ink-soft mt-1.5 flex items-center gap-1" data-testid="reputacion-vendedor">
                    <span className="text-amber-600 font-semibold" aria-hidden="true">★</span>
                    {producto.reputacion_vendedor.total_calificaciones > 0 && producto.reputacion_vendedor.promedio != null ? (
                      <>
                        <span className="font-semibold text-forest-deep">
                          {Number(producto.reputacion_vendedor.promedio).toFixed(1)}
                        </span>
                        <span>
                          ({producto.reputacion_vendedor.total_calificaciones}{" "}
                          {producto.reputacion_vendedor.total_calificaciones === 1 ? "calificación" : "calificaciones"})
                        </span>
                      </>
                    ) : (
                      <span>Aún sin calificaciones</span>
                    )}
                  </p>
                )}
              </div>
            </div>

            {puedeReportar && (
              <div className="mt-3 pt-3 border-t border-sage/30 flex items-center justify-between gap-2 flex-wrap">
                {mensajeEnviado ? (
                  <div className="flex items-center gap-2 text-xs text-forest font-semibold" role="status">
                    <span>Consulta enviada al vendedor</span>
                    <Link to="/mensajes" className="underline hover:text-forest-deep">
                      Ver mis mensajes
                    </Link>
                  </div>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setErrorMensaje("");
                      setModalMensajeAbierto(true);
                    }}
                  >
                    Contactar al vendedor
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Columna Derecha: Detalles del producto y panel de compra */}
        <div className="space-y-6">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-moss">
                {producto.categorias?.nombre}
              </span>
              {esVendedorDuenio && (
                <Link
                  to={`/productos/${producto.id}/editar`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-moss hover:text-forest underline"
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 20h9" />
                    <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                  </svg>
                  Editar producto
                </Link>
              )}
            </div>

            <h1 className="font-serif text-3xl sm:text-4xl font-bold text-forest-deep leading-tight">
              {producto.nombre}
            </h1>
          </div>

          {/* Bloque de Precios con Ahorro Visible */}
          <div className="bg-card border border-sage/40 rounded-2xl p-5 shadow-xs">
            <div className="flex items-baseline justify-between flex-wrap gap-2">
              <div>
                <span className="text-xs text-ink-soft uppercase font-semibold block mb-0.5">
                  Precio con descuento
                </span>
                <div className="flex items-baseline gap-3">
                  <span className="font-serif text-4xl font-bold text-forest-deep">
                    S/ {Number(producto.precio_actual).toFixed(2)}
                  </span>
                  {Number(producto.precio_original) > Number(producto.precio_actual) && (
                    <span className="text-base text-ink-soft/50 line-through">
                      S/ {Number(producto.precio_original).toFixed(2)}
                    </span>
                  )}
                </div>
              </div>

              {ahorro.montoAhorro > 0 && (
                <div className="bg-moss/10 border border-moss/20 text-forest px-3 py-1.5 rounded-xl text-right">
                  <span className="text-xs block font-medium">Ahorro estimado</span>
                  <span className="text-sm font-bold">
                    S/ {ahorro.montoAhorro.toFixed(2)} por unidad
                  </span>
                </div>
              )}
            </div>

            {/* Banner de Vencimiento Inteligente */}
            <div
              className={`mt-4 rounded-xl p-3.5 flex items-start gap-2.5 text-xs sm:text-sm border ${vencimiento.esCritico
                  ? "bg-terra-pale/60 border-terra/30 text-terra"
                  : "bg-sage-pale/40 border-sage/60 text-forest-deep"
                }`}
            >
              <svg
                className="w-5 h-5 shrink-0 mt-0.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              <div>
                <p className="font-semibold">{vencimiento.texto}</p>
                <p className="text-xs opacity-90 mt-0.5">
                  Fecha de vencimiento declarada por el comercio: {fechaLocal(producto.fecha_vencimiento)}.
                </p>
              </div>
            </div>

            {/* Stock y peso */}
            <div className="grid grid-cols-2 gap-3 mt-4 pt-4 border-t border-sage/20 text-xs">
              <div>
                <span className="text-ink-soft block font-medium">Stock disponible:</span>
                <span className={`font-semibold text-sm ${stockInfo.esCritico ? "text-amber-deep" : "text-forest-deep"}`}>
                  {stockInfo.texto}
                </span>
              </div>
              <div>
                <span className="text-ink-soft block font-medium">Peso estimado:</span>
                <span className="font-semibold text-sm text-forest-deep">
                  {producto.peso_unidad_kg ? `${producto.peso_unidad_kg} kg / unidad` : "No especificado"}
                </span>
              </div>
            </div>
          </div>

          {requiereActualizar && <div role="status" className="bg-amber/15 rounded-xl p-4 text-sm">
            El pedido está confirmado. Actualiza la disponibilidad antes de otra compra.
            <Button variant="secondary" onClick={cargarDetalle}>Actualizar disponibilidad</Button>
          </div>}

          {/* Descripción del producto */}
          {producto.descripcion && (
            <div className="bg-card border border-sage/40 rounded-2xl p-5 shadow-xs">
              <h2 className="text-xs font-semibold text-ink-soft uppercase tracking-wider mb-2">
                Descripción
              </h2>
              <p className="text-ink-soft text-sm leading-relaxed whitespace-pre-line">
                {producto.descripcion}
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-sage/30 pt-4">
            <div className="flex flex-wrap items-center gap-2">
              {!DEMO_MODE && usuario && perfil?.activo !== false && ["comprador", "vendedor"].includes(perfil?.rol) && (
                <Button
                  variant={esFavorito ? "amber" : "secondary"}
                  size="sm"
                  loading={guardandoFavorito}
                  onClick={alternarFavorito}
                >
                  {esFavorito ? "♥ Guardado en favoritos" : "♡ Guardar en favoritos"}
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <p className="text-xs text-ink-soft">¿Hay un problema con esta publicación?</p>
              {reporteEnviado ? <span role="status" className="text-xs font-semibold text-forest">Reporte enviado para revisión</span>
                : puedeReportar ? <Button variant="ghost" size="sm" onClick={() => { setErrorReporte(""); setModalReporteAbierto(true); }}>Reportar publicación</Button>
                  : !usuario ? <Link to="/iniciar-sesion" className="text-xs font-semibold text-moss underline">Inicia sesión para reportarla</Link>
                    : null}
            </div>
          </div>

          {/* Caja de Acción de Compra */}
          <div className="bg-card border-2 border-forest/20 rounded-2xl p-5 shadow-card space-y-4">
            <h2 className="font-serif text-lg font-semibold text-forest-deep">
              Realizar pedido
            </h2>

            {/* Selector de cantidad y modalidad */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Selector de cantidad con botones +/- */}
              <div>
                <label htmlFor="cantidad-input" className="block text-xs font-semibold text-ink-soft uppercase mb-1.5">
                  Cantidad
                </label>
                <div className="flex items-center">
                  <button
                    type="button"
                    onClick={() => setCantidad((c) => Math.max(1, Number(c) - 1))}
                    disabled={cantidad <= 1 || !puedeComprar}
                    aria-label="Disminuir cantidad"
                    className="w-10 h-10 rounded-l-xl bg-paper-warm border border-r-0 border-gray-300 flex items-center justify-center text-forest-deep hover:bg-sage/30 disabled:opacity-40 transition-colors focus-visible:ring-2 focus-visible:ring-moss focus:outline-none"
                  >
                    –
                  </button>
                  <input
                    id="cantidad-input"
                    type="number"
                    min={1}
                    max={producto.stock}
                    value={cantidad}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (raw === "") { setCantidad(""); return; }
                      const num = Number(raw);
                      if (Number.isFinite(num)) setCantidad(Math.max(1, Math.min(producto.stock, num)));
                    }}
                    disabled={!puedeComprar}
                    className="w-16 h-10 text-center font-bold text-forest-deep border-y border-gray-300 bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setCantidad((c) => Math.min(producto.stock, Number(c) + 1))}
                    disabled={cantidad >= producto.stock || !puedeComprar}
                    aria-label="Aumentar cantidad"
                    className="w-10 h-10 rounded-r-xl bg-paper-warm border border-l-0 border-gray-300 flex items-center justify-center text-forest-deep hover:bg-sage/30 disabled:opacity-40 transition-colors focus-visible:ring-2 focus-visible:ring-moss focus:outline-none"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Selector de Modalidad */}
              <div>
                <label htmlFor="modalidad-select" className="block text-xs font-semibold text-ink-soft uppercase mb-1.5">
                  Modalidad de entrega
                </label>
                <select
                  id="modalidad-select"
                  value={modalidad}
                  onChange={(e) => {
                    setModalidad(e.target.value);
                    setDestino(null);
                    setAceptaServiciosMapa(false);
                  }}
                  disabled={!puedeComprar}
                  className="w-full h-10 border border-gray-300 bg-white rounded-xl px-3 text-sm focus:outline-none focus:ring-2 focus:ring-moss/40"
                >
                  {modalidadesDisponibles(producto).map((val) => (
                    <option key={val} value={val}>
                      {val === "recojo" ? "Recojo en el local comercial" : "Entrega coordinada"}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="metodo-pago" className="block text-xs font-semibold text-ink-soft uppercase mb-1.5">
                  Método de pago
                </label>
                <select
                  id="metodo-pago"
                  required
                  value={metodoPago}
                  onChange={(event) => setMetodoPago(event.target.value)}
                  disabled={!puedeComprar || enviando || verificando}
                  className="w-full h-10 border border-gray-300 bg-white rounded-xl px-3 text-sm focus:outline-none focus:ring-2 focus:ring-moss/40"
                >
                  {METODOS_PAGO.map((metodo) => (
                    <option key={metodo.value} value={metodo.value}>{metodo.label}</option>
                  ))}
                </select>
                <p className="text-[11px] text-ink-soft mt-1">
                  El pago se coordina con el vendedor; ÓrbiKa no procesa cobros.
                </p>
              </div>

              <div>
                <label htmlFor="fecha-recojo" className="block text-xs font-semibold text-ink-soft uppercase mb-1.5">
                  Fecha y hora de recojo
                </label>
                <input
                  id="fecha-recojo"
                  type="datetime-local"
                  required
                  step="60"
                  min={fechaHoraLimaInput(new Date(Date.now() + 5 * 60 * 1000))}
                  max={fechaHoraLimaInput(new Date(Date.now() + 6 * 60 * 60 * 1000))}
                  value={fechaRecojo}
                  onChange={(event) => setFechaRecojo(event.target.value)}
                  disabled={!puedeComprar || enviando || verificando}
                  className="w-full h-10 border border-gray-300 bg-white rounded-xl px-3 text-sm focus:outline-none focus:ring-2 focus:ring-moss/40"
                />
                <p className="text-[11px] text-ink-soft mt-1">
                  Debe ser dentro de las próximas 6 horas. Si no se recoge, el pedido se cancela y el stock se libera.
                </p>
              </div>
            </div>

            {/* Referencia opcional para entrega coordinada */}
            {modalidad === "coordinada" && (
              <div className="space-y-3">
                <div>
                  <label htmlFor="referencia-entrega" className="block text-xs font-semibold text-ink-soft uppercase mb-1">
                    Referencia de entrega
                  </label>
                  <input
                    id="referencia-entrega"
                    type="text"
                    required
                    maxLength={300}
                    placeholder="Ej. Calle San Martín 450, cerca al mercado central"
                    value={referencia}
                    disabled={!puedeComprar || enviando || verificando}
                    onChange={(event) => {
                      setReferencia(event.target.value);
                      setDestino(null);
                      setResetPin((actual) => actual + 1);
                    }}
                    className="w-full border border-gray-300 bg-white rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-moss/40"
                  />
                </div>
                {!producto.perfiles?.ubicacion_coordenadas_configuradas ? (
                  <p className="rounded-xl border border-amber/40 bg-amber/10 p-3 text-xs text-amber-deep">
                    El negocio todavía no ha fijado su punto de entrega. Puedes usar recojo o avisar al vendedor.
                  </p>
                ) : (
                  <LocationPicker
                    selectedPosition={destino}
                    initialQuery={referencia}
                    resetKey={resetPin}
                    disabled={!puedeComprar || enviando || verificando}
                    onConfirm={(pin) => {
                      setDestino(pin);
                      if (pin.nombre) setReferencia(pin.nombre.slice(0, 300));
                      setErrorCompra("");
                    }}
                  />
                )}
                <label className="flex items-start gap-2 rounded-xl border border-sage/40 bg-paper-warm/60 p-3 text-xs leading-relaxed text-ink-soft">
                  <input
                    type="checkbox"
                    checked={aceptaServiciosMapa}
                    disabled={!puedeComprar || enviando || verificando}
                    onChange={(event) => setAceptaServiciosMapa(event.target.checked)}
                    className="mt-0.5 accent-forest"
                  />
                  <span>
                    Acepto que las coordenadas del comercio y de entrega se envíen a OSRM para calcular y mostrar una ruta estimada.
                    No se comparte mi nombre ni se rastrea al repartidor en vivo.
                  </span>
                </label>
                <p className="text-[10px] leading-relaxed text-ink-soft">
                  El buscador Nominatim solo recibe una dirección si marcas su consentimiento y pulsas “Buscar”.
                  La ruta es aproximada y puede no reflejar tráfico ni la hora real de llegada.
                </p>
              </div>
            )}

            {/* Resumen del Monto a Pagar */}
            <div className="bg-paper-warm rounded-xl p-3.5 flex items-center justify-between border border-forest/10">
              <div>
                <span className="text-xs text-ink-soft block">Total a pagar:</span>
                <span className="font-serif text-2xl font-bold text-forest-deep">
                  S/ {totalPagar}
                </span>
              </div>
              {Number(totalAhorrado) > 0 && (
                <div className="text-right">
                  <span className="text-xs text-moss font-semibold block">Ahorro total:</span>
                  <span className="text-sm font-bold text-moss">
                    S/ {totalAhorrado}
                  </span>
                </div>
              )}
            </div>

            {/* Botón Principal de Compra */}
            {!usuario ? (
              <Link to="/iniciar-sesion" className="block text-center rounded-xl bg-forest text-white px-4 py-3 font-semibold">
                Inicia sesión para comprar
              </Link>
            ) : esRolVendedor ? (
              <div className="bg-amber/15 border border-amber/30 rounded-xl p-3 text-xs text-forest-deep text-center font-medium">
                Has iniciado sesión con cuenta de Vendedor. Los pedidos de compra están habilitados exclusivamente para cuentas de Comprador.
              </div>
            ) : (
              <Button
                variant="primary"
                size="lg"
                fullWidth
                disabled={!puedeComprar}
                loading={verificando}
                onClick={abrirModalCompra}
              >
                {producto.stock <= 0
                  ? "Producto agotado"
                  : producto.estado === "vendido"
                    ? "Producto ya vendido"
                    : DEMO_MODE
                      ? "Demostración: solo lectura"
                      : vencimiento.dias <= 0
                        ? "Producto no disponible por vencimiento"
                        : "Rescatar este alimento ahora"}
              </Button>
            )}

            {/* Mensajes de Éxito o Error de Compra */}
            {errorCompra && (
              <p role="alert" className="text-terra text-xs font-semibold bg-terra-pale p-3 rounded-xl">
                {errorCompra}
              </p>
            )}

            {mensajeExito && (
              <div
                role="status"
                aria-live="polite"
                className="bg-moss/15 border border-moss/30 text-forest p-4 rounded-xl space-y-2 animate-in fade-in"
              >
                <div className="flex items-center gap-2">
                  <svg className="w-5 h-5 text-moss" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                    <polyline points="22 4 12 14.01 9 11.01" />
                  </svg>
                  <p className="font-bold text-sm">
                    ¡Pedido N.° {mensajeExito.id} generado exitosamente!
                  </p>
                </div>
                <p className="text-xs text-forest/90">
                  Estado actual: <strong>{mensajeExito.estado}</strong> · Total: S/ {Number(mensajeExito.montoTotal).toFixed(2)}
                </p>
                {mensajeExito.fechaRecojo && (
                  <p className="text-xs text-forest/90">
                    Recojo: <strong>{new Date(mensajeExito.fechaRecojo).toLocaleString("es-PE", { timeZone: "America/Lima" })}</strong>
                    {mensajeExito.metodoPago && <> · Pago: <strong>{etiquetaMetodoPago(mensajeExito.metodoPago)}</strong></>}
                  </p>
                )}
                <div className="pt-1">
                  <Link
                    to="/mis-pedidos"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-forest underline hover:text-forest-deep"
                  >
                    <span>Ir a Mis pedidos para ver el seguimiento</span>
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal Accesible de Confirmación de Pedido */}
      <ConfirmModal
        isOpen={modalConfirmarAbierto}
        onClose={() => { if (!operacion.current) setModalConfirmarAbierto(false); }}
        onConfirm={ejecutarCompra}
        title="Confirmar tu pedido"
        confirmLabel="Confirmar compra"
        cancelLabel="Revisar"
        loading={enviando}
        message={`¿Deseas confirmar ${cantidad} unidad(es) de "${producto.nombre}" por S/ ${totalPagar}? Modalidad: ${modalidad === "recojo" ? "recojo en tienda" : "entrega coordinada"}. Pago: ${etiquetaMetodoPago(metodoPago)}. Recojo: ${(() => { const iso = fechaHoraLimaAISO(fechaRecojo); return iso ? new Date(iso).toLocaleString("es-PE", { timeZone: "America/Lima" }) : "sin definir"; })()}. El pedido vence en 6 horas si no se recoge.`}
      />

      <Modal isOpen={modalReporteAbierto}
        onClose={() => { if (!envioReporte.current) setModalReporteAbierto(false); }}
        title="Reportar publicación"
        description={`Indica por qué debería revisarse “${producto.nombre}”.`}>
        <form onSubmit={enviarReporte} className="space-y-4">
          <div>
            <label htmlFor="motivo-reporte" className="block text-sm font-semibold text-forest-deep mb-1">Motivo</label>
            <select id="motivo-reporte" required value={motivoReporte} disabled={enviandoReporte}
              onChange={(event) => setMotivoReporte(event.target.value)}
              className="w-full border border-sage rounded-xl px-3 py-2.5 bg-white">
              <option value="informacion_incorrecta">Información incorrecta</option>
              <option value="producto_no_disponible">Producto no disponible</option>
              <option value="contenido_inapropiado">Contenido inapropiado</option>
              <option value="otro">Otro motivo</option>
            </select>
          </div>
          <div>
            <label htmlFor="descripcion-reporte" className="block text-sm font-semibold text-forest-deep mb-1">Detalle opcional</label>
            <textarea id="descripcion-reporte" rows={4} maxLength={500} value={descripcionReporte}
              disabled={enviandoReporte} onChange={(event) => setDescripcionReporte(event.target.value)}
              placeholder="Describe brevemente lo que observaste."
              className="w-full border border-sage rounded-xl px-3 py-2.5 bg-white" />
          </div>
          {errorReporte && <p role="alert" className="text-sm text-terra">{errorReporte}</p>}
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <Button variant="secondary" disabled={enviandoReporte} onClick={() => setModalReporteAbierto(false)}>Cancelar</Button>
            <Button type="submit" loading={enviandoReporte}>Enviar reporte</Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={modalMensajeAbierto}
        onClose={() => { if (!enviandoMensaje) setModalMensajeAbierto(false); }}
        title="Contactar al vendedor"
        description={`Envía una consulta a ${producto.perfiles?.nombre_negocio || producto.perfiles?.nombre || "este comercio"} sobre “${producto.nombre}”.`}
      >
        <form onSubmit={enviarConsultaVendedor} className="space-y-4">
          <div>
            <label htmlFor="mensaje-vendedor" className="block text-sm font-semibold text-forest-deep mb-1">
              Tu mensaje o consulta
            </label>
            <textarea
              id="mensaje-vendedor"
              rows={4}
              maxLength={1000}
              required
              disabled={enviandoMensaje}
              value={textoMensaje}
              onChange={(event) => setTextoMensaje(event.target.value)}
              placeholder="Ej. ¿A qué hora puedo pasar hoy a recoger el pedido?"
              className="w-full border border-sage rounded-xl px-3 py-2.5 bg-white"
            />
          </div>
          {errorMensaje && <p role="alert" className="text-sm text-terra">{errorMensaje}</p>}
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <Button variant="secondary" disabled={enviandoMensaje} onClick={() => setModalMensajeAbierto(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={enviandoMensaje}>
              Enviar consulta
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
