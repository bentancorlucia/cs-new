"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Instagram, Link2Off, Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { desconectarCuentaInstagram } from "@/app/(dashboard)/comunicaciones/instagram/actions";
import { Aviso, Boton, DialogoAccion, EncabezadoPagina, Vacio, pill } from "./ui";

export type CuentaInstagram = {
  id: string;
  username: string;
  nombre: string | null;
  foto_url: string | null;
  activa: boolean;
  conectada_at: string;
  ultimo_sync_at: string | null;
  ultimo_error: string | null;
  permisos: string[];
};

const AVISOS: Record<string, { tipo: "ok" | "error"; texto: string }> = {
  conectada: { tipo: "ok", texto: "Cuenta de Instagram conectada" },
  cancelado: { tipo: "error", texto: "Se canceló la conexión con Instagram" },
  estado: { tipo: "error", texto: "La conexión venció o no se inició desde esta pantalla. Probá de nuevo." },
  permiso: { tipo: "error", texto: "Solo secretaría puede conectar cuentas de Instagram" },
  config: { tipo: "error", texto: "Falta configurar la app de Meta en el servidor" },
  token: { tipo: "error", texto: "Meta devolvió un acceso inválido. Probá de nuevo." },
  sin_instagram_basic: { tipo: "error", texto: "No se concedió el permiso para leer la cuenta de Instagram" },
  sin_cuentas: { tipo: "error", texto: "No se eligió ninguna cuenta de Instagram al conectar" },
  meta: { tipo: "error", texto: "Meta devolvió un error al conectar. Probá de nuevo en unos minutos." },
  base: { tipo: "error", texto: "No se pudo guardar la cuenta conectada" },
};

const fecha = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat("es-UY", { dateStyle: "short", timeStyle: "short", timeZone: "America/Montevideo" }).format(
        new Date(iso)
      )
    : "—";

export function InstagramCuentas({
  cuentas,
  puedeGestionar,
  metaConfigurado,
  publicacionHabilitada,
  aviso,
  conectadas,
}: {
  cuentas: CuentaInstagram[];
  puedeGestionar: boolean;
  metaConfigurado: boolean;
  publicacionHabilitada: boolean;
  aviso: string | null;
  conectadas: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [desconectar, setDesconectar] = useState<CuentaInstagram | null>(null);
  const mostrado = useRef(false);

  // Toast con el resultado del login de Meta y se limpia la URL.
  useEffect(() => {
    if (!aviso || mostrado.current) return;
    mostrado.current = true;
    const a = AVISOS[aviso];
    if (a?.tipo === "ok") toast.success(conectadas > 1 ? `${conectadas} cuentas de Instagram conectadas` : a.texto);
    else if (a) toast.error(a.texto);
    router.replace(pathname, { scroll: false });
  }, [aviso, conectadas, pathname, router]);

  return (
    <div className="space-y-5">
      <EncabezadoPagina
        eyebrow="Comunicaciones"
        titulo="Instagram"
        descripcion="Cuentas conectadas con Facebook Login for Business. El token queda en el servidor."
      >
        {puedeGestionar && metaConfigurado && (
          <motion.a
            href="/api/instagram/conectar"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.97 }}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-bordo-800 px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-bordo-900"
          >
            <Plus className="size-4" />
            Conectar cuenta
          </motion.a>
        )}
      </EncabezadoPagina>

      {!metaConfigurado && (
        <Aviso tono="alerta" icono={AlertTriangle} titulo="Falta la app de Meta">
          Cargá META_APP_ID, META_APP_SECRET y META_LOGIN_CONFIG_ID en Vercel (ver docs/comunicaciones.md).
        </Aviso>
      )}
      {!publicacionHabilitada && (
        <Aviso tono="info" icono={Instagram}>
          La publicación automática está apagada: lo aprobado queda en espera. Las métricas se sincronizan igual cada día a
          las 06:30.
        </Aviso>
      )}

      {cuentas.length === 0 ? (
        <Vacio
          icono={Instagram}
          titulo="Sin cuentas conectadas"
          texto="Conectá la cuenta del club para sincronizar sus posts y métricas."
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          <AnimatePresence initial={false}>
            {cuentas.map((c, i) => (
              <motion.li
                key={c.id}
                layout
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ duration: 0.3, delay: i * 0.05 }}
                whileHover={{ y: -2 }}
                className={cn(
                  "rounded-2xl border bg-white p-4 transition-shadow hover:shadow-card-hover",
                  c.activa ? "border-linea" : "border-dashed border-linea opacity-70"
                )}
              >
                <div className="flex items-start gap-3">
                  {c.foto_url ? (
                    // eslint-disable-next-line @next/next/no-img-element -- URL de Meta que vence; se refresca en cada sync
                    <img src={c.foto_url} alt="" className="size-12 shrink-0 rounded-full border border-linea object-cover" />
                  ) : (
                    <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-superficie">
                      <Instagram className="size-5 text-muted-foreground" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-heading text-base text-foreground">@{c.username}</div>
                    {c.nombre && <div className="truncate text-sm text-muted-foreground">{c.nombre}</div>}
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {c.activa ? (
                        <span className={cn(pill, "border-emerald-200 bg-emerald-50 text-emerald-700")}>
                          <CheckCircle2 className="size-3" /> Conectada
                        </span>
                      ) : (
                        <span className={cn(pill, "border-slate-200 bg-slate-100 text-slate-600")}>Desconectada</span>
                      )}
                      <span
                        className={cn(
                          pill,
                          c.permisos.includes("instagram_content_publish")
                            ? "border-sky-200 bg-sky-50 text-sky-800"
                            : "border-slate-200 bg-slate-50 text-slate-600"
                        )}
                      >
                        {c.permisos.includes("instagram_content_publish") ? "Puede publicar" : "Solo lectura y métricas"}
                      </span>
                    </div>
                  </div>
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <dt className="text-muted-foreground">Conectada</dt>
                    <dd className="tabular-nums">{fecha(c.conectada_at)}</dd>
                  </div>
                  <div>
                    <dt className="flex items-center gap-1 text-muted-foreground">
                      <RefreshCw className="size-3" /> Última sincronización
                    </dt>
                    <dd className="tabular-nums">{fecha(c.ultimo_sync_at)}</dd>
                  </div>
                </dl>

                {c.ultimo_error && (
                  <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                    {c.ultimo_error}
                  </p>
                )}

                {puedeGestionar && c.activa && (
                  <div className="mt-3 flex justify-end">
                    <Boton variante="peligro" className="h-8 px-3 text-xs" onClick={() => setDesconectar(c)}>
                      <Link2Off className="size-3.5" />
                      Desconectar
                    </Boton>
                  </div>
                )}
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}

      <DialogoAccion
        open={desconectar !== null}
        onOpenChange={(o) => !o && setDesconectar(null)}
        icono={Link2Off}
        titulo={`Desconectar @${desconectar?.username ?? ""}`}
        descripcion="Se borra el acceso guardado. El historial y las métricas quedan; lo aprobado no se publica hasta volver a conectar."
        textoAccion="Desconectar"
        mensajeOk="Cuenta desconectada"
        destructivo
        ejecutar={() => (desconectar ? desconectarCuentaInstagram(desconectar.id) : null)}
        alTerminar={() => setDesconectar(null)}
      />
    </div>
  );
}
