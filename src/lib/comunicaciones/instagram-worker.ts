import "server-only";
import { createComunicacionesAdminClient, type ComunicacionesAdminClient } from "./server";
import { publicacionHabilitada } from "./instagram-conexion";
import { procesarAutomatizacionesIg } from "./instagram-automatizaciones";
import {
  ErrorMeta,
  METRICAS_CUENTA,
  METRICAS_MEDIA,
  PERMISO_PUBLICAR,
  crearContenedorCarrusel,
  crearContenedorImagen,
  esperar,
  estadoContenedor,
  insightsCuenta,
  insightsMedia,
  listarMedia,
  mensajeContenedorError,
  perfilCuenta,
  permalinkMedia,
  publicarContenedor,
  type EstadoContenedor,
  type MediaIg,
} from "./instagram";
import type { Database } from "@/types/comunicaciones";

type Publicacion = Database["comunicaciones"]["Functions"]["tomar_ig_publicaciones"]["Returns"][number];
type Credencial = { token: string; permisos: string[] };

/** Uruguay no tiene horario de verano desde 2015: UTC−3 fijo. */
const OFFSET_UY = "-03:00";
const HORA_SYNC = "06:30";
const POSTS_A_SINCRONIZAR = 50;
const DIAS_METRICAS_POSTS = 30;
/** Meta puede tardar hasta 48 h en completar las métricas de cuenta: se reescriben los últimos días. */
const DIAS_METRICAS_CUENTA = 3;
const ESPERA_ESTADO_MS = 3_000;

/**
 * Corrida del cron de Instagram (cada 10 min):
 *   1. publica lo aprobado, solo si INSTAGRAM_PUBLICACION_HABILITADA=true y
 *      el token de la cuenta tiene instagram_content_publish;
 *   2. arma los borradores de las automatizaciones (p. ej. "Nuevo producto"):
 *      solo borradores, nunca publica;
 *   3. una vez por día, desde las 06:30 de Montevideo, sincroniza posts y
 *      métricas de cada cuenta activa (si una corrida no llega, la siguiente
 *      sigue con las cuentas que faltan).
 */
export async function correrInstagram({ presupuestoMs = 50_000 } = {}) {
  const limite = Date.now() + presupuestoMs;
  const db = createComunicacionesAdminClient();
  const credenciales = await leerCredenciales(db);
  const publicacion = await publicarAprobadas(db, credenciales, limite);
  const automatizaciones = await procesarAutomatizacionesIg({ hasta: limite - 30_000 }).catch((e: unknown) => ({
    borradores: 0,
    errores: [e instanceof Error ? e.message : String(e)],
  }));
  const sincronizacion = await sincronizarPendientes(db, credenciales, limite);
  return { publicacion, automatizaciones, sincronizacion };
}

async function leerCredenciales(db: ComunicacionesAdminClient) {
  const { data, error } = await db.from("ig_credenciales").select("cuenta_id, access_token, permisos");
  if (error) throw new Error(error.message);
  return new Map<string, Credencial>(
    (data ?? []).map((c) => [c.cuenta_id, { token: c.access_token, permisos: c.permisos ?? [] }])
  );
}

// ------------------------------------------------------------
// Publicación
// ------------------------------------------------------------

type ResumenPublicacion = {
  omitida?: string;
  publicadas: number;
  reintentos: number;
  fallidas: number;
  enEspera: number;
};

