import { obtenerResumenImpacto } from "../services/impacto.service.js";

export async function resumen(_req, res, next) {
  try {
    res.json(await obtenerResumenImpacto());
  } catch (error) {
    next(error);
  }
}
