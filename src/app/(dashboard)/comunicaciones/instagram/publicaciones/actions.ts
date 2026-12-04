"use server";

import { revalidatePath } from "next/cache";
import sharp from "sharp";
import { z } from "zod";
import { createServerClient } from "@/lib/supabase/server";
import { createComunicacionesClient, exigirPublicacionIg } from "@/lib/comunicaciones/server";
import { mensajeError } from "@/lib/contabilidad/formato";
import { uruguayLocalToISO } from "@/lib/timezone";
import { LIMITE_ALT_TEXT, LIMITE_CAPTION, LIMITE_IMAGENES, erroresCaption } from "@/lib/comunicaciones/instagram-caption";
import { armarPiezas, leerProductosTienda, prefijoPublicoIg, subirJpeg, BUCKET_IG } from "@/lib/comunicaciones/instagram-piezas";
import { plantillaIg } from "@/lib/comunicaciones/ig-plantillas";
import { procesarAutomatizacionesIg } from "@/lib/comunicaciones/instagram-automatizaciones";

const RUTA = "/comunicaciones/instagram/publicaciones";

export type Resultado = { ok: true } | { ok: false; error: string };
export type ResultadoCon<T> = { ok: true; data: T } | { ok: false; error: string };

function fallo(e: unknown): { ok: false; error: string } {
  if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? "Datos inválidos" };
  return { ok: false, error: e instanceof Error ? e.message : "Error inesperado" };
}

const uuid = z.uuid("Publicación inválida");
const caption = z
  .string()
  .max(LIMITE_CAPTION, `El texto supera los ${LIMITE_CAPTION} caracteres`)
  .refine((t) => erroresCaption(t) === null, { message: "El texto supera los 30 hashtags" });
const altText = z.string().trim().max(LIMITE_ALT_TEXT, `El texto alternativo tiene hasta ${LIMITE_ALT_TEXT} caracteres`);
const camposPlantilla = z.record(z.string(), z.string().max(200));
const productoIds = z.array(z.number().int().positive()).max(LIMITE_IMAGENES, `Hasta ${LIMITE_IMAGENES} productos`);
const imagenes = z
  .array(z.url("Imagen inválida"))
  .min(1, "Subí al menos una imagen")
  .max(LIMITE_IMAGENES, `Hasta ${LIMITE_IMAGENES} imágenes`);

function tipoSegun(n: number) {
  return n > 1 ? "carrusel" : "imagen";
}

/** Rutas del bucket de una lista de URLs públicas (para borrar lo subido si algo falla). */
function rutasDelBucket(urls: string[]) {
  const prefijo = prefijoPublicoIg();
  return urls.filter((u) => u.startsWith(prefijo)).map((u) => decodeURIComponent(u.slice(prefijo.length)));
}

async function borrarSubidas(urls: string[]) {
  const rutas = rutasDelBucket(urls);
  if (rutas.length === 0) return;
  const db = await createServerClient();
  const { error } = await db.storage.from(BUCKET_IG).remove(rutas);
  if (error) console.warn("[instagram] no se pudieron borrar imágenes subidas:", error.message);
}

// ------------------------------------------------------------
// Vista previa de una plantilla (no guarda nada)
// ------------------------------------------------------------

export type VistaPrevia = { imagenes: string[]; alt: string; caption: string };

/**
 * Dibuja la plantilla y devuelve las piezas en baja (data: URI JPEG) con el
 * alt y el caption propuestos. Al guardar se vuelven a dibujar en el servidor.
 */
export async function vistaPreviaPlantilla(input: {
  plantilla: string;
  campos: Record<string, string>;
  productoIds: number[];
}): Promise<ResultadoCon<VistaPrevia>> {
  try {
    await exigirPublicacionIg();
    const datos = z
      .object({ plantilla: z.string().min(1), campos: camposPlantilla, productoIds })
      .parse(input);
    const plantilla = plantillaIg(datos.plantilla);
    if (!plantilla) return { ok: false, error: "La plantilla no existe" };
    const productos = plantilla.tipo === "producto" ? await leerProductosTienda(await createServerClient(), datos.productoIds) : [];
    const { piezas, caption: propuesto } = await armarPiezas(datos.plantilla, datos.campos, productos);
    const imagenesPrevia = await Promise.all(
      piezas.map(async (p) => {
        const chica = await sharp(p.jpeg).resize(540).jpeg({ quality: 80 }).toBuffer();
        return `data:image/jpeg;base64,${chica.toString("base64")}`;
      })
    );
    return { ok: true, data: { imagenes: imagenesPrevia, alt: piezas[0]?.alt ?? "", caption: propuesto } };
  } catch (e) {
    return fallo(e);
  }
}

