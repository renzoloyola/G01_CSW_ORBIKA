import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { crearMapaOpenStreetMap, posicionValida, TACNA_CENTER } from "./leafletMap";

function actualizarMarcador(mapa, marcador, posicion) {
  if (!mapa || !posicionValida(posicion)) return marcador;
  if (marcador) {
    marcador.setLatLng([posicion.lat, posicion.lng]);
    return marcador;
  }
  return L.circleMarker([posicion.lat, posicion.lng], {
    radius: 9,
    color: "#fbf9f2",
    weight: 3,
    fillColor: "#c1502e",
    fillOpacity: 1,
  }).addTo(mapa);
}

export default function LocationPicker({
  selectedPosition = null,
  initialQuery = "",
  resetKey = 0,
  disabled = false,
  onConfirm,
}) {
  const contenedorMapa = useRef(null);
  const mapaRef = useRef(null);
  const marcadorRef = useRef(null);
  const disabledRef = useRef(disabled);
  const abortBusquedaRef = useRef(null);
  const [pinBorrador, setPinBorrador] = useState(selectedPosition);
  const [nombreBorrador, setNombreBorrador] = useState("");
  const [consulta, setConsulta] = useState(initialQuery);
  const [resultados, setResultados] = useState([]);
  const [aceptaBusqueda, setAceptaBusqueda] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const [errorBusqueda, setErrorBusqueda] = useState("");

  useEffect(() => {
    disabledRef.current = disabled;
  }, [disabled]);

  useEffect(() => () => {
    abortBusquedaRef.current?.abort();
  }, []);

  useEffect(() => {
    if (!contenedorMapa.current) return undefined;
    const centro = posicionValida(selectedPosition)
      ? [selectedPosition.lat, selectedPosition.lng]
      : TACNA_CENTER;
    const mapa = crearMapaOpenStreetMap(contenedorMapa.current, centro, posicionValida(selectedPosition) ? 16 : 13);
    mapaRef.current = mapa;
    if (posicionValida(selectedPosition)) {
      marcadorRef.current = actualizarMarcador(mapa, null, selectedPosition);
    }
    mapa.on("click", (evento) => {
      if (disabledRef.current) return;
      const posicion = { lat: evento.latlng.lat, lng: evento.latlng.lng };
      marcadorRef.current = actualizarMarcador(mapa, marcadorRef.current, posicion);
      setPinBorrador(posicion);
      setNombreBorrador("");
    });
    return () => {
      mapa.remove();
      mapaRef.current = null;
      marcadorRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!selectedPosition) {
      setPinBorrador(null);
      setNombreBorrador("");
      if (mapaRef.current && marcadorRef.current) {
        mapaRef.current.removeLayer(marcadorRef.current);
        marcadorRef.current = null;
      }
      return;
    }
    if (!posicionValida(selectedPosition)) return;
    setPinBorrador(selectedPosition);
    setNombreBorrador(selectedPosition.nombre || "");
    if (mapaRef.current) {
      marcadorRef.current = actualizarMarcador(mapaRef.current, marcadorRef.current, selectedPosition);
      mapaRef.current.setView([selectedPosition.lat, selectedPosition.lng], 16);
    }
  }, [selectedPosition?.lat, selectedPosition?.lng]);

  useEffect(() => {
    if (posicionValida(selectedPosition)) return;
    setPinBorrador(null);
    setNombreBorrador("");
    if (mapaRef.current && marcadorRef.current) {
      mapaRef.current.removeLayer(marcadorRef.current);
      marcadorRef.current = null;
    }
  }, [resetKey]);

  async function buscarDireccion(event) {
    event?.preventDefault?.();
    if (disabled) return;
    const termino = consulta.trim();
    if (!aceptaBusqueda) {
      setErrorBusqueda("Acepta el envío de la consulta a OpenStreetMap para buscar la dirección.");
      return;
    }
    if (!termino) {
      setErrorBusqueda("Escribe una dirección o referencia para buscar.");
      return;
    }
    abortBusquedaRef.current?.abort();
    const controlador = new AbortController();
    abortBusquedaRef.current = controlador;
    setBuscando(true);
    setErrorBusqueda("");
    setResultados([]);
    try {
      const parametros = new URLSearchParams({
        format: "jsonv2",
        addressdetails: "1",
        countrycodes: "pe",
        limit: "5",
        q: `${termino}, Tacna, Perú`,
      });
      const respuesta = await fetch(`https://nominatim.openstreetmap.org/search?${parametros}`, {
        headers: { "Accept-Language": "es" },
        signal: controlador.signal,
      });
      if (!respuesta.ok) throw new Error("El buscador de direcciones no está disponible.");
      const lugares = await respuesta.json();
      if (!Array.isArray(lugares)) throw new Error("El buscador devolvió una respuesta inválida.");
      const validos = lugares.filter((lugar) => Number.isFinite(Number(lugar.lat)) && Number.isFinite(Number(lugar.lon)));
      if (!validos.length) {
        setErrorBusqueda("No se encontraron coincidencias. Prueba con otra referencia o coloca el pin en el mapa.");
        return;
      }
      setResultados(validos);
    } catch (error) {
      if (error.name !== "AbortError") {
        setErrorBusqueda(error.message || "No se pudo buscar la dirección. Inténtalo nuevamente.");
      }
    } finally {
      if (abortBusquedaRef.current === controlador) {
        setBuscando(false);
      }
    }
  }

  function elegirResultado(lugar) {
    const posicion = { lat: Number(lugar.lat), lng: Number(lugar.lon) };
    if (!posicionValida(posicion)) {
      setErrorBusqueda("El buscador devolvió una ubicación inválida.");
      return;
    }
    setPinBorrador(posicion);
    setNombreBorrador(lugar.display_name.slice(0, 300));
    setResultados([]);
    if (mapaRef.current) {
      marcadorRef.current = actualizarMarcador(mapaRef.current, marcadorRef.current, posicion);
      mapaRef.current.setView([posicion.lat, posicion.lng], 16);
    }
  }

  return (
    <section className="space-y-3 rounded-2xl border border-sage/40 bg-paper-warm/60 p-4">
      <div>
        <h3 className="font-serif text-lg font-bold text-forest-deep">Confirma el punto en el mapa</h3>
        <p className="mt-1 text-xs text-ink-soft">
          Busca una dirección o pulsa el mapa para colocar el pin. Confirma la ubicación antes de guardar.
        </p>
      </div>

      <div className="space-y-2">
        <label className="block text-xs font-semibold text-forest-deep" htmlFor="mapa-busqueda-direccion">
          Buscar dirección en Tacna
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="mapa-busqueda-direccion"
            value={consulta}
            onChange={(event) => setConsulta(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                buscarDireccion(event);
              }
            }}
            maxLength={200}
            disabled={disabled || buscando}
            placeholder="Ej. Av. San Martín 450"
            className="min-w-0 flex-1 rounded-xl border border-sage bg-white px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-moss/40"
          />
          <button
            type="button"
            onClick={buscarDireccion}
            disabled={disabled || buscando || !aceptaBusqueda}
            className="rounded-xl border border-forest/20 bg-card px-4 py-2 text-sm font-bold text-forest-deep transition hover:bg-sage/30 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {buscando ? "Buscando…" : "Buscar"}
          </button>
        </div>
        <label className="flex items-start gap-2 text-[11px] leading-relaxed text-ink-soft">
          <input
            type="checkbox"
            checked={aceptaBusqueda}
            disabled={disabled}
            onChange={(event) => setAceptaBusqueda(event.target.checked)}
            className="mt-0.5 accent-forest"
          />
          <span>
            Acepto enviar esta consulta de dirección a OpenStreetMap/Nominatim para encontrar el punto.
            No incluyas datos personales innecesarios.
          </span>
        </label>
      </div>

      {resultados.length > 0 && (
        <ul className="space-y-1" aria-label="Resultados de búsqueda">
          {resultados.map((lugar) => (
            <li key={`${lugar.place_id}-${lugar.lat}-${lugar.lon}`}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => elegirResultado(lugar)}
                className="w-full rounded-xl border border-sage/40 bg-card px-3 py-2 text-left text-xs text-forest-deep hover:bg-sage/20 disabled:opacity-50"
              >
                {lugar.display_name}
              </button>
            </li>
          ))}
        </ul>
      )}

      {errorBusqueda && <p role="alert" className="text-xs font-medium text-terra">{errorBusqueda}</p>}

      <div
        ref={contenedorMapa}
        className="relative z-0 isolate h-64 w-full overflow-hidden rounded-2xl border border-sage/50 bg-sage/20 sm:h-72"
        aria-label="Mapa para seleccionar la ubicación"
      />
      {pinBorrador && posicionValida(pinBorrador) ? (
        <p className="text-[11px] text-ink-soft">
          Pin seleccionado: {pinBorrador.lat.toFixed(5)}, {pinBorrador.lng.toFixed(5)}
          {nombreBorrador ? ` · ${nombreBorrador}` : ""}
        </p>
      ) : (
        <p className="text-[11px] text-ink-soft">Aún no has colocado un pin.</p>
      )}
      <p className="text-[10px] text-ink-soft">
        Mapa © OpenStreetMap contributors. El pin se guarda solo al confirmar y guardar los cambios.
      </p>
      <button
        type="button"
        disabled={disabled || !posicionValida(pinBorrador)}
        onClick={() => onConfirm?.({ ...pinBorrador, nombre: nombreBorrador || "" })}
        className="rounded-full bg-forest px-5 py-2.5 text-sm font-bold text-white transition hover:bg-forest-deep disabled:cursor-not-allowed disabled:opacity-50"
      >
        Confirmar este punto
      </button>
    </section>
  );
}
