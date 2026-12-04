"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  Instagram,
  LayoutTemplate,
  Pencil,
  PauseCircle,
  Plus,
  RotateCcw,
  Settings,
  Sparkles,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { isoToUruguayLocal, formatUruguayFechaHora } from "@/lib/timezone";
import {
  GRUPOS_IG,
  grupoIg,
  motivosEspera,
  type GrupoIg,
  type MotivoEspera,
  type PublicacionIg,
} from "@/lib/comunicaciones/instagram-publicaciones";
import type { MetaPlantilla } from "@/lib/comunicaciones/ig-plantillas";
import {
  aprobarPublicacion,
  cancelarPublicacion,
  procesarAutomatizacionesAhora,
  reintentarPublicacion,
} from "@/app/(dashboard)/comunicaciones/instagram/publicaciones/actions";
import { Aviso, Boton, Campo, DialogoAccion, EncabezadoPagina, Filtros, Vacio, claseControl, pill } from "./ui";
import { VistaFeed } from "./instagram-feed";
import { CompositorInstagram } from "./instagram-compositor";

export type CuentaIg = {
  id: string;
  username: string;
  nombre: string | null;
  foto_url: string | null;
  activa: boolean;
  permisos: string[];
};

export type ProductoElegible = {
  id: number;
  nombre: string;
  slug: string;
  precio: number;
  precioSocio: number | null;
  moneda: string;
  stock: number;
  categoria: string | null;
  imagen: string | null;
};

export type ResumenAutomatizacion = {
  nombre: string;
  activa: boolean;
  cuenta: string | null;
  pendientes: number;
};

const ESTILO_GRUPO: Record<GrupoIg, string> = {
  borradores: "border-dorado-300 bg-dorado-100 text-dorado-800",
  programadas: "border-violet-200 bg-violet-50 text-violet-800",
  en_espera: "border-sky-200 bg-sky-50 text-sky-800",
  publicadas: "border-emerald-200 bg-emerald-50 text-emerald-700",
  fallidas: "border-rose-200 bg-rose-50 text-rose-700",
  canceladas: "border-slate-200 bg-slate-100 text-slate-600",
};

const NOMBRE_GRUPO: Record<GrupoIg, string> = {
  borradores: "Borrador",
  programadas: "Programada",
  en_espera: "En cola",
  publicadas: "Publicada",
  fallidas: "Fallida",
  canceladas: "Cancelada",
};

function BadgeEstadoIg({ p, ahoraMs, enEspera }: { p: PublicacionIg; ahoraMs: number; enEspera: boolean }) {
  const grupo = grupoIg(p, ahoraMs);
  const texto = p.estado === "publicando" ? "Publicando" : grupo === "en_espera" && enEspera ? "En espera" : NOMBRE_GRUPO[grupo];
  return (
    <span className={cn(pill, ESTILO_GRUPO[grupo])}>
      <span className={cn("size-1.5 rounded-full bg-current opacity-70", p.estado === "publicando" && "animate-pulse")} />
      {texto}
    </span>
  );
}

/** Aviso de que lo aprobado no sale, con el porqué. */
function AvisoEspera({ motivos, className }: { motivos: MotivoEspera[]; className?: string }) {
  return (
    <Aviso tono="alerta" icono={PauseCircle} titulo="Va a quedar en espera: la publicación está deshabilitada" className={className}>
      <ul className="list-disc space-y-0.5 pl-4">
        {motivos.map((m) => (
          <li key={m.clave}>{m.texto}</li>
        ))}
      </ul>
      <span className="mt-1 block">Se puede aprobar igual: sale sola cuando se habilite.</span>
    </Aviso>
  );
}