// ------------------------------------------------------------
// Crear (siempre en borrador) y editar un borrador
// ------------------------------------------------------------

const esquemaCrear = z.discriminatedUnion("modo", [
  z.object({
    modo: z.literal("subida"),
    cuentaId: z.uuid("Elegí una cuenta"),
    imagenes,
    caption,
    altText,
  }),
  z.object({
    modo: z.literal("plantilla"),
    cuentaId: z.uuid("Elegí una cuenta"),
    plantilla: z.string().min(1, "Elegí una plantilla"),
    campos: camposPlantilla,
    productoIds,
    caption,
    altText,
  }),
]);

export type DatosCrear = z.input<typeof esquemaCrear>;

/**
 * Crea la publicación en BORRADOR. Con plantilla, las piezas se dibujan acá
 * (JPEG) y se suben al bucket `instagram`; las subidas a mano ya llegan como
 * URLs del bucket (el navegador las convirtió a JPEG y las subió).
 */
export async function crearPublicacion(input: DatosCrear): Promise<ResultadoCon<string>> {
  let subidas: string[] = [];
  try {
    await exigirPublicacionIg();
    const datos = esquemaCrear.parse(input);
    const comunicaciones = await createComunicacionesClient();
    let urls: string[];
    let alt = datos.altText;
    let origen: "manual" | "producto" = "manual";
    let refId: string | undefined;
    let plantilla: string | undefined;

    if (datos.modo === "subida") {
      const prefijo = prefijoPublicoIg();
      if (datos.imagenes.some((u) => !u.startsWith(prefijo))) {
        return { ok: false, error: "Las imágenes tienen que estar subidas al bucket de Instagram" };
      }
      urls = datos.imagenes;
    } else {
      const def = plantillaIg(datos.plantilla);
      if (!def) return { ok: false, error: "La plantilla no existe" };
      const db = await createServerClient();
      const productos = def.tipo === "producto" ? await leerProductosTienda(db, datos.productoIds) : [];
      if (def.tipo === "producto" && productos.length !== datos.productoIds.length) {
        return { ok: false, error: "Algún producto elegido ya no está activo en la tienda" };
      }
      const { piezas } = await armarPiezas(datos.plantilla, datos.campos, productos);
      for (const p of piezas) subidas.push(await subirJpeg(db, p.jpeg, "piezas"));
      urls = subidas;
      alt = alt || piezas[0]?.alt || "";
      plantilla = def.clave;
      if (productos.length > 0) {
        origen = "producto";
        refId = productos.map((p) => p.id).join(",");
      }
    }

    const { data: id, error } = await comunicaciones.rpc("crear_ig_publicacion", {
      p_cuenta: datos.cuentaId,
      p_tipo: tipoSegun(urls.length),
      p_caption: datos.caption,
      p_imagenes: urls,
      p_alt_text: alt || undefined,
      p_origen: origen,
      p_ref_tipo: refId ? "producto" : undefined,
      p_ref_id: refId,
      p_plantilla: plantilla,
    });
    if (error) {
      await borrarSubidas(subidas);
      return { ok: false, error: mensajeError(error) };
    }
    subidas = [];
    revalidatePath(RUTA);
    return { ok: true, data: id };
  } catch (e) {
    await borrarSubidas(subidas).catch(() => undefined);
    return fallo(e);
  }
}

const esquemaEditar = z.object({ id: uuid, imagenes, caption, altText });

/**
 * Edita un borrador: imágenes (orden, quitar, sumar subidas nuevas), caption
 * y alt. Se aceptan las imágenes que ya tenía o URLs nuevas del bucket.
 */
export async function editarPublicacion(input: z.input<typeof esquemaEditar>): Promise<Resultado> {
  try {
    await exigirPublicacionIg();
    const datos = esquemaEditar.parse(input);
    const db = await createComunicacionesClient();
    const { data: actual, error: errorLeer } = await db
      .from("ig_publicaciones")
      .select("estado, imagenes")
      .eq("id", datos.id)
      .maybeSingle();
    if (errorLeer) return { ok: false, error: mensajeError(errorLeer) };
    if (!actual) return { ok: false, error: "La publicación no existe" };
    if (actual.estado !== "borrador") return { ok: false, error: "Solo se edita una publicación en borrador" };
    const prefijo = prefijoPublicoIg();
    if (datos.imagenes.some((u) => !u.startsWith(prefijo) && !actual.imagenes.includes(u))) {
      return { ok: false, error: "Las imágenes nuevas tienen que estar subidas al bucket de Instagram" };
    }
    const { error } = await db.rpc("editar_ig_publicacion", {
      p_publicacion: datos.id,
      p_tipo: tipoSegun(datos.imagenes.length),
      p_caption: datos.caption,
      p_imagenes: datos.imagenes,
      p_alt_text: datos.altText || undefined,
    });
    if (error) return { ok: false, error: mensajeError(error) };
    revalidatePath(RUTA);
    return { ok: true };
  } catch (e) {
    return fallo(e);
  }
}

