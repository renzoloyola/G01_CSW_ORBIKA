import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { crearMapaOpenStreetMap, posicionValida } from "../maps/leafletMap";

function coordenadasPedido(pedido) {
  const origen = { lat: pedido.origen_latitud, lng: pedido.origen_longitud };
  const destino = { lat: pedido.destino_latitud, lng: pedido.destino_longitud };
  return posicionValida(origen) && posicionValida(destino) ? { origen, destino } : null;
}

function textoDuracion(segundos) {
  const minutos = Math.max(1, Math.round(segundos / 60));
  if (minutos < 60) return `aprox. ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return resto ? `aprox. ${horas} h ${resto} min` : `aprox. ${horas} h`;
}

export default function DeliveryRouteMap({ pedido }) {
  const [abierto, setAbierto] = useState(false);
  const [ruta, setRuta] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [intento, setIntento] = useState(0);
  const contenedorMapa = useRef(null);
  const ubicaciones = coordenadasPedido(pedido);
  const consentimientoGuardado = Boolean(pedido.mapa_consentido_at);

  useEffect(() => {
    setRuta(null);
    setError("");
  }, [ubicaciones?.origen.lat, ubicaciones?.origen.lng, ubicaciones?.destino.lat, ubicaciones?.destino.lng]);

  useEffect(() => {
    if (!abierto || !ubicaciones || !consentimientoGuardado || ruta || error) return undefined;
    const controlador = new AbortController();
    let vigente = true;
    async function cargarRuta() {
      setCargando(true);
      setError("");
      try {
        const { origen, destino } = ubicaciones;
        const url = `https://router.project-osrm.org/route/v1/driving/${origen.lng},${origen.lat};${destino.lng},${destino.lat}?overview=full&geometries=geojson&steps=false`;
        const respuesta = await fetch(url, { signal: controlador.signal });
        if (!respuesta.ok) throw new Error("El servicio de rutas no está disponible.");
        const datos = await respuesta.json();
        const trayecto = datos.code === "Ok" ? datos.routes?.[0] : null;
        if (!trayecto?.geometry?.coordinates?.length || !Number.isFinite(trayecto.duration)
            || !Number.isFinite(trayecto.distance)) {
          throw new Error("No se encontró una ruta para estos puntos.");
        }
        if (vigente) setRuta(trayecto);
      } catch (errorCarga) {
        if (vigente && errorCarga.name !== "AbortError") {
          setError(errorCarga.message || "No se pudo calcular la ruta. Inténtalo nuevamente.");
        }
      } finally {
        if (vigente) setCargando(false);
      }
    }
    cargarRuta();
    return () => {
      vigente = false;
      controlador.abort();
    };
  }, [abierto, ubicaciones?.origen.lat, ubicaciones?.origen.lng, ubicaciones?.destino.lat, ubicaciones?.destino.lng, consentimientoGuardado, ruta, error, intento]);

  useEffect(() => {
    if (!abierto || !ruta || !contenedorMapa.current || !ubicaciones) return undefined;
    const { origen, destino } = ubicaciones;
    const mapa = crearMapaOpenStreetMap(contenedorMapa.current, [origen.lat, origen.lng], 12);
    const inicio = L.circleMarker([origen.lat, origen.lng], {
      radius: 8, color: "#fbf9f2", weight: 3, fillColor: "#d98c2b", fillOpacity: 1,
    }).addTo(mapa);
    inicio.bindTooltip("Comercio");
    const fin = L.circleMarker([destino.lat, destino.lng], {
      radius: 8, color: "#fbf9f2", weight: 3, fillColor: "#c1502e", fillOpacity: 1,
    }).addTo(mapa);
    fin.bindTooltip("Entrega");
    const puntos = ruta.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
    const linea = L.polyline(puntos, { color: "#1e3a2b", weight: 5, opacity: 0.85 }).addTo(mapa);
    mapa.fitBounds(linea.getBounds().pad(0.15), { maxZoom: 15 });
    return () => mapa.remove();
  }, [abierto, ruta, ubicaciones?.origen.lat, ubicaciones?.origen.lng, ubicaciones?.destino.lat, ubicaciones?.destino.lng]);

  return (
    <section className="mt-3 rounded-2xl border border-sage/40 bg-paper-warm/60 p-3.5">
      <button
        type="button"
        aria-expanded={abierto}
        onClick={() => setAbierto((valor) => !valor)}
        className="flex w-full items-center justify-between gap-3 text-left"
      >
        <span>
          <span className="block text-sm font-bold text-forest-deep">Ruta de entrega</span>
          <span className="block text-[11px] text-ink-soft">Trayecto estimado desde el comercio, sin GPS en vivo</span>
        </span>
        <span className="shrink-0 rounded-full bg-forest px-4 py-2 text-xs font-bold text-white">
          {abierto ? "Ocultar mapa" : "Ver ruta"}
        </span>
      </button>

      {abierto && !ubicaciones && (
        <p className="mt-3 text-xs text-ink-soft">
          Este pedido no tiene coordenadas confirmadas. La ruta está disponible para nuevas entregas con pin guardado.
        </p>
      )}
      {abierto && ubicaciones && !consentimientoGuardado && (
        <p className="mt-3 text-xs text-ink-soft">
          No se solicitó el cálculo externo de ruta para este pedido; sus coordenadas no se enviarán al servicio de rutas.
        </p>
      )}
      {abierto && ubicaciones && consentimientoGuardado && cargando && (
        <p className="mt-3 text-xs text-forest-deep" role="status">Calculando el trayecto estimado…</p>
      )}
      {abierto && error && (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p role="alert" className="text-xs text-terra">{error}</p>
          <button
            type="button"
            onClick={() => { setError(""); setIntento((valor) => valor + 1); }}
            className="self-start rounded-full border border-forest/20 px-3 py-1.5 text-xs font-bold text-forest-deep hover:bg-sage/30"
          >
            Reintentar
          </button>
        </div>
      )}
      {abierto && ruta && (
        <div className="mt-3 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-sage/30 bg-card px-3 py-2">
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-ink-soft">Distancia</span>
              <strong className="font-serif text-lg text-forest-deep">{(ruta.distance / 1000).toFixed(1)} km</strong>
            </div>
            <div className="rounded-xl border border-sage/30 bg-card px-3 py-2">
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-ink-soft">En ruta</span>
              <strong className="font-serif text-lg text-forest-deep">{textoDuracion(ruta.duration)}</strong>
            </div>
          </div>
          <div
            ref={contenedorMapa}
            className="h-56 w-full overflow-hidden rounded-2xl border border-sage/50 bg-sage/20 sm:h-64"
            aria-label="Mapa de la ruta estimada del comercio al destino"
          />
          <p className="text-[10px] leading-relaxed text-ink-soft">
            Estimación de conducción de OSRM; no considera tráfico ni ubicación real del repartidor y no representa una hora exacta de llegada.
            Mapa © OpenStreetMap contributors.
          </p>
        </div>
      )}
    </section>
  );
}