async function publicarAprobadas(
  db: ComunicacionesAdminClient,
  credenciales: Map<string, Credencial>,
  limite: number
): Promise<ResumenPublicacion> {
  const resumen: ResumenPublicacion = { publicadas: 0, reintentos: 0, fallidas: 0, enEspera: 0 };
  // Sin la bandera, ni siquiera se toman: las aprobadas quedan en la cola.
  if (!publicacionHabilitada()) return { ...resumen, omitida: "INSTAGRAM_PUBLICACION_HABILITADA no es true" };
  const conPermiso = new Set([...credenciales].filter(([, c]) => c.permisos.includes(PERMISO_PUBLICAR)).map(([id]) => id));
  if (conPermiso.size === 0) return { ...resumen, omitida: `Ninguna cuenta tiene ${PERMISO_PUBLICAR}` };

  const vistas = new Set<string>();
  while (limite - Date.now() > 15_000) {
    const { data: tanda, error } = await db.rpc("tomar_ig_publicaciones", { p_limite: 3 });
    if (error) throw new Error(error.message);
    const nuevas = (tanda ?? []).filter((p) => !vistas.has(p.id));
    if (nuevas.length === 0) break;

    for (const p of nuevas) {
      vistas.add(p.id);
      const cred = credenciales.get(p.cuenta_id);
      // tomar_ig_publicaciones no mira los permisos: si la cuenta no puede
      // publicar, la publicación vuelve a la cola sin gastar un intento y
      // sin haber llamado a Meta.
      if (!cred || !conPermiso.has(p.cuenta_id) || limite - Date.now() < 10_000) {
        await devolverSinIntento(db, p);
        resumen.enEspera++;
        continue;
      }
      const r = await publicarUna(db, p, cred.token, limite);
      if (r === "publicada") resumen.publicadas++;
      else if (r === "fallida") resumen.fallidas++;
      else resumen.reintentos++;
    }
  }
  return resumen;
}

/** publicando → aprobada, con el intento devuelto; vuelve a mirarse en la próxima corrida. */
async function devolverSinIntento(db: ComunicacionesAdminClient, p: Publicacion) {
  const { error } = await db
    .from("ig_publicaciones")
    .update({
      estado: "aprobada",
      bloqueado_hasta: null,
      intentos: Math.max(p.intentos - 1, 0),
      proximo_intento: new Date(Date.now() + 9 * 60_000).toISOString(),
    })
    .eq("id", p.id)
    .eq("estado", "publicando");
  if (error) console.error("[instagram] devolver a la cola:", error.message);
}

async function publicarUna(
  db: ComunicacionesAdminClient,
  p: Publicacion,
  token: string,
  limite: number
): Promise<"publicada" | "reintento" | "fallida"> {
  const resultado = async (r: {
    ok: boolean;
    mediaId?: string;
    permalink?: string | null;
    ids: string[];
    error?: string;
    permanente?: boolean;
  }) => {
    const { error } = await db.rpc("resultado_ig_publicacion", {
      p_publicacion: p.id,
      p_ok: r.ok,
      p_media_id: r.mediaId,
      p_permalink: r.permalink ?? undefined,
      p_container_ids: r.ids,
      p_error: r.error,
      p_permanente: r.permanente ?? false,
    });
    if (error) throw new Error(error.message);
    if (r.ok) return "publicada" as const;
    return r.permanente || p.intentos >= 5 ? ("fallida" as const) : ("reintento" as const);
  };

  const cuenta = await igUserId(db, p.cuenta_id);
  const esCarrusel = p.tipo === "carrusel";
  const n = p.imagenes.length;
  const esperados = esCarrusel ? n + 1 : 1;
  // Contenedores de un intento anterior (hijos del carrusel y luego el carrusel).
  let ids = p.container_ids.length <= esperados ? [...p.container_ids] : [];

  try {
    for (let i = 0; i < ids.length; i++) {
      const { estado } = await estadoContenedor(token, ids[i]);
      if (estado === "PUBLISHED" && i === esperados - 1) {
        return await resultado({
          ok: false,
          ids,
          permanente: true,
          error: "El contenedor ya figura publicado en Instagram: revisá el perfil antes de reintentar",
        });
      }
      if (estado === "EXPIRED" || estado === "ERROR") {
        ids = [];
        break;
      }
    }

    if (esCarrusel) {
      while (ids.length < n) {
        ids.push(
          await crearContenedorImagen(token, cuenta, {
            imageUrl: p.imagenes[ids.length],
            altText: p.alt_text,
            esItemCarrusel: true,
          })
        );
      }
      if (ids.length === n) {
        for (const hijo of ids) {
          const e = await esperarListo(token, hijo, limite);
          if (e.estado !== "FINISHED") return await resultado(noListo(e, ids));
        }
        ids.push(await crearContenedorCarrusel(token, cuenta, { hijos: ids.slice(0, n), caption: p.caption }));
      }
    } else if (ids.length === 0) {
      ids.push(await crearContenedorImagen(token, cuenta, { imageUrl: p.imagenes[0], caption: p.caption, altText: p.alt_text }));
    }

    const e = await esperarListo(token, ids[ids.length - 1], limite);
    if (e.estado !== "FINISHED") return await resultado(noListo(e, ids));

    const mediaId = await publicarContenedor(token, cuenta, ids[ids.length - 1]);
    const permalink = await permalinkMedia(token, mediaId).catch(() => null);
    return await resultado({ ok: true, mediaId, permalink, ids });
  } catch (err) {
    if (err instanceof ErrorMeta) {
      console.error("[instagram] publicar", p.id, err.message, err.codigo, err.subcodigo, err.fbtraceId);
      return await resultado({
        ok: false,
        ids: err.rehacerContenedor ? [] : ids,
        error: err.message,
        permanente: !err.transitorio,
      });
    }
    const mensaje = err instanceof Error ? err.message : "Error inesperado";
    console.error("[instagram] publicar", p.id, mensaje);
    return await resultado({ ok: false, ids, error: mensaje });
  }
}

