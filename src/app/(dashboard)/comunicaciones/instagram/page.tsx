import type { Metadata } from "next";
import { createComunicacionesClient, permisosComunicaciones } from "@/lib/comunicaciones/server";
import { configMeta, publicacionHabilitada } from "@/lib/comunicaciones/instagram-conexion";
import { InstagramCuentas } from "@/components/comunicaciones/instagram-cuentas";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Instagram" };

export default async function InstagramPage({
  searchParams,
}: {
  searchParams: Promise<{ ig?: string; cuentas?: string }>;
}) {
  const { ig, cuentas: conectadas } = await searchParams;
  const [permisos, db] = await Promise.all([permisosComunicaciones(), createComunicacionesClient()]);
  const { data: cuentas } = await db
    .from("ig_cuentas")
    .select("id, username, nombre, foto_url, activa, conectada_at, ultimo_sync_at, ultimo_error, permisos")
    .order("activa", { ascending: false })
    .order("username");
  return (
    <InstagramCuentas
      cuentas={cuentas ?? []}
      puedeGestionar={permisos.puedeGestionar}
      metaConfigurado={configMeta() !== null}
      publicacionHabilitada={publicacionHabilitada()}
      aviso={ig ?? null}
      conectadas={Number(conectadas) || 0}
    />
  );
}
