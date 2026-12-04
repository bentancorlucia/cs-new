import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, getUserRoles } from "@/lib/supabase/roles";
import { createComunicacionesAdminClient } from "@/lib/comunicaciones/server";
import {
  ErrorMeta,
  PERMISOS_REQUERIDOS,
  canjearCodigo,
  cuentasAsignadas,
  depurarToken,
  perfilCuenta,
} from "@/lib/comunicaciones/instagram";
import {
  COOKIE_STATE,
  configMeta,
  puedeConectar,
  urlAviso,
  verificarState,
  type AvisoInstagram,
} from "@/lib/comunicaciones/instagram-conexion";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// GET /api/instagram/callback — vuelta del login de Meta: valida el state,
// cambia el code por el token (usuario de sistema, no vence), lo valida con
// /debug_token y guarda cada cuenta asignada en ig_cuentas.
export async function GET(request: NextRequest) {
  const origen = request.nextUrl.origin;
  const params = request.nextUrl.searchParams;
  const volver = (aviso: AvisoInstagram, cuentas?: number) => {
    const res = NextResponse.redirect(urlAviso(origen, aviso, cuentas));
    res.cookies.set(COOKIE_STATE, "", { path: "/api/instagram", maxAge: 0 });
    return res;
  };

  // La persona canceló o rechazó los permisos en el diálogo de Meta.
  if (params.get("error")) return volver("cancelado");

  const user = await getCurrentUser();
  if (!user || !puedeConectar(await getUserRoles())) return volver("permiso");
  if (!verificarState(params.get("state"), { perfilId: user.id, nonce: request.cookies.get(COOKIE_STATE)?.value })) {
    return volver("estado");
  }
  const code = params.get("code");
  if (!code) return volver("cancelado");

  const meta = configMeta();
  if (!meta) return volver("config");

  try {
    const { accessToken } = await canjearCodigo({ ...meta, code });

    const info = await depurarToken({ appId: meta.appId, appSecret: meta.appSecret, token: accessToken });
    if (!info.valido || info.appId !== meta.appId) return volver("token");
    // TEMPORAL (diagnóstico de permisos): solo nombres de permisos, nunca el token.
    console.info("[instagram] callback scopes:", info.tipo, JSON.stringify(info.permisos));
    const faltan = PERMISOS_REQUERIDOS.filter((p) => !info.permisos.includes(p));
    if (faltan.length > 0) {
      console.error("[instagram] callback: faltan permisos", JSON.stringify(faltan));
      return volver("sin_permisos");
    }

    const asignadas = await cuentasAsignadas(accessToken);
    if (asignadas.length === 0) return volver("sin_cuentas");

    const db = createComunicacionesAdminClient();
    let conectadas = 0;
    for (const c of asignadas) {
      const perfil = await perfilCuenta(accessToken, c.id);
      const { error } = await db.rpc("conectar_ig_cuenta", {
        p_ig_user_id: perfil.id,
        p_username: perfil.username || c.username || perfil.id,
        p_access_token: accessToken,
        p_conectada_por: user.id,
        p_nombre: perfil.nombre ?? undefined,
        p_foto_url: perfil.fotoUrl ?? undefined,
        p_permisos: info.permisos,
        p_expira_at: info.expiraAt?.toISOString(),
      });
      if (error) {
        console.error("[instagram] conectar cuenta:", error.message);
        return volver("base", conectadas);
      }
      conectadas++;
    }
    return volver("conectada", conectadas);
  } catch (e) {
    // Solo el mensaje traducido y el fbtrace_id: nunca el token ni la URL.
    if (e instanceof ErrorMeta) {
      console.error("[instagram] callback:", e.message, e.codigo, e.subcodigo, e.fbtraceId);
      return volver(e.tokenInvalido ? "token" : "meta");
    }
    console.error("[instagram] callback:", e instanceof Error ? e.message : "error inesperado");
    return volver("meta");
  }
}
