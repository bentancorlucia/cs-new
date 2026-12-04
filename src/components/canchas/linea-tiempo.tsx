"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Lock, Plus, Repeat } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DIAS_SEMANA,
  TIPOS_BLOQUEO,
  abiertaEl,
  aMinutos,
  diaSemana,
  estadoEn,
  etiquetaDia,
  horaLocal,
  quienReserva,
  rangoTurno,
  sumarDias,
  yaPaso,
  type Agenda,
  type BloqueoAgenda,
  type Cancha,
  type EstadoCancha,
  type ReservaAgenda,
  type Sede,
  type Turno,
} from "@/lib/canchas/modelo";

// ------------------------------------------------------------
// Tramos de una fila: turnos seguidos con el mismo estado se juntan
// ------------------------------------------------------------

type Tramo =
  | { tipo: "libre"; desde: number; span: 1; pasado: boolean }
  | { tipo: "reservada"; desde: number; span: number; reserva: ReservaAgenda }
  | { tipo: "bloqueada"; desde: number; span: number; bloqueo: BloqueoAgenda }
  | { tipo: "cerrado"; desde: number; span: number; motivo: string };

function claveEstado(e: EstadoCancha): string {
  if (e.tipo === "reservada") return `r:${e.reserva.id}`;
  if (e.tipo === "bloqueada") return `b:${e.bloqueo.bloqueo_id}:${e.bloqueo.inicio}`;
  if (e.tipo === "cerrado") return `c:${e.motivo}`;
  return "libre";
}

export function tramosDelDia(sede: Sede, cancha: Cancha, fecha: string, turnos: Turno[], agenda: Agenda, ahora: string): Tramo[] {
  const tramos: Tramo[] = [];
  let anterior = "";
  turnos.forEach((t, i) => {
    const rango = rangoTurno(fecha, t);
    const e = estadoEn(sede, cancha, fecha, rango, agenda);
    const clave = claveEstado(e);
    const ultimo = tramos[tramos.length - 1];
    if (e.tipo !== "libre" && ultimo && clave === anterior && ultimo.tipo !== "libre") {
      ultimo.span += 1;
    } else if (e.tipo === "libre") {
      tramos.push({ tipo: "libre", desde: i, span: 1, pasado: yaPaso(rango.fin, ahora) });
    } else if (e.tipo === "reservada") {
      tramos.push({ tipo: "reservada", desde: i, span: 1, reserva: e.reserva });
    } else if (e.tipo === "bloqueada") {
      tramos.push({ tipo: "bloqueada", desde: i, span: 1, bloqueo: e.bloqueo });
    } else {
      tramos.push({ tipo: "cerrado", desde: i, span: 1, motivo: e.motivo });
    }
    anterior = clave;
  });
  return tramos;
}

// ------------------------------------------------------------
// Línea de tiempo del día
// ------------------------------------------------------------

