"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  BarChart3,
  CalendarRange,
  CheckCircle2,
  Clock,
  Images,
  Info,
  Instagram,
  Link2Off,
  Plus,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { easeSmooth, fadeInUp } from "@/lib/motion";
import { PERIODOS, fechaCorta, fechaLarga, type Periodo } from "@/lib/comunicaciones/instagram-periodo";
import type { MetricasInstagram, Total } from "@/lib/comunicaciones/instagram-metricas";
import { desconectarCuentaInstagram, sincronizarInstagramAhora } from "@/app/(dashboard)/comunicaciones/instagram/actions";
import { Aviso, Boton, DialogoAccion, EncabezadoPagina, Filtros, NumeroAnimado, Panel, Vacio, pill } from "./ui";
import { GraficoInstagram } from "./instagram-grafico";
import { PostsInstagram } from "./instagram-posts";

export type CuentaInstagram = {
  id: string;
  username: string;
  nombre: string | null;
  foto_url: string | null;
  activa: boolean;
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
  sin_permisos: { tipo: "error", texto: "No se concedieron los permisos para leer la cuenta de Instagram y sus métricas" },
  sin_cuentas: { tipo: "error", texto: "No se eligió ninguna cuenta de Instagram al conectar" },
  meta: { tipo: "error", texto: "Meta devolvió un error al conectar. Probá de nuevo en unos minutos." },
  base: { tipo: "error", texto: "No se pudo guardar la cuenta conectada" },
};

const fechaHora = new Intl.DateTimeFormat("es-UY", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Montevideo",
});
const relativo = new Intl.RelativeTimeFormat("es-UY", { numeric: "auto" });

function haceCuanto(iso: string, ahora: string) {
  const min = Math.round((Date.parse(iso) - Date.parse(ahora)) / 60_000);
  if (Math.abs(min) < 60) return relativo.format(min, "minute");
  const h = Math.round(min / 60);
  if (Math.abs(h) < 24) return relativo.format(h, "hour");
  return relativo.format(Math.round(h / 24), "day");
}

function Avatar({ cuenta, className }: { cuenta: CuentaInstagram; className?: string }) {
  const [fallo, setFallo] = useState(false);
  return cuenta.foto_url && !fallo ? (
    // eslint-disable-next-line @next/next/no-img-element -- URL de Meta que vence; se refresca en cada sync
    <img
      src={cuenta.foto_url}
      alt=""
      onError={() => setFallo(true)}
      className={cn("shrink-0 rounded-full border border-linea object-cover", className)}
    />
  ) : (
    <div className={cn("flex shrink-0 items-center justify-center rounded-full bg-superficie", className)}>
      <Instagram className="size-1/2 text-muted-foreground" />
    </div>
  );
}

function BotonConectar({ texto }: { texto: string }) {
  return (
    <motion.a
      href="/api/instagram/conectar"
      whileHover={{ y: -1 }}
      whileTap={{ scale: 0.97 }}
      className="inline-flex h-10 items-center gap-2 rounded-lg bg-bordo-800 px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-bordo-900"
    >
      <Plus className="size-4" />
      {texto}
    </motion.a>
  );
}

/** Corre la sincronización diaria para esta cuenta, ya (en los previews los crons no corren). */
function BotonSincronizar({ cuentaId }: { cuentaId: string }) {
  const router = useRouter();
  const [pendiente, start] = useTransition();
  function sincronizar() {
    start(async () => {
      const r = await sincronizarInstagramAhora(cuentaId);
      if (!r.ok) toast.error(`No se pudo sincronizar: ${r.error}`);
      else {
        const texto = `${r.posts} posts, ${r.metricasPosts} con métricas y ${r.diasCuenta} días de la cuenta`;
        if (r.aviso) toast.warning(`Sincronizado en parte (${texto}). ${r.aviso}`);
        else toast.success(`Sincronizado: ${texto}`);
      }
      router.refresh();
    });
  }
  return (
    <Boton variante="secundario" className="h-8 px-3 text-xs" disabled={pendiente} onClick={sincronizar}>
      <motion.span
        animate={pendiente ? { rotate: 360 } : { rotate: 0 }}
        transition={pendiente ? { repeat: Infinity, duration: 0.9, ease: "linear" } : { duration: 0.2 }}
        className="inline-flex"
      >
        <RefreshCw className="size-3.5" />
      </motion.span>
      {pendiente ? "Sincronizando…" : "Sincronizar ahora"}
    </Boton>
  );
}

