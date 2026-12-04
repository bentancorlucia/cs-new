"use server";

import { revalidatePath } from "next/cache";
import { createCanchasClient, permisosCanchas } from "@/lib/canchas/server";
import { instante } from "@/lib/canchas/modelo";
import {
  bloqueoRecurrenteSchema,
  bloqueoSchema,
  canchaSchema,
  parsearPlano,
  sedeSchema,
} from "@/lib/canchas/esquemas";
import { mensajeError } from "@/lib/contabilidad/formato";
import type { Json } from "@/types/canchas";
import type { Resultado } from "@/app/(dashboard)/canchas/actions";

/**
 * Gestión de canchas (secretaría): sedes, canchas y bloqueos. La base
 * vuelve a exigir el rol y valida horarios, reservas afectadas y el plano.
 */

function invalido(issues: { message: string }[]): { ok: false; error: string } {
  return { ok: false, error: issues[0]?.message ?? "Datos inválidos" };
}

function error(e: { message?: string; code?: string } | null, cosa: string): { ok: false; error: string } {
  if (e?.code === "23505") return { ok: false, error: `Ya existe ${cosa}` };
  if (e?.code === "23503") return { ok: false, error: "Tiene reservas o bloqueos: desactivala en vez de borrarla" };
  return { ok: false, error: mensajeError(e) };
}

async function exigirGestion() {
  const p = await permisosCanchas();
  if (!p.puedeGestionar) throw new Error("Solo secretaría gestiona las canchas");
}

function revalidar() {
  revalidatePath("/canchas");
  revalidatePath("/canchas/gestion");
}

async function con<T>(fn: (db: Awaited<ReturnType<typeof createCanchasClient>>) => Promise<Resultado<T>>): Promise<Resultado<T>> {
  try {
    await exigirGestion();
    const db = await createCanchasClient();
    const r = await fn(db);
    if (r.ok) revalidar();
    return r;
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error inesperado" };
  }
}

export async function guardarSedeAction(input: unknown): Promise<Resultado<string>> {
  const p = sedeSchema.safeParse(input);
  if (!p.success) return invalido(p.error.issues);
  const plano = parsearPlano(p.data.plano);
  if (!plano.ok) return { ok: false, error: `Plano: ${plano.error}` };
  const v = p.data;
  const fila = {
    nombre: v.nombre,
    direccion: v.direccion,
    hora_apertura: v.hora_apertura,
    hora_cierre: v.hora_cierre,
    duracion_turno_min: v.duracion_turno_min,
    dias_habiles: v.dias_habiles,
    plano: plano.plano as unknown as NonNullable<Json>,
    orden: v.orden,
    activa: v.activa,
  };
  return con(async (db) => {
    if (v.id) {
      const { error: e } = await db.from("sedes").update(fila).eq("id", v.id);
      if (e) return error(e, "una sede con ese nombre");
      return { ok: true, data: v.id };
    }
    const { data, error: e } = await db.from("sedes").insert(fila).select("id").single();
    if (e) return error(e, "una sede con ese nombre");
    return { ok: true, data: data.id };
  });
}

export async function guardarCanchaAction(input: unknown): Promise<Resultado<string>> {
  const p = canchaSchema.safeParse(input);
  if (!p.success) return invalido(p.error.issues);
  const { id, ...fila } = p.data;
  return con(async (db) => {
    if (id) {
      const { error: e } = await db.from("canchas").update(fila).eq("id", id);
      if (e) return error(e, "una cancha con ese código en la sede");
      return { ok: true, data: id };
    }
    const { data, error: e } = await db.from("canchas").insert(fila).select("id").single();
    if (e) return error(e, "una cancha con ese código en la sede");
    return { ok: true, data: data.id };
  });
}

export async function borrarCanchaAction(id: string): Promise<Resultado> {
  if (typeof id !== "string" || !id) return { ok: false, error: "Cancha inválida" };
  return con(async (db) => {
    const { error: e, count } = await db.from("canchas").delete({ count: "exact" }).eq("id", id);
    if (e) return error(e, "");
    if (!count) return { ok: false, error: "No se pudo borrar la cancha" };
    return { ok: true, data: null };
  });
}

export async function crearBloqueoAction(input: unknown): Promise<Resultado<{ canceladas: number }>> {
  const p = bloqueoSchema.safeParse(input);
  if (!p.success) return invalido(p.error.issues);
  const v = p.data;
  return con(async (db) => {
    const { data, error: e } = await db.rpc("crear_bloqueo", {
      p_sede: v.sede,
      p_cancha: v.cancha ?? (null as unknown as string), // NULL: toda la sede
      p_inicio: instante(v.fechaDesde, v.desde),
      p_fin: instante(v.fechaHasta, v.hasta),
      p_tipo: v.tipo,
      p_motivo: v.motivo,
      p_cancelar_conflictos: v.cancelarConflictos,
    });
    if (e) return error(e, "");
    return { ok: true, data: { canceladas: Number((data as { canceladas?: number } | null)?.canceladas ?? 0) } };
  });
}

export async function eliminarBloqueoAction(id: string, recurrente: boolean): Promise<Resultado> {
  if (typeof id !== "string" || !id) return { ok: false, error: "Bloqueo inválido" };
  return con(async (db) => {
    const { error: e } = recurrente
      ? await db.rpc("eliminar_bloqueo_recurrente", { p_bloqueo: id })
      : await db.rpc("eliminar_bloqueo", { p_bloqueo: id });
    if (e) return error(e, "");
    return { ok: true, data: null };
  });
}

export async function crearBloqueoRecurrenteAction(input: unknown): Promise<Resultado<{ canceladas: number }>> {
  const p = bloqueoRecurrenteSchema.safeParse(input);
  if (!p.success) return invalido(p.error.issues);
  const v = p.data;
  return con(async (db) => {
    const { data, error: e } = await db.rpc("crear_bloqueo_recurrente", {
      p_sede: v.sede,
      p_cancha: v.cancha ?? (null as unknown as string), // NULL: toda la sede
      p_dias: v.dias,
      p_hora_inicio: v.desde,
      p_hora_fin: v.hasta,
      p_desde: v.vigenciaDesde,
      p_hasta: v.vigenciaHasta ?? (null as unknown as string), // NULL: sin fin
      p_tipo: v.tipo,
      p_motivo: v.motivo,
      p_cancelar_conflictos: v.cancelarConflictos,
    });
    if (e) return error(e, "");
    return { ok: true, data: { canceladas: Number((data as { canceladas?: number } | null)?.canceladas ?? 0) } };
  });
}
