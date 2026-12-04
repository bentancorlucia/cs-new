import "server-only";

/**
 * Cliente de la Instagram Platform ("Instagram API with Facebook Login for
 * Business") sobre graph.facebook.com.
 *
 * No conoce las tablas del club: recibe el token y los IDs por parámetro.
 * El token de usuario va solo en el header Authorization; nunca en la URL
 * (salvo /debug_token, que lo exige como input_token) ni en los mensajes
 * de error o logs.
 *
 * Referencias (v27.0, diciembre 2026):
 *   - https://developers.facebook.com/docs/facebook-login/facebook-login-for-business
 *   - https://developers.facebook.com/docs/graph-api/reference/user/assigned_instagram_accounts
 *   - https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/insights
 *   - https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-media/insights
 *   - https://developers.facebook.com/docs/instagram-platform/content-publishing
 *   - https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/error-codes
 */

export const GRAPH_VERSION = "v27.0";
const HOST = "https://graph.facebook.com";
const DIALOGO_LOGIN = "https://www.facebook.com/dialog/oauth";
const TIMEOUT_MS = 20_000;

export const PERMISO_PUBLICAR = "instagram_content_publish";

/**
 * Permisos sin los que no sirve conectar: leer la cuenta y sus métricas.
 * Los nombres son los de Facebook Login for Business (no los
 * instagram_business_* del login con Instagram).
 */
export const PERMISOS_REQUERIDOS = ["instagram_basic", "instagram_manage_insights"] as const;

// ------------------------------------------------------------
// Errores
// ------------------------------------------------------------

type ErrorGraph = {
  message?: string;
  type?: string;
  code?: number;
  error_subcode?: number;
  error_user_title?: string;
  error_user_msg?: string;
  is_transient?: boolean;
  fbtrace_id?: string;
};

/** Error de Meta con el mensaje ya traducido. */
export class ErrorMeta extends Error {
  readonly codigo: number | null;
  readonly subcodigo: number | null;
  /** Conviene reintentar más tarde (límite de llamadas, error temporal). */
  readonly transitorio: boolean;
  /** El token venció o fue revocado: hay que volver a conectar. */
  readonly tokenInvalido: boolean;
  /** El contenedor ya no sirve (venció o no existe): hay que crearlo de nuevo. */
  readonly rehacerContenedor: boolean;
  readonly status: number;
  /** Para pedir soporte a Meta; no contiene datos sensibles. */
  readonly fbtraceId: string | null;

  constructor(
    mensaje: string,
    datos: {
      codigo?: number | null;
      subcodigo?: number | null;
      transitorio?: boolean;
      tokenInvalido?: boolean;
      rehacerContenedor?: boolean;
      status?: number;
      fbtraceId?: string | null;
    } = {}
  ) {
    super(mensaje);
    this.name = "ErrorMeta";
    this.codigo = datos.codigo ?? null;
    this.subcodigo = datos.subcodigo ?? null;
    this.transitorio = datos.transitorio ?? false;
    this.tokenInvalido = datos.tokenInvalido ?? false;
    this.rehacerContenedor = datos.rehacerContenedor ?? false;
    this.status = datos.status ?? 0;
    this.fbtraceId = datos.fbtraceId ?? null;
  }
}