/** Tarjeta de métrica: siempre dice su período; null se muestra "sin dato", nunca 0. */
function KpiIg({
  etiqueta,
  periodo,
  valor,
  detalle,
  delay,
}: {
  etiqueta: string;
  periodo: string;
  valor: number | null;
  detalle?: React.ReactNode;
  delay: number;
}) {
  return (
    <motion.div
      variants={fadeInUp}
      initial="hidden"
      animate="visible"
      transition={{ ...easeSmooth, delay }}
      whileHover={{ y: -2 }}
      className="flex flex-col rounded-2xl border border-linea bg-white p-4 transition-shadow hover:shadow-card-hover"
    >
      <div className="font-heading text-[11px] uppercase tracking-editorial text-muted-foreground">{etiqueta}</div>
      <div className="text-[11px] text-muted-foreground/90">{periodo}</div>
      <div className="mt-2 min-h-9 font-display text-[1.75rem] leading-none text-bordo-950 sm:text-3xl">
        <AnimatePresence mode="wait" initial={false}>
          {valor === null ? (
            <motion.span
              key="sin"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="font-body text-base italic text-muted-foreground"
            >
              sin dato
            </motion.span>
          ) : (
            <motion.span key="num" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>
              <NumeroAnimado valor={valor} />
            </motion.span>
          )}
        </AnimatePresence>
      </div>
      {detalle && <div className="mt-2 text-[11px] leading-snug text-muted-foreground">{detalle}</div>}
    </motion.div>
  );
}

function coberturaDias(t: Total, que = "Suma") {
  if (t.valor === null) return `Sin dato en los ${t.dias} días`;
  return t.diasConDato === t.dias
    ? `${que} de los ${t.dias} días · con dato en ${t.dias} de ${t.dias}`
    : `${que} de los días con dato · con dato en ${t.diasConDato} de ${t.dias} días`;
}

