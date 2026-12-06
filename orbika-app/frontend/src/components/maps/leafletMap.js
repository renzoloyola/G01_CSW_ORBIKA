import L from "leaflet";
import "leaflet/dist/leaflet.css";

export const TACNA_CENTER = [-18.0146, -70.2536];

export function crearMapaOpenStreetMap(elemento, centro = TACNA_CENTER, zoom = 13) {
  const mapa = L.map(elemento, { scrollWheelZoom: false }).setView(centro, zoom);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(mapa);
  return mapa;
}

export function posicionValida(posicion) {
  return Number.isFinite(posicion?.lat) && posicion.lat >= -90 && posicion.lat <= 90
    && Number.isFinite(posicion?.lng) && posicion.lng >= -180 && posicion.lng <= 180;
}
