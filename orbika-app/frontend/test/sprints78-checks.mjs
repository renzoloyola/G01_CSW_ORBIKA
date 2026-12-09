import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

export async function comprobarSprints78({ origin, setup, login, root }) {
  const output = path.join(root, "../docs/evidencias/sprints-07-08");
  await mkdir(output, { recursive: true });
  const casos = [];

  const impacto = await setup(origin);
  try {
    await impacto.page.goto(`${origin}/impacto`);
    await impacto.page.getByRole("heading", { name: "Lo bueno no se desperdicia. Se rescata.", exact: true }).waitFor();
    await impacto.page.locator("main article").nth(0).getByText("2", { exact: true }).waitFor();
    await impacto.page.locator("main article").nth(1).getByText("3", { exact: true }).waitFor();
    await impacto.page.getByText(/con peso histórico/).waitFor();
    await impacto.page.screenshot({ path: path.join(output, "impacto.png"), fullPage: true });
    casos.push("Resumen público de pedidos completados y cobertura de snapshots");
    assert.deepEqual(impacto.errors, []);
  } finally { await impacto.context.close(); }

  const reporte = await setup(origin);
  try {
    await login(reporte.page, origin, "buyer");
    await reporte.page.goto(`${origin}/productos/501`);
    await reporte.page.getByRole("button", { name: "Reportar publicación", exact: true }).click();
    const modal = reporte.page.getByRole("dialog");
    await modal.getByLabel("Motivo", { exact: true }).selectOption("contenido_inapropiado");
    await modal.getByLabel("Detalle opcional", { exact: true }).fill("Revisar la información de la oferta");
    await modal.getByRole("button", { name: "Enviar reporte", exact: true }).click();
    await reporte.page.getByText("Reporte enviado para revisión", { exact: true }).waitFor();
    assert.equal(reporte.state.reportes.length, 2);
    await reporte.page.screenshot({ path: path.join(output, "reporte-enviado.png"), fullPage: true });

    await reporte.page.goto(`${origin}/administracion`);
    await reporte.page.waitForURL(`${origin}/`);
    assert.equal(reporte.state.rutasAdministrativas.length, 0);
    casos.push("Reporte de publicación enviado; comprador bloqueado del panel administrativo");
    assert.deepEqual(reporte.errors, []);
  } finally { await reporte.context.close(); }

  const administracion = await setup(origin);
  try {
    await login(administracion.page, origin, "admin");
    await administracion.page.goto(`${origin}/administracion`);
    await administracion.page.getByRole("heading", { name: "Administración", exact: true }).waitFor();
    await administracion.page.getByText("comprador@example.test", { exact: true }).waitFor();
    const cuentaComprador = administracion.page.locator("main article").filter({ hasText: "comprador@example.test" });

    await cuentaComprador.getByRole("button", { name: "Suspender cuenta", exact: true }).click();
    await administracion.page.getByRole("dialog").getByRole("button", { name: "Suspender", exact: true }).click();
    await cuentaComprador.getByText("Suspendida", { exact: false }).waitFor();
    await cuentaComprador.getByRole("button", { name: "Reactivar cuenta", exact: true }).click();
    await cuentaComprador.getByText("Habilitada", { exact: false }).waitFor();
    assert.equal(administracion.state.auditoria.filter((evento) => evento.objeto_tipo === "cuenta").length, 2);
    await administracion.page.screenshot({ path: path.join(output, "cuentas-administradas.png"), fullPage: true });

    await administracion.page.getByRole("tab", { name: "Reportes pendientes", exact: true }).click();
    await administracion.page.getByText("Pan de prueba", { exact: true }).waitFor();
    await administracion.page.getByRole("button", { name: "Retirar publicación", exact: true }).click();
    const modal = administracion.page.getByRole("dialog");
    await modal.getByLabel("Nota de resolución (opcional)", { exact: true }).fill("Información no verificable");
    await modal.getByRole("button", { name: "Retirar y registrar", exact: true }).click();
    await administracion.page.getByText("No hay reportes pendientes", { exact: true }).waitFor();
    assert.equal(administracion.state.productoRetirado, true);
    await administracion.page.getByRole("tab", { name: "Auditoría", exact: true }).click();
    await administracion.page.getByText("Publicación retirada", { exact: true }).waitFor();
    await administracion.page.getByText("Resolución: Información no verificable", { exact: true }).waitFor();
    assert.equal(administracion.state.auditoria.some((evento) => evento.actor_id === "admin" && evento.resultado === "completado"), true);
    await administracion.page.screenshot({ path: path.join(output, "auditoria.png"), fullPage: true });

    await administracion.page.setViewportSize({ width: 320, height: 740 });
    assert.equal(await administracion.page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    casos.push("Suspensión/reactivación, retiro reportado y auditoría desde cuenta administradora");
    assert.deepEqual(administracion.errors, []);
  } finally { await administracion.context.close(); }

  await writeFile(path.join(output, "interfaz.json"), JSON.stringify({
    fecha: new Date().toISOString(), entorno: "Edge, build Vite de producción, API/Auth simuladas",
    casos,
  }, null, 2));
  console.log("PASS sprints 7-8: " + casos.join("; "));
}
