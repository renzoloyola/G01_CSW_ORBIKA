// Pruebas de interfaz en navegador aislado. API y Auth se simulan; no acceden
// a la base remota. ORBIKA_PLAYWRIGHT_ENTRYPOINT permite usar el runtime de Codex.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import { comprobarSprint3 } from "./sprint3-checks.mjs";
import { comprobarSprint4 } from "./sprint4-checks.mjs";
import { comprobarSprints56 } from "./sprints56-checks.mjs";
import { comprobarSprints78 } from "./sprints78-checks.mjs";
const sprint56 = process.argv.includes("--sprint56");
const sprint78 = process.argv.includes("--sprint78");
const sprint3 = process.argv.includes("--sprint3");
const sprint4 = process.argv.includes("--sprint4");
const produccion = sprint3 || sprint4 || sprint56 || sprint78;
const buildDir = sprint78 ? "test-results/sprints-07-08-build" : `test-results/sprint${sprint4 ? 4 : 3}-build`;
const { chromium } = await import(process.env.ORBIKA_PLAYWRIGHT_ENTRYPOINT
  ? pathToFileURL(process.env.ORBIKA_PLAYWRIGHT_ENTRYPOINT).href : "playwright");
const root = fileURLToPath(new URL("..", import.meta.url));
const servers = [];
let browser;
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aMesAAAAASUVORK5CYII=", "base64");
const producto = { id: 501, nombre: "Alimento de prueba", descripcion: "Oferta de prueba", precio_original: 10, precio_actual: 5,
  fecha_vencimiento: "2099-01-01", stock: 3, estado: "disponible", categoria_id: 1,
  categorias: { nombre: "Panadería" }, vendedor_id: "seller", perfiles: { nombre_negocio: "Comercio de prueba", ubicacion: "Tacna" },
  modalidad_entrega: "recojo", zona: "Tacna", foto_url: null };
