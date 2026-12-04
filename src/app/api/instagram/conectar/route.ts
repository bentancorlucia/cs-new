import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, getUserRoles } from "@/lib/supabase/roles";
import { urlLogin } from "@/lib/comunicaciones/instagram";
import {
  COOKIE_STATE,
  RUTA_INSTAGRAM,
  configMeta,
  crearState,
  puedeConectar,
  urlAviso,
} from "@/lib/comunicaciones/instagram-conexion";

export const dynamic = "force-dynamic";

// GET /api/instagram/conectar — arranca el login de Facebook Login for
// Business (con la configuración de Meta) para conectar cuentas de
// Instagram. Solo secretaría y super_admin.
export async function GET(request: NextRequest) {
  const origen = request.nextUrl.origin;
  const user = await getCurrentUser();
  if (!user) {
    const login = new URL("/login", origen);
    login.searchParams.set("redirect", RUTA_INSTAGRAM);
    return NextResponse.redirect(login);
  }
  if (!puedeConectar(await getUserRoles())) return NextResponse.redirect(urlAviso(origen, "permiso"));

  const meta = configMeta();
  if (!meta) return NextResponse.redirect(urlAviso(origen, "config"));

  // La cookie del state es del host: el login tiene que empezar en el mismo
  // host al que Meta vuelve (p. ej. www.).
  const destino = new URL(meta.redirectUri);
  if (destino.origin !== origen && process.env.NODE_ENV === "production") {
    return NextResponse.redirect(new URL(request.nextUrl.pathname, destino.origin));
  }

  const { state, nonce } = crearState(user.id);
  const res = NextResponse.redirect(urlLogin({ ...meta, state }));
  res.cookies.set(COOKIE_STATE, nonce, {
    httpOnly: true,
    secure: destino.protocol === "https:",
    // Lax: viaja en la vuelta desde facebook.com (navegación GET de nivel superior).
    sameSite: "lax",
    path: "/api/instagram",
    maxAge: 15 * 60,
  });
  return res;
}