// ------------------------------------------------------------
// Aprobar, cancelar, reintentar
// ------------------------------------------------------------

/**
 * Aprueba ya o para una fecha y hora de Montevideo ("YYYY-MM-DDTHH:mm").
 * Si la publicación está deshabilitada (interruptor o permiso), queda en
 * espera igual: la base no lo impide, lo decide el cron.
 */
export async function aprobarPublicacion(input: { id: string; programadaPara: string | null }): Promise<Resultado> {
  try {
    await exigirPublicacionIg();
    const id = uuid.parse(input.id);
    let cuando: string | undefined;
    if (input.programadaPara) {
      const iso = uruguayLocalToISO(input.programadaPara);
      if (!iso) return { ok: false, error: "Fecha y hora inválidas" };
      if (Date.parse(iso) < Date.now() - 60_000) return { ok: false, error: "Elegí una fecha y hora futura" };
      cuando = iso;
    }
    const db = await createComunicacionesClient();
    const { error } = await db.rpc("aprobar_ig_publicacion", { p_publicacion: id, p_programada_para: cuando });
    if (error) return { ok: false, error: mensajeError(error) };
    revalidatePath(RUTA);
    return { ok: true };
  } catch (e) {
    return fallo(e);
  }
}

export async function cancelarPublicacion(id: string): Promise<Resultado> {
  try {
    await exigirPublicacionIg();
    const db = await createComunicacionesClient();
    const { error } = await db.rpc("cancelar_ig_publicacion", { p_publicacion: uuid.parse(id) });
    if (error) return { ok: false, error: mensajeError(error) };
    revalidatePath(RUTA);
    return { ok: true };
  } catch (e) {
    return fallo(e);
  }
}

export async function reintentarPublicacion(id: string): Promise<Resultado> {
  try {
    await exigirPublicacionIg();
    const db = await createComunicacionesClient();
    const { error } = await db.rpc("reintentar_ig_publicacion", { p_publicacion: uuid.parse(id) });
    if (error) return { ok: false, error: mensajeError(error) };
    revalidatePath(RUTA);
    return { ok: true };
  } catch (e) {
    return fallo(e);
  }
}

// ------------------------------------------------------------
// Automatización "Nuevo producto"
// ------------------------------------------------------------

const esquemaAuto = z.object({
  clave: z.string().min(1),
  activa: z.boolean(),
  cuentaId: z.uuid("Elegí una cuenta").nullable(),
});

/** Prende o apaga una automatización de Instagram y elige la cuenta (la base vuelve a exigir el rol). */
export async function configurarAutomatizacionIg(input: z.input<typeof esquemaAuto>): Promise<Resultado> {
  try {
    await exigirPublicacionIg();
    const datos = esquemaAuto.parse(input);
    if (datos.activa && !datos.cuentaId) return { ok: false, error: "Elegí la cuenta donde se crean los borradores" };
    const db = await createComunicacionesClient();
    const { data, error } = await db
      .from("ig_automatizaciones")
      .update({ activa: datos.activa, cuenta_id: datos.cuentaId })
      .eq("clave", datos.clave)
      .select("clave");
    if (error) return { ok: false, error: mensajeError(error) };
    if (!data?.length) return { ok: false, error: "No tenés permiso para cambiar esta automatización" };
    revalidatePath("/comunicaciones/configuracion");
    revalidatePath(RUTA);
    return { ok: true };
  } catch (e) {
    return fallo(e);
  }
}

/**
 * Arma ya los borradores pendientes de las automatizaciones (lo mismo que
 * hace el cron cada 10 minutos; en los previews de Vercel los crons no corren).
 */
export async function procesarAutomatizacionesAhora(): Promise<ResultadoCon<{ borradores: number; errores: string[] }>> {
  try {
    await exigirPublicacionIg();
    const r = await procesarAutomatizacionesIg({ hasta: Date.now() + 40_000 });
    revalidatePath(RUTA);
    return { ok: true, data: r };
  } catch (e) {
    return fallo(e);
  }
}
