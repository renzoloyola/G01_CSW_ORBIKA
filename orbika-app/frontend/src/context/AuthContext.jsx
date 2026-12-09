import { createContext, useContext, useEffect, useRef, useState } from "react";
import { supabase } from "../services/supabaseClient";
import { api } from "../services/api";
import { DEMO_MODE } from "../services/marketplace";
import { normalizarRolPublico, rutaRecuperacion } from "./auth.helpers";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(DEMO_MODE ? { user: { id: "comprador-demo" } } : null);
  const [perfil, setPerfil] = useState(DEMO_MODE ? { id: "comprador-demo", nombre: "Cuenta de demostración", rol: "comprador" } : null);
  const [cargando, setCargando] = useState(!DEMO_MODE);
  const [sesionResuelta, setSesionResuelta] = useState(DEMO_MODE);
  const usuarioIdRef = useRef(DEMO_MODE ? "comprador-demo" : null);

  useEffect(() => {
    if (DEMO_MODE) return;
    let cancelado = false;
    supabase.auth.getSession()
      .then(({ data }) => {
        if (cancelado) return;
        usuarioIdRef.current = data.session?.user?.id ?? null;
        setSesionResuelta(true);
        setSession(data.session);
        if (!data.session) setCargando(false);
      })
      .catch(() => {
        if (cancelado) return;
        usuarioIdRef.current = null;
        setSesionResuelta(true);
        setSession(null);
        setCargando(false);
      });

    // Se actualiza solo cuando Supabase renueva o cierra la sesión.
    const { data: listener } = supabase.auth.onAuthStateChange((event, nuevaSesion) => {
      const nuevoUsuarioId = nuevaSesion?.user?.id ?? null;
      const cambioUsuario = nuevoUsuarioId !== usuarioIdRef.current;
      usuarioIdRef.current = nuevoUsuarioId;
      if (event !== "TOKEN_REFRESHED" && cambioUsuario) {
        setCargando(true);
      }
      setSesionResuelta(true);
      setSession(nuevaSesion);
    });
    return () => {
      cancelado = true;
      listener.subscription.unsubscribe();
    };
  }, []);

  const usuarioId = session?.user?.id ?? null;

  useEffect(() => {
    if (DEMO_MODE || !sesionResuelta) return;
    if (!usuarioId) {
      setPerfil(null);
      setCargando(false);
      return;
    }
    let cancelado = false;
    setCargando(true);
    supabase.from("perfiles").select("*").eq("id", usuarioId).single()
      .then(({ data }) => { if (!cancelado) setPerfil(data); })
      .catch(() => { if (!cancelado) setPerfil(null); })
      .finally(() => { if (!cancelado) setCargando(false); });
    return () => { cancelado = true; };
  }, [usuarioId, sesionResuelta]);

  function exigirModoNormal() {
    if (DEMO_MODE) throw new Error("La demostración es de solo lectura.");
  }

  // CU-01: Registrar usuario. El rol y el nombre quedan en user_metadata;
  // el trigger manejar_nuevo_usuario() de Supabase crea la fila en "perfiles".
  async function registrarse({ nombre, correo, contrasena, rol, telefono, nombreNegocio, ubicacion }) {
    exigirModoNormal();
    const { data, error } = await supabase.auth.signUp({
      email: correo,
      password: contrasena,
      options: { data: {
        nombre,
        rol: normalizarRolPublico(rol),
        telefono,
        nombre_negocio: nombreNegocio?.trim() || null,
        ubicacion: ubicacion?.trim() || null,
      } },
    });
    if (error) throw error;
    if (!data?.user) throw new Error("No se pudo procesar el registro. Inténtalo nuevamente.");
    // Sin sesión, Auth puede devolver tanto un registro por confirmar como una
    // respuesta que oculta una cuenta existente. No afirmar que se creó la cuenta.
    return { sesionIniciada: Boolean(data.session) };
  }

  // CU-02: Iniciar sesión.
  async function iniciarSesion(correo, contrasena) {
    exigirModoNormal();
    const { error } = await supabase.auth.signInWithPassword({ email: correo, password: contrasena });
    if (error) throw error;
  }

  // CU-02: Cerrar sesión.
  async function cerrarSesion() {
    exigirModoNormal();
    await supabase.auth.signOut();
  }

  // CU-13: Recuperar contraseña (Supabase Auth envía el correo).
  async function recuperarContrasena(correo) {
    exigirModoNormal();
    const { error } = await supabase.auth.resetPasswordForEmail(correo, {
      redirectTo: rutaRecuperacion(),
    });
    if (error) throw error;
  }

  async function actualizarContrasena(contrasena) {
    exigirModoNormal();
    const { error } = await supabase.auth.updateUser({ password: contrasena });
    if (error) throw error;
    const { error: cierreError } = await supabase.auth.signOut({ scope: "global" });
    if (cierreError) throw cierreError;
  }

  async function guardarPerfil(datos) {
    exigirModoNormal();
    const { data } = await api.patch("/perfil", datos);
    setPerfil((actual) => actual?.id === data.id ? data : actual);
    return data;
  }

  function actualizarEstadoPremium(planPremium) {
    setPerfil((actual) => actual ? { ...actual, plan_premium: Boolean(planPremium) } : actual);
  }

  const value = {
    guardarPerfil,
    actualizarEstadoPremium,
    session,
    usuario: session?.user ?? null,
    perfil,
    cargando,
    registrarse,
    iniciarSesion,
    cerrarSesion,
    recuperarContrasena,
    actualizarContrasena,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de <AuthProvider>");
  return ctx;
}
