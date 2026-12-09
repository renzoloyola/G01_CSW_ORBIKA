import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../services/api";
import { Button, ConfirmModal, Modal, StatePanel } from "../components/ui";
import { useToast } from "../context/ToastContext";
import { usePageTitle } from "../hooks/usePageTitle";

const PESTANAS = [
  ["cuentas", "Cuentas"],
  ["reportes", "Reportes pendientes"],
  ["categorias", "Categorías"],
  ["auditoria", "Auditoría"],
];
const MOTIVOS = {
  informacion_incorrecta: "Información incorrecta",
  producto_no_disponible: "Producto no disponible",
  contenido_inapropiado: "Contenido inapropiado",
  otro: "Otro motivo",
};
const ACCIONES = {
  suspender_cuenta: "Cuenta suspendida",
  reactivar_cuenta: "Cuenta reactivada",
  retirar_publicacion_reportada: "Publicación retirada",
  descartar_reporte_publicacion: "Reporte descartado",
  crear_categoria: "Categoría creada",
  actualizar_categoria: "Categoría actualizada",
  activar_categoria: "Categoría activada",
  desactivar_categoria: "Categoría desactivada",
};
const fecha = (value) => value ? new Intl.DateTimeFormat("es-PE", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "—";

export default function AdminPanel() {
  const [searchParams, setSearchParams] = useSearchParams();
  const seccionUrl = searchParams.get("seccion");
  const pestana = PESTANAS.some(([id]) => id === seccionUrl) ? seccionUrl : "cuentas";
  const [recarga, setRecarga] = useState(0);
  const [datos, setDatos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [pagina, setPagina] = useState(1);
  const [cuentaObjetivo, setCuentaObjetivo] = useState(null);
  const [reporteObjetivo, setReporteObjetivo] = useState(null);
  const [accionReporte, setAccionReporte] = useState("");
  const [resolucion, setResolucion] = useState("");
  const [modalCategoriaAbierto, setModalCategoriaAbierto] = useState(false);
  const [categoriaEditando, setCategoriaEditando] = useState(null);
  const [nombreCategoria, setNombreCategoria] = useState("");
  const [descripcionCategoria, setDescripcionCategoria] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const { toast } = useToast();
  usePageTitle("Administración");

  useEffect(() => {
    let vigente = true;
    setCargando(true);
    setError("");
    const solicitud = pestana === "cuentas"
      ? api.get("/admin/cuentas", { params: { pagina, limite: 100 } })
      : pestana === "reportes"
        ? api.get("/admin/reportes")
        : pestana === "categorias"
          ? api.get("/admin/categorias")
          : api.get("/admin/auditoria", { params: { limite: 100 } });
    solicitud.then(({ data }) => { if (vigente) setDatos(data); })
      .catch((err) => { if (vigente) setError(err.response?.data?.error || "No se pudo cargar esta sección."); })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [pestana, pagina, recarga]);

  const cuentasFiltradas = useMemo(() => {
    const query = busqueda.trim().toLocaleLowerCase("es-PE");
    return datos.filter((cuenta) => !query ||
      `${cuenta.nombre} ${cuenta.correo} ${cuenta.rol}`.toLocaleLowerCase("es-PE").includes(query));
  }, [datos, busqueda]);

  function seleccionarPestana(seccion) {
    setDatos([]);
    setCargando(true);
    setError("");
    setSearchParams((actuales) => {
      const nuevos = new URLSearchParams(actuales);
      nuevos.set("seccion", seccion);
      return nuevos;
    }, { replace: true });
    setPagina(1);
  }

  async function cambiarEstado(cuenta, activo) {
    if (ocupado) return;
    setOcupado(true);
    try {
      await api.patch(`/admin/cuentas/${cuenta.id}/estado`, { activo });
      toast.success(activo ? "Cuenta reactivada." : "Cuenta suspendida.");
      setCuentaObjetivo(null);
      setRecarga((n) => n + 1);
    } catch (err) {
      toast.error(err.response?.data?.error || "No se pudo actualizar la cuenta.");
    } finally { setOcupado(false); }
  }

  async function resolverReporte(event) {
    event.preventDefault();
    if (!reporteObjetivo || !accionReporte || ocupado) return;
    setOcupado(true);
    try {
      await api.patch(`/admin/reportes/${reporteObjetivo.id}`, {
        accion: accionReporte,
        resolucion: resolucion.trim() || undefined,
      });
      toast.success(accionReporte === "retirar" ? "Publicación retirada y acción registrada." : "Reporte descartado y acción registrada.");
      setReporteObjetivo(null);
      setAccionReporte("");
      setResolucion("");
      setRecarga((n) => n + 1);
    } catch (err) {
      toast.error(err.response?.data?.error || "No se pudo resolver el reporte.");
    } finally { setOcupado(false); }
  }

  function abrirModalNuevaCategoria() {
    setCategoriaEditando(null);
    setNombreCategoria("");
    setDescripcionCategoria("");
    setModalCategoriaAbierto(true);
  }

  function abrirModalEditarCategoria(cat) {
    setCategoriaEditando(cat);
    setNombreCategoria(cat.nombre || "");
    setDescripcionCategoria(cat.descripcion || "");
    setModalCategoriaAbierto(true);
  }

  async function guardarCategoria(event) {
    event.preventDefault();
    if (!nombreCategoria.trim() || ocupado) return;
    setOcupado(true);
    try {
      if (categoriaEditando) {
        await api.patch(`/admin/categorias/${categoriaEditando.id}`, {
          nombre: nombreCategoria.trim(),
          descripcion: descripcionCategoria.trim(),
        });
        toast.success("Categoría actualizada.");
      } else {
        await api.post("/admin/categorias", {
          nombre: nombreCategoria.trim(),
          descripcion: descripcionCategoria.trim() || undefined,
        });
        toast.success("Categoría creada.");
      }
      setModalCategoriaAbierto(false);
      setCategoriaEditando(null);
      setRecarga((n) => n + 1);
    } catch (err) {
      toast.error(err.response?.data?.error || "No se pudo guardar la categoría.");
    } finally { setOcupado(false); }
  }

  async function alternarEstadoCategoria(cat) {
    if (ocupado) return;
    setOcupado(true);
    try {
      await api.patch(`/admin/categorias/${cat.id}`, { activa: !cat.activa });
      toast.success(!cat.activa ? "Categoría activada." : "Categoría desactivada.");
      setRecarga((n) => n + 1);
    } catch (err) {
      toast.error(err.response?.data?.error || "No se pudo actualizar la categoría.");
    } finally { setOcupado(false); }
  }

  return <section className="max-w-6xl mx-auto px-4 py-10 sm:py-12">
    <div className="mb-7">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-moss mb-2">Herramientas internas</p>
      <h1 className="font-serif text-3xl sm:text-4xl font-bold text-forest-deep">Administración</h1>
      <p className="text-ink-soft mt-2">Gestiona cuentas y revisa publicaciones reportadas. Cada decisión queda en el registro de auditoría.</p>
    </div>

    <div role="tablist" aria-label="Secciones administrativas" className="flex gap-2 overflow-x-auto pb-2 mb-5">
      {PESTANAS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={pestana === id}
        onClick={() => seleccionarPestana(id)}
        className={`rounded-xl px-4 py-2.5 text-sm font-semibold whitespace-nowrap ${pestana === id ? "bg-forest text-white" : "bg-paper-warm text-forest-deep hover:bg-sage/30"}`}>
        {label}
      </button>)}
    </div>

    {pestana === "cuentas" && <div className="mb-4 max-w-md">
      <label htmlFor="buscar-cuentas" className="block text-xs font-semibold uppercase text-ink-soft mb-1">Buscar en esta página</label>
      <input id="buscar-cuentas" value={busqueda} onChange={(event) => setBusqueda(event.target.value)}
        placeholder="Nombre, correo o rol" className="w-full border border-sage rounded-xl px-3 py-2.5 bg-white" />
    </div>}

    {cargando && <div role="status" className="py-14 text-center text-ink-soft">Cargando…</div>}
    {error && <StatePanel type="error" title="No se pudo cargar la sección" description={error}
      actionLabel="Reintentar" onAction={() => setRecarga((n) => n + 1)} />}

    {!cargando && !error && pestana === "cuentas" && <>
      {cuentasFiltradas.length === 0 ? <StatePanel type="empty" title="No se encontraron cuentas" description="Prueba con otro nombre, correo o rol." /> :
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {cuentasFiltradas.map((cuenta) => <article key={cuenta.id} className="bg-card border border-sage/40 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="font-semibold text-forest-deep truncate">{cuenta.nombre}</h2>
              <p className="text-sm text-ink-soft break-all">{cuenta.correo}</p>
              <p className="text-xs text-ink-soft mt-1">{cuenta.rol === "vendedor" ? "Vendedor" : "Comprador"} · {cuenta.activo ? "Habilitada" : "Suspendida"} · Alta {fecha(cuenta.creado_en)}</p>
            </div>
            {cuenta.activo
              ? <Button variant="danger" size="sm" disabled={ocupado} onClick={() => setCuentaObjetivo(cuenta)}>Suspender cuenta</Button>
              : <Button variant="outline" size="sm" disabled={ocupado} onClick={() => cambiarEstado(cuenta, true)}>Reactivar cuenta</Button>}
          </article>)}
        </div>}
      <div className="flex justify-between items-center mt-5 text-sm text-ink-soft">
        <span>Página {pagina} · {datos.length} cuentas cargadas</span>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" disabled={pagina <= 1 || cargando} onClick={() => setPagina((n) => n - 1)}>Anterior</Button>
          <Button variant="secondary" size="sm" disabled={datos.length < 100 || cargando} onClick={() => setPagina((n) => n + 1)}>Siguiente</Button>
        </div>
      </div>
    </>}

    {!cargando && !error && pestana === "reportes" && (datos.length === 0
      ? <StatePanel type="empty" title="No hay reportes pendientes" description="Los nuevos reportes aparecerán aquí para revisión." />
      : <div className="space-y-4">{datos.map((reporte) => <article key={reporte.id} className="bg-card border border-sage/40 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row gap-4">
          {reporte.producto?.foto_url && <img src={reporte.producto.foto_url} alt="" className="w-full sm:w-28 h-36 sm:h-28 object-cover rounded-xl bg-paper-warm" />}
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap justify-between gap-2">
              <h2 className="font-serif text-xl font-semibold text-forest-deep">{reporte.producto?.nombre || `Publicación ${reporte.producto_id}`}</h2>
              <span className="text-xs text-ink-soft">Reporte #{reporte.id} · {fecha(reporte.creado_en)}</span>
            </div>
            <p className="text-sm text-ink-soft mt-1">Motivo: <strong className="text-forest-deep">{MOTIVOS[reporte.motivo] || reporte.motivo}</strong></p>
            {reporte.descripcion && <p className="text-sm text-ink-soft mt-2 whitespace-pre-line">{reporte.descripcion}</p>}
            <p className="text-xs text-ink-soft mt-2">Reportado por {reporte.reportante?.nombre || "cuenta eliminada"}{reporte.reportante?.rol ? ` · ${reporte.reportante.rol}` : ""}</p>
            <div className="flex flex-wrap gap-2 mt-4">
              <Button size="sm" variant="danger" onClick={() => { setReporteObjetivo(reporte); setAccionReporte("retirar"); setResolucion(""); }}>Retirar publicación</Button>
              <Button size="sm" variant="outline" onClick={() => { setReporteObjetivo(reporte); setAccionReporte("descartar"); setResolucion(""); }}>Descartar reporte</Button>
            </div>
          </div>
        </div>
      </article>)}</div>)}

    {!cargando && !error && pestana === "categorias" && (
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-ink-soft">
            Administra las categorías del catálogo. Desactivar una categoría oculta temporalmente sus ofertas sin borrar el historial.
          </p>
          <Button size="sm" onClick={abrirModalNuevaCategoria}>
            Nueva categoría
          </Button>
        </div>

        {datos.length === 0 ? (
          <StatePanel type="empty" title="No hay categorías registradas" description="Crea la primera categoría para el catálogo." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {datos.map((cat) => (
              <article key={cat.id} className="bg-card border border-sage/40 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-serif text-lg font-semibold text-forest-deep truncate">{cat.nombre}</h2>
                    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${cat.activa ? "bg-moss/15 text-forest" : "bg-terra-pale text-terra"}`}>
                      {cat.activa ? "Activa" : "Inactiva"}
                    </span>
                  </div>
                  {cat.descripcion && <p className="text-sm text-ink-soft mt-1">{cat.descripcion}</p>}
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <Button size="sm" variant="secondary" disabled={ocupado} onClick={() => abrirModalEditarCategoria(cat)}>
                    Editar
                  </Button>
                  <Button
                    size="sm"
                    variant={cat.activa ? "danger" : "outline"}
                    disabled={ocupado}
                    onClick={() => alternarEstadoCategoria(cat)}
                  >
                    {cat.activa ? "Desactivar" : "Activar"}
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    )}

    {!cargando && !error && pestana === "auditoria" && (datos.length === 0
      ? <StatePanel type="empty" title="Aún no hay acciones registradas" description="Las acciones administrativas completadas aparecerán aquí." />
      : <div className="space-y-3">{datos.map((evento) => <article key={evento.id} className="bg-card border border-sage/40 rounded-2xl p-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
          <div>
            <h2 className="font-semibold text-forest-deep">{ACCIONES[evento.accion] || evento.accion}</h2>
            <p className="text-sm text-ink-soft">{evento.objeto_tipo === "cuenta" ? "Cuenta" : evento.objeto_tipo === "categoria" ? "Categoría" : "Publicación"} {evento.objeto_id} · {evento.resultado === "sin_cambios" ? "Sin cambios" : "Completado"}</p>
          </div>
          <time className="text-xs text-ink-soft">{fecha(evento.creado_en)}</time>
        </div>
        <p className="text-xs text-ink-soft mt-2 break-all">Administrador: {evento.actor_id}</p>
        {evento.detalle?.resolucion && <p className="text-sm text-ink-soft mt-2">Resolución: {evento.detalle.resolucion}</p>}
        {evento.detalle?.nombre && <p className="text-sm text-ink-soft mt-2">Categoría: {evento.detalle.nombre}</p>}
      </article>)}</div>)}

    <ConfirmModal isOpen={Boolean(cuentaObjetivo)} onClose={() => { if (!ocupado) setCuentaObjetivo(null); }}
      onConfirm={() => cuentaObjetivo && cambiarEstado(cuentaObjetivo, false)} title="Suspender cuenta"
      message={cuentaObjetivo ? `Se suspenderá a ${cuentaObjetivo.nombre}. No podrá realizar nuevas compras o publicaciones mientras la cuenta esté deshabilitada.` : ""}
      confirmLabel="Suspender" cancelLabel="Volver" variant="danger" loading={ocupado} />

    <Modal isOpen={Boolean(reporteObjetivo)} onClose={() => { if (!ocupado) setReporteObjetivo(null); }}
      title={accionReporte === "retirar" ? "Retirar publicación" : "Resolver reporte"}
      description={reporteObjetivo?.producto?.nombre || "Revisión de publicación reportada"}>
      <form onSubmit={resolverReporte} className="space-y-4">
        <div>
          <label htmlFor="resolucion-reporte" className="block text-sm font-semibold text-forest-deep mb-1">Nota de resolución (opcional)</label>
          <textarea id="resolucion-reporte" maxLength={500} rows={3} value={resolucion} disabled={ocupado}
            onChange={(event) => setResolucion(event.target.value)} className="w-full border border-sage rounded-xl px-3 py-2 bg-white" />
        </div>
        <p className="text-xs text-ink-soft">La decisión y su nota quedarán en el registro de auditoría.</p>
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <Button variant="secondary" disabled={ocupado} onClick={() => setReporteObjetivo(null)}>Cancelar</Button>
          <Button type="submit" variant={accionReporte === "retirar" ? "danger" : "primary"} loading={ocupado}>
            {accionReporte === "retirar" ? "Retirar y registrar" : "Descartar y registrar"}
          </Button>
        </div>
      </form>
    </Modal>

    <Modal
      isOpen={modalCategoriaAbierto}
      onClose={() => { if (!ocupado) setModalCategoriaAbierto(false); }}
      title={categoriaEditando ? "Editar categoría" : "Nueva categoría"}
      description="Define el nombre y descripción para organizar el catálogo de alimentos."
    >
      <form onSubmit={guardarCategoria} className="space-y-4">
        <div>
          <label htmlFor="nombre-categoria" className="block text-sm font-semibold text-forest-deep mb-1">
            Nombre de la categoría
          </label>
          <input
            id="nombre-categoria"
            type="text"
            required
            maxLength={80}
            disabled={ocupado}
            value={nombreCategoria}
            onChange={(event) => setNombreCategoria(event.target.value)}
            placeholder="Ej. Panadería y Pastelería"
            className="w-full border border-sage rounded-xl px-3 py-2 bg-white"
          />
        </div>
        <div>
          <label htmlFor="descripcion-categoria" className="block text-sm font-semibold text-forest-deep mb-1">
            Descripción (opcional)
          </label>
          <textarea
            id="descripcion-categoria"
            rows={3}
            maxLength={300}
            disabled={ocupado}
            value={descripcionCategoria}
            onChange={(event) => setDescripcionCategoria(event.target.value)}
            placeholder="Describe los productos que comprende esta categoría."
            className="w-full border border-sage rounded-xl px-3 py-2 bg-white"
          />
        </div>
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <Button variant="secondary" disabled={ocupado} onClick={() => setModalCategoriaAbierto(false)}>
            Cancelar
          </Button>
          <Button type="submit" loading={ocupado}>
            {categoriaEditando ? "Guardar cambios" : "Crear categoría"}
          </Button>
        </div>
      </form>
    </Modal>
  </section>;
}
