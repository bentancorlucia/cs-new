import type { ReactElement } from "react";
import type { z } from "zod";
import type { ProductoCaption } from "../instagram-caption";

/**
 * Plantillas de imagen para Instagram (next/og → PNG → JPEG con sharp).
 *
 * Cada plantilla es un componente con sus props tipadas más una definición
 * (`definirPlantilla`) que la registra en `./index.ts`. Para sumar una:
 *   1. crear `mi-plantilla.tsx` con el componente y su definición;
 *   2. agregarla a PLANTILLAS en `./index.ts`.
 *
 * El JSX lo dibuja Satori: solo estilos inline, `display: "flex"` en todo
 * contenedor con más de un hijo y nada de Tailwind ni componentes de la app.
 * El grano de película se agrega después, al pasar a JPEG.
 */

export const ANCHO_IG = 1080;
export const ALTO_IG = 1350; // 4:5, el formato vertical del feed

export const COLORES = {
  bordo: "#730d32",
  bordoOscuro: "#3a0417",
  amarillo: "#f7b643",
  fondo: "#faf8f5",
  texto: "#1f1f1f",
  textoSuave: "#6b7280",
  blanco: "#ffffff",
} as const;

/** Margen exterior común a todas las piezas. */
export const MARGEN = 80;

/**
 * Resplandor difuso (Satori no tiene `filter: blur`): un radial con caída
 * suave, parecido a los círculos borrosos del hero de la tienda.
 */
export function resplandor(rgb: string, x: string, y: string, intensidad: number, alcance = 62) {
  const paradas = [
    [0, 1],
    [0.25, 0.82],
    [0.5, 0.5],
    [0.75, 0.2],
    [1, 0],
  ]
    .map(([p, a]) => `rgba(${rgb},${(intensidad * a).toFixed(3)}) ${Math.round(p * alcance)}%`)
    .join(", ");
  return `radial-gradient(circle at ${x} ${y}, ${paradas})`;
}

/** Fondos con los mismos degradés del hero de la tienda. */
export const FONDOS = {
  /** Bordó con luz dorada abajo a la derecha y sombra bordó oscuro arriba a la izquierda (el hero). */
  hero: [
    resplandor("247,182,67", "100%", "100%", 0.72, 64),
    resplandor("58,4,23", "0%", "0%", 0.95, 70),
  ].join(", "),
  /** Casi negro bordó con la luz dorada subiendo desde abajo, como un estadio de noche. */
  noche: [
    resplandor("247,182,67", "70%", "112%", 0.78, 60),
    resplandor("115,13,50", "10%", "8%", 0.9, 75),
  ].join(", "),
  /** Crema con un toque dorado y otro rosado: la versión clara del hero. */
  claro: [
    resplandor("247,182,67", "100%", "100%", 0.5, 70),
    resplandor("244,169,188", "0%", "0%", 0.45, 62),
  ].join(", "),
} as const;


/** Familias que carga el renderizador (si Fontshare no responde, cae en la fuente por defecto). */
export const FUENTES = {
  display: "Clash Display",
  cuerpo: "Satoshi",
  rotulo: "Cabinet Grotesk",
} as const;

/** Rótulo chico en mayúsculas con mucho tracking (el estilo editorial del sitio). */
export const ROTULO = {
  fontFamily: FUENTES.rotulo,
  fontSize: 20,
  fontWeight: 500,
  letterSpacing: 5,
  textTransform: "uppercase",
} as const;

/** Lo que una plantilla de tienda recibe de cada producto (ya resuelto por el servidor). */
export type ProductoPlantilla = {
  id: number;
  nombre: string;
  slug: string;
  precio: number;
  precioSocio: number | null;
  moneda: string;
  categoria: string | null;
  /** data: URI PNG de la imagen principal, o null si el producto no tiene. */
  imagen: string | null;
};

/** Recursos comunes que pone el renderizador. */
export type RecursosPlantilla = {
  /** data: URI PNG del escudo del club. */
  escudo: string;
};

/** Campo de texto que la pantalla muestra para completar la plantilla. */
export type CampoPlantilla = {
  clave: string;
  etiqueta: string;
  max: number;
  defecto?: string;
  placeholder?: string;
  ayuda?: string;
  requerido?: boolean;
};

// Métodos (no propiedades función) para que el registro acepte plantillas con
// campos distintos sin perder el tipo de cada una.
type Base<C> = {
  clave: string;
  nombre: string;
  descripcion: string;
  campos: CampoPlantilla[];
  /** Valida los campos que llegan desde la pantalla (todos texto). */
  schema: z.ZodType<C>;
  /** Texto alternativo propuesto para la imagen. */
  altText(campos: C, producto: ProductoPlantilla | null): string;
  /** Caption propuesto (editable en la pantalla). En las libres, `productos` viene vacío. */
  caption(campos: C, productos: ProductoCaption[]): string;
};

/** Plantilla de tienda: una pieza por producto (2 o más productos → carrusel). */
export type PlantillaProducto<C = Record<string, string>> = Base<C> & {
  tipo: "producto";
  render(props: { campos: C; producto: ProductoPlantilla; recursos: RecursosPlantilla }): ReactElement;
};

/** Plantilla libre: una sola pieza armada con los campos. */
export type PlantillaLibre<C = Record<string, string>> = Base<C> & {
  tipo: "libre";
  render(props: { campos: C; recursos: RecursosPlantilla }): ReactElement;
};

export type PlantillaIg<C = Record<string, string>> = PlantillaProducto<C> | PlantillaLibre<C>;

/** Ayuda de tipos para definir una plantilla con sus campos inferidos del schema. */
export function definirPlantilla<C>(p: PlantillaIg<C>): PlantillaIg<C> {
  return p;
}

const formatos = new Map<string, Intl.NumberFormat>();

/** "$ 1.290" (UYU) o "US$ 45" (USD), sin decimales si el precio es entero. */
export function formatoPrecio(valor: number, moneda = "UYU") {
  const entero = Number.isInteger(valor);
  const clave = `${moneda}-${entero}`;
  let f = formatos.get(clave);
  if (!f) {
    f = new Intl.NumberFormat("es-UY", {
      style: "currency",
      currency: moneda || "UYU",
      minimumFractionDigits: entero ? 0 : 2,
      maximumFractionDigits: entero ? 0 : 2,
    });
    formatos.set(clave, f);
  }
  return f.format(valor);
}

/** Tamaño de letra según el largo del texto (para que un nombre largo no desborde). */
export function tamanoSegunLargo(texto: string, escalas: [largoMax: number, tamano: number][], minimo: number) {
  for (const [largo, tamano] of escalas) if (texto.length <= largo) return tamano;
  return minimo;
}
