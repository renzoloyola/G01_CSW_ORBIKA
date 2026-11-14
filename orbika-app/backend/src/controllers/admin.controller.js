import * as adminService from "../services/admin.service.js";

export async function cuentas(req, res, next) {
  try {
    res.json(await adminService.listarCuentas(req.perfil, { pagina: req.query.pagina, limite: req.query.limite }));
  } catch (error) { next(error); }
}

export async function cambiarEstadoCuenta(req, res, next) {
  try {
    res.json(await adminService.cambiarEstadoCuenta(req.perfil, req.params.id, req.body?.activo));
  } catch (error) { next(error); }
}

export async function reportes(req, res, next) {
  try {
    res.json(await adminService.listarReportesPendientes(req.perfil));
  } catch (error) { next(error); }
}

export async function moderarReporte(req, res, next) {
  try {
    res.json(await adminService.moderarReporte(req.perfil, req.params.id, req.body));
  } catch (error) { next(error); }
}

export async function auditoria(req, res, next) {
  try {
    res.json(await adminService.listarAuditoria(req.perfil, req.query.limite));
  } catch (error) { next(error); }
}