export function InstagramPanel({
  cuentas,
  cuentaId,
  periodo,
  rango,
  incompletoDesde,
  metricas,
  error,
  ahora,
  puedeGestionar,
  metaConfigurado,
  publicacionHabilitada,
  aviso,
  conectadas,
}: {
  cuentas: CuentaInstagram[];
  cuentaId: string | null;
  periodo: Periodo;
  rango: { desde: string; hasta: string; etiqueta: string };
  incompletoDesde: string | null;
  metricas: MetricasInstagram | null;
  error: string | null;
  ahora: string;
  puedeGestionar: boolean;
  metaConfigurado: boolean;
  publicacionHabilitada: boolean;
  aviso: string | null;
  conectadas: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [cargando, start] = useTransition();
  const [desconectar, setDesconectar] = useState<CuentaInstagram | null>(null);
  const mostrado = useRef(false);
  const cuenta = cuentas.find((c) => c.id === cuentaId) ?? null;

  // Toast con el resultado del login de Meta; se sacan esos parámetros de la URL.
  useEffect(() => {
    if (!aviso || mostrado.current) return;
    mostrado.current = true;
    const a = AVISOS[aviso];
    if (a?.tipo === "ok") toast.success(conectadas > 1 ? `${conectadas} cuentas de Instagram conectadas` : a.texto);
    else if (a) toast.error(a.texto);
    router.replace(url({}), { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al volver del login de Meta
  }, [aviso, conectadas]);

  function url(cambios: { cuenta?: string; periodo?: Periodo }) {
    const p = new URLSearchParams();
    const c = cambios.cuenta ?? cuentaId;
    if (c) p.set("cuenta", c);
    p.set("periodo", cambios.periodo ?? periodo);
    return `${pathname}?${p}`;
  }

  function ir(cambios: { cuenta?: string; periodo?: Periodo }) {
    start(() => router.push(url(cambios), { scroll: false }));
  }

  const puedeConectar = puedeGestionar && metaConfigurado;
  const puedePublicar = cuenta?.permisos.includes("instagram_content_publish") ?? false;

  return (
    <div className="space-y-5">
      <EncabezadoPagina
        eyebrow="Comunicaciones"
        titulo="Instagram"
        descripcion="Métricas de las cuentas del club. Se sincronizan una vez por día desde Meta."
      >
        {puedeConectar && cuentas.length > 0 && <BotonConectar texto="Conectar otra cuenta" />}
      </EncabezadoPagina>

      {puedeGestionar && !metaConfigurado && (
        <Aviso tono="alerta" icono={AlertTriangle} titulo="Falta la app de Meta">
          Cargá META_APP_ID, META_APP_SECRET y META_LOGIN_CONFIG_ID en Vercel (ver docs/comunicaciones.md).
        </Aviso>
      )}
      {error && (
        <Aviso tono="error" icono={AlertTriangle} titulo="No se pudo leer todo">
          {error}
        </Aviso>
      )}

      {!cuenta ? (
        <Vacio
          icono={Instagram}
          titulo="Sin cuentas conectadas"
          texto={
            puedeGestionar
              ? "Conectá la cuenta de Instagram del club para ver su alcance, sus seguidores y cómo le va a cada post."
              : "Todavía no hay una cuenta de Instagram conectada. La conecta secretaría."
          }
        >
          {puedeConectar && <BotonConectar texto="Conectar Instagram" />}
        </Vacio>
      ) : (
        <>
          {cuentas.length > 1 && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0"
            >
              <div className="inline-flex gap-1 rounded-2xl border border-linea bg-white p-1">
                {cuentas.map((c) => {
                  const on = c.id === cuenta.id;
                  return (
                    <motion.button
                      key={c.id}
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={() => !on && ir({ cuenta: c.id })}
                      className={cn(
                        "relative inline-flex shrink-0 items-center gap-2 rounded-xl py-1.5 pl-1.5 pr-3 text-sm transition-colors",
                        on ? "text-bordo-900" : "text-muted-foreground hover:text-foreground",
                        !c.activa && "opacity-70"
                      )}
                    >
                      {on && (
                        <motion.span
                          layoutId="cuenta-ig"
                          className="absolute inset-0 rounded-xl bg-bordo-50 ring-1 ring-bordo-100"
                          transition={{ type: "spring", stiffness: 420, damping: 34 }}
                        />
                      )}
                      <Avatar cuenta={c} className="relative size-7" />
                      <span className="relative whitespace-nowrap font-medium">@{c.username}</span>
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* Encabezado de la cuenta */}
          <motion.section
            key={cuenta.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={easeSmooth}
            className="rounded-2xl border border-linea bg-white p-4"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <Avatar cuenta={cuenta} className="size-14" />
                <div className="min-w-0">
                  <div className="truncate font-heading text-lg text-foreground">@{cuenta.username}</div>
                  {cuenta.nombre && <div className="truncate text-sm text-muted-foreground">{cuenta.nombre}</div>}
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {cuenta.activa ? (
                      <span className={cn(pill, "border-emerald-200 bg-emerald-50 text-emerald-700")}>
                        <CheckCircle2 className="size-3" /> Conectada
                      </span>
                    ) : (
                      <span className={cn(pill, "border-slate-200 bg-slate-100 text-slate-600")}>Desconectada</span>
                    )}
                    <span
                      className={cn(
                        pill,
                        puedePublicar ? "border-sky-200 bg-sky-50 text-sky-800" : "border-slate-200 bg-slate-50 text-slate-600"
                      )}
                    >
                      {puedePublicar ? "Métricas + publicación" : "Solo métricas"}
                    </span>
                    {!publicacionHabilitada && (
                      <span
                        className={cn(pill, "border-linea bg-white text-muted-foreground")}
                        title="INSTAGRAM_PUBLICACION_HABILITADA no está en true: lo aprobado queda en espera"
                      >
                        Publicación deshabilitada
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-end justify-between gap-3 sm:flex-col sm:items-end">
                <div className="text-xs text-muted-foreground sm:text-right">
                  <div className="flex items-center gap-1 sm:justify-end">
                    <RefreshCw className="size-3" /> Último sync
                  </div>
                  <div className="mt-0.5 font-medium text-foreground">
                    {cuenta.ultimo_sync_at ? (
                      <span title={fechaHora.format(new Date(cuenta.ultimo_sync_at))}>
                        {haceCuanto(cuenta.ultimo_sync_at, ahora)}{" "}
                        <span className="font-normal text-muted-foreground">
                          · {fechaHora.format(new Date(cuenta.ultimo_sync_at))}
                        </span>
                      </span>
                    ) : (
                      "Todavía no se sincronizó"
                    )}
                  </div>
                </div>
                {puedeGestionar && cuenta.activa && (
                  <div className="flex flex-wrap justify-end gap-2">
                    <BotonSincronizar cuentaId={cuenta.id} />
                    <Boton variante="peligro" className="h-8 px-3 text-xs" onClick={() => setDesconectar(cuenta)}>
                      <Link2Off className="size-3.5" />
                      Desconectar
                    </Boton>
                  </div>
                )}
              </div>
            </div>
          </motion.section>

          {cuenta.ultimo_error && (
            <Aviso tono="alerta" icono={AlertTriangle} titulo="El último sync falló">
              Las métricas pueden estar desactualizadas; se vuelve a intentar en el turno de mañana (06:30)
              {puedeGestionar && cuenta.activa && " o con «Sincronizar ahora»"}. Detalle:{" "}
              {cuenta.ultimo_error}
            </Aviso>
          )}
          {!cuenta.activa && (
            <Aviso tono="info" icono={Info}>
              La cuenta está desconectada: se muestra el historial guardado y no se sincroniza más hasta volver a conectarla.
            </Aviso>
          )}

          {/* Período */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <Filtros
              id="periodo-ig"
              opciones={PERIODOS}
              valor={periodo}
              onChange={(p) => p !== periodo && ir({ periodo: p })}
            />
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <CalendarRange className="size-3.5" />
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={rango.etiqueta}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className="font-medium text-foreground"
                >
                  {rango.etiqueta}
                </motion.span>
              </AnimatePresence>
            </div>
          </div>
          <p className="-mt-3 flex items-start gap-1.5 text-[11px] text-muted-foreground">
            <Clock className="mt-px size-3 shrink-0" />
            Meta tarda hasta 48 h en completar las métricas: los últimos 2 días pueden estar incompletos.
          </p>

          {metricas && (
            <motion.div
              animate={{ opacity: cargando ? 0.55 : 1 }}
              transition={{ duration: 0.2 }}
              className="space-y-5"
              aria-busy={cargando}
            >
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <KpiIg
                  etiqueta="Seguidores"
                  periodo={`· ${rango.etiqueta}`}
                  valor={metricas.seguidores.valor}
                  delay={0.02}
                  detalle={
                    metricas.seguidores.valor === null ? (
                      "Sin dato de seguidores en el período"
                    ) : (
                      <>
                        <span>Al cierre del {fechaCorta(metricas.seguidores.fecha!)}</span>
                        <br />
                        {metricas.seguidores.variacion === null ? (
                          <span className="italic">Variación: sin dato</span>
                        ) : (
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 font-medium",
                              metricas.seguidores.variacion > 0
                                ? "text-emerald-700"
                                : metricas.seguidores.variacion < 0
                                  ? "text-rose-700"
                                  : "text-muted-foreground"
                            )}
                          >
                            {metricas.seguidores.variacion < 0 ? (
                              <TrendingDown className="size-3" />
                            ) : (
                              <TrendingUp className="size-3" />
                            )}
                            {metricas.seguidores.variacion > 0 && "+"}
                            <NumeroAnimado valor={metricas.seguidores.variacion} />
                            <span className="font-normal text-muted-foreground">
                              desde el {fechaCorta(metricas.seguidores.desde!)}
                            </span>
                          </span>
                        )}
                      </>
                    )
                  }
                />
                <KpiIg
                  etiqueta="Alcance diario promedio"
                  periodo={`· ${rango.etiqueta}`}
                  valor={metricas.alcance.promedio}
                  delay={0.06}
                  detalle={coberturaDias(metricas.alcance, "Promedio")}
                />
                <KpiIg
                  etiqueta="Visualizaciones"
                  periodo={`· ${rango.etiqueta}`}
                  valor={metricas.visualizaciones.valor}
                  delay={0.1}
                  detalle={coberturaDias(metricas.visualizaciones)}
                />
                <KpiIg
                  etiqueta="Interacciones"
                  periodo={`· ${rango.etiqueta}`}
                  valor={metricas.interacciones.valor}
                  delay={0.14}
                  detalle={coberturaDias(metricas.interacciones)}
                />
              </div>

              <Panel
                titulo={
                  <>
                    Alcance e interacciones por día
                    <span className="font-body text-xs font-normal text-muted-foreground">· {rango.etiqueta}</span>
                  </>
                }
                icono={BarChart3}
                delay={0.12}
              >
                <div className="p-3 sm:p-4">
                  <GraficoInstagram key={`${cuenta.id}-${periodo}`} dias={metricas.dias} incompletoDesde={incompletoDesde} />
                  {incompletoDesde && (
                    <p className="mt-2 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      <span className="size-2.5 rounded-sm bg-dorado-300/30 ring-1 ring-dorado-300/60" />
                      Días que Meta todavía puede completar
                    </p>
                  )}
                </div>
              </Panel>

              <Panel
                titulo={
                  <>
                    Posts del período
                    <span className="font-body text-xs font-normal text-muted-foreground">· {rango.etiqueta}</span>
                    {metricas.posts.length > 0 && (
                      <span className="rounded-full bg-bordo-50 px-2 py-0.5 text-[11px] text-bordo-800">
                        {metricas.posts.length}
                      </span>
                    )}
                  </>
                }
                icono={Images}
                delay={0.18}
              >
                {metricas.posts.length === 0 ? (
                  <div className="p-3">
                    <Vacio icono={Images} titulo="Sin posts en el período" texto="No hay posts publicados entre esas fechas." />
                  </div>
                ) : (
                  <>
                    <p className="border-b border-linea px-4 py-2 text-[11px] text-muted-foreground">
                      {metricas.totalesAl ? (
                        <span className="font-medium text-foreground">Totales al {fechaLarga(metricas.totalesAl)}</span>
                      ) : (
                        <span className="font-medium text-foreground">Totales: sin dato todavía</span>
                      )}{" "}
                      (última sincronización). Son los acumulados de cada post desde que se publicó; se actualizan
                      durante sus primeros 30 días.
                    </p>
                    <PostsInstagram posts={metricas.posts} totalesAl={metricas.totalesAl} />
                  </>
                )}
              </Panel>
            </motion.div>
          )}
        </>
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
