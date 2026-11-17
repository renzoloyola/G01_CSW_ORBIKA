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

export async function categorias(req, res, next) {
  try {
    res.json(await adminService.listarCategoriasAdmin(req.perfil));
  } catch (error) { next(error); }
}

export async function crearCategoria(req, res, next) {
  try {
    res.status(201).json(await adminService.crearCategoriaAdmin(req.perfil, req.body));
  } catch (error) { next(error); }
}

export async function actualizarCategoria(req, res, next) {
  try {
    res.json(await adminService.actualizarCategoriaAdmin(req.perfil, req.params.id, req.body));
  } catch (error) { next(error); }
}
