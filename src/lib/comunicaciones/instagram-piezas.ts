import "server-only";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { ReactElement } from "react";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import {
  ALTO_IG,
  ANCHO_IG,
  COLORES,
  FUENTES,
  plantillaIg,
  type ProductoPlantilla,
  type RecursosPlantilla,
} from "./ig-plantillas";

/**
 * Piezas de Instagram: dibuja una plantilla con next/og (PNG), la pasa a
 * JPEG con sharp (la API de Instagram solo acepta JPEG) y la sube al bucket
 * público `instagram`, de donde Meta la descarga por URL.
 */

export const BUCKET_IG = "instagram";
const CALIDAD_JPEG = 90;
const TIEMPO_FETCH_MS = 8_000;
const MAX_IMAGEN_REMOTA = 12 * 1024 * 1024;
/** Opacidad del grano (0–255): se nota de cerca, no de lejos. */
const INTENSIDAD_GRANO = 70;

type Fuente = { name: string; data: ArrayBuffer; weight: 500 | 600 | 700; style: "normal" };

// ------------------------------------------------------------
// Recursos (en memoria mientras viva la instancia)
// ------------------------------------------------------------

let escudoCache: Promise<string> | null = null;
let granoCache: Promise<Buffer> | null = null;
let fuentesCache: Promise<Fuente[]> | null = null;

async function aDataUri(buffer: Buffer, ancho: number, alto: number) {
  const png = await sharp(buffer).rotate().resize(ancho, alto, { fit: "inside", withoutEnlargement: true }).png().toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
}

function escudo(): Promise<string> {
  escudoCache ??= readFile(path.join(process.cwd(), "public/images/escudo/logo-cs.png"))
    .then((b) => aDataUri(b, 720, 720))
    .catch((e) => {
      escudoCache = null;
      throw e;
    });
  return escudoCache;
}

/**
 * Tesela de grano de película (como el `noise-overlay` del hero de la tienda):
 * ruido gris con un generador fijo, así la misma pieza sale siempre igual.
 */
function grano(): Promise<Buffer> {
  granoCache ??= (() => {
    const lado = 256;
    const crudo = Buffer.alloc(lado * lado * 4);
    let semilla = 0x5eed;
    for (let i = 0; i < lado * lado; i++) {
      semilla = (semilla * 1664525 + 1013904223) >>> 0;
      const v = semilla >>> 24;
      crudo[i * 4] = crudo[i * 4 + 1] = crudo[i * 4 + 2] = v;
      crudo[i * 4 + 3] = INTENSIDAD_GRANO;
    }
    return sharp(crudo, { raw: { width: lado, height: lado, channels: 4 } }).png().toBuffer();
  })();
  return granoCache;
}

async function conTiempo(url: string, init?: RequestInit) {
  return fetch(url, { ...init, signal: AbortSignal.timeout(TIEMPO_FETCH_MS) });
}

/**
 * Clash Display, Satoshi y Cabinet Grotesk en TTF desde Fontshare (las mismas del sitio).
 * Si Fontshare no responde, la pieza sale con la fuente por defecto de
 * next/og y se vuelve a intentar en la próxima.
 */
function fuentes(): Promise<Fuente[]> {
  fuentesCache ??= (async () => {
    const css = await conTiempo(
      "https://api.fontshare.com/v2/css?f[]=clash-display@600,700&f[]=satoshi@500,700&f[]=cabinet-grotesk@500,700&display=swap"
    ).then((r) => (r.ok ? r.text() : Promise.reject(new Error(`Fontshare ${r.status}`))));
    const bloques = css.match(/@font-face\s*{[^}]*}/g) ?? [];
    const pedidos = bloques.flatMap((b) => {
      const familia = /font-family:\s*'([^']+)'/.exec(b)?.[1];
      const peso = Number(/font-weight:\s*(\d+)/.exec(b)?.[1]);
      const ttf = /url\('([^']+\.ttf)'\)/.exec(b)?.[1];
      if (!familia || !ttf || ![500, 600, 700].includes(peso)) return [];
      if (!(Object.values(FUENTES) as string[]).includes(familia)) return [];
      const url = ttf.startsWith("//") ? `https:${ttf}` : ttf;
      return [
        conTiempo(url)
          .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`Fuente ${r.status}`))))
          .then((data): Fuente => ({ name: familia, data, weight: peso as Fuente["weight"], style: "normal" })),
      ];
    });
    const cargadas = await Promise.all(pedidos);
    if (cargadas.length === 0) throw new Error("Fontshare no devolvió fuentes");
    return cargadas;
  })().catch((e) => {
    console.warn("[instagram] fuentes:", e instanceof Error ? e.message : e);
    fuentesCache = null;
    return [];
  });
  return fuentesCache;
}

