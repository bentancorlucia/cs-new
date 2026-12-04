import type { CanchasClient } from "@/lib/canchas/server";
import { mensajeError } from "@/lib/contabilidad/formato";
import { leerPlano, type Agenda, type Contexto, type Sede } from "@/lib/canchas/modelo";

function normSede(s: Sede): Sede {
  return {
    ...s,
    hora_apertura: s.hora_apertura.slice(0, 5),
    hora_cierre: s.hora_cierre.slice(0, 5),
    dias_habiles: [...(s.dias_habiles ?? [])].sort(),
    plano: leerPlano(s.plano),
  };
}

export async function leerContexto(db: CanchasClient): Promise<Contexto> {
  const { data, error } = await db.rpc("contexto");
  if (error) throw new Error(mensajeError(error));
  const c = data as unknown as Contexto;
  return {
    puede_gestionar: !!c.puede_gestionar,
    sedes: (c.sedes ?? []).map(normSede),
    disciplinas: c.disciplinas ?? [],
  };
}

export async function leerAgenda(db: CanchasClient, sede: string, desde: string, hasta: string): Promise<Agenda> {
  const { data, error } = await db.rpc("agenda", { p_sede: sede, p_desde: desde, p_hasta: hasta });
  if (error) throw new Error(mensajeError(error));
  const a = data as unknown as Agenda;
  return {
    desde: a.desde,
    hasta: a.hasta,
    canchas: a.canchas ?? [],
    reservas: a.reservas ?? [],
    bloqueos: a.bloqueos ?? [],
  };
}
