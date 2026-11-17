import { Router } from "express";
import { requireAuth, requireRole, requireActive } from "../middlewares/auth.middleware.js";
import * as suscripcionService from "../services/suscripcion.service.js";

const router = Router();
router.use(requireAuth, requireRole("comprador", "vendedor"));

router.get("/", async (req, res, next) => {
  try {
    res.json(await suscripcionService.obtenerMiSuscripcion(req.perfil));
  } catch (error) { next(error); }
});

router.post("/", requireActive, async (req, res, next) => {
  try {
    res.status(201).json(await suscripcionService.suscribirPlanPremium(req.perfil, req.body));
  } catch (error) { next(error); }
});

router.post("/cancelar", async (req, res, next) => {
  try {
    res.json(await suscripcionService.cancelarSuscripcionPremium(req.perfil));
  } catch (error) { next(error); }
});

router.delete("/", async (req, res, next) => {
  try {
    res.json(await suscripcionService.cancelarSuscripcionPremium(req.perfil));
  } catch (error) { next(error); }
});

export default router;
