import { formatoPrecio } from "./ig-plantillas/tipos";

/** Límites de Instagram para un post del feed. */
export const LIMITE_CAPTION = 2200;
export const LIMITE_HASHTAGS = 30;
export const LIMITE_IMAGENES = 10;
export const LIMITE_ALT_TEXT = 1000;

/** Mismo criterio que comunicaciones._hashtags() en la base. */
const REGEX_HASHTAG = /#[\p{L}\p{N}_]+/gu;

export function contarHashtags(texto: string) {
  return texto.match(REGEX_HASHTAG)?.length ?? 0;
}

/** Problemas del caption para mostrar y para validar antes de guardar. */
export function erroresCaption(texto: string): string | null {
  if (texto.length > LIMITE_CAPTION) return `El texto supera los ${LIMITE_CAPTION} caracteres`;
  if (contarHashtags(texto) > LIMITE_HASHTAGS) return `El texto supera los ${LIMITE_HASHTAGS} hashtags`;
  return null;
}

function sitio() {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.clubseminario.com.uy").replace(/\/$/, "");
}

/** Link a la ficha del producto en la tienda, con UTM de Instagram orgánico. */
export function linkProductoIg(slug: string) {
  const url = new URL(`/tienda/${encodeURIComponent(slug)}`, sitio());
  url.searchParams.set("utm_source", "instagram");
  url.searchParams.set("utm_medium", "organic");
  url.searchParams.set("utm_campaign", slug);
  return url.toString();
}

export type ProductoCaption = {
  nombre: string;
  slug: string;
  precio: number;
  precioSocio: number | null;
  moneda: string;
};

function lineaPrecio(p: ProductoCaption) {
  const socio = p.precioSocio !== null && p.precioSocio < p.precio ? ` · Socios ${formatoPrecio(p.precioSocio, p.moneda)}` : "";
  return `${formatoPrecio(p.precio, p.moneda)}${socio}`;
}

/**
 * Caption propuesto para una pieza de tienda (se edita antes de guardar):
 * nombre, precio y link con UTM de cada producto, y los hashtags del club.
 */
export function captionProductos(productos: ProductoCaption[], titular = "Nuevo en la tienda"): string {
  const hashtags = "#ClubSeminario #TiendaSeminario";
  if (productos.length === 1) {
    const [p] = productos;
    return [`${titular}: ${p.nombre}`, lineaPrecio(p), "", `Comprala en ${linkProductoIg(p.slug)}`, "", hashtags].join("\n");
  }
  const lineas = productos.flatMap((p) => [`• ${p.nombre}: ${lineaPrecio(p)}`, `  ${linkProductoIg(p.slug)}`]);
  return [`${titular}`, "", ...lineas, "", "Encontralos en la tienda online del club.", "", hashtags].join("\n");
}