/** Espera FINISHED sin pasar el límite de la corrida. */
async function esperarListo(token: string, containerId: string, limite: number) {
  for (;;) {
    const e = await estadoContenedor(token, containerId);
    if (e.estado !== "IN_PROGRESS" || Date.now() + ESPERA_ESTADO_MS > limite) return e;
    await esperar(ESPERA_ESTADO_MS);
  }
}

function noListo(e: { estado: EstadoContenedor; detalle: string | null }, ids: string[]) {
  switch (e.estado) {
    case "IN_PROGRESS":
      // Se retoma en la próxima corrida con los mismos contenedores.
      return { ok: false, ids, error: "Instagram todavía está procesando las imágenes: se retoma en la próxima corrida" };
    case "EXPIRED":
      return { ok: false, ids: [], error: "El contenedor venció antes de publicarse: se crea de nuevo" };
    case "PUBLISHED":
      return {
        ok: false,
        ids,
        permanente: true,
        error: "El contenedor ya figura publicado en Instagram: revisá el perfil antes de reintentar",
      };
    default:
      return { ok: false, ids: [], error: mensajeContenedorError(e.detalle) };
  }
}

const cacheIgUser = new Map<string, string>();
async function igUserId(db: ComunicacionesAdminClient, cuentaId: string) {
  const cached = cacheIgUser.get(cuentaId);
  if (cached) return cached;
  const { data, error } = await db.from("ig_cuentas").select("ig_user_id").eq("id", cuentaId).single();
  if (error || !data) throw new Error(error?.message ?? "La cuenta de Instagram no existe");
  cacheIgUser.set(cuentaId, data.ig_user_id);
  return data.ig_user_id;
}

// ------------------------------------------------------------
// Sincronización diaria
// ------------------------------------------------------------

/** Fecha (YYYY-MM-DD) en Montevideo. */
function fechaUy(d: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Montevideo" }).format(d);
}

function inicioDiaUy(fecha: string) {
  return new Date(`${fecha}T00:00:00${OFFSET_UY}`);
}

function sumarDias(fecha: string, dias: number) {
  return fechaUy(new Date(new Date(`${fecha}T12:00:00${OFFSET_UY}`).getTime() + dias * 86_400_000));
}

/** Última hora de sync (06:30 de Montevideo) que ya pasó. */
function ultimoTurnoSync(ahora = new Date()) {
  const hoy = new Date(`${fechaUy(ahora)}T${HORA_SYNC}:00${OFFSET_UY}`);
  return hoy.getTime() <= ahora.getTime() ? hoy : new Date(hoy.getTime() - 86_400_000);
}

type ResumenSync = { cuentas: number; posts: number; metricasPosts: number; diasCuenta: number; errores: string[] };