async function recursos(): Promise<RecursosPlantilla> {
  return { escudo: await escudo() };
}

/**
 * Imagen de un producto como data: URI PNG para Satori (que no lee WebP ni
 * AVIF). Solo se descargan URLs de nuestro Supabase o del sitio, o archivos
 * de /public; cualquier otra cosa devuelve null (la plantilla muestra el escudo).
 */
export async function imagenParaPlantilla(url: string | null | undefined): Promise<string | null> {
  if (!url) return null;
  try {
    if (url.startsWith("/")) {
      const publico = path.join(process.cwd(), "public");
      const archivo = path.normalize(path.join(publico, decodeURIComponent(url.split("?")[0])));
      if (!archivo.startsWith(publico + path.sep)) return null;
      return await aDataUri(await readFile(archivo), 1200, 1200);
    }
    const destino = new URL(url);
    const permitidos = [process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SITE_URL, "https://www.clubseminario.com.uy"]
      .filter((u): u is string => Boolean(u))
      .map((u) => new URL(u).host);
    if (destino.protocol !== "https:" && destino.hostname !== "127.0.0.1" && destino.hostname !== "localhost") return null;
    if (!permitidos.includes(destino.host)) return null;
    const r = await conTiempo(destino.toString());
    if (!r.ok || !(r.headers.get("content-type") ?? "").startsWith("image/")) return null;
    const largo = Number(r.headers.get("content-length") ?? 0);
    if (largo > MAX_IMAGEN_REMOTA) return null;
    const buffer = Buffer.from(await r.arrayBuffer());
    if (buffer.length > MAX_IMAGEN_REMOTA) return null;
    return await aDataUri(buffer, 1200, 1200);
  } catch (e) {
    console.warn("[instagram] imagen de producto:", e instanceof Error ? e.message : e);
    return null;
  }
}

// ------------------------------------------------------------
// Productos
// ------------------------------------------------------------

export type ProductoTienda = Omit<ProductoPlantilla, "imagen"> & { imagenUrl: string | null };

/** Productos activos de la tienda, en el orden pedido (los inactivos o inexistentes se descartan). */
export async function leerProductosTienda(db: SupabaseClient<Database>, ids: number[]): Promise<ProductoTienda[]> {
  if (ids.length === 0) return [];
  const { data, error } = await db
    .from("productos")
    .select("id, nombre, slug, precio, precio_socio, moneda, activo, categorias_producto(nombre), producto_imagenes(url, es_principal, orden)")
    .in("id", ids)
    .eq("activo", true);
  if (error) throw new Error(error.message);
  const porId = new Map((data ?? []).map((p) => [p.id, p]));
  return ids.flatMap((id) => {
    const p = porId.get(id);
    if (!p) return [];
    const imagenes = [...(p.producto_imagenes ?? [])].sort(
      (a, b) => Number(b.es_principal) - Number(a.es_principal) || (a.orden ?? 0) - (b.orden ?? 0)
    );
    const categoria = Array.isArray(p.categorias_producto) ? p.categorias_producto[0] : p.categorias_producto;
    return [
      {
        id: p.id,
        nombre: p.nombre,
        slug: p.slug,
        precio: Number(p.precio),
        precioSocio: p.precio_socio == null ? null : Number(p.precio_socio),
        moneda: p.moneda ?? "UYU",
        categoria: categoria?.nombre ?? null,
        imagenUrl: imagenes[0]?.url ?? null,
      },
    ];
  });
}