/** Subcódigos de Instagram (error-codes de la Instagram Platform). */
const SUBCODIGOS: Record<number, { mensaje: string; transitorio?: boolean; rehacer?: boolean }> = {
  2207001: { mensaje: "Instagram tuvo un error interno al procesar la publicación", transitorio: true },
  2207003: { mensaje: "Instagram tardó demasiado en descargar la imagen", transitorio: true },
  2207004: { mensaje: "La imagen pesa más de 8 MB" },
  2207005: { mensaje: "Formato de imagen no admitido: tiene que ser JPEG" },
  2207006: { mensaje: "Instagram no encontró el contenido a publicar", rehacer: true, transitorio: true },
  2207008: { mensaje: "El contenedor de la publicación venció o no existe", rehacer: true, transitorio: true },
  2207009: { mensaje: "La proporción de la imagen no está admitida (entre 4:5 y 1.91:1)" },
  2207010: { mensaje: "El texto es demasiado largo (máximo 2200 caracteres, 30 hashtags y 20 menciones)" },
  2207020: { mensaje: "El contenedor de la publicación venció (duran 24 h)", rehacer: true, transitorio: true },
  2207023: { mensaje: "Tipo de contenido no reconocido por Instagram" },
  2207026: { mensaje: "Formato de video no admitido" },
  2207027: { mensaje: "Instagram todavía está procesando el contenido", transitorio: true },
  2207028: { mensaje: "El carrusel tiene más imágenes de las permitidas" },
  2207032: { mensaje: "Instagram no pudo crear la publicación", transitorio: true },
  2207042: { mensaje: "Se alcanzó el límite diario de publicaciones de Instagram", transitorio: true },
  2207050: { mensaje: "La cuenta de Instagram está restringida: revisala desde la app" },
  2207051: { mensaje: "Instagram frenó la publicación por considerarla spam o abusiva" },
  2207052: { mensaje: "Instagram no pudo descargar la imagen: la URL tiene que ser pública", transitorio: true },
  2207053: { mensaje: "Error desconocido al subir el contenido", rehacer: true, transitorio: true },
};

function traducir(e: ErrorGraph, status: number): ErrorMeta {
  const codigo = typeof e.code === "number" ? e.code : null;
  const subcodigo = typeof e.error_subcode === "number" ? e.error_subcode : null;
  const base = { codigo, subcodigo, status, fbtraceId: e.fbtrace_id ?? null };

  const sub = subcodigo !== null ? SUBCODIGOS[subcodigo] : undefined;
  if (sub) {
    return new ErrorMeta(sub.mensaje, {
      ...base,
      transitorio: sub.transitorio ?? e.is_transient ?? false,
      rehacerContenedor: sub.rehacer ?? false,
    });
  }

  switch (codigo) {
    case 190:
      return new ErrorMeta("El acceso a Instagram venció o fue revocado: volvé a conectar la cuenta", {
        ...base,
        tokenInvalido: true,
      });
    case 1:
    case 2:
      return new ErrorMeta("Meta tuvo un error temporal; se reintenta más tarde", { ...base, transitorio: true });
    case 4:
    case 17:
    case 32:
    case 613:
      return new ErrorMeta("Meta limitó la cantidad de llamadas; se reintenta más tarde", { ...base, transitorio: true });
    case 341:
      return new ErrorMeta("La app alcanzó un límite de Meta; se reintenta más tarde", { ...base, transitorio: true });
    case 368:
      return new ErrorMeta("Meta bloqueó la acción temporalmente por sus políticas", { ...base, transitorio: true });
    case 9004:
      return new ErrorMeta("Instagram no pudo descargar la imagen: la URL tiene que ser pública", {
        ...base,
        transitorio: true,
      });
    case 9007:
      return new ErrorMeta("Instagram todavía está procesando el contenido", { ...base, transitorio: true });
    case 10:
      return new ErrorMeta("Meta no dio permiso para esta operación (revisá los permisos de la configuración)", base);
    case 100:
      return new ErrorMeta(`Pedido inválido para Meta${e.message ? `: ${e.message}` : ""}`, base);
  }
  if (codigo !== null && codigo >= 200 && codigo <= 299) {
    return new ErrorMeta("Falta un permiso en la cuenta conectada para esta operación", base);
  }
  const detalle = e.error_user_msg || e.message;
  return new ErrorMeta(`Error de Meta${codigo !== null ? ` (código ${codigo})` : ""}${detalle ? `: ${detalle}` : ""}`, {
    ...base,
    transitorio: e.is_transient ?? status >= 500,
  });
}

// ------------------------------------------------------------
// Llamadas
// ------------------------------------------------------------

type Parametros = Record<string, string | number | boolean | undefined | null>;

function aBusqueda(params: Parametros) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) q.set(k, String(v));
  }
  return q;
}