export function LineaTiempo({
  sede,
  canchas,
  turnos,
  fecha,
  agenda,
  ahora,
  hoy,
  turnoActivo,
  seleccion,
  puedeReservar,
  reducido,
  onHueco,
  onReserva,
  onBloqueo,
  onCancha,
}: {
  sede: Sede;
  canchas: Cancha[];
  turnos: Turno[];
  fecha: string;
  agenda: Agenda;
  ahora: string;
  hoy: string;
  turnoActivo: number;
  seleccion: string | null;
  puedeReservar: boolean;
  reducido: boolean;
  onHueco: (canchaId: string, turno: number) => void;
  onReserva: (r: ReservaAgenda) => void;
  onBloqueo: (b: BloqueoAgenda) => void;
  onCancha: (canchaId: string) => void;
}) {
  const columnas = `3.25rem repeat(${turnos.length}, minmax(0, 1fr))`;
  const apertura = turnos[0]?.minInicio ?? 0;
  const cierre = turnos[turnos.length - 1]?.minFin ?? 1;
  const minAhora = aMinutos(horaLocal(ahora));
  const marca = fecha === hoy && minAhora > apertura && minAhora < cierre ? (minAhora - apertura) / (cierre - apertura) : null;

  if (!abiertaEl(sede, fecha)) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-linea bg-[repeating-linear-gradient(135deg,#f5f2ed_0_8px,#efebe4_8px_16px)] px-4 py-8 text-sm text-muted-foreground">
        <Lock className="size-4" />
        {sede.activa ? `Cerrado: ${sede.nombre} no abre los ${DIAS_SEMANA[diaSemana(fecha) - 1].largo}` : "La sede no está habilitada"}
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      {/* Horas */}
      <div className="grid items-end gap-1.5" style={{ gridTemplateColumns: columnas }}>
        <span />
        {turnos.map((t, i) => (
          <span
            key={t.inicio}
            className={cn(
              "px-1 font-heading text-[11px] tabular-nums transition-colors",
              i === turnoActivo ? "text-bordo-800" : "text-muted-foreground"
            )}
          >
            {t.inicio}
            {i === turnos.length - 1 && <span className="float-right opacity-60">{t.fin}</span>}
          </span>
        ))}
      </div>

      <div className="relative space-y-1.5">
        {canchas.map((c, fila) => {
          const tramos = tramosDelDia(sede, c, fecha, turnos, agenda, ahora);
          return (
            <motion.div
              key={c.id}
              initial={reducido ? false : { opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: reducido ? 0 : fila * 0.05, duration: 0.35 }}
              className="grid gap-1.5"
              style={{ gridTemplateColumns: columnas }}
            >
              <button
                type="button"
                onClick={() => onCancha(c.id)}
                className={cn(
                  "flex h-11 items-center justify-center rounded-lg border font-display text-sm tracking-tight transition-colors",
                  seleccion === c.id ? "border-bordo-800 bg-bordo-800 text-white" : "border-linea bg-white text-foreground hover:border-bordo-200"
                )}
                aria-label={`Elegir ${c.codigo} en el plano`}
              >
                {c.codigo}
              </button>
              <AnimatePresence mode="popLayout" initial={false}>
                {tramos.map((t) => (
                  <BloqueTramo
                    key={`${fecha}-${t.desde}-${t.tipo}-${t.tipo === "reservada" ? t.reserva.id : t.tipo === "bloqueada" ? t.bloqueo.bloqueo_id : ""}`}
                    tramo={t}
                    cancha={c}
                    turnos={turnos}
                    activo={turnoActivo >= t.desde && turnoActivo < t.desde + t.span}
                    puedeReservar={puedeReservar}
                    reducido={reducido}
                    onHueco={() => onHueco(c.id, t.desde)}
                    onReserva={onReserva}
                    onBloqueo={onBloqueo}
                  />
                ))}
              </AnimatePresence>
            </motion.div>
          );
        })}

        {/* Ahora */}
        {marca !== null && (
          <div className="pointer-events-none absolute inset-y-0 right-0" style={{ left: "calc(3.25rem + 0.375rem)" }}>
            <motion.div
              className="absolute inset-y-[-4px] w-0.5 rounded-full bg-dorado-400 shadow-[0_0_8px_rgba(247,182,67,0.8)]"
              initial={false}
              animate={{ left: `${marca * 100}%` }}
              transition={{ duration: 0.6 }}
            >
              <span className="absolute -top-1.5 left-1/2 size-2 -translate-x-1/2 rounded-full bg-dorado-400" />
            </motion.div>
          </div>
        )}
      </div>
    </div>
  );
}

function BloqueTramo({
  tramo,
  cancha,
  turnos,
  activo,
  puedeReservar,
  reducido,
  onHueco,
  onReserva,
  onBloqueo,
}: {
  tramo: Tramo;
  cancha: Cancha;
  turnos: Turno[];
  activo: boolean;
  puedeReservar: boolean;
  reducido: boolean;
  onHueco: () => void;
  onReserva: (r: ReservaAgenda) => void;
  onBloqueo: (b: BloqueoAgenda) => void;
}) {
  const desde = turnos[tramo.desde]?.inicio;
  const hasta = turnos[tramo.desde + tramo.span - 1]?.fin;
  const comunes = {
    layout: !reducido,
    initial: reducido ? false : { opacity: 0, scale: 0.92 },
    animate: { opacity: 1, scale: 1 },
    exit: reducido ? undefined : { opacity: 0, scale: 0.92 },
    transition: { type: "spring" as const, stiffness: 380, damping: 30 },
    style: { gridColumn: `span ${tramo.span}` },
  };
  const anillo = activo ? "ring-2 ring-offset-1 ring-dorado-300" : "";

  if (tramo.tipo === "libre") {
    const habil = puedeReservar && !tramo.pasado;
    return (
      <motion.button
        {...comunes}
        type="button"
        disabled={!habil}
        onClick={onHueco}
        whileHover={habil && !reducido ? { y: -2 } : undefined}
        whileTap={habil && !reducido ? { scale: 0.96 } : undefined}
        aria-label={`${cancha.codigo} libre de ${desde} a ${hasta}${habil ? ": reservar" : ""}`}
        className={cn(
          "group flex h-11 min-w-0 items-center justify-center gap-1 rounded-lg border border-dashed text-xs transition-colors",
          habil
            ? "border-emerald-300 bg-emerald-50/70 text-emerald-700 hover:border-emerald-500 hover:bg-emerald-100"
            : "cursor-default border-linea bg-superficie/50 text-muted-foreground/70",
          anillo
        )}
      >
        {habil ? (
          <>
            <Plus className="size-3.5 transition-transform group-hover:rotate-90" />
            <span className="hidden sm:inline">Libre</span>
          </>
        ) : (
          <span>{tramo.pasado ? "Pasó" : "Libre"}</span>
        )}
      </motion.button>
    );
  }

  if (tramo.tipo === "reservada") {
    const r = tramo.reserva;
    return (
      <motion.button
        {...comunes}
        type="button"
        onClick={() => onReserva(r)}
        whileHover={reducido ? undefined : { y: -2 }}
        whileTap={reducido ? undefined : { scale: 0.97 }}
        aria-label={`${cancha.codigo} reservada por ${quienReserva(r)} de ${horaLocal(r.inicio)} a ${horaLocal(r.fin)}`}
        className={cn(
          "flex h-11 min-w-0 flex-col items-start justify-center rounded-lg bg-bordo-800 px-2 text-left text-white shadow-sm transition-shadow hover:shadow-bordo-glow",
          anillo
        )}
      >
        <span className="flex w-full min-w-0 items-center gap-1 text-xs font-medium">
          {r.serie_id && <Repeat className="size-3 shrink-0 opacity-70" aria-label="Serie" />}
          <span className="truncate">{quienReserva(r)}</span>
        </span>
        <span className="text-[10px] tabular-nums opacity-70">
          {horaLocal(r.inicio)}–{horaLocal(r.fin)}
        </span>
      </motion.button>
    );
  }

  if (tramo.tipo === "bloqueada") {
    const b = tramo.bloqueo;
    return (
      <motion.button
        {...comunes}
        type="button"
        onClick={() => onBloqueo(b)}
        aria-label={`${cancha.codigo} bloqueada: ${b.motivo}`}
        className={cn(
          "flex h-11 min-w-0 flex-col items-start justify-center rounded-lg border border-slate-300 bg-[repeating-linear-gradient(135deg,#e2e8f0_0_6px,#cbd5e1_6px_12px)] px-2 text-left text-slate-700",
          anillo
        )}
      >
        <span className="flex w-full min-w-0 items-center gap-1 text-xs font-medium">
          <Lock className="size-3 shrink-0" />
          <span className="truncate">{TIPOS_BLOQUEO[b.tipo] ?? "Bloqueada"}</span>
        </span>
        <span className="w-full truncate text-[10px] opacity-75">{b.motivo}</span>
      </motion.button>
    );
  }

  return (
    <motion.div
      {...comunes}
      className="flex h-11 min-w-0 items-center justify-center rounded-lg bg-slate-200/70 text-xs text-slate-600"
    >
      {tramo.motivo || "Cerrado"}
    </motion.div>
  );
}

// ------------------------------------------------------------
// Semana: cancha × día
// ------------------------------------------------------------

const COLOR_SEG: Record<Tramo["tipo"], string> = {
  libre: "bg-emerald-400/80",
  reservada: "bg-bordo-800",
  bloqueada: "bg-slate-400",
  cerrado: "bg-slate-300",
};

export function VistaSemana({
  sede,
  canchas,
  turnos,
  lunes,
  fecha,
  hoy,
  agenda,
  ahora,
  reducido,
  onElegir,
}: {
  sede: Sede;
  canchas: Cancha[];
  turnos: Turno[];
  lunes: string;
  fecha: string;
  hoy: string;
  agenda: Agenda;
  ahora: string;
  reducido: boolean;
  onElegir: (fecha: string, canchaId: string) => void;
}) {
  const dias = Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i));
  const columnas = `2.5rem repeat(7, minmax(0, 1fr))`;

  return (
    <div className="space-y-1.5" role="grid" aria-label="Semana por cancha">
      <div className="grid gap-1" style={{ gridTemplateColumns: columnas }} role="row">
        <span />
        {dias.map((d) => (
          <span
            key={d}
            role="columnheader"
            className={cn(
              "flex flex-col items-center rounded-md py-1 font-heading leading-tight",
              d === fecha ? "bg-bordo-800 text-white" : d === hoy ? "text-bordo-800" : "text-muted-foreground"
            )}
          >
            <span className="text-[10px] uppercase tracking-wide">{DIAS_SEMANA[diaSemana(d) - 1].corto}</span>
            <span className="text-sm tabular-nums">{Number(d.slice(8))}</span>
          </span>
        ))}
      </div>
      {canchas.map((c, fila) => (
        <motion.div
          key={c.id}
          role="row"
          className="grid gap-1"
          style={{ gridTemplateColumns: columnas }}
          initial={reducido ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: reducido ? 0 : fila * 0.05 }}
        >
          <span role="rowheader" className="flex items-center justify-center font-display text-sm tracking-tight">
            {c.codigo}
          </span>
          {dias.map((d) => {
            const abierto = abiertaEl(sede, d);
            const tramos = abierto ? tramosDelDia(sede, c, d, turnos, agenda, ahora) : [];
            const ocupados = tramos.filter((t) => t.tipo !== "libre").reduce((n, t) => n + t.span, 0);
            return (
              <motion.button
                key={d}
                role="gridcell"
                type="button"
                onClick={() => onElegir(d, c.id)}
                whileHover={reducido ? undefined : { y: -2 }}
                whileTap={reducido ? undefined : { scale: 0.95 }}
                aria-label={`${c.codigo}, ${etiquetaDia(d)}: ${abierto ? `${ocupados} de ${turnos.length} turnos ocupados` : "cerrado"}`}
                className={cn(
                  "flex h-12 min-w-0 flex-col justify-center gap-0.5 rounded-md border p-1 transition-colors",
                  abierto ? "border-linea bg-white hover:border-bordo-200" : "border-transparent bg-[repeating-linear-gradient(135deg,#f5f2ed_0_5px,#ece7df_5px_10px)]",
                  d === fecha && "border-bordo-800"
                )}
              >
                {abierto ? (
                  tramos.map((t) => (
                    <motion.span
                      key={t.desde}
                      className={cn("block w-full rounded-[2px]", COLOR_SEG[t.tipo])}
                      style={{ flex: `${t.span} 1 0` }}
                      initial={false}
                      animate={{ opacity: t.tipo === "libre" && t.pasado ? 0.4 : 1 }}
                    />
                  ))
                ) : (
                  <span className="text-center text-[9px] uppercase tracking-wide text-muted-foreground">Cerr.</span>
                )}
              </motion.button>
            );
          })}
        </motion.div>
      ))}
      <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-muted-foreground">
        <Leyenda color={COLOR_SEG.libre} texto="Libre" />
        <Leyenda color={COLOR_SEG.reservada} texto="Reservada" />
        <Leyenda color={COLOR_SEG.bloqueada} texto="Colegio / bloqueada" />
        <span>Un segmento por turno, de arriba ({turnos[0]?.inicio}) hacia abajo.</span>
      </div>
    </div>
  );
}

function Leyenda({ color, texto }: { color: string; texto: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className={cn("size-2.5 rounded-sm", color)} />
      {texto}
    </span>
  );
}
