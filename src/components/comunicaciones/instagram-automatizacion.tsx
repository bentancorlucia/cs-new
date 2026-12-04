"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ExternalLink, Instagram, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatUruguayFechaHora } from "@/lib/timezone";
import { configurarAutomatizacionIg } from "@/app/(dashboard)/comunicaciones/instagram/publicaciones/actions";
import { Aviso, Boton, Campo, Panel, claseControl, pill } from "./ui";

export type AutomatizacionIg = {
  clave: string;
  nombre: string;
  descripcion: string | null;
  activa: boolean;
  cuenta_id: string | null;
};

export type CorridaIg = {
  id: number;
  ref_id: string;
  estado: string;
  error: string | null;
  created_at: string;
  producto: string | null;
};

const ESTILO_CORRIDA: Record<string, string> = {
  pendiente: "border-dorado-300 bg-dorado-100 text-dorado-800",
  hecha: "border-emerald-200 bg-emerald-50 text-emerald-700",
  fallida: "border-rose-200 bg-rose-50 text-rose-700",
};
const NOMBRE_CORRIDA: Record<string, string> = { pendiente: "Por armar", hecha: "Borrador creado", fallida: "Falló" };

/**
 * Automatización "Nuevo producto" de Instagram: nace apagada; prendida,
 * cuando un producto queda activo y con stock por primera vez, el cron arma
 * un BORRADOR con la plantilla "Nuevo producto" en la cuenta elegida.
 */
export function PanelAutomatizacionIg({
  automatizacion,
  cuentas,
  corridas,
  editable,
}: {
  automatizacion: AutomatizacionIg | null;
  cuentas: { id: string; username: string }[];
  corridas: CorridaIg[];
  editable: boolean;
}) {
  const router = useRouter();
  const [activa, setActiva] = useState(automatizacion?.activa ?? false);
  const [cuentaId, setCuentaId] = useState(automatizacion?.cuenta_id ?? cuentas[0]?.id ?? "");
  const [pendiente, start] = useTransition();
  const cambiado = automatizacion !== null && (activa !== automatizacion.activa || (cuentaId || null) !== automatizacion.cuenta_id);

  function guardar() {
    if (!automatizacion) return;
    start(async () => {
      const r = await configurarAutomatizacionIg({ clave: automatizacion.clave, activa, cuentaId: cuentaId || null });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success(activa ? "Automatización prendida" : "Automatización apagada");
      router.refresh();
    });
  }

  return (
    <Panel titulo="Instagram: automatización" icono={Sparkles} delay={0.2} className="xl:col-span-2">
      <div id="instagram" className="space-y-4 p-4">
        {!automatizacion ? (
          <Aviso tono="error" titulo="Falta la migración de publicaciones de Instagram" />
        ) : (
          <>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1">
                <div className="font-medium">{automatizacion.nombre}</div>
                <p className="max-w-xl text-sm text-muted-foreground">{automatizacion.descripcion}</p>
                <p className="text-xs text-muted-foreground">
                  Una vez por producto. Nunca publica: el borrador espera aprobación en{" "}
                  <Link href="/comunicaciones/instagram/publicaciones" className="font-medium text-bordo-800 hover:underline">
                    Publicaciones
                  </Link>
                  .
                </p>
              </div>
              <motion.button
                type="button"
                role="switch"
                aria-checked={activa}
                aria-label="Prender la automatización"
                disabled={!editable || pendiente}
                whileTap={{ scale: 0.94 }}
                onClick={() => setActiva((a) => !a)}
                className={cn(
                  "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors disabled:opacity-60",
                  activa ? "bg-bordo-800" : "bg-slate-300"
                )}
              >
                <motion.span
                  layout
                  transition={{ type: "spring", stiffness: 500, damping: 32 }}
                  className={cn("size-6 rounded-full bg-white shadow", activa && "ml-auto")}
                />
              </motion.button>
            </div>

            <div className="grid gap-3 sm:grid-cols-[minmax(0,320px)_auto] sm:items-end">
              <Campo etiqueta="Cuenta donde se crean los borradores">
                <select
                  value={cuentaId}
                  disabled={!editable || cuentas.length === 0}
                  onChange={(e) => setCuentaId(e.target.value)}
                  className={claseControl}
                >
                  {cuentas.length === 0 && <option value="">Sin cuentas conectadas</option>}
                  {cuentas.map((c) => (
                    <option key={c.id} value={c.id}>
                      @{c.username}
                    </option>
                  ))}
                </select>
              </Campo>
              {editable && (
                <AnimatePresence>
                  {cambiado && (
                    <motion.div initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}>
                      <Boton pendiente={pendiente} onClick={guardar}>
                        Guardar
                      </Boton>
                    </motion.div>
                  )}
                </AnimatePresence>
              )}
            </div>
            {!editable && (
              <p className="text-xs text-muted-foreground">La configuran secretaría y tienda.</p>
            )}

            <div className="space-y-2">
              <div className="text-[10px] uppercase tracking-editorial text-muted-foreground">Últimas corridas</div>
              {corridas.length === 0 ? (
                <p className="text-sm text-muted-foreground">Todavía no se disparó.</p>
              ) : (
                <ul className="divide-y divide-linea rounded-xl border border-linea">
                  {corridas.map((c, i) => (
                    <motion.li
                      key={c.id}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.03 }}
                      className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm"
                    >
                      <Instagram className="size-3.5 text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate">{c.producto ?? `Producto ${c.ref_id}`}</span>
                      <span className={cn(pill, ESTILO_CORRIDA[c.estado] ?? ESTILO_CORRIDA.pendiente)}>
                        {NOMBRE_CORRIDA[c.estado] ?? c.estado}
                      </span>
                      <span className="text-[11px] text-muted-foreground">{formatUruguayFechaHora(c.created_at)}</span>
                      {c.error && <span className="basis-full text-[11px] text-rose-700">{c.error}</span>}
                    </motion.li>
                  ))}
                </ul>
              )}
              <Link
                href="/comunicaciones/instagram/publicaciones"
                className="inline-flex items-center gap-1 text-xs font-medium text-bordo-800 hover:underline"
              >
                Ver borradores <ExternalLink className="size-3" />
              </Link>
            </div>
          </>
        )}
      </div>
    </Panel>
  );
}
