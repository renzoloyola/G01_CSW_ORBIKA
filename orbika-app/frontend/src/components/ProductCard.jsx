import { useState } from "react";
import { Link } from "react-router-dom";
import {
  calcularAhorro,
  calcularEstadoVencimiento,
  calcularNivelStock,
} from "../pages/product.helpers";
import Badge from "./ui/Badge";

const ETIQUETAS_ESTADO = {
  disponible: { texto: "Disponible", variant: "success" },
  proximo_a_vencer: { texto: "Próximo a vencer", variant: "warning" },
  vendido: { texto: "Vendido", variant: "danger" },
  no_disponible: { texto: "No disponible", variant: "neutral" },
};

export default function ProductCard({ producto }) {
  const [imagenNoDisponible, setImagenNoDisponible] = useState(false);
  const estadoInfo = ETIQUETAS_ESTADO[producto.estado] ?? ETIQUETAS_ESTADO.disponible;
  const ahorro = calcularAhorro(producto.precio_original, producto.precio_actual);
  const vencimiento = calcularEstadoVencimiento(producto.fecha_vencimiento);
  const stockInfo = calcularNivelStock(producto.stock);

  const porcentajeDescuento = ahorro.porcentaje;
  const mostrarImagen = Boolean(producto.foto_url && !imagenNoDisponible);

  return (
    <Link
      to={`/productos/${producto.id}`}
      className="group flex h-full flex-col overflow-hidden rounded-[1.75rem_1.75rem_1.75rem_0.65rem] border border-sage/40 bg-card shadow-card transition-all duration-300 hover:-translate-y-1 hover:border-moss/50 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-moss focus-visible:ring-offset-2"
      aria-label={`Ver detalles de ${producto.nombre}, precio S/ ${Number(producto.precio_actual).toFixed(2)}`}
    >
      {/* Contenedor de Imagen y Badges superpuestos */}
      <div className="aspect-[4/3] bg-paper-warm flex items-center justify-center relative overflow-hidden select-none">
        {mostrarImagen ? (
          <img
            src={producto.foto_url}
            alt={producto.nombre}
            loading="lazy"
            decoding="async"
            onError={() => setImagenNoDisponible(true)}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-sage/40 via-paper-warm to-amber/20 text-forest/70 p-4">
            <div className="absolute -right-8 -top-10 w-36 h-36 rounded-full border border-forest/10" />
            <div className="absolute -left-10 -bottom-16 w-40 h-40 rounded-full border border-amber/20" />
            <svg
              className="w-11 h-11 mb-2 relative"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <polyline points="21 15 16 10 5 21" />
            </svg>
            <span className="relative text-[11px] font-semibold uppercase tracking-wider">
              {producto.categorias?.nombre || "Producto local"}
            </span>
            <span className="relative text-[10px] mt-1 text-ink-soft/70">
              {imagenNoDisponible ? "Foto no disponible" : "Imagen referencial"}
            </span>
          </div>
        )}
        {mostrarImagen && (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-forest-deep/20 via-transparent to-transparent pointer-events-none"
          />
        )}

        {/* Badge de Descuento estilo sello circular */}
        {porcentajeDescuento > 0 && (
          <div
            className="absolute top-3 right-3 bg-terra text-white px-2.5 py-1 rounded-full font-bold text-xs tracking-tight shadow-md flex items-center gap-1 -rotate-2"
            title={`Ahorras S/ ${ahorro.montoAhorro.toFixed(2)}`}
          >
            <span>-{porcentajeDescuento}%</span>
          </div>
        )}

        {/* Badge de Disponibilidad */}
        <div className="absolute top-3 left-3 flex flex-col gap-1 items-start">
          <Badge
            variant={estadoInfo.variant}
            size="sm"
            dot
            className="bg-card/95 backdrop-blur-xs shadow-xs"
          >
            {estadoInfo.texto}
          </Badge>

          {/* Badge de Stock Crítico */}
          {stockInfo.nivel === "critico" && producto.estado !== "vendido" && (
            <span className="bg-amber text-forest-deep text-[10px] font-bold px-2 py-0.5 rounded-md shadow-xs">
              {stockInfo.texto}
            </span>
          )}

          {producto.perfiles?.plan_premium && (
            <span className="bg-forest text-amber text-[10px] font-bold px-2 py-0.5 rounded-md shadow-xs">
              ★ Destacado
            </span>
          )}
        </div>
      </div>

      {/* Contenido de la Tarjeta */}
      <div className="p-4 flex-1 flex flex-col">
        <div>
          {/* Categoría o Zona */}
          <div className="flex items-center justify-between gap-2 text-[10px] text-ink-soft mb-2 font-medium">
            <span
              title={producto.categorias?.nombre || "Alimento"}
              className="text-forest bg-sage/25 font-semibold uppercase tracking-wide truncate max-w-[68%] px-2 py-1 rounded-full"
            >
              {producto.categorias?.nombre || "Alimento"}
            </span>
            {(producto.zona || producto.perfiles?.ubicacion) && (
              <span className="text-ink-soft/80 truncate max-w-[36%] flex items-center gap-1">
                <svg className="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
                {producto.zona || producto.perfiles?.ubicacion}
              </span>
            )}
          </div>

          {/* Título */}
          <h3 className="font-semibold text-forest-deep text-[17px] group-hover:text-forest line-clamp-2 leading-snug min-h-[2.75rem]">
            {producto.nombre}
          </h3>
        </div>

        <div className="pt-3 mt-4 border-t border-sage/25 space-y-2.5">
          <div className="flex items-baseline gap-2">
            <span className="font-serif font-bold text-2xl text-forest-deep whitespace-nowrap">
              S/ {Number(producto.precio_actual).toFixed(2)}
            </span>
            {Number(producto.precio_original) > Number(producto.precio_actual) && (
              <span className="text-xs text-ink-soft/55 line-through whitespace-nowrap">
                S/ {Number(producto.precio_original).toFixed(2)}
              </span>
            )}
          </div>

          {ahorro.montoAhorro > 0 && (
            <span className="inline-flex text-[11px] font-semibold text-moss bg-moss/10 px-2.5 py-1 rounded-full">
              Ahorras S/ {ahorro.montoAhorro.toFixed(2)}
            </span>
          )}

          {/* Indicador de Vencimiento */}
          <div
            className={`text-xs flex items-center gap-1.5 font-medium ${
              vencimiento.esCritico ? "text-terra font-semibold" : "text-ink-soft"
            }`}
          >
            <svg
              className={`w-3.5 h-3.5 shrink-0 ${vencimiento.esCritico ? "text-terra" : "text-ink-soft/60"}`}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
            <span className="truncate">{vencimiento.texto}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}
