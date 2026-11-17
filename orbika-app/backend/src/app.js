import express from "express";
import cors from "cors";
import productoRoutes from "./routes/producto.routes.js";
import imagenRoutes from "./routes/imagen.routes.js";
import pedidoRoutes from "./routes/pedido.routes.js";
import perfilRoutes from "./routes/perfil.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import favoritoRoutes from "./routes/favorito.routes.js";
import mensajeRoutes from "./routes/mensaje.routes.js";
import suscripcionRoutes from "./routes/suscripcion.routes.js";
import { resumen, reporte } from "./controllers/impacto.controller.js";
import { errorHandler } from "./middlewares/error.middleware.js";

export function createApp() {
  const app = express();
  app.use(cors({ origin: process.env.FRONTEND_URL || "http://localhost:5173" }));
  app.use("/api/imagenes", imagenRoutes);
  app.use(express.json({ limit: "100kb" }));
  app.get("/api/salud", (_req, res) => res.json({ ok: true, servicio: "ÓrbiKa API" }));
  app.get("/api/impacto", resumen);
  app.get("/api/impacto/reporte", reporte);
  app.use("/api/productos", productoRoutes);
  app.use("/api/pedidos", pedidoRoutes);
  app.use("/api/perfil", perfilRoutes);
  app.use("/api/favoritos", favoritoRoutes);
  app.use("/api/mensajes", mensajeRoutes);
  app.use("/api/suscripciones", suscripcionRoutes);
  app.use("/api/admin", adminRoutes);
  app.use((_req, res) => res.status(404).json({ error: "Ruta no encontrada.", code: "NOT_FOUND" }));
  app.use(errorHandler);
  return app;
}

