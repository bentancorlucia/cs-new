"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createComunicacionesClient, exigirGestionComunicaciones } from "@/lib/comunicaciones/server";
import { mensajeError } from "@/lib/contabilidad/formato";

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
