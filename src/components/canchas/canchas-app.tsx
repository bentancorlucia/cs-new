"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Box,
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  Dumbbell,
  Layers,
  Loader2,
  Lock,
  MapPinned,
  Radio,
  SlidersHorizontal,
  Square,
  Sun,
  Warehouse,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { createBrowserClient } from "@/lib/supabase/client";
import { EncabezadoPagina, Panel } from "@/components/compras/ui";
import { PlanoSede } from "@/components/canchas/plano";
import { LineaTiempo, VistaSemana } from "@/components/canchas/linea-tiempo";
import { DialogoDetalle, DialogoReserva, type Detalle, type InicioReserva } from "@/components/canchas/dialogos";
import {
  DEPORTES,
  DIAS_SEMANA,
  DURACION_MINIMA_MIN,
  SUPERFICIES,
  TIPOS_BLOQUEO,
  aMinutos,
  abiertaEl,
  diaSemana,
  etiquetaDia,
  estadoEn,
  horaLocal,
  lunesDe,
  nombreEquipamiento,
  quienReserva,
  rangoTurno,
  sumarDias,
  turnoPorDefecto,
  turnosDeSede,
  yaPaso,
  type Agenda,
  type Cancha,
  type Contexto,
  type EstadoCancha,
  type Sede,
} from "@/lib/canchas/modelo";

type Vista = "dia" | "semana";

