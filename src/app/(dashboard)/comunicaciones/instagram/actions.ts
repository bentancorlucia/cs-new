"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createComunicacionesClient, exigirGestionComunicaciones } from "@/lib/comunicaciones/server";
import { mensajeError } from "@/lib/contabilidad/formato";
import { sincronizarCuentaAhora } from "@/lib/comunicaciones/instagram-worker";

export type Resultado = { ok: true } | { ok: false; error: string };

/**
 * Deja la cuenta inactiva y borra su token. El historial queda; lo aprobado
 * no sale hasta que se vuelva a conectar. La base vuelve a exigir el rol.
 */
export async function desconectarCuentaInstagram(cuentaId: string): Promise<Resultado> {
  try {
    await exigirGestionComunicaciones();
    const id = z.uuid("Cuenta inválida").parse(cuentaId);
    const db = await createComunicacionesClient();
    const { error } = await db.rpc("desconectar_ig_cuenta", { p_cuenta: id });
    if (error) return { ok: false, error: mensajeError(error) };
    revalidatePath("/comunicaciones/instagram");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof z.ZodError ? e.issues[0]?.message ?? "Datos inválidos" : e instanceof Error ? e.message : "Error inesperado" };
  }
}

export type ResultadoSync =
  | { ok: true; posts: number; metricasPosts: number; diasCuenta: number; aviso: string | null }
  | { ok: false; error: string };

/**
 * "Sincronizar ahora": corre en el servidor la misma sincronización diaria
 * del cron para una cuenta (sin pasar por la ruta del cron ni su secreto).
 * Solo secretaría y super_admin.
 */
export async function sincronizarInstagramAhora(cuentaId: string): Promise<ResultadoSync> {
  try {
    await exigirGestionComunicaciones();
    const id = z.uuid("Cuenta inválida").parse(cuentaId);
    const r = await sincronizarCuentaAhora(id);
    revalidatePath("/comunicaciones/instagram");
    // Con error parcial igual se guardó lo que se pudo; el error queda en ultimo_error.
    if (r.error && r.posts === 0 && r.diasCuenta === 0) return { ok: false, error: r.error };
    return { ok: true, posts: r.posts, metricasPosts: r.metricasPosts, diasCuenta: r.diasCuenta, aviso: r.error };
  } catch (e) {
    return { ok: false, error: e instanceof z.ZodError ? e.issues[0]?.message ?? "Datos inválidos" : e instanceof Error ? e.message : "Error inesperado" };
  }
}
