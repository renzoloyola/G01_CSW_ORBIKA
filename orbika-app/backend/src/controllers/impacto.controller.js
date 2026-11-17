import { formatearReporteImpactoCsv, obtenerReporteImpacto, obtenerResumenImpacto } from "../services/impacto.service.js";

export async function resumen(_req, res, next) {
  try {
    res.json(await obtenerResumenImpacto());
  } catch (error) {
    next(error);
  }
}

export async function reporte(req, res, next) {
  try {
    const datos = await obtenerReporteImpacto({
      desde: req.query.desde,
      hasta: req.query.hasta,
    });
    if (req.query.formato === "csv") {
      const csv = formatearReporteImpactoCsv(datos);
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", 'attachment; filename="orbika-reporte-impacto.csv"');
      res.send(`\uFEFF${csv}`);
      return;
    }
    res.json(datos);
  } catch (error) {
    next(error);
  }
}
