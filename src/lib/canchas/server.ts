import { createServerClient as createSsrClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/types/canchas";
import { getUserRoles } from "@/lib/supabase/roles";
import { ROLES_GESTION_CANCHAS, ROLES_VER_CANCHAS } from "@/lib/canchas/modelo";

/**
 * Cliente del schema `canchas` con la sesión del usuario. La base vuelve a
 * validar el rol de cada operación (ver docs/canchas.md).
 */
export async function createCanchasClient() {
  const cookieStore = await cookies();

  return createSsrClient<Database, "canchas">(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      db: { schema: "canchas" },
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Llamado desde un Server Component: el proxy refresca la sesión.
          }
        },
      },
    }
  );
}

export type CanchasClient = Awaited<ReturnType<typeof createCanchasClient>>;

export async function permisosCanchas() {
  const roles = await getUserRoles();
  const tiene = (lista: readonly string[]) => roles.some((r) => lista.includes(r));
  return {
    roles,
    puedeVer: tiene(ROLES_VER_CANCHAS),
    puedeGestionar: tiene(ROLES_GESTION_CANCHAS),
    /** Puede intentar reservar: gestión o representante (la base controla la disciplina). */
    puedeReservar: tiene(ROLES_GESTION_CANCHAS) || roles.includes("representante_disciplina"),
  };
}
