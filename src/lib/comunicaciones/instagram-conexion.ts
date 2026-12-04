import "server-only";
import { randomBytes } from "crypto";
import { firmaValida, firmar, urlSitio } from "./baja";
import { ROLES_GESTION } from "./server";

/**
 * Conexión de cuentas de Instagram (Facebook Login for Business): datos de
 * la app desde el entorno y el `state` firmado del login.
 */

export const RUTA_INSTAGRAM = "/comunicaciones/instagram";
export const COOKIE_STATE = "ig_oauth_state";
const VIGENCIA_STATE_MS = 15 * 60 * 1000;

export type ConfigMeta = { appId: string; appSecret: string; configId: string; redirectUri: string };

/** Lee META_APP_ID, META_APP_SECRET, META_LOGIN_CONFIG_ID y META_REDIRECT_URI. */
export function configMeta(): ConfigMeta | null {
  const appId = process.env.META_APP_ID?.trim();
  const appSecret = process.env.META_APP_SECRET?.trim();
  const configId = process.env.META_LOGIN_CONFIG_ID?.trim();
  const redirectUri = process.env.META_REDIRECT_URI?.trim() || `${urlSitio()}/api/instagram/callback`;
  if (!appId || !appSecret || !configId) return null;
  return { appId, appSecret, configId, redirectUri };
}

export function publicacionHabilitada() {
  return process.env.INSTAGRAM_PUBLICACION_HABILITADA === "true";
}

export function puedeConectar(roles: string[]) {
  return roles.some((r) => ROLES_GESTION.includes(r));
}

/**
 * state = <perfil>.<vence>.<nonce>.<firma>. El nonce también va en una
 * cookie httpOnly: el callback exige que coincidan (el login lo terminó el
 * mismo navegador que lo empezó) y que la sesión sea del mismo perfil.
 */
export function crearState(perfilId: string) {
  const nonce = randomBytes(16).toString("base64url");
  const valor = `${perfilId}.${Date.now() + VIGENCIA_STATE_MS}.${nonce}`;
  return { state: `${valor}.${firmar("instagram", valor)}`, nonce };
}

export function verificarState(
  state: string | null,
  { perfilId, nonce }: { perfilId: string; nonce: string | undefined }
): boolean {
  if (!state || !nonce) return false;
  const partes = state.split(".");
  if (partes.length !== 4) return false;
  const [perfil, vence, n, f] = partes;
  const valor = `${perfil}.${vence}.${n}`;
  if (!firmaValida("instagram", valor, f)) return false;
  if (perfil !== perfilId || n !== nonce) return false;
  const venceMs = Number(vence);
  return Number.isFinite(venceMs) && venceMs > Date.now();
}

/** Resultado del login para el toast de la pantalla (códigos fijos, sin texto libre). */
export type AvisoInstagram =
  | "conectada"
  | "cancelado"
  | "estado"
  | "permiso"
  | "config"
  | "token"
  | "sin_instagram_basic"
  | "sin_cuentas"
  | "meta"
  | "base";

export function urlAviso(origen: string, aviso: AvisoInstagram, cuentas?: number) {
  const url = new URL(RUTA_INSTAGRAM, origen);
  url.searchParams.set("ig", aviso);
  if (cuentas !== undefined) url.searchParams.set("cuentas", String(cuentas));
  return url;
}
