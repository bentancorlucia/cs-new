import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MapPinned, ShieldAlert } from "lucide-react";
import { createCanchasClient, permisosCanchas } from "@/lib/canchas/server";
import { leerAgenda, leerContexto } from "@/lib/canchas/consultas";
import { esFecha, lunesDe, sumarDias, type Agenda, type Contexto } from "@/lib/canchas/modelo";
import { hoyUruguay } from "@/lib/contabilidad/formato";
import { CanchasApp } from "@/components/canchas/canchas-app";
import { EncabezadoPagina, Vacio } from "@/components/compras/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Canchas" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function CanchasPage({ searchParams }: { searchParams: SearchParams }) {
  const permisos = await permisosCanchas();
  if (!permisos.puedeVer) redirect("/mi-cuenta");

  const sp = await searchParams;
  const db = await createCanchasClient();
  let contexto: Contexto;
  try {
    contexto = await leerContexto(db);
  } catch (e) {
    return <Problema mensaje={e instanceof Error ? e.message : "Error inesperado"} />;
  }

  const sede = contexto.sedes.find((s) => s.id === sp.sede) ?? contexto.sedes.find((s) => s.activa) ?? contexto.sedes[0];
  if (!sede) {
    return (
      <div className="min-w-0 space-y-5 pb-8">
        <EncabezadoPagina eyebrow="Canchas" titulo="Reservas" />
        <Vacio icono={MapPinned} titulo="Todavía no hay sedes cargadas" texto="Secretaría las carga desde Canchas → Gestión.">
          {contexto.puede_gestionar && (
            <Link href="/canchas/gestion" className="text-sm font-medium text-bordo-800 hover:underline">
              Ir a gestión
            </Link>
          )}
        </Vacio>
      </div>
    );
  }

  const hoy = hoyUruguay();
  const fecha = esFecha(sp.fecha) ? sp.fecha : hoy;
  const lunes = lunesDe(fecha);
  let agenda: Agenda;
  try {
    agenda = await leerAgenda(db, sede.id, lunes, sumarDias(lunes, 6));
  } catch (e) {
    return <Problema mensaje={e instanceof Error ? e.message : "Error inesperado"} />;
  }

  return (
    <CanchasApp
      contexto={contexto}
      sede={sede}
      agenda={agenda}
      fecha={fecha}
      hoy={hoy}
      ahora={new Date().toISOString()}
      vista={sp.vista === "semana" ? "semana" : "dia"}
      puedeReservar={permisos.puedeReservar}
    />
  );
}

function Problema({ mensaje }: { mensaje: string }) {
  return (
    <div className="min-w-0 space-y-5 pb-8">
      <EncabezadoPagina eyebrow="Canchas" titulo="Reservas" />
      <Vacio icono={ShieldAlert} titulo="No se pudieron leer las canchas" texto={mensaje} />
    </div>
  );
}
