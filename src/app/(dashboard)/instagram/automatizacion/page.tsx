import type { Metadata } from "next";
import { createServerClient } from "@/lib/supabase/server";
import { createComunicacionesClient, permisosComunicaciones } from "@/lib/comunicaciones/server";
import { PanelAutomatizacionIg, type CorridaIg } from "@/components/comunicaciones/instagram-automatizacion";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Automatización de Instagram" };

/** Automatización "Nuevo producto": interruptor, cuenta destino y últimas corridas. */
export default async function AutomatizacionInstagramPage() {
  const [permisos, db] = await Promise.all([permisosComunicaciones(), createComunicacionesClient()]);
  const [automatizacion, cuentas, corridas] = await Promise.all([
    db.from("ig_automatizaciones").select("clave, nombre, descripcion, activa, cuenta_id").eq("clave", "nuevo_producto").maybeSingle(),
    db.from("ig_cuentas").select("id, username").eq("activa", true).order("username"),
    db
      .from("ig_auto_corridas")
      .select("id, ref_id, estado, error, created_at")
      .eq("clave", "nuevo_producto")
      .order("created_at", { ascending: false })
      .limit(8),
  ]);
  const productos = await nombresProductos((corridas.data ?? []).map((c) => Number(c.ref_id)));

  return (
    <div className="max-w-3xl">
      <PanelAutomatizacionIg
        automatizacion={automatizacion.data ?? null}
        cuentas={cuentas.data ?? []}
        corridas={(corridas.data ?? []).map((c): CorridaIg => ({ ...c, producto: productos.get(Number(c.ref_id)) ?? null }))}
        editable={permisos.puedePublicarIg}
      />
    </div>
  );
}

async function nombresProductos(ids: number[]) {
  const validos = ids.filter((id) => Number.isInteger(id) && id > 0);
  if (validos.length === 0) return new Map<number, string>();
  const db = await createServerClient();
  const { data } = await db.from("productos").select("id, nombre").in("id", validos);
  return new Map((data ?? []).map((p) => [p.id, p.nombre]));
}
