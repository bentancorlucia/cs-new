import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { createComunicacionesAdminClient } from "./server";
import { armarPiezas, leerProductosTienda, subirJpeg } from "./instagram-piezas";

export type ResumenAutomatizacionesIg = { borradores: number; errores: string[] };

/**
 * Corridas pendientes de las automatizaciones de Instagram (las registra el
 * trigger de productos): arma la pieza con la plantilla configurada, la sube
 * y crea el BORRADOR. Nunca aprueba ni publica. Si algo falla, la corrida
 * se reintenta en el próximo cron (hasta 5 veces). Corre con service_role:
 * quien la llama controla el permiso.
 */
export async function procesarAutomatizacionesIg({
  hasta = Date.now() + 20_000,
  maximo = 5,
}: { hasta?: number; maximo?: number } = {}): Promise<ResumenAutomatizacionesIg> {
  const resumen: ResumenAutomatizacionesIg = { borradores: 0, errores: [] };
  const db = createComunicacionesAdminClient();
  const { data: pendientes, error } = await db
    .from("ig_auto_corridas")
    .select("id, clave, ref_id")
    .eq("estado", "pendiente")
    .order("created_at")
    .limit(maximo);
  if (error) throw new Error(error.message);
  if (!pendientes?.length) return resumen;

  const { data: autos, error: errorAutos } = await db.from("ig_automatizaciones").select("clave, plantilla, parametros");
  if (errorAutos) throw new Error(errorAutos.message);
  const porClave = new Map((autos ?? []).map((a) => [a.clave, a]));
  const publico = createAdminClient();

  for (const c of pendientes) {
    // Una pieza tarda unos segundos; lo que no entra sigue en el próximo cron.
    if (Date.now() > hasta) break;
    try {
      const auto = porClave.get(c.clave);
      if (!auto) throw new Error(`La automatización ${c.clave} no existe`);
      const productos = await leerProductosTienda(publico, [Number(c.ref_id)]);
      if (productos.length === 0) throw new Error("El producto ya no está activo en la tienda");
      const parametros = auto.parametros && typeof auto.parametros === "object" && !Array.isArray(auto.parametros) ? auto.parametros : {};
      const { piezas, caption } = await armarPiezas(auto.plantilla, parametros as Record<string, unknown>, productos);
      const urls: string[] = [];
      for (const p of piezas) urls.push(await subirJpeg(publico, p.jpeg, "automatica"));
      const { data: id, error: errorCompletar } = await db.rpc("completar_ig_auto_corrida", {
        p_corrida: c.id,
        p_imagenes: urls,
        p_caption: caption,
        p_alt_text: piezas[0]?.alt ?? undefined,
      });
      if (errorCompletar) throw new Error(errorCompletar.message);
      if (id) resumen.borradores++;
    } catch (e) {
      const mensaje = e instanceof Error ? e.message : String(e);
      resumen.errores.push(`Producto ${c.ref_id}: ${mensaje}`);
      const { error: errorFallar } = await db.rpc("fallar_ig_auto_corrida", { p_corrida: c.id, p_error: mensaje });
      if (errorFallar) console.error("[instagram] automatización:", errorFallar.message);
    }
  }
  return resumen;
}
