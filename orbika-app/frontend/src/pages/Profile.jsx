import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { DEMO_MODE, mensajeError } from "../services/marketplace";
import { Button, StatePanel } from "../components/ui";
import { usePageTitle } from "../hooks/usePageTitle";
import { api } from "../services/api";
import LocationPicker from "../components/maps/LocationPicker";

function iniciales(nombre = "") {
  return nombre.trim().split(/\s+/).filter(Boolean).slice(0, 2)
    .map((parte) => parte[0]).join("").toUpperCase() || "O";
}

export default function Profile() {
  const { perfil, guardarPerfil } = useAuth();
  usePageTitle("Mi perfil");
  if (!perfil) return <StatePanel type="error" title="No se pudo cargar tu perfil" description="Vuelve a iniciar sesión para reintentar." />;
  return <ProfileForm key={perfil.id} perfil={perfil} guardar={guardarPerfil} />;
}

function ProfileForm({ perfil, guardar }) {
  const campos = [{ id: "nombre", label: "Nombre completo", max: 100, required: true },
    { id: "telefono", label: "Teléfono", max: 30, type: "tel" },
    { id: "direccion", label: "Dirección (opcional)", max: 300 },
    ...(perfil.rol === "vendedor" ? [{ id: "nombre_negocio", label: "Nombre del negocio", max: 150, required: true },
      { id: "ubicacion", label: "Ubicación del negocio", max: 200 }] : [])];
  const [datos, setDatos] = useState(() => Object.fromEntries(campos.map(c => [c.id, perfil[c.id] || ""])));
  const [resetPin, setResetPin] = useState(0);
  const [pinNegocio, setPinNegocio] = useState(() =>
    Number.isFinite(Number(perfil.ubicacion_latitud))
      && perfil.ubicacion_latitud != null
      && Number.isFinite(Number(perfil.ubicacion_longitud))
      && perfil.ubicacion_longitud != null
      ? {
        lat: Number(perfil.ubicacion_latitud),
        lng: Number(perfil.ubicacion_longitud),
      }
      : null
  );
  const [ocupado, setOcupado] = useState(false);
  const [foto, setFoto] = useState(null);
  const [vistaPreviaFoto, setVistaPreviaFoto] = useState("");
  const [fotoUrl, setFotoUrl] = useState(perfil.foto_url || "");
  const inputFotoRef = useRef(null);
  const enviando = useRef(false);
  const [error, setError] = useState("");
  const [exito, setExito] = useState(false);
  const esVendedor = perfil.rol === "vendedor";
  const esAdministrador = perfil.rol === "administrador";
  const fotoMostrada = vistaPreviaFoto || fotoUrl;

  useEffect(() => {
    if (!foto) { setVistaPreviaFoto(""); return undefined; }
    const urlLocal = URL.createObjectURL(foto);
    setVistaPreviaFoto(urlLocal);
    return () => URL.revokeObjectURL(urlLocal);
  }, [foto]);
  async function enviar(event) {
    event.preventDefault();
    if (enviando.current || DEMO_MODE) return;
    enviando.current = true; setOcupado(true); setError(""); setExito(false);
    try {
      let url = fotoUrl;
      if (foto) {
        const { data } = await api.post("/perfil/foto", foto, { headers: { "Content-Type": foto.type }, timeout: 30000 });
        url = data.url; setFotoUrl(url); setFoto(null);
        if (inputFotoRef.current) inputFotoRef.current.value = "";
      }
      const datosActualizacion = { ...datos, foto_url: url || null };
      if (esVendedor) {
        datosActualizacion.ubicacion_latitud = pinNegocio?.lat ?? null;
        datosActualizacion.ubicacion_longitud = pinNegocio?.lng ?? null;
      }
      const actualizado = await guardar(datosActualizacion);
      setDatos(Object.fromEntries(campos.map(c => [c.id, actualizado[c.id] || ""])));
      setExito(true);
    } catch (err) { setError(mensajeError(err, "No se pudo guardar el perfil.")); }
    finally { enviando.current = false; setOcupado(false); }
  }
  return (
    <section className="relative mx-auto max-w-6xl overflow-hidden px-4 py-8 sm:py-12">
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 top-8 h-64 w-64 rounded-full border border-amber/20" />
      <header className="relative mb-8 flex flex-col justify-between gap-5 sm:mb-10 sm:flex-row sm:items-end">
        <div className="max-w-2xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-amber/30 bg-amber/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-amber-deep">
            <span className="h-1.5 w-1.5 rounded-full bg-amber" />
            Tu espacio en ÓrbiKa
          </span>
          <h1 className="mt-4 text-4xl font-bold leading-[1.02] tracking-tight text-forest-deep sm:text-5xl">
            Un perfil con <span className="font-normal italic text-moss">tu sello.</span>
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-soft sm:text-base">
            Mantén tus datos al día para que cada rescate y cada encuentro local empiecen con buen pie.
          </p>
        </div>
        <div className="flex items-center gap-3 self-start rounded-2xl border border-sage/40 bg-card/80 px-4 py-3 shadow-sm sm:self-auto">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-forest text-amber">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden="true">
              <path d="M12 3.5 14.6 9l5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8L12 3.5Z" />
            </svg>
          </span>
          <span>
            <span className="block text-[10px] font-bold uppercase tracking-widest text-moss">Cuenta</span>
            <span className="block text-sm font-semibold capitalize text-forest-deep">{perfil.rol}</span>
          </span>
        </div>
      </header>

      <div className="relative grid min-w-0 gap-5 lg:grid-cols-[minmax(250px,0.78fr)_minmax(0,1.65fr)] lg:gap-7">
        <aside className="order-2 space-y-5 lg:order-1">
          <article className="relative isolate overflow-hidden rounded-[2rem] bg-gradient-to-br from-forest to-forest-deep p-6 text-paper-warm shadow-[0_18px_45px_rgba(30,58,43,0.2)] sm:p-7">
            <div aria-hidden="true" className="absolute -right-12 -top-14 h-44 w-44 rounded-full border border-white/10" />
            <div aria-hidden="true" className="absolute -right-5 -top-7 h-32 w-32 rounded-full border border-amber/15" />
            <svg aria-hidden="true" viewBox="0 0 110 110" fill="none" className="absolute -bottom-3 -right-2 h-32 w-32 text-sage/25">
              <path d="M92 101C79 77 65 54 28 20M69 64c19 2 28-8 29-25-18 1-29 8-29 25Zm-17-20C32 45 21 34 22 17c18 2 29 11 30 27Zm28 39c15 1 23-8 24-21-15 1-24 8-24 21Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <div className="relative">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber">Tu cuenta ÓrbiKa</p>
              <div className="mt-6 flex items-center gap-4">
                <div className="relative shrink-0">
                  {fotoMostrada ? (
                    <img src={fotoMostrada} alt="Foto de perfil" className="h-16 w-16 rounded-[1.35rem] border-2 border-amber/70 object-cover shadow-lg" />
                  ) : (
                    <span className="flex h-16 w-16 items-center justify-center rounded-[1.35rem] border-2 border-amber/70 bg-amber text-xl font-bold text-forest-deep shadow-lg">
                      {iniciales(datos.nombre)}
                    </span>
                  )}
                  <span className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full border-[3px] border-forest bg-sage" />
                </div>
                <div className="min-w-0">
                  <h2 className="break-words font-serif text-xl font-bold leading-tight text-white">
                    {datos.nombre || "Tu nombre"}
                  </h2>
                  <span className="mt-2 inline-flex rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[10px] font-semibold capitalize text-paper-warm">
                    {esAdministrador ? "Administrador" : esVendedor ? "Negocio local" : "Comprador"}
                  </span>
                </div>
              </div>
              <div className="mt-7 border-t border-white/15 pt-4">
                <span className="text-[10px] font-bold uppercase tracking-widest text-sage">Correo de acceso</span>
                <p className="mt-1 break-all text-xs leading-relaxed text-paper-warm/90">{perfil.correo}</p>
              </div>
              <p className="mt-4 max-w-[16rem] text-xs leading-relaxed text-paper-warm/75">
                {esVendedor
                  ? "Tu negocio y tus ofertas conectan con la comunidad de Tacna."
                  : "Un mercado de barrio, más cercano y con menos desperdicio."}
              </p>
            </div>
          </article>

          {["comprador", "vendedor"].includes(perfil.rol) && (
            <article className="relative isolate overflow-hidden rounded-[2rem] border border-amber/30 bg-[#eee8d5] p-5 shadow-sm sm:p-6">
              <div aria-hidden="true" className="absolute -right-8 -top-9 h-32 w-32 rounded-full bg-amber/15" />
              <div className="relative">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/70 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-moss">
                  <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5" aria-hidden="true">
                    <path d="m10 1.8 2.1 5.1 5.5.4-4.2 3.6 1.3 5.3-4.7-2.8-4.7 2.8 1.3-5.3-4.2-3.6 5.5-.4L10 1.8Z" />
                  </svg>
                  {perfil.plan_premium ? "Premium activo" : "Membresía circular"}
                </span>
                <h2 className="mt-4 max-w-xs font-serif text-2xl font-bold leading-tight text-forest-deep">
                  {perfil.plan_premium ? "Tu cuenta, con más impulso." : "Haz que tu cuenta llegue más lejos."}
                </h2>
                <p className="mt-2 max-w-sm text-xs leading-relaxed text-ink-soft">
                  Accede a insignia destacada en el catálogo y herramientas avanzadas para tu actividad.
                </p>
                <Link
                  to="/plan-premium"
                  className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-amber px-4 py-2.5 text-xs font-bold text-forest-deep shadow-sm transition hover:-translate-y-0.5 hover:bg-amber-deep hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2"
                >
                  {perfil.plan_premium ? "Gestionar membresía" : "Descubrir Premium"}
                  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4" aria-hidden="true">
                    <path d="M3.5 10h12m-5-5 5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </Link>
              </div>
            </article>
          )}
        </aside>

        <form onSubmit={enviar} className="order-1 min-w-0 rounded-[2rem] border border-sage/40 bg-card p-5 shadow-[0_16px_45px_rgba(30,58,43,0.07)] sm:p-7 lg:order-2 lg:p-8">
          <div className="mb-7 flex items-start justify-between gap-4 border-b border-sage/30 pb-5">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-moss">Información de cuenta</span>
              <h2 className="mt-1 font-serif text-2xl font-bold text-forest-deep sm:text-3xl">Tus datos, bien cuidados.</h2>
              <p className="mt-1 text-xs leading-relaxed text-ink-soft">
                {esVendedor ? "Edita tu contacto y la ubicación desde donde entregas." : "Edita la información que facilita tus compras."}
              </p>
            </div>
            <span className="hidden shrink-0 rounded-full bg-paper-warm px-3 py-1.5 font-mono text-[10px] font-bold text-moss sm:inline-flex">
              PERFIL · 01
            </span>
          </div>

          <fieldset disabled={ocupado || DEMO_MODE} className="space-y-6">
            <div className="flex flex-col gap-4 rounded-2xl border border-sage/30 bg-paper-warm/65 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-forest shadow-sm">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-5 w-5" aria-hidden="true">
                    <rect x="3.5" y="5" width="17" height="14" rx="3" />
                    <circle cx="9" cy="10" r="2" />
                    <path d="M5 17c.8-2 2.1-3 4-3 1.8 0 3.2 1 4 3m2-7h3m-3 3h3" strokeLinecap="round" />
                  </svg>
                </span>
                <span>
                  <span className="block text-sm font-bold text-forest-deep">Tu fotografía</span>
                  <span className="block text-[11px] text-ink-soft">JPG o PNG · hasta 5 MB</span>
                </span>
              </div>
              <div className="flex min-w-0 items-center gap-3 sm:max-w-[55%]">
                {fotoMostrada ? (
                  <img src={fotoMostrada} alt="Vista previa de tu fotografía" className="h-12 w-12 shrink-0 rounded-2xl object-cover ring-2 ring-white" />
                ) : (
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sage/40 font-serif text-lg font-bold text-forest-deep">
                    {iniciales(datos.nombre)}
                  </span>
                )}
                <div className="min-w-0">
                  <label
                    htmlFor="perfil-fotografia"
                    className="inline-flex min-h-10 cursor-pointer items-center rounded-full border border-forest/20 bg-white px-4 text-xs font-bold text-forest-deep transition hover:border-forest/50 hover:bg-sage/20 focus-within:ring-2 focus-within:ring-moss"
                  >
                    {foto ? "Cambiar archivo" : "Elegir fotografía"}
                  </label>
                  <input
                    ref={inputFotoRef}
                    id="perfil-fotografia"
                    type="file"
                    accept="image/jpeg,image/png"
                    className="sr-only"
                    aria-describedby="perfil-fotografia-ayuda"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      setExito(false);
                      if (file && (!["image/jpeg", "image/png"].includes(file.type) || file.size > 5 * 1024 * 1024)) {
                        setError("Selecciona una imagen JPG/PNG de hasta 5 MB.");
                        event.target.value = "";
                        setFoto(null);
                        return;
                      }
                      setError("");
                      setFoto(file || null);
                    }}
                  />
                  <span id="perfil-fotografia-ayuda" className="mt-1 block max-w-full truncate text-[10px] text-ink-soft">
                    {foto?.name || (fotoUrl ? "Fotografía actual" : "Sin fotografía seleccionada")}
                  </span>
                </div>
              </div>
            </div>

            <div>
              <div className="mb-4 flex items-center gap-3">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber/25 font-mono text-[10px] font-bold text-forest-deep">01</span>
                <h3 className="font-serif text-lg font-bold text-forest-deep">Cómo te contactamos</h3>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {campos.map((campo) => (
                  <div key={campo.id} className={["direccion", "ubicacion"].includes(campo.id) ? "sm:col-span-2" : ""}>
                    <label htmlFor={`perfil-${campo.id}`} className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                      {campo.label}
                    </label>
                    <input
                      id={`perfil-${campo.id}`}
                      name={campo.id}
                      type={campo.type || "text"}
                      required={campo.required}
                      maxLength={campo.max}
                      value={datos[campo.id]}
                      onChange={(event) => {
                        setDatos({ ...datos, [campo.id]: event.target.value });
                        if (campo.id === "ubicacion") {
                          setPinNegocio(null);
                          setResetPin((actual) => actual + 1);
                        }
                        setExito(false);
                      }}
                      className="min-h-12 w-full rounded-2xl border border-sage/60 bg-white px-4 py-3 text-sm text-ink shadow-[0_2px_8px_rgba(30,58,43,0.025)] outline-none transition placeholder:text-ink-soft/60 hover:border-sage focus:border-moss focus:ring-4 focus:ring-moss/10"
                    />
                  </div>
                ))}
              </div>
            </div>

            {esVendedor && (
              <div className="border-t border-sage/30 pt-6">
                <div className="mb-4 flex items-center gap-3">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber/25 font-mono text-[10px] font-bold text-forest-deep">02</span>
                  <div>
                    <h3 className="font-serif text-lg font-bold text-forest-deep">El punto de tu negocio</h3>
                    <p className="text-[11px] text-ink-soft">Ayuda a tus clientes a saber desde dónde sale su pedido.</p>
                  </div>
                </div>
                <LocationPicker
                  selectedPosition={pinNegocio}
                  initialQuery={datos.ubicacion}
                  resetKey={resetPin}
                  disabled={ocupado || DEMO_MODE}
                  onConfirm={(pin) => {
                    setPinNegocio({ ...pin, nombre: pin.nombre.slice(0, 200) });
                    if (pin.nombre) setDatos((actual) => ({ ...actual, ubicacion: pin.nombre.slice(0, 200) }));
                    setExito(false);
                  }}
                />
                {!pinNegocio && (
                  <p className="mt-3 flex items-start gap-2 rounded-xl border border-amber/30 bg-amber/10 px-3 py-2.5 text-xs leading-relaxed text-amber-deep">
                    <span aria-hidden="true">✦</span>
                    <span>Guarda el pin del negocio para habilitar las rutas estimadas en las entregas coordinadas.</span>
                  </p>
                )}
              </div>
            )}
          </fieldset>

          {error && <p role="alert" className="mt-5 rounded-xl border border-terra/25 bg-terra-pale/60 px-4 py-3 text-sm text-terra">{error}</p>}
          {exito && <p role="status" className="mt-5 rounded-xl border border-forest/15 bg-sage/20 px-4 py-3 text-sm font-medium text-forest">Tus cambios quedaron guardados. ¡Gracias por mantener tu perfil al día!</p>}
          <div className="mt-7 flex flex-col-reverse items-stretch justify-between gap-3 border-t border-sage/30 pt-5 sm:flex-row sm:items-center">
            <p className="text-[10px] leading-relaxed text-ink-soft">
              Tus datos se usan para gestionar tu cuenta y tus pedidos.
            </p>
            <Button type="submit" size="lg" loading={ocupado} disabled={DEMO_MODE} className="rounded-full px-6 shadow-[0_8px_18px_rgba(30,58,43,0.16)]">
              Guardar mis cambios
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4" aria-hidden="true">
                <path d="m4 10 4 4 8-8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Button>
          </div>
        </form>
      </div>
    </section>
  );
}
