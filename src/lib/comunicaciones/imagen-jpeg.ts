/**
 * En el navegador: convierte una imagen a JPEG para Instagram (la API solo
 * acepta JPEG). Recorta al rango que acepta el feed (de 4:5 vertical a
 * 1,91:1 horizontal) por el centro y la deja en 1440 px de ancho como máximo.
 */

const ANCHO_MAX = 1440;
const PROPORCION_MIN = 4 / 5;
const PROPORCION_MAX = 1.91;
const CALIDAD = 0.9;
export const TAMANO_MAX_ORIGINAL = 25 * 1024 * 1024;

export type ImagenConvertida = { blob: Blob; ancho: number; alto: number; recortada: boolean };

async function decodificar(archivo: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(archivo, { imageOrientation: "from-image" });
  } catch {
    throw new Error(`No se pudo leer «${archivo.name}». Probá con JPG, PNG o WebP.`);
  }
}

export async function convertirAJpeg(archivo: File): Promise<ImagenConvertida> {
  if (!archivo.type.startsWith("image/")) throw new Error(`«${archivo.name}» no es una imagen`);
  if (archivo.size > TAMANO_MAX_ORIGINAL) throw new Error(`«${archivo.name}» pesa más de 25 MB`);
  const bitmap = await decodificar(archivo);
  try {
    let sx = 0;
    let sy = 0;
    let sw = bitmap.width;
    let sh = bitmap.height;
    const proporcion = sw / sh;
    if (proporcion < PROPORCION_MIN) {
      sh = Math.round(sw / PROPORCION_MIN);
      sy = Math.round((bitmap.height - sh) / 2);
    } else if (proporcion > PROPORCION_MAX) {
      sw = Math.round(sh * PROPORCION_MAX);
      sx = Math.round((bitmap.width - sw) / 2);
    }
    const escala = Math.min(1, ANCHO_MAX / sw);
    const ancho = Math.round(sw * escala);
    const alto = Math.round(sh * escala);
    const canvas = document.createElement("canvas");
    canvas.width = ancho;
    canvas.height = alto;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("El navegador no pudo procesar la imagen");
    // Fondo claro: las transparencias de un PNG no quedan negras.
    ctx.fillStyle = "#faf8f5";
    ctx.fillRect(0, 0, ancho, alto);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, ancho, alto);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", CALIDAD));
    if (!blob) throw new Error("No se pudo convertir la imagen a JPEG");
    return { blob, ancho, alto, recortada: sx > 0 || sy > 0 };
  } finally {
    bitmap.close();
  }
}