function authSession(actor, email) {
  const user = { id: actor, email, aud: "authenticated", role: "authenticated", app_metadata: { provider: "email" }, user_metadata: {}, identities: [{ provider: "email" }], created_at: new Date().toISOString() };
  const enc = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return { access_token: `${enc({ alg: "HS256", typ: "JWT" })}.${enc({ sub: actor, aud: "authenticated", role: "authenticated", exp })}.test`, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "test-refresh", user };
}
async function start(port, demo) {
  const env = { ...process.env, VITE_DEMO_MODE: String(demo), VITE_SUPABASE_URL: "http://127.0.0.1:54329", VITE_SUPABASE_ANON_KEY: "local-test-key", VITE_API_URL: "http://127.0.0.1:4019/api" };
  if (produccion) {
    await new Promise((resolve, reject) => {
      const build = spawn(process.execPath, [path.join(root, "node_modules/vite/bin/vite.js"), "build", "--outDir", buildDir], { cwd: root, windowsHide: true, env, stdio: "pipe" });
      let output = "";
      build.stdout.on("data", (d) => { output += d; });
      build.stderr.on("data", (d) => { output += d; });
      build.on("error", reject);
      build.on("exit", (code) => code === 0 ? resolve() : reject(new Error(output)));
    });
  }
  const proc = spawn(process.execPath, [path.join(root, "node_modules/vite/bin/vite.js"), ...(produccion ? ["preview", "--outDir", buildDir] : []), "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
    cwd: root, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
    env,
  });
  servers.push(proc);
  let output = "";
  proc.stdout.on("data", (data) => { output += data; });
  proc.stderr.on("data", (data) => { output += data; });
  const origin = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) {
    if (proc.exitCode != null) throw new Error(`Vite no arrancó: ${output}`);
    try { if ((await fetch(origin)).ok) return origin; } catch { /* esperando */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Vite tardó demasiado: ${output}`);
}
async function setup(origin) {
  const context = await browser.newContext();
  const state = { actor: "buyer", signupMode: "pending", recoveryError: false, signupRequests: [], catalogo: [producto], pedidos: [], pedidoError: false, categoriasError: false, catalogRequests: [], delay: 0, slowSearch: null, catalogError: false, rejectCompra: true, rejectPublicacion: true, compras: [], publicaciones: [], imagenes: 0, apiCalls: 0, supabaseCalls: 0,
    impacto: { pedidos_completados: 2, unidades_revalorizadas: 3, kilogramos_estimados: 1, unidades_con_peso: 2, unidades_peso_desconocido: 1, ahorro_estimado: 10, unidades_con_precio_historico: 2, unidades_precio_desconocido: 1 },
    reportes: [{ id: 701, producto_id: 501, motivo: "informacion_incorrecta", descripcion: "Verificar la publicación", estado: "pendiente", creado_en: "2026-11-12T10:00:00Z", producto: { nombre: "Pan de prueba", foto_url: null }, reportante: { nombre: "Cuenta de prueba", rol: "comprador" } }],
    cuentas: [{ id: "buyer-id", nombre: "Comprador de prueba", correo: "comprador@example.test", rol: "comprador", activo: true, creado_en: "2026-11-01T10:00:00Z" }, { id: "seller-id", nombre: "Vendedor de prueba", correo: "vendedor@example.test", rol: "vendedor", activo: true, creado_en: "2026-11-01T10:00:00Z" }], auditoria: [], rutasAdministrativas: [], reportSent: false, productoRetirado: false };
  state.perfiles = {};
  state.comprasConfirmadas = new Map();
  await context.route("**/*", async (route) => {
    const req = route.request(); const url = new URL(req.url());
    if (url.origin === origin) return route.continue();
    const json = (body, status = 200) => route.fulfill({ status, json: body, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } });
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST, PUT, PATCH, OPTIONS" } });
    if (url.pathname.startsWith("/auth/v1/") || url.pathname.startsWith("/rest/v1/")) state.supabaseCalls++;
    if (url.port === "54329") {
      if (url.pathname === "/auth/v1/token") {
        const email = req.postDataJSON().email;
        state.actor = email.startsWith("seller") ? "seller" : email.startsWith("admin") ? "admin" : "buyer";
        return json(authSession(state.actor, email));
      }
      if (url.pathname === "/auth/v1/signup") {
        const input = req.postDataJSON();
        state.signupRequests.push(input);
        if (state.signupMode === "duplicate-error") return json({ msg: "User already registered", code: "user_already_exists" }, 422);
        state.actor = input.data?.rol === "vendedor" ? "seller" : "buyer";
        const session = authSession(state.actor, input.email);
        if (state.signupMode === "active") return json(session);
        return json({ ...session.user, identities: state.signupMode === "obfuscated" ? [] : session.user.identities });
      }
      if (url.pathname === "/auth/v1/recover") return state.recoveryError
        ? json({ msg: "Too many requests", code: "over_email_send_rate_limit" }, 429) : json({});
      if (url.pathname === "/rest/v1/perfiles") return json(state.perfiles[state.actor] || { id: state.actor, nombre: "Cuenta de prueba", rol: state.actor === "seller" ? "vendedor" : state.actor === "admin" ? "administrador" : "comprador", activo: true });
      if (url.pathname === "/rest/v1/categorias") return state.categoriasError ? json({ message: "Error de categorías" }, 503) : json([{ id: 1, nombre: "Panadería" }, { id: 2, nombre: "Frutas" }]);
      return json({});
    }
    if (url.port === "4019") {
      state.apiCalls++;
      if (url.pathname === "/api/impacto" && req.method() === "GET") return json(state.impacto);
      if (url.pathname === "/api/admin/cuentas" && req.method() === "GET") {
        if (state.actor !== "admin") { state.rutasAdministrativas.push(url.pathname); return json({ error: "No autorizado" }, 403); }
        return json(state.cuentas);
      }
      if (url.pathname.startsWith("/api/admin/cuentas/") && req.method() === "PATCH") {
        if (state.actor !== "admin") { state.rutasAdministrativas.push(url.pathname); return json({ error: "No autorizado" }, 403); }
        const id = url.pathname.split("/")[4]; const cuenta = state.cuentas.find((item) => item.id === id);
        if (!cuenta) return json({ error: "Cuenta no encontrada" }, 404);
        cuenta.activo = req.postDataJSON().activo;
        state.auditoria.unshift({ id: state.auditoria.length + 1, actor_id: "admin", accion: cuenta.activo ? "reactivar_cuenta" : "suspender_cuenta", objeto_tipo: "cuenta", objeto_id: id, resultado: "completado", detalle: {}, creado_en: new Date().toISOString() });
        return json(cuenta);
      }
      if (url.pathname === "/api/admin/reportes" && req.method() === "GET") {
        if (state.actor !== "admin") { state.rutasAdministrativas.push(url.pathname); return json({ error: "No autorizado" }, 403); }
        return json(state.reportes.filter((item) => item.estado === "pendiente"));
      }
      if (url.pathname.startsWith("/api/admin/reportes/") && req.method() === "PATCH") {
        if (state.actor !== "admin") { state.rutasAdministrativas.push(url.pathname); return json({ error: "No autorizado" }, 403); }
        const id = Number(url.pathname.split("/")[4]); const reporte = state.reportes.find((item) => item.id === id);
        if (!reporte) return json({ error: "Reporte no encontrado" }, 404);
        const input = req.postDataJSON(); reporte.estado = input.accion === "retirar" ? "atendido" : "descartado";
        state.productoRetirado = input.accion === "retirar";
        state.auditoria.unshift({ id: state.auditoria.length + 1, actor_id: "admin", accion: input.accion === "retirar" ? "retirar_publicacion_reportada" : "descartar_reporte_publicacion", objeto_tipo: "publicacion", objeto_id: String(reporte.producto_id), resultado: "completado", detalle: { resolucion: input.resolucion }, creado_en: new Date().toISOString() });
        return json({ id, producto_id: reporte.producto_id, estado: reporte.estado, resolucion: input.resolucion });
      }
      if (url.pathname === "/api/admin/auditoria" && req.method() === "GET") {
        if (state.actor !== "admin") { state.rutasAdministrativas.push(url.pathname); return json({ error: "No autorizado" }, 403); }
        return json(state.auditoria);
      }
      if (url.pathname === "/api/productos/501/reportes" && req.method() === "POST") {
        if (state.actor === "seller" || state.actor === "admin") return json({ error: "No autorizado" }, 403);
        if (state.reportSent) return json({ error: "Ya reportaste esta publicación." }, 409);
        state.reportSent = true;
        state.reportes.push({ id: 702, producto_id: 501, ...req.postDataJSON(), estado: "pendiente", creado_en: new Date().toISOString(), producto: { nombre: producto.nombre }, reportante: { nombre: "Cuenta de prueba", rol: "comprador" } });
        return json(state.reportes.at(-1), 201);
      }
      if (url.pathname === '/api/perfil' && req.method() === 'PATCH') {
        if (state.profileError) return json({error:'No se pudo guardar el perfil'},502);
        state.perfiles[state.actor] = {id:state.actor,correo:`${state.actor}@example.test`,rol:state.actor === 'seller' ? 'vendedor' : 'comprador',activo:true,...req.postDataJSON()};
        return json(state.perfiles[state.actor]);
      }
      if (url.pathname === '/api/perfil/foto') return json({url:'https://example.test/perfil.png'},201);
      if (url.pathname.endsWith('/cancelar')) {
        state.pedidos[0] = {...state.pedidos[0],estado:'cancelado',motivo_cancelacion:req.postDataJSON().motivo};
        return json(state.pedidos[0]);
      }
      if (url.pathname.endsWith('/calificacion')) {
        state.pedidos[0].calificaciones = [{id:1,...req.postDataJSON()}];
        return json(state.pedidos[0].calificaciones[0],201);
      }
      if (url.pathname === "/api/productos" && req.method() === "GET") {
        const f = Object.fromEntries(url.searchParams);
        state.catalogRequests.push(f);
        const filtered = state.catalogo.filter((p) => (!f.busqueda || p.nombre.toLowerCase().includes(f.busqueda.toLowerCase()))
          && (!f.categoriaId || p.categoria_id === Number(f.categoriaId))
          && (!f.zona || p.zona.toLowerCase() === f.zona.toLowerCase())
          && (!f.maxPrecio || p.precio_actual <= Number(f.maxPrecio)))
          .sort((a, b) => f.orden === "precio_asc" ? a.precio_actual - b.precio_actual
            : f.orden === "mayor_descuento" ? (1-b.precio_actual/b.precio_original)-(1-a.precio_actual/a.precio_original) : b.id-a.id);
        if (state.slowSearch === f.busqueda) await new Promise((r) => { state.releaseSlow = r; });
        if (state.delay) await new Promise((r) => setTimeout(r, state.delay));
        return state.catalogError ? json({ error: "Catálogo sin conexión" }, 503) : json(filtered);
      }
      if (url.pathname === "/api/productos/501" && req.method() === "GET") {
        if (state.delay) await new Promise((r) => setTimeout(r, state.delay));
        if (state.detailError) return json({ error: "No se pudo actualizar la oferta" }, 503);
        return json(state.catalogo.find((p) => p.id === 501) || producto);
      }
      if (url.pathname.startsWith("/api/productos/") && req.method() === "GET") return json({ error: "Producto no encontrado" }, 404);
      if (url.pathname === "/api/pedidos" && req.method() === "GET") return state.pedidoError ? json({ error: "El historial de pedidos no está disponible temporalmente.", code: "ORDER_SCHEMA_NOT_READY" }, 503) : json(state.pedidos);
      if (url.pathname === "/api/pedidos" && req.method() === "POST") {
        const datos = req.postDataJSON();
        state.compras.push(datos);
        if (state.holdCompra) await new Promise((r) => { state.releaseCompra = r; });
        if (state.rejectCompra) return json({ error: "Stock insuficiente" }, 409);
        let pedido = state.comprasConfirmadas.get(datos.claveIdempotencia);
        if (!pedido) {
          const oferta = state.catalogo.find((p) => p.id === datos.productoId);
          pedido = { id: 901 + state.comprasConfirmadas.size, estado: "creado", monto_total: oferta.precio_actual * datos.cantidad };
          state.comprasConfirmadas.set(datos.claveIdempotencia, pedido);
          state.catalogo = state.catalogo.map((p) => p.id === datos.productoId
            ? { ...p, stock: p.stock - datos.cantidad - (state.otraCompra || 0) } : p);
        }
        if (state.loseResponse) { state.loseResponse = false; return route.abort("failed"); }
        return json(pedido, 201);
      }
      if (url.pathname === "/api/imagenes") {
        assert.equal(req.headers()["content-type"], "image/png");
        assert.deepEqual(req.postDataBuffer(), png);
        state.imagenes++;
        return json({ url: "https://example.test/foto.png" }, 201);
      }
      if (url.pathname === "/api/productos" && req.method() === "POST") {
        state.publicaciones.push(req.postDataJSON());
        return state.rejectPublicacion ? json({ error: "Publicación rechazada" }, 409) : json({ id: 502 }, 201);
      }
      return json({ error: "Ruta de prueba no encontrada" }, 404);
    }
    // Ninguna petición externa de fuentes o imágenes sale del navegador de prueba.
    return route.fulfill({ status: 200, body: png, contentType: "image/png" });
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(10000);
  return { context, page, state, errors };
}
async function login(page, origin, actor) {
  await page.goto(`${origin}/iniciar-sesion`);
  await page.locator('input[name="correo"]').fill(`${actor}@example.test`);
  await page.locator('input[name="contrasena"]').fill("TestPassword123!");
  await page.getByRole("button", { name: "Ingresar a mi cuenta", exact: true }).click();
  await page.getByText("Cuenta de prueba", { exact: true }).first().waitFor();
}
async function registrar(page, origin, email = "signup@example.test") {
  await page.goto(`${origin}/registrarse`);
  await page.locator('[name="nombre"]').fill("Cuenta de registro");
  await page.locator('[name="correo"]').fill(email);
  await page.locator('[name="contrasena"]').fill("TestPassword123!");
  await page.getByRole("button", { name: "Completar registro", exact: true }).click();
}
async function comprobarSprint1(origin) {
  for (const mode of ["pending", "obfuscated", "active", "duplicate-error"]) {
    const t = await setup(origin);
    try {
      t.state.signupMode = mode;
      await registrar(t.page, origin);
      if (mode === "active") {
        await t.page.getByRole("heading", { name: "¡Cuenta creada exitosamente!", exact: true }).waitFor();
        await t.page.getByRole("link", { name: "Explorar catálogo", exact: true }).click();
        await t.page.waitForURL(`${origin}/catalogo`);
      } else if (mode === "duplicate-error") {
        await t.page.getByRole("alert").filter({ hasText: "Este correo electrónico ya se encuentra registrado." }).first().waitFor();
      } else {
        await t.page.getByRole("heading", { name: "Revisa tu correo", exact: true }).waitFor();
        assert.equal(await t.page.getByText(/cuenta.*creada/i).count(), 0);
        await t.page.getByRole("link", { name: "Recuperar mi contraseña", exact: true }).waitFor();
        const mensaje = "Si tu correo puede registrarse, recibirás un enlace para confirmar tu cuenta. Si ya tienes una cuenta, inicia sesión o recupera tu contraseña.";
        await t.page.getByText(mensaje, { exact: true }).waitFor();
      }
      assert.equal(t.state.signupRequests.length, 1);
      assert.equal(t.state.signupRequests[0].data.rol, "comprador");
      assert.deepEqual(t.errors, []);
    } finally { await t.context.close(); }
  }

  const recovery = await setup(origin);
  try {
    const { page, state } = recovery;
    const enviar = page.getByRole("button", { name: "Enviar enlace de recuperación", exact: true });
    const success = "Si el correo está registrado, te hemos enviado un enlace para restablecer tu contraseña.";
    const rateError = "No pudimos enviar la solicitud. Espera unos minutos antes de intentarlo nuevamente.";
    await page.goto(`${origin}/recuperar-contrasena`);
    await page.locator('[name="correo"]').fill("recover@example.test");
    // Comprueba éxito, fallo posterior y reintento sin mensajes anteriores.
    await enviar.click();
    await page.locator("main").getByRole("status").filter({ hasText: success }).waitFor();
    state.recoveryError = true;
    await enviar.click();
    await page.getByRole("alert").filter({ hasText: rateError }).first().waitFor();
    assert.equal(await page.locator("main").getByText(success, { exact: true }).count(), 0);
    assert.equal(await enviar.isEnabled(), true);
    state.recoveryError = false;
    await enviar.click();
    await page.locator("main").getByRole("status").filter({ hasText: success }).waitFor();
    assert.equal(await page.locator("main").getByRole("alert").count(), 0);
    assert.deepEqual(recovery.errors, []);
  } finally { await recovery.context.close(); }

  const access = await setup(origin);
  try {
    await access.page.goto(`${origin}/publicar`);
    await access.page.waitForURL(`${origin}/iniciar-sesion`);
    await login(access.page, origin, "buyer");
    await access.page.goto(`${origin}/publicar`);
    await access.page.waitForURL(`${origin}/`);
    await access.page.getByRole("button", { name: "Salir", exact: true }).click();
    await access.page.goto(`${origin}/mis-pedidos`);
    await access.page.waitForURL(`${origin}/iniciar-sesion`);
    assert.deepEqual(access.errors, []);
  } finally { await access.context.close(); }
  console.log("PASS sprint 1: registro pendiente/obfuscado/activo/duplicado, recuperación con fallo y reintento, roles y cierre local");
}
try {
  const liveOrigin = await start(5187, false);
  const demoOrigin = produccion ? null : await start(5188, true);
  browser = await chromium.launch({ channel: process.env.ORBIKA_BROWSER_CHANNEL || "msedge", headless: true });
  if (sprint78) {
    await comprobarSprints78({ origin: liveOrigin, setup, login, root });
  } else if (sprint56) {
    await comprobarSprints56({origin:liveOrigin,setup,login,root});
  } else if (sprint4) {
    await comprobarSprint4({ origin: liveOrigin, setup, login, producto, root });
  } else if (sprint3) {
    await comprobarSprint3({ origin: liveOrigin, setup, login, producto, browser, root });
  } else {
  await comprobarSprint1(liveOrigin);
  const live = await setup(liveOrigin);
  const { page, state } = live;
  state.catalogo = [];
  await page.goto(`${liveOrigin}/catalogo`);
  await page.getByText("No se encontraron productos", { exact: true }).waitFor();
  assert.equal(await page.locator("main article").count(), 0);
  state.catalogError = true;
  await page.reload();
  await page.getByText("Catálogo sin conexión", { exact: true }).waitFor();
  assert.equal(await page.locator("main article").count(), 0);
  state.catalogError = false; state.catalogo = [producto];
  await page.goto(`${liveOrigin}/registrarse`);
  await page.getByRole("radio", { name: "Comercio / Vendedor", exact: true }).click();
  assert.equal(await page.locator('[name="rol"]').inputValue(), "vendedor");
  await page.getByRole("radio", { name: "Comprador", exact: true }).click();
  assert.equal(await page.locator('[name="rol"]').inputValue(), "comprador");
  await login(page, liveOrigin, "buyer");
  await page.goto(`${liveOrigin}/productos/999999`);
  await page.getByText("Producto no encontrado", { exact: true }).waitFor();
  await page.goto(`${liveOrigin}/mis-pedidos`);
  await page.getByText("Todavía no tienes pedidos", { exact: true }).waitFor();
  assert.equal(await page.locator("main article").count(), 0);
  await page.goto(`${liveOrigin}/productos/501`);
  await page.getByRole("button", { name: "Rescatar este alimento ahora", exact: true }).click();
  await page.getByRole("button", { name: "Confirmar compra", exact: true }).click();
  await page.getByText("Stock insuficiente", { exact: true }).first().waitFor();
  assert.equal(await page.getByText(/generado exitosamente/).count(), 0);
  assert.equal(await page.locator("#cantidad-input").getAttribute("max"), "3");
  state.rejectCompra = false;
  await page.getByRole("button", { name: "Rescatar este alimento ahora", exact: true }).click();
  await page.getByRole("button", { name: "Confirmar compra", exact: true }).click();
  await page.getByText("¡Pedido N.° 901 generado exitosamente!", { exact: true }).waitFor();
  assert.equal(state.compras[0].claveIdempotencia, state.compras[1].claveIdempotencia);
  await page.locator('#cantidad-input[max="2"]').waitFor();
  assert.equal(await page.locator("#cantidad-input").getAttribute("max"), "2");
  assert.deepEqual(live.errors, []);
  await live.context.close();
  console.log("PASS interfaz comprador: vacío, error, 404, compra rechazada y reintento confirmado");

  const seller = await setup(liveOrigin);
  await login(seller.page, liveOrigin, "seller");
  // Una respuesta antigua con descuento entero no debe volver a degradar la tarjeta.
  seller.state.catalogo = [{ ...producto, precio_original: 7, precio_actual: 4, descuento_pct: 43 }];
  await seller.page.goto(`${liveOrigin}/catalogo`);
  await seller.page.locator("main").getByText("-42.9%", { exact: true }).waitFor();
  await seller.page.goto(`${liveOrigin}/publicar`);
  for (const [name, value] of Object.entries({ nombre: "Pan de prueba", precioOriginal: "10", precioActual: "5", stock: "2", fechaVencimiento: "2099-01-01", zona: "Tacna" })) {
    await seller.page.locator(`[name="${name}"]`).fill(value);
  }
  await seller.page.locator('[name="categoriaId"]').selectOption("1");
  await seller.page.locator('[name="precioOriginal"]').fill("7");
  await seller.page.locator('[name="precioActual"]').fill("4");
  await seller.page.getByText("42.9% OFF", { exact: true }).waitFor();
  await seller.page.locator('input[type="file"]').setInputFiles({ name: "prueba.png", mimeType: "image/png", buffer: png });
  await seller.page.getByRole("button", { name: "Publicar en el catálogo", exact: true }).click();
  await seller.page.getByText("Publicación rechazada", { exact: true }).waitFor();
  assert.equal(new URL(seller.page.url()).pathname, "/publicar");
  assert.equal(seller.state.publicaciones[0].fotoUrl, "https://example.test/foto.png");
  seller.state.rejectPublicacion = false;
  await seller.page.getByRole("button", { name: "Publicar en el catálogo", exact: true }).click();
  await seller.page.waitForURL(`${liveOrigin}/catalogo`);
  assert.equal(seller.state.imagenes, 1);
  await seller.page.goto(`${liveOrigin}/productos/501/editar`);
  for (const name of ["categoriaId", "fechaVencimiento", "pesoUnidadKg"]) {
    assert.equal(await seller.page.locator(`[name="${name}"]`).isDisabled(), true);
  }
  assert.equal(await seller.page.locator('[name="stock"]').getAttribute("min"), "0");
  assert.deepEqual(seller.errors, []);
  await seller.context.close();
  console.log("PASS interfaz vendedor: imagen binaria, rechazo visible y publicación confirmada");

  const demo = await setup(demoOrigin);
  await demo.page.setViewportSize({ width: 320, height: 740 });
  await demo.page.goto(`${demoOrigin}/catalogo`);
  await demo.page.getByText(/Demostración de solo lectura · Productos/).waitFor();
  await demo.page.getByText("Pack de Pan Artesanal de Masa Madre", { exact: true }).first().waitFor();
  assert.equal(await demo.page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false);
  if (process.env.ORBIKA_QA_OUTPUT) {
    await mkdir(process.env.ORBIKA_QA_OUTPUT, { recursive: true });
    await demo.page.screenshot({ path: path.join(process.env.ORBIKA_QA_OUTPUT, "catalogo-mobile.png"), fullPage: true });
    await demo.page.screenshot({ path: path.join(process.env.ORBIKA_QA_OUTPUT, "catalogo-mobile-viewport.png") });
  }
  await demo.page.goto(`${demoOrigin}/productos/1`);
  assert.equal(await demo.page.getByRole("button", { name: "Demostración: solo lectura", exact: true }).isDisabled(), true);
  await demo.page.goto(`${demoOrigin}/mis-pedidos`);
  await demo.page.locator("main article").first().waitFor();
  assert.equal(await demo.page.getByRole("button", { name: "Cancelar pedido", exact: true }).count(), 0);
  assert.equal(demo.state.apiCalls, 0);
  assert.equal(demo.state.supabaseCalls, 0);
  assert.deepEqual(demo.errors, []);
  await demo.context.close();
  console.log("PASS demostración: datos de ejemplo, escrituras deshabilitadas y ninguna llamada a la API");
  }
} finally {
  if (browser) await browser.close();
  for (const server of servers) server.kill();
}
