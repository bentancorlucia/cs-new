"use server";

import { revalidatePath } from "next/cache";
import { createCanchasClient, permisosCanchas } from "@/lib/canchas/server";
import { instante } from "@/lib/canchas/modelo";
import {
  cancelarReservaSchema,
  cancelarSerieSchema,
  previaSerieSchema,
  reservaSchema,
  serieSchema,
} from "@/lib/canchas/esquemas";
import { mensajeError } from "@/lib/contabilidad/formato";

/**
 * Reservas de canchas. La base vuelve a controlar quién reserva para qué
 * disciplina, el horario, los turnos, los bloqueos y que no se pisen.
 */

export type Resultado<T = null> = { ok: true; data: T } | { ok: false; error: string };

export interface FechaSerie {
  fecha: string;
  inicio: string;
  fin: string;
  estado: "libre" | "ocupada" | "bloqueada" | "cerrada" | "pasada";
  detalle: string | null;
}

export interface ResultadoSerie {
  serie_id: string;
  creadas: number;
  omitidas: { fecha: string; estado: string; detalle: string | null }[];
}

function invalido(issues: { message: string }[]): { ok: false; error: string } {
  return { ok: false, error: issues[0]?.message ?? "Datos inválidos" };
}

function fallo(e: unknown): { ok: false; error: string } {
  return { ok: false, error: e instanceof Error ? e.message : "Error inesperado" };
}

async function exigirReserva() {
  const p = await permisosCanchas();
  if (!p.puedeReservar) throw new Error("No tenés permiso para reservar canchas");
}

export async function reservarAction(input: unknown): Promise<Resultado<string>> {
  const p = reservaSchema.safeParse(input);
  if (!p.success) return invalido(p.error.issues);
  const v = p.data;
  try {
    await exigirReserva();
    const db = await createCanchasClient();
    const { data, error } = await db.rpc("reservar", {
      p_cancha: v.cancha,
      p_inicio: instante(v.fecha, v.desde),
      p_fin: instante(v.fecha, v.hasta),
      p_disciplina: v.disciplina ?? undefined,
      p_motivo: v.motivo ?? undefined,
      p_notas: v.notas ?? undefined,
    });
    if (error) return { ok: false, error: mensajeError(error) };
    revalidatePath("/canchas");
    return { ok: true, data: data as string };
  } catch (e) {
    return fallo(e);
  }
}

export async function previsualizarSerieAction(input: unknown): Promise<Resultado<FechaSerie[]>> {
  const p = previaSerieSchema.safeParse(input);
  if (!p.success) return invalido(p.error.issues);
  const v = p.data;
  try {
    const db = await createCanchasClient();
    const { data, error } = await db.rpc("previsualizar_serie", {
      p_cancha: v.cancha,
      p_dias: v.dias,
      p_hora_inicio: v.desde,
      p_hora_fin: v.hasta,
      p_desde: v.fechaDesde,
      p_hasta: v.fechaHasta,
    });
    if (error) return { ok: false, error: mensajeError(error) };
    return { ok: true, data: (data ?? []) as FechaSerie[] };
  } catch (e) {
    return fallo(e);
  }
}

export async function crearSerieAction(input: unknown): Promise<Resultado<ResultadoSerie>> {
  const p = serieSchema.safeParse(input);
  if (!p.success) return invalido(p.error.issues);
  const v = p.data;
  try {
    await exigirReserva();
    const db = await createCanchasClient();
    const { data, error } = await db.rpc("crear_serie", {
      p_cancha: v.cancha,
      p_dias: v.dias,
      p_hora_inicio: v.desde,
      p_hora_fin: v.hasta,
      p_desde: v.fechaDesde,
      p_hasta: v.fechaHasta,
      p_disciplina: v.disciplina ?? undefined,
      p_motivo: v.motivo ?? undefined,
      p_notas: v.notas ?? undefined,
      p_omitir_conflictos: v.omitirConflictos,
    });
    if (error) return { ok: false, error: mensajeError(error) };
    revalidatePath("/canchas");
    return { ok: true, data: data as unknown as ResultadoSerie };
  } catch (e) {
    return fallo(e);
  }
}

export async function cancelarReservaAction(input: unknown): Promise<Resultado> {
  const p = cancelarReservaSchema.safeParse(input);
  if (!p.success) return invalido(p.error.issues);
  try {
    await exigirReserva();
    const db = await createCanchasClient();
    const { error } = await db.rpc("cancelar_reserva", {
      p_reserva: p.data.reserva,
      p_motivo: p.data.motivo ?? undefined,
    });
    if (error) return { ok: false, error: mensajeError(error) };
    revalidatePath("/canchas");
    return { ok: true, data: null };
  } catch (e) {
    return fallo(e);
  }
}

export async function cancelarSerieAction(input: unknown): Promise<Resultado<number>> {
  const p = cancelarSerieSchema.safeParse(input);
  if (!p.success) return invalido(p.error.issues);
  try {
    await exigirReserva();
    const db = await createCanchasClient();
    const { data, error } = await db.rpc("cancelar_serie", {
      p_serie: p.data.serie,
      p_desde: p.data.desde,
      p_motivo: p.data.motivo ?? undefined,
    });
    if (error) return { ok: false, error: mensajeError(error) };
    revalidatePath("/canchas");
    return { ok: true, data: Number(data ?? 0) };
  } catch (e) {
    return fallo(e);
  }
}