/**
 * Una llamada a la Graph API. `autorizacion` va en el header; si no se pasa
 * (canje del code), los parámetros alcanzan. Las lecturas transitorias se
 * reintentan una vez; las escrituras nunca (publicar no es idempotente).
 */
async function llamar<T>(
  metodo: "GET" | "POST",
  ruta: string,
  { autorizacion, params = {} }: { autorizacion?: string; params?: Parametros } = {}
): Promise<T> {
  const url = new URL(`${HOST}/${GRAPH_VERSION}/${ruta.replace(/^\//, "")}`);
  const headers: Record<string, string> = { Accept: "application/json" };
  if (autorizacion) headers.Authorization = `Bearer ${autorizacion}`;
  let body: URLSearchParams | undefined;
  if (metodo === "GET") url.search = aBusqueda(params).toString();
  else body = aBusqueda(params);

  const intentos = metodo === "GET" ? 2 : 1;
  for (let i = 1; ; i++) {
    let res: Response;
    try {
      res = await fetch(url, { method: metodo, headers, body, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (e) {
      const corte = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
      const err = new ErrorMeta(corte ? "Meta no respondió a tiempo" : "No se pudo conectar con Meta", {
        transitorio: true,
      });
      if (i < intentos) {
        await esperar(1000);
        continue;
      }
      throw err;
    }

    let json: unknown = null;
    try {
      json = await res.json();
    } catch {
      // Respuesta sin JSON (HTML de error, vacío): se trata abajo.
    }
    const error = (json as { error?: ErrorGraph } | null)?.error;
    if (!res.ok || error) {
      const err = error
        ? traducir(error, res.status)
        : new ErrorMeta(`Meta respondió ${res.status}`, { status: res.status, transitorio: res.status >= 500 });
      if (err.transitorio && i < intentos) {
        await esperar(1000 * i);
        continue;
      }
      throw err;
    }
    return json as T;
  }
}

export function esperar(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

type Pagina<T> = { data?: T[]; paging?: { cursors?: { after?: string }; next?: string } };

/**
 * Recorre un edge paginado con cursores (sin seguir paging.next, que trae el
 * token en la URL).
 */
async function paginar<T>(ruta: string, token: string, params: Parametros, maximo: number): Promise<T[]> {
  const items: T[] = [];
  let after: string | undefined;
  while (items.length < maximo) {
    const pagina = await llamar<Pagina<T>>("GET", ruta, {
      autorizacion: token,
      params: { ...params, limit: Math.min(maximo - items.length, 50), after },
    });
    items.push(...(pagina.data ?? []));
    after = pagina.paging?.cursors?.after;
    if (!pagina.paging?.next || !after || (pagina.data ?? []).length === 0) break;
  }
  return items.slice(0, maximo);
}

// ------------------------------------------------------------
// Login (Facebook Login for Business con configuración)
// ------------------------------------------------------------

/**
 * URL del diálogo de login. Los permisos los define la configuración
 * (config_id), por eso no lleva scope.
 */
export function urlLogin({
  appId,
  configId,
  redirectUri,
  state,
}: {
  appId: string;
  configId: string;
  redirectUri: string;
  state: string;
}) {
  const url = new URL(DIALOGO_LOGIN);
  url.search = aBusqueda({
    client_id: appId,
    config_id: configId,
    redirect_uri: redirectUri,
    response_type: "code",
    override_default_response_type: true,
    state,
    prompt: "login",
  }).toString();
  return url.toString();
}

export type TokenCanjeado = {
  accessToken: string;
  tokenType: string | null;
  /** Segundos; null si Meta no informa vencimiento (token de usuario de sistema). */
  expiresIn: number | null;
};

/** Cambia el code del login por el token (usuario de sistema de negocio, no vence). */
export async function canjearCodigo({
  appId,
  appSecret,
  redirectUri,
  code,
}: {
  appId: string;
  appSecret: string;
  redirectUri: string;
  code: string;
}): Promise<TokenCanjeado> {
  const r = await llamar<{ access_token?: string; token_type?: string; expires_in?: number }>(
    "GET",
    "oauth/access_token",
    { params: { client_id: appId, client_secret: appSecret, redirect_uri: redirectUri, code } }
  );
  if (!r.access_token) throw new ErrorMeta("Meta no devolvió el token de acceso");
  return {
    accessToken: r.access_token,
    tokenType: r.token_type ?? null,
    expiresIn: typeof r.expires_in === "number" && r.expires_in > 0 ? r.expires_in : null,
  };
}

export type TokenDepurado = {
  valido: boolean;
  appId: string | null;
  tipo: string | null;
  userId: string | null;
  permisos: string[];
  /** null: no vence. */
  expiraAt: Date | null;
};

/**
 * Valida un token con /debug_token usando el token de la app
 * ({app-id}|{app-secret}) en el header. El token a revisar va como
 * input_token: es el único caso en que viaja en la URL (server a server).
 */
export async function depurarToken({
  appId,
  appSecret,
  token,
}: {
  appId: string;
  appSecret: string;
  token: string;
}): Promise<TokenDepurado> {
  const r = await llamar<{
    data?: {
      app_id?: string;
      type?: string;
      is_valid?: boolean;
      user_id?: string;
      scopes?: string[];
      granular_scopes?: { scope?: string; target_ids?: (string | number)[] | null }[];
      expires_at?: number;
    };
  }>("GET", "debug_token", { autorizacion: `${appId}|${appSecret}`, params: { input_token: token } });
  const d = r.data ?? {};
  // Los permisos pueden venir en scopes (string[]) o en granular_scopes
  // ({ scope, target_ids? }[]); la doc no garantiza que estén en los dos.
  const permisos = new Set<string>();
  for (const s of Array.isArray(d.scopes) ? d.scopes : []) if (typeof s === "string" && s) permisos.add(s);
  for (const g of Array.isArray(d.granular_scopes) ? d.granular_scopes : []) {
    if (typeof g?.scope === "string" && g.scope) permisos.add(g.scope);
  }
  return {
    valido: d.is_valid === true,
    appId: d.app_id ?? null,
    tipo: d.type ?? null,
    userId: d.user_id ?? null,
    permisos: [...permisos].sort(),
    expiraAt: typeof d.expires_at === "number" && d.expires_at > 0 ? new Date(d.expires_at * 1000) : null,
  };
}

// ------------------------------------------------------------
// Cuentas
// ------------------------------------------------------------

export type CuentaAsignada = { id: string; username: string | null };

/** Cuentas de Instagram asignadas al usuario del token (GET /me/assigned_instagram_accounts). */
export async function cuentasAsignadas(token: string): Promise<CuentaAsignada[]> {
  const items = await paginar<{ id: string; username?: string }>(
    "me/assigned_instagram_accounts",
    token,
    { fields: "id,username" },
    100
  );
  return items.filter((c) => c.id).map((c) => ({ id: String(c.id), username: c.username ?? null }));
}

export type PerfilIg = {
  id: string;
  username: string;
  nombre: string | null;
  fotoUrl: string | null;
  seguidores: number | null;
  publicaciones: number | null;
};

export async function perfilCuenta(token: string, igUserId: string): Promise<PerfilIg> {
  const r = await llamar<{
    id: string;
    username?: string;
    name?: string;
    profile_picture_url?: string;
    followers_count?: number;
    media_count?: number;
  }>("GET", encodeURIComponent(igUserId), {
    autorizacion: token,
    params: { fields: "id,username,name,profile_picture_url,followers_count,media_count" },
  });
  return {
    id: String(r.id),
    username: r.username ?? "",
    nombre: r.name ?? null,
    fotoUrl: r.profile_picture_url ?? null,
    seguidores: typeof r.followers_count === "number" ? r.followers_count : null,
    publicaciones: typeof r.media_count === "number" ? r.media_count : null,
  };
}

// ------------------------------------------------------------
// Posts
// ------------------------------------------------------------

export type MediaIg = {
  id: string;
  caption: string | null;
  /** IMAGE, VIDEO, CAROUSEL_ALBUM */
  mediaType: string | null;
  /** FEED, REELS, STORY, AD */
  mediaProductType: string | null;
  mediaUrl: string | null;
  permalink: string | null;
  /** Solo en videos. */
  thumbnailUrl: string | null;
  publicadoAt: string | null;
};

/** Los posts más recientes de la cuenta (no incluye historias). */
export async function listarMedia(token: string, igUserId: string, maximo = 50): Promise<MediaIg[]> {
  const items = await paginar<{
    id: string;
    caption?: string;
    media_type?: string;
    media_product_type?: string;
    media_url?: string;
    permalink?: string;
    thumbnail_url?: string;
    timestamp?: string;
  }>(
    `${encodeURIComponent(igUserId)}/media`,
    token,
    { fields: "id,caption,media_type,media_product_type,media_url,permalink,thumbnail_url,timestamp" },
    maximo
  );
  return items.map((m) => ({
    id: String(m.id),
    caption: m.caption ?? null,
    mediaType: m.media_type ?? null,
    mediaProductType: m.media_product_type ?? null,
    mediaUrl: m.media_url ?? null,
    permalink: m.permalink ?? null,
    thumbnailUrl: m.thumbnail_url ?? null,
    publicadoAt: m.timestamp ?? null,
  }));
}

export async function permalinkMedia(token: string, mediaId: string): Promise<string | null> {
  const r = await llamar<{ permalink?: string }>("GET", encodeURIComponent(mediaId), {
    autorizacion: token,
    params: { fields: "permalink" },
  });
  return r.permalink ?? null;
}

// ------------------------------------------------------------
// Métricas
// ------------------------------------------------------------

/**
 * Métricas de cuenta que se piden con metric_type=total_value y period=day.
 * `impressions` está deprecada desde v22.0. follower_count no figura en la
 * tabla de métricas vigente: los seguidores salen de followers_count del perfil.
 */
export const METRICAS_CUENTA = [
  "reach",
  "views",
  "accounts_engaged",
  "total_interactions",
  "likes",
  "comments",
  "saves",
  "shares",
  "profile_links_taps",
] as const;
export type MetricaCuenta = (typeof METRICAS_CUENTA)[number];

type DatoInsight = {
  name?: string;
  total_value?: { value?: number };
  values?: { value?: number }[];
};

function leerInsights(data: DatoInsight[] | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const d of data ?? []) {
    if (!d.name) continue;
    const v = d.total_value?.value ?? d.values?.[0]?.value;
    // Meta omite lo que no tiene: lo que no viene queda sin valor (no 0).
    if (typeof v === "number" && Number.isFinite(v)) out[d.name] = v;
  }
  return out;
}

/**
 * Métricas de la cuenta en un rango (since/until en segundos Unix). Meta
 * puede tardar hasta 48 h en completarlas.
 */
export async function insightsCuenta(
  token: string,
  igUserId: string,
  { since, until, metricas = METRICAS_CUENTA }: { since: number; until: number; metricas?: readonly string[] }
): Promise<Record<string, number>> {
  const r = await llamar<{ data?: DatoInsight[] }>("GET", `${encodeURIComponent(igUserId)}/insights`, {
    autorizacion: token,
    params: { metric: metricas.join(","), period: "day", metric_type: "total_value", since, until },
  });
  return leerInsights(r.data);
}

/**
 * Métricas por post según media_product_type. En los posts la métrica de
 * guardados se llama `saved` (en la cuenta, `saves`). Los hijos de un
 * carrusel no tienen métricas propias.
 */
export const METRICAS_MEDIA: Record<"FEED" | "REELS", readonly string[]> = {
  FEED: ["views", "reach", "likes", "comments", "saved", "shares", "total_interactions", "profile_visits", "follows"],
  REELS: ["views", "reach", "likes", "comments", "saved", "shares", "total_interactions"],
};

/** Totales de toda la vida del post. */
export async function insightsMedia(token: string, mediaId: string, metricas: readonly string[]) {
  const r = await llamar<{ data?: DatoInsight[] }>("GET", `${encodeURIComponent(mediaId)}/insights`, {
    autorizacion: token,
    params: { metric: metricas.join(",") },
  });
  return leerInsights(r.data);
}

// ------------------------------------------------------------
// Publicación (requiere instagram_content_publish)
// ------------------------------------------------------------

/** Contenedor de una imagen JPEG pública (sola o ítem de carrusel). */
export async function crearContenedorImagen(
  token: string,
  igUserId: string,
  {
    imageUrl,
    caption,
    altText,
    esItemCarrusel = false,
  }: { imageUrl: string; caption?: string | null; altText?: string | null; esItemCarrusel?: boolean }
): Promise<string> {
  const r = await llamar<{ id?: string }>("POST", `${encodeURIComponent(igUserId)}/media`, {
    autorizacion: token,
    params: {
      image_url: imageUrl,
      // Los ítems de carrusel no llevan caption.
      caption: esItemCarrusel ? undefined : caption || undefined,
      alt_text: altText || undefined,
      is_carousel_item: esItemCarrusel ? true : undefined,
    },
  });
  if (!r.id) throw new ErrorMeta("Meta no devolvió el contenedor de la imagen", { transitorio: true });
  return String(r.id);
}

/** Contenedor de un carrusel con los contenedores hijos (hasta 10). */
export async function crearContenedorCarrusel(
  token: string,
  igUserId: string,
  { hijos, caption }: { hijos: string[]; caption?: string | null }
): Promise<string> {
  const r = await llamar<{ id?: string }>("POST", `${encodeURIComponent(igUserId)}/media`, {
    autorizacion: token,
    params: { media_type: "CAROUSEL", children: hijos.join(","), caption: caption || undefined },
  });
  if (!r.id) throw new ErrorMeta("Meta no devolvió el contenedor del carrusel", { transitorio: true });
  return String(r.id);
}

export type EstadoContenedor = "EXPIRED" | "ERROR" | "FINISHED" | "IN_PROGRESS" | "PUBLISHED";

export async function estadoContenedor(
  token: string,
  containerId: string
): Promise<{ estado: EstadoContenedor; detalle: string | null }> {
  const r = await llamar<{ status_code?: EstadoContenedor; status?: string }>("GET", encodeURIComponent(containerId), {
    autorizacion: token,
    params: { fields: "status_code,status" },
  });
  return { estado: r.status_code ?? "IN_PROGRESS", detalle: r.status ?? null };
}

/** Mensaje en español para un contenedor en ERROR (status trae el subcódigo). */
export function mensajeContenedorError(detalle: string | null) {
  const sub = detalle?.match(/\d{7}/)?.[0];
  const conocido = sub ? SUBCODIGOS[Number(sub)] : undefined;
  return conocido?.mensaje ?? `Instagram no pudo procesar el contenido${detalle ? ` (${detalle})` : ""}`;
}

/** Publica un contenedor FINISHED y devuelve el id del post. */
export async function publicarContenedor(token: string, igUserId: string, creationId: string): Promise<string> {
  const r = await llamar<{ id?: string }>("POST", `${encodeURIComponent(igUserId)}/media_publish`, {
    autorizacion: token,
    params: { creation_id: creationId },
  });
  if (!r.id) throw new ErrorMeta("Meta no devolvió el id de la publicación");
  return String(r.id);
}

/** Uso del cupo de publicación de las últimas 24 h. */
export async function limitePublicacion(token: string, igUserId: string) {
  const r = await llamar<{
    data?: { quota_usage?: number; config?: { quota_total?: number; quota_duration?: number } }[];
  }>("GET", `${encodeURIComponent(igUserId)}/content_publishing_limit`, {
    autorizacion: token,
    params: { fields: "quota_usage,config" },
  });
  const d = r.data?.[0];
  return {
    uso: d?.quota_usage ?? null,
    total: d?.config?.quota_total ?? null,
    duracionSeg: d?.config?.quota_duration ?? null,
  };
}
