import { Router } from "express";
import { requireAuth, requireRole, requireActive } from "../middlewares/auth.middleware.js";
import * as adminController from "../controllers/admin.controller.js";

const router = Router();
router.use(requireAuth, requireRole("administrador"), requireActive);
router.get("/cuentas", adminController.cuentas);
router.patch("/cuentas/:id/estado", adminController.cambiarEstadoCuenta);
router.get("/reportes", adminController.reportes);
router.patch("/reportes/:id", adminController.moderarReporte);
router.get("/auditoria", adminController.auditoria);
router.get("/categorias", adminController.categorias);
router.post("/categorias", adminController.crearCategoria);
router.patch("/categorias/:id", adminController.actualizarCategoria);

export default router;
