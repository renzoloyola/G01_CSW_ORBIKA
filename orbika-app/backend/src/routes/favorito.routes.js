import { Router } from "express";
import { requireAuth, requireRole, requireActive } from "../middlewares/auth.middleware.js";
import * as favoritoService from "../services/favorito.service.js";

const router = Router();
router.use(requireAuth, requireRole("comprador", "vendedor"));

router.get("/", async (req, res, next) => {
  try {
    res.json(await favoritoService.listarFavoritos(req.perfil));
  } catch (error) { next(error); }
});

router.post("/", requireActive, async (req, res, next) => {
  try {
    res.status(201).json(await favoritoService.agregarFavorito(req.perfil, req.body?.productoId));
  } catch (error) { next(error); }
});

router.post("/:productoId", requireActive, async (req, res, next) => {
  try {
    res.status(201).json(await favoritoService.agregarFavorito(req.perfil, req.params.productoId));
  } catch (error) { next(error); }
});

router.delete("/:productoId", async (req, res, next) => {
  try {
    res.json(await favoritoService.eliminarFavorito(req.perfil, req.params.productoId));
  } catch (error) { next(error); }
});

export default router;
