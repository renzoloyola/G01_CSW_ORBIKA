import { Router, raw } from "express";
import { subirFotoPerfil } from "../services/imagen.service.js";
import { requireAuth, requireActive } from "../middlewares/auth.middleware.js";
import { actualizarPerfil } from "../services/perfil.service.js";
const router = Router();
router.use(requireAuth);
router.post("/foto", requireActive, raw({ type: ["image/jpeg", "image/png"], limit: "5mb" }), async (req, res, next) => {
  try { res.status(201).json(await subirFotoPerfil(req.perfil, req.body, req.get("content-type")?.split(";")[0]?.trim().toLowerCase())); }
  catch (error) { next(error); }
});
router.get("/", (req, res) => res.json(req.perfil));
router.patch("/", requireActive, async (req, res, next) => {
  try { res.json(await actualizarPerfil(req.perfil, req.body)); } catch (error) { next(error); }
});
export default router;