export function InstagramPublicaciones({
  cuentas,
  cuentaId,
  publicaciones,
  productos,
  plantillas,
  automatizacion,
  grupoInicial,
  puedePublicar,
  publicacionHabilitada,
  ahora,
  error,
}: {
  cuentas: CuentaIg[];
  cuentaId: string | null;
  publicaciones: PublicacionIg[];
  productos: ProductoElegible[];
  plantillas: MetaPlantilla[];
  automatizacion: ResumenAutomatizacion | null;
  grupoInicial: string | null;
  puedePublicar: boolean;
  publicacionHabilitada: boolean;
  ahora: string;
  error: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [cargando, start] = useTransition();
  const ahoraMs = useMemo(() => Date.parse(ahora), [ahora]);
  const cuenta = cuentas.find((c) => c.id === cuentaId) ?? null;
  const motivos = cuenta ? motivosEspera(cuenta.permisos, publicacionHabilitada) : [];

  const conteo = useMemo(() => {
    const c: Record<GrupoIg, number> = { borradores: 0, programadas: 0, en_espera: 0, publicadas: 0, fallidas: 0, canceladas: 0 };
    for (const p of publicaciones) c[grupoIg(p, ahoraMs)]++;
    return c;
  }, [publicaciones, ahoraMs]);

  const [grupo, setGrupo] = useState<GrupoIg>(() =>
    GRUPOS_IG.some((g) => g.valor === grupoInicial) ? (grupoInicial as GrupoIg) : "borradores"
  );
  const visibles = publicaciones.filter((p) => grupoIg(p, ahoraMs) === grupo);

  const [compositor, setCompositor] = useState<{ abierto: boolean; editar: PublicacionIg | null }>({ abierto: false, editar: null });
  const [aprobar, setAprobar] = useState<PublicacionIg | null>(null);
  const [modoAprobar, setModoAprobar] = useState<"ahora" | "programar">("ahora");
  const [fecha, setFecha] = useState("");
  const [cancelar, setCancelar] = useState<PublicacionIg | null>(null);
  const [reintentar, setReintentar] = useState<PublicacionIg | null>(null);
  const [armando, startArmar] = useTransition();

  function irACuenta(id: string) {
    start(() => router.push(`${pathname}?cuenta=${id}`, { scroll: false }));
  }

  function abrirAprobar(p: PublicacionIg) {
    setModoAprobar("ahora");
    // Por defecto, dentro de una hora en punto (hora de Montevideo).
    setFecha(isoToUruguayLocal(new Date(Date.now() + 3600_000)).slice(0, 14) + "00");
    setAprobar(p);
  }

  function armarAhora() {
    startArmar(async () => {
      const r = await procesarAutomatizacionesAhora();
      if (!r.ok) toast.error(r.error);
      else if (r.data.errores.length) toast.warning(`${r.data.borradores} borrador(es). ${r.data.errores.join(" · ")}`);
      else toast.success(r.data.borradores ? `${r.data.borradores} borrador(es) nuevo(s)` : "No había nada pendiente");
      router.refresh();
    });
  }

  const nombrePlantilla = (clave: string | null) => plantillas.find((t) => t.clave === clave)?.nombre ?? clave;

  return (
    <div className="space-y-5">
      <EncabezadoPagina
        eyebrow="Instagram"
        titulo="Publicaciones"
        descripcion="Se arman en borrador, se aprueban (ya o programadas) y las publica el cron cada 10 minutos. Nada sale sin aprobación."
      >
        {puedePublicar && cuenta?.activa && (
          <Boton onClick={() => setCompositor({ abierto: true, editar: null })}>
            <Plus className="size-4" />
            Nueva publicación
          </Boton>
        )}
      </EncabezadoPagina>

      {error && (
        <Aviso tono="error" icono={AlertTriangle} titulo="No se pudo leer todo">
          {error}
        </Aviso>
      )}

      {!cuenta ? (
        <Vacio
          icono={Instagram}
          titulo="Sin cuentas conectadas"
          texto="Para armar publicaciones hace falta una cuenta de Instagram conectada. La conecta secretaría desde Métricas."
        />
      ) : (
        <>
          {cuentas.length > 1 && (
            <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
              <div className="inline-flex gap-1 rounded-2xl border border-linea bg-white p-1">
                {cuentas.map((c) => {
                  const on = c.id === cuenta.id;
                  return (
                    <motion.button
                      key={c.id}
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={() => !on && irACuenta(c.id)}
                      className={cn(
                        "relative inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-1.5 text-sm transition-colors",
                        on ? "text-bordo-900" : "text-muted-foreground hover:text-foreground",
                        !c.activa && "opacity-70"
                      )}
                    >
                      {on && (
                        <motion.span
                          layoutId="cuenta-ig-publicaciones"
                          className="absolute inset-0 rounded-xl bg-bordo-50 ring-1 ring-bordo-100"
                          transition={{ type: "spring", stiffness: 420, damping: 34 }}
                        />
                      )}
                      <Instagram className="relative size-4" />
                      <span className="relative whitespace-nowrap font-medium">@{c.username}</span>
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          )}

          {!cuenta.activa && (
            <Aviso tono="info" icono={Instagram}>
              @{cuenta.username} está desconectada: se ve el historial, pero no se pueden crear ni aprobar publicaciones.
            </Aviso>
          )}
          {cuenta.activa && motivos.length > 0 && <AvisoEspera motivos={motivos} />}

          {automatizacion && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 }}
              className="flex flex-col gap-2 rounded-2xl border border-linea bg-white px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2.5">
                <Sparkles className={cn("mt-0.5 size-4 shrink-0", automatizacion.activa ? "text-dorado-600" : "text-muted-foreground")} />
                <div>
                  <span className="font-medium">{automatizacion.nombre}:</span>{" "}
                  {automatizacion.activa ? (
                    <>
                      prendida, arma borradores en <span className="font-medium">@{automatizacion.cuenta}</span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">apagada</span>
                  )}
                  {automatizacion.pendientes > 0 && (
                    <span className="ml-1 text-muted-foreground">· {automatizacion.pendientes} por armar</span>
                  )}
                </div>
              </div>
              <div className="flex gap-2">
                {puedePublicar && automatizacion.pendientes > 0 && (
                  <Boton variante="secundario" className="h-8 px-3 text-xs" pendiente={armando} onClick={armarAhora}>
                    Armar ahora
                  </Boton>
                )}
                {puedePublicar && (
                  <Link
                    href="/comunicaciones/configuracion#instagram"
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-bordo-800 transition-colors hover:bg-bordo-50"
                  >
                    <Settings className="size-3.5" />
                    Configurar
                  </Link>
                )}
              </div>
            </motion.div>
          )}

          <Filtros
            id="grupo-ig"
            opciones={GRUPOS_IG.map((g) => ({ ...g, cantidad: conteo[g.valor] }))}
            valor={grupo}
            onChange={setGrupo}
          />

          <motion.div animate={{ opacity: cargando ? 0.55 : 1 }} aria-busy={cargando}>
            {visibles.length === 0 ? (
              <Vacio
                icono={grupo === "borradores" ? Pencil : grupo === "fallidas" ? XCircle : LayoutTemplate}
                titulo={`Sin ${GRUPOS_IG.find((g) => g.valor === grupo)?.etiqueta.toLowerCase()}`}
                texto={
                  grupo === "borradores" && puedePublicar && cuenta.activa
                    ? "Armá una publicación desde cero o con una plantilla de la tienda."
                    : undefined
                }
              >
                {grupo === "borradores" && puedePublicar && cuenta.activa && (
                  <Boton variante="secundario" onClick={() => setCompositor({ abierto: true, editar: null })}>
                    <Plus className="size-4" />
                    Nueva publicación
                  </Boton>
                )}
              </Vacio>
            ) : (
              <motion.div layout className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <AnimatePresence mode="popLayout">
                  {visibles.map((p, i) => {
                    const g = grupoIg(p, ahoraMs);
                    const puedeActuar = puedePublicar && cuenta.activa;
                    return (
                      <motion.div
                        key={p.id}
                        layout
                        initial={{ opacity: 0, y: 16, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.96 }}
                        transition={{ duration: 0.3, delay: Math.min(i, 8) * 0.04 }}
                        whileHover={{ y: -3 }}
                        className="h-fit"
                      >
                        <VistaFeed
                          usuario={cuenta.username}
                          fotoUrl={cuenta.foto_url}
                          imagenes={p.imagenes}
                          caption={p.caption}
                          alt={p.alt_text}
                          className="transition-shadow hover:shadow-card-hover"
                          pie={
                            <div className="space-y-2 border-t border-linea pt-2.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <BadgeEstadoIg p={p} ahoraMs={ahoraMs} enEspera={motivos.length > 0} />
                                {p.origen === "producto" && (
                                  <span className={cn(pill, "border-teal-200 bg-teal-50 text-teal-800")}>Tienda</span>
                                )}
                                {p.plantilla && (
                                  <span className={cn(pill, "border-linea bg-superficie text-foreground/70")}>
                                    {nombrePlantilla(p.plantilla)}
                                  </span>
                                )}
                              </div>
                              <Fechas p={p} grupo={g} />
                              {g === "en_espera" && p.estado === "aprobada" && motivos.length > 0 && (
                                <p className="flex gap-1.5 text-[11px] leading-snug text-dorado-900">
                                  <PauseCircle className="mt-px size-3 shrink-0" />
                                  {motivos.map((m) => (m.clave === "interruptor" ? "Interruptor apagado" : "Falta permiso de publicación")).join(" · ")}
                                </p>
                              )}
                              {p.error && (g === "fallidas" || g === "en_espera") && (
                                <p className="rounded-lg bg-rose-50 px-2 py-1.5 text-[11px] leading-snug text-rose-800">{p.error}</p>
                              )}
                              {(puedeActuar || p.permalink) && (
                                <div className="flex flex-wrap gap-1.5 pt-0.5">
                                  {puedeActuar && p.estado === "borrador" && (
                                    <>
                                      <Boton className="h-8 px-3 text-xs" onClick={() => abrirAprobar(p)}>
                                        <CheckCircle2 className="size-3.5" />
                                        Aprobar
                                      </Boton>
                                      <Boton
                                        variante="secundario"
                                        className="h-8 px-3 text-xs"
                                        onClick={() => setCompositor({ abierto: true, editar: p })}
                                      >
                                        <Pencil className="size-3.5" />
                                        Editar
                                      </Boton>
                                    </>
                                  )}
                                  {puedeActuar && p.estado === "fallida" && (
                                    <Boton variante="secundario" className="h-8 px-3 text-xs" onClick={() => setReintentar(p)}>
                                      <RotateCcw className="size-3.5" />
                                      Reintentar
                                    </Boton>
                                  )}
                                  {puedeActuar && ["borrador", "aprobada", "fallida"].includes(p.estado) && (
                                    <Boton variante="peligro" className="h-8 px-3 text-xs" onClick={() => setCancelar(p)}>
                                      <XCircle className="size-3.5" />
                                      Cancelar
                                    </Boton>
                                  )}
                                  {p.permalink && (
                                    <a
                                      href={p.permalink}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-bordo-800 transition-colors hover:bg-bordo-50"
                                    >
                                      <ExternalLink className="size-3.5" />
                                      Ver en Instagram
                                    </a>
                                  )}
                                </div>
                              )}
                            </div>
                          }
                        />
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </motion.div>
            )}
          </motion.div>
        </>
      )}

      {cuenta && puedePublicar && (
        <CompositorInstagram
          abierto={compositor.abierto}
          onCerrar={() => setCompositor((c) => ({ ...c, abierto: false }))}
          editar={compositor.editar}
          cuenta={cuenta}
          productos={productos}
          plantillas={plantillas}
          motivosEspera={motivos}
        />
      )}

      <DialogoAccion
        open={aprobar !== null}
        onOpenChange={(o) => !o && setAprobar(null)}
        icono={CheckCircle2}
        titulo="Aprobar publicación"
        descripcion="Una vez aprobada, el contenido no cambia. Se puede cancelar mientras no se haya publicado."
        textoAccion={modoAprobar === "ahora" ? "Aprobar" : "Programar"}
        mensajeOk={
          motivos.length > 0 ? "Aprobada: queda en espera" : modoAprobar === "ahora" ? "Aprobada: sale en la próxima corrida" : "Publicación programada"
        }
        ejecutar={() => {
          if (!aprobar) return null;
          if (modoAprobar === "programar" && !fecha) {
            toast.error("Elegí la fecha y la hora");
            return null;
          }
          return aprobarPublicacion({ id: aprobar.id, programadaPara: modoAprobar === "programar" ? fecha : null });
        }}
        alTerminar={() => {
          setAprobar(null);
          setGrupo(modoAprobar === "programar" ? "programadas" : "en_espera");
        }}
      >
        {motivos.length > 0 && <AvisoEspera motivos={motivos} />}
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { v: "ahora", t: "Ya", i: Clock },
              { v: "programar", t: "Con fecha y hora", i: CalendarClock },
            ] as const
          ).map((o) => (
            <motion.button
              key={o.v}
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => setModoAprobar(o.v)}
              className={cn(
                "inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors",
                modoAprobar === o.v ? "border-bordo-700 bg-bordo-50 text-bordo-800" : "border-linea hover:border-bordo-200"
              )}
            >
              <o.i className="size-4" />
              {o.t}
            </motion.button>
          ))}
        </div>
        <AnimatePresence>
          {modoAprobar === "programar" && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
              <Campo etiqueta="Fecha y hora (Montevideo)" ayuda={fecha ? `Sale a partir del ${formatFechaLocal(fecha)}` : undefined}>
                <input type="datetime-local" value={fecha} onChange={(e) => setFecha(e.target.value)} className={claseControl} />
              </Campo>
            </motion.div>
          )}
        </AnimatePresence>
      </DialogoAccion>

      <DialogoAccion
        open={cancelar !== null}
        onOpenChange={(o) => !o && setCancelar(null)}
        icono={XCircle}
        destructivo
        titulo="Cancelar publicación"
        descripcion={
          cancelar?.estado === "borrador"
            ? "El borrador queda cancelado y no se publica."
            : "Sale de la cola y no se publica. Queda en el historial como cancelada."
        }
        textoAccion="Cancelar publicación"
        mensajeOk="Publicación cancelada"
        ejecutar={() => (cancelar ? cancelarPublicacion(cancelar.id) : null)}
        alTerminar={() => setCancelar(null)}
      />

      <DialogoAccion
        open={reintentar !== null}
        onOpenChange={(o) => !o && setReintentar(null)}
        icono={RotateCcw}
        titulo="Reintentar publicación"
        descripcion={
          <div className="space-y-2">
            <p>Vuelve a la cola desde cero, con la fecha que ya tenía.</p>
            {reintentar?.error?.includes("revisá en Instagram") && (
              <p className="rounded-lg bg-dorado-100/60 px-2.5 py-2 text-dorado-900">
                Se cortó mientras se publicaba: fijate en Instagram que no haya salido, así no queda repetida.
              </p>
            )}
            {motivos.length > 0 && <p className="text-dorado-900">Con la publicación deshabilitada, va a quedar en espera.</p>}
          </div>
        }
        textoAccion="Reintentar"
        mensajeOk="Volvió a la cola"
        ejecutar={() => (reintentar ? reintentarPublicacion(reintentar.id) : null)}
        alTerminar={() => {
          // Vuelve con la fecha que tenía: si todavía no llegó, queda programada.
          const futura = reintentar?.programada_para && Date.parse(reintentar.programada_para) > Date.now();
          setReintentar(null);
          setGrupo(futura ? "programadas" : "en_espera");
        }}
      />
    </div>
  );
}

function formatFechaLocal(valor: string) {
  const [d, h] = valor.split("T");
  const [y, m, dia] = d.split("-");
  return `${dia}/${m}/${y} a las ${h} (hora de Montevideo)`;
}

function Fechas({ p, grupo }: { p: PublicacionIg; grupo: GrupoIg }) {
  const lineas: string[] = [];
  if (grupo === "publicadas" && p.publicada_at) lineas.push(`Publicada el ${formatUruguayFechaHora(p.publicada_at)}`);
  else if (grupo === "programadas" && p.programada_para) lineas.push(`Programada para el ${formatUruguayFechaHora(p.programada_para)}`);
  else if (grupo === "en_espera" && p.programada_para) lineas.push(`Aprobada para el ${formatUruguayFechaHora(p.programada_para)}`);
  else if (grupo === "fallidas") lineas.push(`Falló tras ${p.intentos} intento(s)`);
  lineas.push(`Creada el ${formatUruguayFechaHora(p.created_at)}`);
  return <p className="text-[11px] leading-snug text-muted-foreground">{lineas.join(" · ")}</p>;
}