async function sincronizarPendientes(
  db: ComunicacionesAdminClient,
  credenciales: Map<string, Credencial>,
  limite: number
): Promise<ResumenSync> {
  const resumen: ResumenSync = { cuentas: 0, posts: 0, metricasPosts: 0, diasCuenta: 0, errores: [] };
  const turno = ultimoTurnoSync().toISOString();
  const { data: cuentas, error } = await db
    .from("ig_cuentas")
    .select("id, ig_user_id, username")
    .eq("activa", true)
    .or(`ultimo_sync_at.is.null,ultimo_sync_at.lt.${turno}`);
  if (error) throw new Error(error.message);

  for (const c of cuentas ?? []) {
    // Una cuenta lleva ~10-20 s; si no entra, sigue en la próxima corrida.
    if (limite - Date.now() < 25_000) break;
    const cred = credenciales.get(c.id);
    if (!cred) continue;
    const r = await sincronizarCuenta(db, { id: c.id, igUserId: c.ig_user_id }, cred.token);
    resumen.cuentas++;
    resumen.posts += r.posts;
    resumen.metricasPosts += r.metricasPosts;
    resumen.diasCuenta += r.diasCuenta;
    if (r.error) resumen.errores.push(`@${c.username}: ${r.error}`);
  }
  return resumen;
}

/**
 * La misma sincronización diaria, para una cuenta y ya (botón "Sincronizar
 * ahora": en los previews de Vercel los crons no corren). Quien llama
 * controla el rol. Deja ultimo_sync_at y ultimo_error como el cron.
 */
export async function sincronizarCuentaAhora(cuentaId: string) {
  const db = createComunicacionesAdminClient();
  const { data: cuenta, error } = await db
    .from("ig_cuentas")
    .select("id, ig_user_id, activa")
    .eq("id", cuentaId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!cuenta) throw new Error("La cuenta de Instagram no existe");
  if (!cuenta.activa) throw new Error("La cuenta está desconectada: volvé a conectarla para sincronizar");
  const { data: cred, error: errorCred } = await db
    .from("ig_credenciales")
    .select("access_token")
    .eq("cuenta_id", cuentaId)
    .maybeSingle();
  if (errorCred) throw new Error(errorCred.message);
  if (!cred) throw new Error("La cuenta no tiene acceso guardado: volvé a conectarla");
  return sincronizarCuenta(db, { id: cuenta.id, igUserId: cuenta.ig_user_id }, cred.access_token);
}