export function CanchasApp({
  contexto,
  sede,
  agenda,
  fecha: fechaServidor,
  hoy,
  ahora: ahoraServidor,
  vista: vistaInicial,
  puedeReservar,
}: {
  contexto: Contexto;
  sede: Sede;
  agenda: Agenda;
  fecha: string;
  hoy: string;
  ahora: string;
  vista: Vista;
  puedeReservar: boolean;
}) {
  const router = useRouter();
  const reducido = !!useReducedMotion();
  const [navegando, startNav] = useTransition();
  const turnos = useMemo(() => turnosDeSede(sede), [sede]);

  const [fecha, setFecha] = useState(fechaServidor);
  const [vista, setVista] = useState<Vista>(vistaInicial);
  const [ahora, setAhora] = useState(ahoraServidor);
  const [turno, setTurno] = useState(() => turnoPorDefecto(turnos, fechaServidor, hoy, ahoraServidor));
  const [seleccion, setSeleccion] = useState<string | null>(null);
  const [modo3d, setModo3d] = useState(true);
  const [reserva, setReserva] = useState<InicioReserva | null>(null);
  const [detalle, setDetalle] = useState<Detalle | null>(null);

  // El servidor manda otra fecha (atrás/adelante del navegador, otra semana).
  const [fechaPrevia, setFechaPrevia] = useState(fechaServidor);
  if (fechaServidor !== fechaPrevia) {
    setFechaPrevia(fechaServidor);
    setFecha(fechaServidor);
  }

  // Reloj: el turno "en curso" y lo que ya pasó.
  useEffect(() => {
    const id = setInterval(() => setAhora(new Date().toISOString()), 60_000);
    return () => clearInterval(id);
  }, []);

  const enVivo = useRealtime(sede.id);

  const canchas = agenda.canchas;
  const canchasReservables = canchas.filter((c) => c.activa);
  const cargada = fecha >= agenda.desde && fecha <= agenda.hasta;
  const lunes = lunesDe(fecha);
  const t = turnos[Math.min(turno, turnos.length - 1)];
  const rango = t ? rangoTurno(fecha, t) : null;
  const abierto = abiertaEl(sede, fecha);
  const pasado = rango ? yaPaso(rango.fin, ahora) : false;

  const estados = useMemo(() => {
    const m = new Map<string, EstadoCancha>();
    for (const c of canchas) {
      m.set(c.id, rango && cargada ? estadoEn(sede, c, fecha, rango, agenda) : { tipo: "cerrado", motivo: "" });
    }
    return m;
  }, [canchas, rango, cargada, sede, fecha, agenda]);

  const propias = contexto.disciplinas.filter((d) => d.propia);
  const opcionesDisciplina = contexto.puede_gestionar ? contexto.disciplinas : propias;
  const reservaHabilitada = puedeReservar && opcionesDisciplina.length + (contexto.puede_gestionar ? 1 : 0) > 0;

  function url(cambios: { fecha?: string; vista?: Vista; sede?: string }) {
    const p = new URLSearchParams();
    p.set("sede", cambios.sede ?? sede.id);
    p.set("fecha", cambios.fecha ?? fecha);
    const v = cambios.vista ?? vista;
    if (v === "semana") p.set("vista", "semana");
    return `/canchas?${p.toString()}`;
  }

  function irAFecha(nueva: string) {
    setFecha(nueva);
    setTurno(turnoPorDefecto(turnos, nueva, hoy, ahora));
    if (nueva >= agenda.desde && nueva <= agenda.hasta) {
      window.history.replaceState(null, "", url({ fecha: nueva }));
    } else {
      startNav(() => router.replace(url({ fecha: nueva }), { scroll: false }));
    }
  }

  function cambiarVista(v: Vista) {
    setVista(v);
    window.history.replaceState(null, "", url({ vista: v }));
  }

  function cambiarSede(id: string) {
    setSeleccion(null);
    startNav(() => router.push(url({ sede: id }), { scroll: false }));
  }

  /** Propone la reserva en el rato elegido (minutos del día); por defecto, el turno activo. */
  function abrirReserva(canchaId: string, desde?: number, hasta?: number) {
    if (!reservaHabilitada || !t) return;
    setReserva({ cancha: canchaId, fecha, desde: desde ?? t.minInicio, hasta: hasta ?? t.minFin });
  }

  const canchaElegida = canchas.find((c) => c.id === seleccion) ?? null;
  const fichaRef = useRef<HTMLDivElement>(null);

  return (
    <div className="min-w-0 space-y-4 pb-10">
      <EncabezadoPagina
        eyebrow="Canchas"
        titulo={sede.nombre}
        descripcion={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3.5" />
              {sede.hora_apertura} a {sede.hora_cierre} · turnos de {sede.duracion_turno_min} min
            </span>
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="size-3.5" />
              {diasHabilesTexto(sede.dias_habiles)}
            </span>
            <EnVivo activo={enVivo} />
          </span>
        }
      >
        {contexto.puede_gestionar && (
          <motion.div whileHover={{ y: -1 }} whileTap={{ scale: 0.97 }}>
            <Link
              href={`/canchas/gestion?sede=${sede.id}`}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-linea bg-white px-3 text-sm font-medium transition-colors hover:border-bordo-200 hover:bg-superficie"
            >
              <SlidersHorizontal className="size-4" />
              Gestión
            </Link>
          </motion.div>
        )}
      </EncabezadoPagina>

      {/* Sede, día y vista */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05 }}
        className="flex flex-col gap-2 rounded-2xl border border-linea bg-white p-2 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex min-w-0 items-center gap-2">
          {contexto.sedes.length > 1 ? (
            <Pildoras
              id="sede"
              opciones={contexto.sedes.map((s) => ({ valor: s.id, etiqueta: s.nombre.replace(/^Polideportivo /, "") }))}
              valor={sede.id}
              onChange={cambiarSede}
            />
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2 text-sm font-medium">
              <MapPinned className="size-4 text-bordo-700" />
              {sede.nombre}
            </span>
          )}
        </div>
        <div className="flex items-center justify-between gap-1 sm:justify-end">
          <BotonIcono etiqueta="Día anterior" onClick={() => irAFecha(sumarDias(fecha, vista === "semana" ? -7 : -1))}>
            <ChevronLeft className="size-4" />
          </BotonIcono>
          <label className="relative flex min-w-0 flex-1 cursor-pointer items-center justify-center rounded-lg px-2 py-1.5 text-center hover:bg-superficie sm:w-52 sm:flex-none">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={vista === "semana" ? lunes : fecha}
                initial={reducido ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducido ? undefined : { opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                className="truncate font-heading text-sm first-letter:uppercase"
              >
                {vista === "semana" ? (
                  <>
                    <span className="sm:hidden">{`${etiquetaDia(lunes, true).split(" ")[1]} – ${etiquetaDia(sumarDias(lunes, 6), true).split(" ")[1]}`}</span>
                    <span className="hidden sm:inline">{`Semana del ${etiquetaDia(lunes, true)} al ${etiquetaDia(sumarDias(lunes, 6), true)}`}</span>
                  </>
                ) : (
                  <>
                    <span className="sm:hidden">{`${fecha === hoy ? "Hoy, " : ""}${etiquetaDia(fecha, true)}`}</span>
                    <span className="hidden sm:inline">{`${fecha === hoy ? "Hoy, " : ""}${etiquetaDia(fecha)}`}</span>
                  </>
                )}
              </motion.span>
            </AnimatePresence>
            <input
              type="date"
              aria-label="Elegir día"
              className="absolute inset-0 cursor-pointer opacity-0"
              value={fecha}
              onChange={(e) => e.target.value && irAFecha(e.target.value)}
            />
          </label>
          <BotonIcono etiqueta="Día siguiente" onClick={() => irAFecha(sumarDias(fecha, vista === "semana" ? 7 : 1))}>
            <ChevronRight className="size-4" />
          </BotonIcono>
          <AnimatePresence initial={false}>
            {fecha !== hoy && (
              <motion.button
                type="button"
                initial={{ opacity: 0, width: 0 }}
                animate={{ opacity: 1, width: "auto" }}
                exit={{ opacity: 0, width: 0 }}
                onClick={() => irAFecha(hoy)}
                className="overflow-hidden whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-medium text-bordo-800 hover:bg-bordo-50"
              >
                Hoy
              </motion.button>
            )}
          </AnimatePresence>
          <span className="mx-1 hidden h-6 w-px bg-linea sm:block" />
          <Pildoras
            id="vista"
            opciones={[
              { valor: "dia", etiqueta: "Día" },
              { valor: "semana", etiqueta: "Semana" },
            ]}
            valor={vista}
            onChange={(v) => cambiarVista(v as Vista)}
          />
        </div>
      </motion.div>

      <motion.div animate={{ opacity: navegando || !cargada ? 0.55 : 1 }} transition={{ duration: 0.2 }} className="relative space-y-4">
        <AnimatePresence>
          {(navegando || !cargada) && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="pointer-events-none absolute inset-x-0 top-24 z-10 flex justify-center"
            >
              <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs shadow-elevated">
                <Loader2 className="size-3.5 animate-spin text-bordo-800" />
                Cargando…
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence mode="wait" initial={false}>
          {vista === "dia" ? (
            <motion.div
              key="dia"
              initial={reducido ? false : { opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reducido ? undefined : { opacity: 0, x: 16 }}
              transition={{ duration: 0.25 }}
              className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]"
            >
              <div className="min-w-0 space-y-3">
                {/* Turnos + 3D/2D */}
                <div className="flex items-center justify-between gap-2">
                  {abierto && turnos.length > 0 ? (
                    <Pildoras
                      id="turno"
                      opciones={turnos.map((x, i) => ({ valor: String(i), etiqueta: x.inicio }))}
                      valor={String(turno)}
                      onChange={(v) => setTurno(Number(v))}
                      etiqueta="Turno"
                    />
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600">
                      <Lock className="size-3.5" />
                      {sede.activa ? `Cerrado los ${DIAS_SEMANA[diaSemana(fecha) - 1].largo}` : "Sede no habilitada"}
                    </span>
                  )}
                  {!reducido && (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      onClick={() => setModo3d((m) => !m)}
                      aria-pressed={modo3d}
                      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-linea bg-white px-2.5 text-xs font-medium transition-colors hover:border-bordo-200"
                    >
                      {modo3d ? <Square className="size-3.5" /> : <Box className="size-3.5" />}
                      {modo3d ? "Plano 2D" : "Vista 3D"}
                    </motion.button>
                  )}
                </div>

                <PlanoSede
                  plano={sede.plano}
                  canchas={canchas}
                  estados={estados}
                  seleccion={seleccion}
                  onSeleccionar={(id) => {
                    setSeleccion((s) => (s === id ? null : id));
                    requestAnimationFrame(() => fichaRef.current?.scrollIntoView({ behavior: reducido ? "auto" : "smooth", block: "nearest" }));
                  }}
                  modo3d={modo3d}
                  reducido={reducido}
                  hora={t?.inicio ?? ""}
                  atenuado={pasado}
                />
                <Leyenda />
                {canchas.some((c) => !sede.plano.elementos.some((e) => e.tipo === "cancha" && e.codigo === c.codigo)) && (
                  <p className="text-xs text-muted-foreground">
                    Hay canchas sin ubicar en el plano: aparecen en la línea de tiempo.
                  </p>
                )}
              </div>

              <div ref={fichaRef} className="min-w-0 scroll-mt-4">
                <AnimatePresence mode="wait" initial={false}>
                  {canchaElegida ? (
                    <Ficha
                      key={canchaElegida.id}
                      cancha={canchaElegida}
                      estado={estados.get(canchaElegida.id)!}
                      turnoTexto={t ? `${t.inicio} a ${t.fin}` : ""}
                      pasado={pasado}
                      puedeReservar={reservaHabilitada && canchaElegida.activa}
                      onReservar={(desde, hasta) => abrirReserva(canchaElegida.id, desde, hasta)}
                      onVerReserva={(r) => setDetalle({ tipo: "reserva", reserva: r, cancha: canchaElegida })}
                      onVerBloqueo={(b) => setDetalle({ tipo: "bloqueo", bloqueo: b, cancha: canchaElegida })}
                      onCerrar={() => setSeleccion(null)}
                    />
                  ) : (
                    <motion.div
                      key="vacia"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="flex h-full min-h-32 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-linea bg-white/60 p-6 text-center text-sm text-muted-foreground"
                    >
                      <MapPinned className="size-6 text-bordo-700/60" />
                      Tocá una cancha del plano para ver su ficha y reservar.
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <Panel titulo={`Día completo · ${sede.hora_apertura} a ${sede.hora_cierre}`} icono={Layers} className="lg:col-span-2" delay={0.1}>
                <div className="p-3">
                  <LineaTiempo
                    sede={sede}
                    canchas={canchas}
                    turnos={turnos}
                    fecha={fecha}
                    agenda={agenda}
                    ahora={ahora}
                    hoy={hoy}
                    turnoActivo={turno}
                    seleccion={seleccion}
                    puedeReservar={reservaHabilitada}
                    reducido={reducido}
                    onHueco={(c, desde, hasta) => {
                      const i = turnos.findIndex((x) => x.minInicio <= desde && x.minFin > desde);
                      if (i >= 0) setTurno(i);
                      abrirReserva(c, desde, hasta);
                    }}
                    onReserva={(r) => setDetalle({ tipo: "reserva", reserva: r, cancha: canchas.find((c) => c.id === r.cancha_id) })}
                    onBloqueo={(b) =>
                      setDetalle({ tipo: "bloqueo", bloqueo: b, cancha: canchas.find((c) => c.id === b.cancha_id) })
                    }
                    onCancha={(id) => setSeleccion(id)}
                  />
                </div>
              </Panel>
            </motion.div>
          ) : (
            <motion.div
              key="semana"
              initial={reducido ? false : { opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reducido ? undefined : { opacity: 0, x: -16 }}
              transition={{ duration: 0.25 }}
            >
              <Panel titulo="Semana" icono={CalendarDays}>
                <div className="p-3">
                  <VistaSemana
                    sede={sede}
                    canchas={canchas}
                    turnos={turnos}
                    lunes={lunes}
                    fecha={fecha}
                    hoy={hoy}
                    agenda={agenda}
                    ahora={ahora}
                    reducido={reducido}
                    onElegir={(d, c) => {
                      setSeleccion(c);
                      setVista("dia");
                      setFecha(d);
                      setTurno(turnoPorDefecto(turnos, d, hoy, ahora));
                      window.history.replaceState(null, "", url({ fecha: d, vista: "dia" }));
                    }}
                  />
                </div>
              </Panel>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {reserva && (
        <DialogoReserva
          key={`${reserva.cancha}-${reserva.fecha}-${reserva.desde}-${reserva.hasta}`}
          open
          onOpenChange={(o) => !o && setReserva(null)}
          inicio={reserva}
          canchas={canchasReservables}
          turnos={turnos}
          habiles={sede.dias_habiles}
          disciplinas={opcionesDisciplina}
          sinDisciplina={contexto.puede_gestionar}
          hoy={hoy}
        />
      )}
      <DialogoDetalle detalle={detalle} onCerrar={() => setDetalle(null)} puedeGestionar={contexto.puede_gestionar} />
    </div>
  );
}

function diasHabilesTexto(dias: number[]): string {
  const orden = [...dias].sort();
  const seguidos = orden.every((d, i) => i === 0 || d === orden[i - 1] + 1);
  if (seguidos && orden.length > 2) return `${DIAS_SEMANA[orden[0] - 1].largo} a ${DIAS_SEMANA[orden[orden.length - 1] - 1].largo}`;
  return orden.map((d) => DIAS_SEMANA[d - 1].corto).join(", ");
}

// ------------------------------------------------------------
// Realtime: cualquier cambio en el schema canchas refresca la página
// ------------------------------------------------------------

function useRealtime(sedeId: string): boolean {
  const router = useRouter();
  const [activo, setActivo] = useState(false);

  useEffect(() => {
    const supabase = createBrowserClient();
    let espera: ReturnType<typeof setTimeout> | undefined;
    const refrescar = () => {
      clearTimeout(espera);
      espera = setTimeout(() => router.refresh(), 350);
    };
    const canal = supabase.channel(`canchas-${sedeId}`);
    for (const tabla of ["reservas", "bloqueos", "bloqueos_recurrentes", "canchas", "sedes"]) {
      canal.on("postgres_changes", { event: "*", schema: "canchas", table: tabla }, refrescar);
    }
    canal.subscribe((estado) => setActivo(estado === "SUBSCRIBED"));
    return () => {
      clearTimeout(espera);
      setActivo(false);
      supabase.removeChannel(canal);
    };
  }, [sedeId, router]);

  return activo;
}

function EnVivo({ activo }: { activo: boolean }) {
  return (
    <AnimatePresence initial={false}>
      {activo && (
        <motion.span
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.8 }}
          className="inline-flex items-center gap-1 text-emerald-700"
          title="Los cambios de otros aparecen solos"
        >
          <Radio className="size-3.5" />
          En vivo
        </motion.span>
      )}
    </AnimatePresence>
  );
}

// ------------------------------------------------------------
// Ficha de la cancha elegida
// ------------------------------------------------------------

function Ficha({
  cancha,
  estado,
  turnoTexto,
  pasado,
  puedeReservar,
  onReservar,
  onVerReserva,
  onVerBloqueo,
  onCerrar,
}: {
  cancha: Cancha;
  estado: EstadoCancha;
  turnoTexto: string;
  pasado: boolean;
  puedeReservar: boolean;
  /** Sin argumentos: el turno entero. Con minutos: un rato libre del turno. */
  onReservar: (desde?: number, hasta?: number) => void;
  onVerReserva: (r: Extract<EstadoCancha, { tipo: "reservada" }>["reserva"]) => void;
  onVerBloqueo: (b: Extract<EstadoCancha, { tipo: "bloqueada" }>["bloqueo"]) => void;
  onCerrar: () => void;
}) {
  const sup = SUPERFICIES[cancha.superficie] ?? SUPERFICIES.otro;
  return (
    <motion.section
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -10, scale: 0.98 }}
      transition={{ type: "spring", stiffness: 320, damping: 28 }}
      className="overflow-hidden rounded-2xl border border-bordo-200 bg-white shadow-card"
      aria-label={`Ficha de ${cancha.codigo}`}
    >
      <div className="relative h-16" style={{ backgroundColor: sup.tapa, backgroundImage: sup.textura }}>
        <div className="absolute inset-x-0 bottom-0 h-1.5" style={{ background: sup.frente }} />
        <div className="absolute inset-0 flex items-center justify-between px-4">
          <span className="font-display text-3xl tracking-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">{cancha.codigo}</span>
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-full bg-black/25 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm transition-colors hover:bg-black/40"
          >
            Cerrar
          </button>
        </div>
      </div>
      <div className="space-y-3 p-4">
        <div>
          <div className="font-heading text-base text-foreground">{cancha.nombre}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {cancha.tipo === "gimnasio" && (
              <span className="inline-flex items-center gap-1 font-medium text-foreground">
                <Dumbbell className="size-3.5" />
                Gimnasio
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <span className="size-2.5 rounded-sm" style={{ background: sup.tapa }} />
              {sup.nombre}
            </span>
            <span className="inline-flex items-center gap-1">
              {cancha.cubierta ? <Warehouse className="size-3.5" /> : <Sun className="size-3.5" />}
              {cancha.cubierta ? "Cubierta" : "Afuera"}
            </span>
          </div>
        </div>

        {cancha.deportes.length > 0 && (
          <Fila titulo="Deportes">
            {cancha.deportes.map((d) => (
              <Chip key={d}>{DEPORTES[d as keyof typeof DEPORTES] ?? d}</Chip>
            ))}
          </Fila>
        )}
        {cancha.equipamiento.length > 0 && (
          <Fila titulo="Equipamiento">
            {cancha.equipamiento.map((e) => (
              <Chip key={e} suave>
                {nombreEquipamiento(e)}
              </Chip>
            ))}
          </Fila>
        )}
        {cancha.notas && <p className="text-xs text-muted-foreground">{cancha.notas}</p>}

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${turnoTexto}-${estado.tipo}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className={cn(
              "rounded-xl border p-3",
              estado.tipo === "libre" && "border-emerald-200 bg-emerald-50/70",
              estado.tipo === "reservada" && "border-bordo-200 bg-bordo-50/70",
              estado.tipo === "bloqueada" && "border-slate-300 bg-slate-50",
              estado.tipo === "cerrado" && "border-slate-200 bg-slate-50"
            )}
          >
            <div className="text-[10px] uppercase tracking-editorial text-muted-foreground">Turno {turnoTexto}</div>
            {estado.tipo === "libre" && (
              <>
                <div className="mt-0.5 font-heading text-emerald-800">{pasado ? "Estuvo libre" : "Libre"}</div>
                {puedeReservar && !pasado && (
                  <motion.button
                    type="button"
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => onReservar()}
                    className="mt-2 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-bordo-800 text-sm font-medium text-white shadow-sm transition-colors hover:bg-bordo-900"
                  >
                    <CalendarPlus className="size-4" />
                    Reservar este turno
                  </motion.button>
                )}
              </>
            )}
            {estado.tipo === "reservada" && (
              <button type="button" onClick={() => onVerReserva(estado.reserva)} className="mt-0.5 block w-full text-left">
                <div className="font-heading text-bordo-900">{quienReserva(estado.reserva)}</div>
                <div className="text-xs text-bordo-900/70">
                  {horaLocal(estado.reserva.inicio)}–{horaLocal(estado.reserva.fin)}
                  {estado.reserva.reservado_por_nombre ? ` · reservó ${estado.reserva.reservado_por_nombre}` : ""}
                </div>
                <span className="mt-1 inline-block text-xs font-medium text-bordo-800 underline-offset-2 hover:underline">Ver reserva</span>
              </button>
            )}
            {estado.tipo === "bloqueada" && (
              <button type="button" onClick={() => onVerBloqueo(estado.bloqueo)} className="mt-0.5 block w-full text-left">
                <div className="font-heading text-slate-800">{TIPOS_BLOQUEO[estado.bloqueo.tipo] ?? "Bloqueada"}</div>
                <div className="text-xs text-slate-600">{estado.bloqueo.motivo}</div>
              </button>
            )}
            {estado.tipo === "cerrado" && <div className="mt-0.5 font-heading text-slate-700">{estado.motivo || "Cerrado"}</div>}
            {(estado.tipo === "reservada" || estado.tipo === "bloqueada") && estado.libres.length > 0 && (
              <div className="mt-2 space-y-1.5 border-t border-black/5 pt-2">
                <div className="text-[10px] uppercase tracking-editorial text-emerald-800">
                  {estado.tipo === "reservada" && estado.otras > 0 ? `+${estado.otras} reserva${estado.otras === 1 ? "" : "s"} más · ` : ""}
                  Libre en este turno
                </div>
                {estado.libres.map((l) => {
                  const desde = aMinutos(l.desde);
                  const hasta = l.hasta === "00:00" ? 24 * 60 : aMinutos(l.hasta);
                  const reservable = puedeReservar && !pasado && hasta - desde >= DURACION_MINIMA_MIN;
                  return reservable ? (
                    <motion.button
                      key={l.desde}
                      type="button"
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => onReservar(desde, hasta)}
                      className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 text-sm font-medium text-emerald-800 transition-colors hover:border-emerald-500 hover:bg-emerald-100"
                    >
                      <CalendarPlus className="size-4" />
                      Reservar {l.desde}–{l.hasta}
                    </motion.button>
                  ) : (
                    <div key={l.desde} className="text-xs text-emerald-800">
                      {l.desde}–{l.hasta}
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.section>
  );
}

function Fila({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1 text-[10px] uppercase tracking-editorial text-muted-foreground">{titulo}</div>
      <div className="flex flex-wrap gap-1">{children}</div>
    </div>
  );
}

function Chip({ children, suave }: { children: React.ReactNode; suave?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center rounded-full border px-2 text-xs",
        suave ? "border-linea bg-superficie text-foreground" : "border-bordo-100 bg-bordo-50 text-bordo-800"
      )}
    >
      {children}
    </span>
  );
}

function Leyenda() {
  const items = [
    ["bg-emerald-600", "Libre"],
    ["bg-bordo-800", "Reservada"],
    ["bg-slate-500", "Colegio / bloqueada"],
    ["bg-slate-800", "Cerrado"],
  ] as const;
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
      {items.map(([c, t]) => (
        <span key={t} className="inline-flex items-center gap-1">
          <span className={cn("size-2.5 rounded-full", c)} />
          {t}
        </span>
      ))}
    </div>
  );
}

// ------------------------------------------------------------
// Controles
// ------------------------------------------------------------

function BotonIcono({ etiqueta, onClick, children }: { etiqueta: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.9 }}
      whileHover={{ y: -1 }}
      onClick={onClick}
      aria-label={etiqueta}
      title={etiqueta}
      className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-linea bg-white text-foreground transition-colors hover:border-bordo-200 hover:text-bordo-800"
    >
      {children}
    </motion.button>
  );
}

/** Pastillas con indicador que se desliza (sede, vista, turno). */
function Pildoras({
  id,
  opciones,
  valor,
  onChange,
  etiqueta,
}: {
  id: string;
  opciones: { valor: string; etiqueta: string }[];
  valor: string;
  onChange: (v: string) => void;
  etiqueta?: string;
}) {
  return (
    <div role="radiogroup" aria-label={etiqueta ?? id} className="flex min-w-0 gap-0.5 overflow-x-auto rounded-xl bg-superficie p-1">
      {opciones.map((o) => {
        const activo = o.valor === valor;
        return (
          <motion.button
            key={o.valor}
            type="button"
            role="radio"
            aria-checked={activo}
            whileTap={{ scale: 0.95 }}
            onClick={() => onChange(o.valor)}
            className={cn(
              "relative shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium tabular-nums transition-colors",
              activo ? "text-white" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {activo && (
              <motion.span
                layoutId={`pildora-${id}`}
                className="absolute inset-0 rounded-lg bg-bordo-800 shadow-sm"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
              />
            )}
            <span className="relative">{o.etiqueta}</span>
          </motion.button>
        );
      })}
    </div>
  );
}
