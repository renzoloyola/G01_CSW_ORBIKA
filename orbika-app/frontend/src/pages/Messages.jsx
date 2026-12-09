import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { DEMO_MODE, marketplace, mensajeError } from "../services/marketplace";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { Button, Badge, StatePanel } from "../components/ui";
import { usePageTitle } from "../hooks/usePageTitle";

export default function Messages() {
  usePageTitle("Mensajes y consultas");
  const { perfil } = useAuth();
  const { toast } = useToast();
  const esVendedor = perfil?.rol === "vendedor";

  const [mensajes, setMensajes] = useState([]);
  const [cargando, setCargando] = useState(!DEMO_MODE);
  const [error, setError] = useState("");
  const [conversacionActivaKey, setConversacionActivaKey] = useState(null);
  const [respuesta, setRespuesta] = useState("");
  const [enviando, setEnviando] = useState(false);
  const solicitudRef = useRef(0);

  const cargar = useCallback(async ({ silencioso = false } = {}) => {
    if (DEMO_MODE) return;
    const actual = ++solicitudRef.current;
    if (!silencioso) setCargando(true);
    setError("");
    try {
      const data = await marketplace.listarMensajes();
      if (actual === solicitudRef.current) setMensajes(Array.isArray(data) ? data : []);
    } catch (err) {
      if (actual === solicitudRef.current) setError(mensajeError(err, "No se pudieron cargar tus mensajes."));
    } finally {
      if (actual === solicitudRef.current) setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar();
    return () => { solicitudRef.current++; };
  }, [cargar]);

  const conversaciones = useMemo(() => {
    const mapa = new Map();
    for (const msg of mensajes) {
      const key = `${msg.producto_id}::${msg.comprador_id}`;
      if (!mapa.has(key)) {
        mapa.set(key, {
          key,
          producto_id: msg.producto_id,
          comprador_id: msg.comprador_id,
          vendedor_id: msg.vendedor_id,
          producto: msg.producto,
          comprador: msg.comprador,
          vendedor: msg.vendedor,
          mensajes: [],
        });
      }
      mapa.get(key).mensajes.push(msg);
    }
    return Array.from(mapa.values()).sort((a, b) => {
      const ultimoA = a.mensajes.at(-1)?.creado_en || "";
      const ultimoB = b.mensajes.at(-1)?.creado_en || "";
      return ultimoB.localeCompare(ultimoA);
    });
  }, [mensajes]);

  const conversacionSeleccionada = useMemo(() => {
    if (!conversaciones.length) return null;
    return conversaciones.find((c) => c.key === conversacionActivaKey) || conversaciones[0];
  }, [conversaciones, conversacionActivaKey]);

  async function enviarRespuesta(event) {
    event.preventDefault();
    if (!conversacionSeleccionada || !respuesta.trim() || enviando || DEMO_MODE) return;
    setEnviando(true);
    try {
      const soyVendedorDelHilo = conversacionSeleccionada.vendedor_id === perfil?.id;
      await marketplace.enviarMensaje({
        productoId: conversacionSeleccionada.producto_id,
        mensaje: respuesta.trim(),
        ...(soyVendedorDelHilo ? { compradorId: conversacionSeleccionada.comprador_id } : {}),
      });
      setRespuesta("");
      toast.success("Mensaje enviado.");
      await cargar({ silencioso: true });
    } catch (err) {
      toast.error(mensajeError(err, "No se pudo enviar el mensaje."));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="max-w-6xl mx-auto px-4 py-8 sm:py-12 min-w-0">
      <div className="mb-8">
        <span className="text-xs font-bold uppercase tracking-[0.18em] text-moss">
          Comunicación directa
        </span>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-forest-deep mt-1">
          {esVendedor ? "Consultas de compradores" : "Mis consultas a vendedores"}
        </h1>
        <p className="text-ink-soft text-sm sm:text-base mt-2 max-w-2xl">
          {esVendedor
            ? "Responde las dudas de los compradores sobre horarios de recojo, ingredientes o entrega de tus ofertas."
            : "Coordina directamente con los comercios locales detalles sobre tus alimentos antes o después de comprar."}
        </p>
      </div>

      {cargando && (
        <div role="status" className="py-16 text-center text-ink-soft">
          Cargando conversaciones…
        </div>
      )}

      {error && (
        <StatePanel
          type="error"
          title="No se pudieron cargar los mensajes"
          description={error}
          actionLabel="Reintentar"
          onAction={cargar}
        />
      )}

      {!cargando && !error && conversaciones.length === 0 && (
        <StatePanel
          type="empty"
          title="Aún no tienes mensajes registrados"
          description={
            esVendedor
              ? "Cuando un comprador envíe una consulta desde la ficha de tus productos, aparecerá aquí."
              : "Puedes enviar una consulta a cualquier comercio desde el botón «Contactar al vendedor» en el detalle del producto."
          }
        />
      )}

      {!cargando && !error && conversaciones.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Lista de conversaciones */}
          <div className="bg-card border border-sage/40 rounded-2xl p-4 space-y-2 shadow-xs">
            <h2 className="text-xs font-bold uppercase tracking-wider text-ink-soft px-2 pb-1">
              Conversaciones ({conversaciones.length})
            </h2>
            {conversaciones.map((conv) => {
              const activa = conversacionSeleccionada?.key === conv.key;
              const ultimo = conv.mensajes.at(-1);
              const soyVendedorDelHilo = conv.vendedor_id === perfil?.id;
              const contraparte = soyVendedorDelHilo
                ? conv.comprador?.nombre || "Comprador"
                : conv.vendedor?.nombre_negocio || conv.vendedor?.nombre || "Comercio";

              return (
                <button
                  key={conv.key}
                  type="button"
                  onClick={() => setConversacionActivaKey(conv.key)}
                  className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                    activa
                      ? "bg-forest text-white border-forest shadow-xs"
                      : "bg-paper-warm/70 hover:bg-sage/25 border-sage/30 text-forest-deep"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-serif font-bold text-sm truncate">
                      {conv.producto?.nombre || `Producto #${conv.producto_id}`}
                    </span>
                    <Badge variant={activa ? "warning" : "neutral"} size="sm">
                      {conv.mensajes.length}
                    </Badge>
                  </div>
                  <p className={`text-xs mt-1 truncate ${activa ? "text-sage-pale" : "text-ink-soft"}`}>
                    {soyVendedorDelHilo ? `Cliente: ${contraparte}` : `Comercio: ${contraparte}`}
                  </p>
                  {ultimo && (
                    <p className={`text-xs mt-1.5 truncate ${activa ? "text-white/90" : "text-ink-soft/80"}`}>
                      “{ultimo.mensaje}”
                    </p>
                  )}
                </button>
              );
            })}
          </div>

          {/* Hilo de mensajes activo */}
          {conversacionSeleccionada && (
            <div className="lg:col-span-2 bg-card border border-sage/40 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-sage/30">
                <div>
                  <h2 className="font-serif text-xl font-bold text-forest-deep">
                    {conversacionSeleccionada.producto?.nombre || `Producto #${conversacionSeleccionada.producto_id}`}
                  </h2>
                  <p className="text-xs text-ink-soft mt-0.5">
                    {conversacionSeleccionada.vendedor_id === perfil?.id
                      ? `Conversación con ${conversacionSeleccionada.comprador?.nombre || "Comprador"}`
                      : `Comercio: ${conversacionSeleccionada.vendedor?.nombre_negocio || conversacionSeleccionada.vendedor?.nombre || "Vendedor"}`}
                  </p>
                </div>
                <Link
                  to={`/productos/${conversacionSeleccionada.producto_id}`}
                  className="text-xs font-semibold text-moss hover:text-forest underline"
                >
                  Ver ficha del producto →
                </Link>
              </div>

              <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                {conversacionSeleccionada.mensajes.map((msg) => {
                  const esMio = msg.remitente_id === perfil?.id;
                  return (
                    <article
                      key={msg.id}
                      className={`p-3.5 rounded-2xl max-w-[85%] ${
                        esMio
                          ? "ml-auto bg-forest text-white"
                          : "mr-auto bg-paper-warm border border-sage/40 text-forest-deep"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3 text-[11px] opacity-80 mb-1">
                        <span className="font-semibold">
                          {esMio ? "Tú" : msg.remitente?.nombre_negocio || msg.remitente?.nombre || "Participante"}
                        </span>
                        <time>
                          {new Date(msg.creado_en).toLocaleString("es-PE", {
                            dateStyle: "short",
                            timeStyle: "short",
                          })}
                        </time>
                      </div>
                      <p className="text-sm whitespace-pre-line leading-relaxed">{msg.mensaje}</p>
                    </article>
                  );
                })}
              </div>

              <form onSubmit={enviarRespuesta} className="pt-3 border-t border-sage/30 space-y-3">
                <div>
                  <label htmlFor="respuesta-mensaje" className="block text-xs font-semibold uppercase text-ink-soft mb-1">
                    Escribir mensaje
                  </label>
                  <textarea
                    id="respuesta-mensaje"
                    rows={3}
                    maxLength={1000}
                    required
                    disabled={enviando}
                    value={respuesta}
                    onChange={(event) => setRespuesta(event.target.value)}
                    placeholder="Escribe tu respuesta o consulta…"
                    className="w-full border border-sage rounded-xl px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-moss/40"
                  />
                </div>
                <div className="flex justify-end">
                  <Button type="submit" loading={enviando} disabled={!respuesta.trim()}>
                    Enviar mensaje
                  </Button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
