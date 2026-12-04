import type { Metadata } from "next";
import { createComunicacionesClient, permisosComunicaciones } from "@/lib/comunicaciones/server";
import { configMeta, publicacionHabilitada } from "@/lib/comunicaciones/instagram-conexion";
import { leerMetricasInstagram } from "@/lib/comunicaciones/instagram-metricas";
import {
  PERIODO_DEFECTO,
  esPeriodo,
  etiquetaRango,
  fechaUy,
  inicioIncompleto,
  rangoPeriodo,
} from "@/lib/comunicaciones/instagram-periodo";
import { InstagramPanel } from "@/components/comunicaciones/instagram-panel";

export const dynamic = "force-dynamic";
// "Sincronizar ahora" (server action) llama a Meta: puede tardar ~20 s.
export const maxDuration = 60;
export const metadata: Metadata = { title: "Instagram" };

/** Métricas de Instagram: todo sale de la base (lo escribe el sync diario), nunca de Meta. */
export default async function InstagramPage({
  searchParams,
}: {
  searchParams: Promise<{ ig?: string; cuentas?: string; cuenta?: string; periodo?: string }>;
}) {
  const sp = await searchParams;
  const [permisos, db] = await Promise.all([permisosComunicaciones(), createComunicacionesClient()]);
  const { data: cuentas, error } = await db
    .from("ig_cuentas")
    .select("id, username, nombre, foto_url, activa, ultimo_sync_at, ultimo_error, permisos")
    .order("activa", { ascending: false })
    .order("username");

  const lista = cuentas ?? [];
  const actual = lista.find((c) => c.id === sp.cuenta) ?? lista[0] ?? null;
  const periodo = esPeriodo(sp.periodo) ? sp.periodo : PERIODO_DEFECTO;
  const ahora = new Date();
  const hoy = fechaUy(ahora);
  const rango = rangoPeriodo(periodo, hoy);
  const metricas = actual ? await leerMetricasInstagram(db, actual.id, rango) : null;

  return (
    <InstagramPanel
      cuentas={lista}
      cuentaId={actual?.id ?? null}
      periodo={periodo}
      rango={{ desde: rango.desde, hasta: rango.hasta, etiqueta: etiquetaRango(rango.desde, rango.hasta) }}
      incompletoDesde={inicioIncompleto(rango, hoy)}
      metricas={metricas}
      error={[error?.message, ...(metricas?.errores ?? [])].filter(Boolean).join(" · ") || null}
      ahora={ahora.toISOString()}
      puedeGestionar={permisos.puedeGestionar}
      metaConfigurado={configMeta() !== null}
      publicacionHabilitada={publicacionHabilitada()}
      aviso={sp.ig ?? null}
      conectadas={Number(sp.cuentas) || 0}
    />
  );
}
