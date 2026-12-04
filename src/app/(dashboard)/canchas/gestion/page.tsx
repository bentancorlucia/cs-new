import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createCanchasClient, permisosCanchas } from "@/lib/canchas/server";
import { leerContexto } from "@/lib/canchas/consultas";
import type { Cancha } from "@/lib/canchas/modelo";
import { hoyUruguay } from "@/lib/contabilidad/formato";
import { GestionCanchas, type BloqueoPuntual, type BloqueoSemanal } from "@/components/canchas/gestion";
import { EncabezadoPagina, Vacio } from "@/components/compras/ui";
import { ShieldAlert } from "lucide-react";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Gestión de canchas" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function GestionCanchasPage({ searchParams }: { searchParams: SearchParams }) {
  const permisos = await permisosCanchas();
  if (!permisos.puedeGestionar) redirect("/canchas");

  const sp = await searchParams;
  const db = await createCanchasClient();
  try {
    const contexto = await leerContexto(db);
    const sede = typeof sp.sede === "string" && sp.sede === "nueva" ? null : (contexto.sedes.find((s) => s.id === sp.sede) ?? contexto.sedes[0] ?? null);

    let canchas: Cancha[] = [];
    let puntuales: BloqueoPuntual[] = [];
    let semanales: BloqueoSemanal[] = [];
    if (sede) {
      const desde = new Date(Date.now() - 7 * 86_400_000).toISOString();
      const [c, p, s] = await Promise.all([
        db.from("canchas").select("*").eq("sede_id", sede.id).order("orden").order("codigo"),
        db.from("bloqueos").select("id, cancha_id, inicio, fin, tipo, motivo").eq("sede_id", sede.id).gte("fin", desde).order("inicio").limit(200),
        db.from("bloqueos_recurrentes").select("id, cancha_id, dias, hora_inicio, hora_fin, desde, hasta, tipo, motivo, activo").eq("sede_id", sede.id).order("desde"),
      ]);
      const error = c.error ?? p.error ?? s.error;
      if (error) throw new Error(error.message);
      canchas = (c.data ?? []) as Cancha[];
      puntuales = (p.data ?? []) as BloqueoPuntual[];
      semanales = (s.data ?? []) as BloqueoSemanal[];
    }

    return (
      <GestionCanchas
        key={sede?.id ?? "nueva"}
        sedes={contexto.sedes}
        sede={sede}
        canchas={canchas}
        puntuales={puntuales}
        semanales={semanales}
        hoy={hoyUruguay()}
        pestana={sp.tab === "canchas" || sp.tab === "bloqueos" ? sp.tab : "sede"}
      />
    );
  } catch (e) {
    return (
      <div className="min-w-0 space-y-5 pb-8">
        <EncabezadoPagina eyebrow="Canchas" titulo="Gestión" />
        <Vacio icono={ShieldAlert} titulo="No se pudo leer la gestión de canchas" texto={e instanceof Error ? e.message : "Error inesperado"} />
      </div>
    );
  }
}
