import { Router } from "express";
import { requireAuth, requireRole, requireActive } from "../middlewares/auth.middleware.js";
import * as mensajeService from "../services/mensaje.service.js";

const router = Router();
router.use(requireAuth, requireRole("comprador", "vendedor"));

router.get("/", async (req, res, next) => {
  try {
    res.json(await mensajeService.listarMensajes(req.perfil, { productoId: req.query.productoId }));
  } catch (error) { next(error); }
});

router.post("/", requireActive, async (req, res, next) => {
  try {
    res.status(201).json(await mensajeService.enviarMensaje(req.perfil, req.body));
  } catch (error) { next(error); }
});

export default router;
