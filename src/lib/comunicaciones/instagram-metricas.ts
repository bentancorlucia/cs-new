import "server-only";
import type { ComunicacionesClient } from "./server";
import { inicioDiaIso, sumarDias, type Rango } from "./instagram-periodo";

/**
 * Métricas de Instagram para la pantalla, leídas de la base (las escribe el
 * sync diario; esta lectura nunca llama a Meta). Un dato que Meta no
 * informó queda null: se muestra "sin dato", nunca 0.
 */

export type DiaCuenta = { fecha: string; alcance: number | null; interacciones: number | null };

/** Suma y promedio de los días con dato; null si ningún día tiene dato. */
export type Total = { valor: number | null; promedio: number | null; diasConDato: number; dias: number };

export type Seguidores = {
  /** Al cierre de `fecha` (el último día del período con dato). */
  valor: number | null;
  fecha: string | null;
  /** Diferencia con el cierre de `desde`. */
  variacion: number | null;
  desde: string | null;
};

export type PostMetricas = {
  mediaId: string;
  publicadoAt: string | null;
  tipo: string;
  caption: string | null;
  permalink: string | null;
  miniatura: string | null;
  /** Fecha de la última foto de métricas (totales acumulados a ese día). */
  fechaMetricas: string | null;
  alcance: number | null;
  interacciones: number | null;
  guardados: number | null;
  compartidos: number | null;
};

export type MetricasInstagram = {
  dias: DiaCuenta[];
  alcance: Total;
  visualizaciones: Total;
  interacciones: Total;
  seguidores: Seguidores;
  posts: PostMetricas[];
  /** Fecha de la foto de métricas más reciente entre los posts (la última sincronización). */
  totalesAl: string | null;
  errores: string[];
};

const PAGINA = 1000;

function total(valores: (number | null)[]): Total {
  const con = valores.filter((v): v is number => v !== null);
  const suma = con.length ? con.reduce((s, v) => s + v, 0) : null;
  return {
    valor: suma,
    promedio: suma === null ? null : Math.round(suma / con.length),
    diasConDato: con.length,
    dias: valores.length,
  };
}

function tipoPost(mediaType: string | null, productType: string | null) {
  if (productType === "REELS") return "Reel";
  if (mediaType === "CAROUSEL_ALBUM") return "Carrusel";
  if (mediaType === "VIDEO") return "Video";
  if (mediaType === "IMAGE") return "Foto";
  return "—";
}

export async function leerMetricasInstagram(
  db: ComunicacionesClient,
  cuentaId: string,
  rango: Rango
): Promise<MetricasInstagram> {
  const errores: string[] = [];

  const [cuentaRes, baseRes, mediaRes] = await Promise.all([
    db
      .from("ig_metricas_cuenta")
      .select("fecha, seguidores, reach, views, total_interactions")
      .eq("cuenta_id", cuentaId)
      .gte("fecha", rango.desde)
      .lte("fecha", rango.hasta)
      .order("fecha"),
    // Seguidores al cierre del día anterior al período (o el más cercano de la semana previa).
    db
      .from("ig_metricas_cuenta")
      .select("fecha, seguidores")
      .eq("cuenta_id", cuentaId)
      .gte("fecha", sumarDias(rango.desde, -7))
      .lt("fecha", rango.desde)
      .not("seguidores", "is", null)
      .order("fecha", { ascending: false })
      .limit(1),
    db
      .from("ig_media")
      .select("media_id, media_type, media_product_type, caption, permalink, media_url, thumbnail_url, publicado_at")
      .eq("cuenta_id", cuentaId)
      .gte("publicado_at", inicioDiaIso(rango.desde))
      .lt("publicado_at", inicioDiaIso(sumarDias(rango.hasta, 1)))
      .order("publicado_at", { ascending: false }),
  ]);
  if (cuentaRes.error) errores.push(`Métricas de la cuenta: ${cuentaRes.error.message}`);
  if (baseRes.error) errores.push(`Seguidores: ${baseRes.error.message}`);
  if (mediaRes.error) errores.push(`Posts: ${mediaRes.error.message}`);

  // Un día sin fila queda sin dato (no 0).
  const porFecha = new Map((cuentaRes.data ?? []).map((f) => [f.fecha, f]));
  const filas = rango.dias.map((fecha) => porFecha.get(fecha) ?? null);
  const dias: DiaCuenta[] = rango.dias.map((fecha, i) => ({
    fecha,
    alcance: filas[i]?.reach ?? null,
    interacciones: filas[i]?.total_interactions ?? null,
  }));

  const conSeguidores = (cuentaRes.data ?? []).filter((f) => f.seguidores !== null);
  const fin = conSeguidores.at(-1) ?? null;
  const base = baseRes.data?.[0] ?? (conSeguidores.length > 1 ? conSeguidores[0] : null);
  const seguidores: Seguidores = {
    valor: fin?.seguidores ?? null,
    fecha: fin?.fecha ?? null,
    variacion: fin?.seguidores != null && base?.seguidores != null ? fin.seguidores - base.seguidores : null,
    desde: fin && base ? base.fecha : null,
  };

  // Última foto de métricas de cada post (sus totales acumulados).
  const media = mediaRes.data ?? [];
  const ultima = new Map<
    string,
    { fecha: string; reach: number | null; total_interactions: number | null; saves: number | null; shares: number | null }
  >();
  if (media.length) {
    const ids = media.map((m) => m.media_id);
    for (let desde = 0; ; desde += PAGINA) {
      const { data, error } = await db
        .from("ig_metricas_media")
        .select("media_id, fecha, reach, total_interactions, saves, shares")
        .in("media_id", ids)
        .order("fecha", { ascending: false })
        .order("media_id")
        .range(desde, desde + PAGINA - 1);
      if (error) {
        errores.push(`Métricas de los posts: ${error.message}`);
        break;
      }
      for (const f of data ?? []) if (!ultima.has(f.media_id)) ultima.set(f.media_id, f);
      if ((data?.length ?? 0) < PAGINA || ultima.size === ids.length) break;
    }
  }

  const posts: PostMetricas[] = media.map((m) => {
    const u = ultima.get(m.media_id);
    return {
      mediaId: m.media_id,
      publicadoAt: m.publicado_at,
      tipo: tipoPost(m.media_type, m.media_product_type),
      caption: m.caption,
      permalink: m.permalink,
      miniatura: m.thumbnail_url ?? m.media_url,
      fechaMetricas: u?.fecha ?? null,
      alcance: u?.reach ?? null,
      interacciones: u?.total_interactions ?? null,
      guardados: u?.saves ?? null,
      compartidos: u?.shares ?? null,
    };
  });

  return {
    dias,
    alcance: total(filas.map((f) => f?.reach ?? null)),
    visualizaciones: total(filas.map((f) => f?.views ?? null)),
    interacciones: total(filas.map((f) => f?.total_interactions ?? null)),
    seguidores,
    posts,
    totalesAl: posts.reduce<string | null>((m, p) => (p.fechaMetricas && (!m || p.fechaMetricas > m) ? p.fechaMetricas : m), null),
    errores,
  };
}