async function sincronizarCuenta(db: ComunicacionesAdminClient, cuenta: { id: string; igUserId: string }, token: string) {
  const r = { posts: 0, metricasPosts: 0, diasCuenta: 0, error: null as string | null };
  const ahora = new Date();
  const hoy = fechaUy(ahora);
  const ayer = sumarDias(hoy, -1);
  const fallas: string[] = [];

  try {
    // Perfil: nombre, foto (la URL de Meta vence) y seguidores.
    const perfil = await perfilCuenta(token, cuenta.igUserId);
    await escribir(
      db.from("ig_cuentas").update({ username: perfil.username || undefined, nombre: perfil.nombre, foto_url: perfil.fotoUrl }).eq("id", cuenta.id)
    );

    // Posts (los últimos 50). No toca publicacion_id: lo pone la cola.
    const media = await listarMedia(token, cuenta.igUserId, POSTS_A_SINCRONIZAR);
    if (media.length) {
      await escribir(
        db.from("ig_media").upsert(
          media.map((m) => ({
            media_id: m.id,
            cuenta_id: cuenta.id,
            media_type: m.mediaType,
            media_product_type: m.mediaProductType,
            caption: m.caption,
            permalink: m.permalink,
            media_url: m.mediaUrl,
            thumbnail_url: m.thumbnailUrl,
            publicado_at: m.publicadoAt,
            updated_at: ahora.toISOString(),
          })),
          { onConflict: "media_id" }
        )
      );
    }
    r.posts = media.length;

    // Métricas de los posts de los últimos 30 días: foto de hoy con los totales a la fecha.
    const desde = ahora.getTime() - DIAS_METRICAS_POSTS * 86_400_000;
    const recientes = media.filter(
      (m) => m.publicadoAt && Date.parse(m.publicadoAt) >= desde && (m.mediaProductType === "FEED" || m.mediaProductType === "REELS")
    );
    const filas = await enParalelo(recientes, 4, async (m) => {
      try {
        return await metricasPost(token, m, hoy, ahora);
      } catch (e) {
        fallas.push(`post ${m.id}: ${e instanceof Error ? e.message : "error"}`);
        return null;
      }
    });
    const validas = filas.filter((f): f is NonNullable<typeof f> => f !== null);
    if (validas.length) {
      await escribir(db.from("ig_metricas_media").upsert(validas, { onConflict: "media_id,fecha" }));
    }
    r.metricasPosts = validas.length;

    // Métricas de cuenta: ayer y los dos días anteriores (Meta completa hasta 48 h después).
    for (let i = 1; i <= DIAS_METRICAS_CUENTA; i++) {
      const fecha = sumarDias(hoy, -i);
      const since = Math.floor(inicioDiaUy(fecha).getTime() / 1000);
      try {
        const m = await insightsCuenta(token, cuenta.igUserId, { since, until: since + 86_400 });
        const fila = {
          cuenta_id: cuenta.id,
          fecha,
          ...Object.fromEntries(METRICAS_CUENTA.map((k) => [k, m[k] ?? null])),
          updated_at: ahora.toISOString(),
          // followers_count es el total al momento del sync (06:30): se guarda como cierre de ayer.
          ...(fecha === ayer ? { seguidores: perfil.seguidores } : {}),
        };
        await escribir(db.from("ig_metricas_cuenta").upsert(fila, { onConflict: "cuenta_id,fecha" }));
        r.diasCuenta++;
      } catch (e) {
        fallas.push(`cuenta ${fecha}: ${e instanceof Error ? e.message : "error"}`);
        if (e instanceof ErrorMeta && e.tokenInvalido) throw e;
      }
    }
  } catch (e) {
    fallas.unshift(e instanceof Error ? e.message : "Error inesperado");
  }

  if (fallas.length) {
    r.error = fallas.length > 1 ? `${fallas[0]} (y ${fallas.length - 1} error${fallas.length > 2 ? "es" : ""} más)` : fallas[0];
    console.error("[instagram] sync", cuenta.id, r.error);
  }
  // Se marca aunque falle: se vuelve a intentar en el próximo turno (mañana), no cada 10 minutos.
  await escribir(
    db.from("ig_cuentas").update({ ultimo_sync_at: ahora.toISOString(), ultimo_error: r.error ? r.error.slice(0, 1000) : null }).eq("id", cuenta.id)
  ).catch((e) => console.error("[instagram] marcar sync:", e instanceof Error ? e.message : e));
  return r;
}

async function metricasPost(token: string, m: MediaIg, fecha: string, ahora: Date) {
  const tipo = m.mediaProductType === "REELS" ? "REELS" : "FEED";
  let v: Record<string, number>;
  try {
    v = await insightsMedia(token, m.id, METRICAS_MEDIA[tipo]);
  } catch (e) {
    // Si Meta rechaza alguna métrica para este post, se piden las comunes a feed y reels.
    if (!(e instanceof ErrorMeta) || e.codigo !== 100 || tipo !== "FEED") throw e;
    v = await insightsMedia(token, m.id, METRICAS_MEDIA.REELS);
  }
  return {
    media_id: m.id,
    fecha,
    views: v.views ?? null,
    reach: v.reach ?? null,
    likes: v.likes ?? null,
    comments: v.comments ?? null,
    saves: v.saved ?? null,
    shares: v.shares ?? null,
    total_interactions: v.total_interactions ?? null,
    profile_visits: v.profile_visits ?? null,
    follows: v.follows ?? null,
    updated_at: ahora.toISOString(),
  };
}

async function escribir(q: PromiseLike<{ error: { message: string } | null }>) {
  const { error } = await q;
  if (error) throw new Error(error.message);
}

async function enParalelo<T, R>(items: T[], concurrencia: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrencia, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await fn(items[idx]);
      }
    })
  );
  return out;
}