// ------------------------------------------------------------
// Render
// ------------------------------------------------------------

/** JSX de una plantilla → JPEG 1080×1350 (calidad ~90). */
export async function dibujarJpeg(elemento: ReactElement): Promise<Buffer> {
  const cargadas = await fuentes();
  // Sin fuentes propias, la de next/og (con [] Satori no tendría ninguna).
  const respuesta = new ImageResponse(elemento, {
    width: ANCHO_IG,
    height: ALTO_IG,
    fonts: cargadas.length > 0 ? cargadas : undefined,
  });
  const png = Buffer.from(await respuesta.arrayBuffer());
  const plano = await sharp(png).flatten({ background: COLORES.fondo }).toBuffer();
  return sharp(plano)
    .composite([{ input: await grano(), tile: true, blend: "soft-light" }])
    .jpeg({ quality: CALIDAD_JPEG, chromaSubsampling: "4:4:4", mozjpeg: true })
    .toBuffer();
}

export type Pieza = { jpeg: Buffer; alt: string };

/**
 * Arma las piezas de una plantilla: una por producto (plantillas de tienda)
 * o una sola (plantillas libres), más el caption que propone la plantilla.
 * Los campos se validan con el schema de la plantilla; un error de
 * validación sale como Error con el mensaje.
 */
export async function armarPiezas(
  clave: string,
  camposCrudos: Record<string, unknown>,
  productos: ProductoTienda[]
): Promise<{ piezas: Pieza[]; caption: string }> {
  const plantilla = plantillaIg(clave);
  if (!plantilla) throw new Error("La plantilla no existe");
  const r = plantilla.schema.safeParse(camposCrudos);
  if (!r.success) throw new Error(r.error.issues[0]?.message ?? "Campos inválidos");
  const campos = r.data;
  const rec = await recursos();

  if (plantilla.tipo === "libre") {
    const jpeg = await dibujarJpeg(plantilla.render({ campos, recursos: rec }));
    return { piezas: [{ jpeg, alt: plantilla.altText(campos, null) }], caption: plantilla.caption(campos, []) };
  }
  if (productos.length === 0) throw new Error("Elegí al menos un producto activo");
  if (productos.length > 10) throw new Error("Un carrusel lleva hasta 10 productos");
  const piezas: Pieza[] = [];
  for (const p of productos) {
    const { imagenUrl, ...resto } = p;
    const producto: ProductoPlantilla = { ...resto, imagen: await imagenParaPlantilla(imagenUrl) };
    piezas.push({ jpeg: await dibujarJpeg(plantilla.render({ campos, producto, recursos: rec })), alt: plantilla.altText(campos, producto) });
  }
  const caption = plantilla.caption(
    campos,
    productos.map(({ nombre, slug, precio, precioSocio, moneda }) => ({ nombre, slug, precio, precioSocio, moneda }))
  );
  return { piezas, caption };
}

// ------------------------------------------------------------
// Bucket
// ------------------------------------------------------------

/** Prefijo de las URLs públicas del bucket (lo único que se acepta como imagen de una publicación nueva). */
export function prefijoPublicoIg() {
  return `${(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "")}/storage/v1/object/public/${BUCKET_IG}/`;
}

/** Sube un JPEG al bucket `instagram` y devuelve su URL pública. */
export async function subirJpeg(
  db: SupabaseClient<Database> | SupabaseClient,
  jpeg: Buffer,
  carpeta: "piezas" | "automatica"
): Promise<string> {
  const hoy = new Date().toISOString().slice(0, 7);
  const ruta = `${carpeta}/${hoy}/${randomUUID()}.jpg`;
  const { error } = await db.storage.from(BUCKET_IG).upload(ruta, jpeg, { contentType: "image/jpeg", upsert: false });
  if (error) throw new Error(`No se pudo subir la imagen: ${error.message}`);
  return db.storage.from(BUCKET_IG).getPublicUrl(ruta).data.publicUrl;
}
