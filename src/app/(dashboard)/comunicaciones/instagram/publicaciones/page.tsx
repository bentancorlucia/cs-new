import type { Metadata } from "next";
import { createServerClient } from "@/lib/supabase/server";
import { createComunicacionesClient, permisosComunicaciones } from "@/lib/comunicaciones/server";
import { publicacionHabilitada } from "@/lib/comunicaciones/instagram-conexion";
import { metaPlantillas } from "@/lib/comunicaciones/ig-plantillas";
import { InstagramPublicaciones, type ProductoElegible } from "@/components/comunicaciones/instagram-publicaciones";

export const dynamic = "force-dynamic";
// Dibujar plantillas (next/og + sharp) y "Armar ahora" pueden tardar unos segundos.
export const maxDuration = 60;
export const metadata: Metadata = { title: "Publicaciones de Instagram" };

/** Cola de publicaciones de Instagram: borradores, programadas, en espera, publicadas y fallidas. */
export default async function PublicacionesInstagramPage({
  searchParams,
}: {
  searchParams: Promise<{ cuenta?: string; grupo?: string }>;
}) {
  const sp = await searchParams;
  const [permisos, db] = await Promise.all([permisosComunicaciones(), createComunicacionesClient()]);
  const { data: cuentas, error } = await db
    .from("ig_cuentas")
    .select("id, username, nombre, foto_url, activa, permisos")
    .order("activa", { ascending: false })
    .order("username");
  const lista = cuentas ?? [];
  const actual = lista.find((c) => c.id === sp.cuenta) ?? lista[0] ?? null;

  const [publicaciones, automatizacion, pendientes, productos] = await Promise.all([
    actual
      ? db
          .from("ig_publicaciones")
          .select(
            "id, cuenta_id, tipo, caption, imagenes, alt_text, origen, plantilla, estado, programada_para, permalink, error, intentos, aprobado_at, publicada_at, created_at"
          )
          .eq("cuenta_id", actual.id)
          .order("created_at", { ascending: false })
          .limit(300)
      : null,
    db.from("ig_automatizaciones").select("clave, nombre, activa, cuenta_id").eq("clave", "nuevo_producto").maybeSingle(),
    db.from("ig_auto_corridas").select("id", { count: "exact", head: true }).eq("estado", "pendiente"),
    permisos.puedePublicarIg ? leerProductos() : Promise.resolve([] as ProductoElegible[]),
  ]);

  const errores = [error?.message, publicaciones?.error?.message, automatizacion.error?.message].filter(Boolean);

  return (
    <InstagramPublicaciones
      cuentas={lista}
      cuentaId={actual?.id ?? null}
      publicaciones={publicaciones?.data ?? []}
      productos={productos}
      plantillas={metaPlantillas()}
      automatizacion={
        automatizacion.data
          ? {
              nombre: automatizacion.data.nombre,
              activa: automatizacion.data.activa,
              cuenta: lista.find((c) => c.id === automatizacion.data?.cuenta_id)?.username ?? null,
              pendientes: pendientes.count ?? 0,
            }
          : null
      }
      grupoInicial={sp.grupo ?? null}
      puedePublicar={permisos.puedePublicarIg}
      publicacionHabilitada={publicacionHabilitada()}
      ahora={new Date().toISOString()}
      error={errores.join(" · ") || null}
    />
  );
}

/** Productos activos de la tienda para armar piezas (los que se ven en la tienda pública). */
async function leerProductos(): Promise<ProductoElegible[]> {
  const db = await createServerClient();
  const { data } = await db
    .from("productos")
    .select("id, nombre, slug, precio, precio_socio, moneda, stock_actual, categorias_producto(nombre), producto_imagenes(url, es_principal, orden)")
    .eq("activo", true)
    .order("nombre");
  return (data ?? []).map((p) => {
    const imagenes = [...(p.producto_imagenes ?? [])].sort(
      (a, b) => Number(b.es_principal) - Number(a.es_principal) || (a.orden ?? 0) - (b.orden ?? 0)
    );
    const categoria = Array.isArray(p.categorias_producto) ? p.categorias_producto[0] : p.categorias_producto;
    return {
      id: p.id,
      nombre: p.nombre,
      slug: p.slug,
      precio: Number(p.precio),
      precioSocio: p.precio_socio == null ? null : Number(p.precio_socio),
      moneda: p.moneda ?? "UYU",
      stock: p.stock_actual ?? 0,
      categoria: categoria?.nombre ?? null,
      imagen: imagenes[0]?.url ?? null,
    };
  });
}
