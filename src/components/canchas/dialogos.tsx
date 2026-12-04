"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarClock, CalendarPlus, Lock, Repeat, Trash2, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Boton, Campo, claseControl } from "@/components/compras/ui";
import { cn } from "@/lib/utils";
import {
  DIAS_SEMANA,
  DURACION_MINIMA_MIN,
  SUPERFICIES,
  TIPOS_BLOQUEO,
  aHora,
  diaSemana,
  duracionTexto,
  etiquetaDia,
  fechaLocal,
  horaLocal,
  horasCada,
  quienReserva,
  sumarDias,
  type BloqueoAgenda,
  type Cancha,
  type DisciplinaOpcion,
  type ReservaAgenda,
  type Turno,
} from "@/lib/canchas/modelo";
import {
  cancelarReservaAction,
  cancelarSerieAction,
  crearSerieAction,
  previsualizarSerieAction,
  reservarAction,
  type FechaSerie,
} from "@/app/(dashboard)/canchas/actions";

// ------------------------------------------------------------
// Piezas
// ------------------------------------------------------------

export function SelectorDias({ valor, onChange, habiles }: { valor: number[]; onChange: (d: number[]) => void; habiles?: number[] }) {
  return (
    <div className="flex gap-1" role="group" aria-label="Días de la semana">
      {DIAS_SEMANA.map((d) => {
        const activo = valor.includes(d.n);
        const fuera = habiles && !habiles.includes(d.n);
        return (
          <motion.button
            key={d.n}
            type="button"
            whileTap={{ scale: 0.9 }}
            aria-pressed={activo}
            aria-label={d.largo}
            title={fuera ? `${d.largo}: la sede no abre` : d.largo}
            onClick={() => onChange(activo ? valor.filter((x) => x !== d.n) : [...valor, d.n].sort())}
            className={cn(
              "flex size-9 items-center justify-center rounded-full border text-xs font-medium transition-colors",
              activo ? "border-bordo-800 bg-bordo-800 text-white" : "border-linea bg-white text-foreground hover:border-bordo-200",
              fuera && !activo && "opacity-40"
            )}
          >
            {d.corto.slice(0, 2)}
          </motion.button>
        );
      })}
    </div>
  );
}

export type Ejecutar = () => Promise<{ ok: true; mensaje: string } | { ok: false; error: string }>;

/** Diálogo con formulario: muestra el error de la base y refresca al terminar. */
export function DialogoForm({
  open,
  onOpenChange,
  icono: Icono,
  titulo,
  descripcion,
  children,
  textoAccion,
  deshabilitado,
  ejecutar,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  icono: LucideIcon;
  titulo: string;
  descripcion?: React.ReactNode;
  children: React.ReactNode;
  textoAccion: string;
  deshabilitado?: boolean;
  ejecutar: Ejecutar;
}) {
  const [pendiente, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  function cambiar(o: boolean) {
    if (pendiente) return;
    if (!o) setError(null);
    onOpenChange(o);
  }

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await ejecutar();
      if (r.ok) {
        toast.success(r.mensaje);
        onOpenChange(false);
        router.refresh();
      } else {
        setError(r.error);
        toast.error(r.error);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={cambiar}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={enviar} className="space-y-4">
          <DialogHeader>
            <div className="flex size-10 items-center justify-center rounded-full bg-bordo-50 text-bordo-800">
              <Icono className="size-5" />
            </div>
            <DialogTitle className="font-heading text-lg text-bordo-950">{titulo}</DialogTitle>
            {descripcion && <DialogDescription render={<div />}>{descripcion}</DialogDescription>}
          </DialogHeader>
          <div className="space-y-3">{children}</div>
          <AnimatePresence>
            {error && (
              <motion.div
                key={error}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, x: [0, -6, 6, -4, 4, 0] }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.4 }}
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
              >
                {error}
              </motion.div>
            )}
          </AnimatePresence>
          <DialogFooter>
            <Boton variante="secundario" onClick={() => cambiar(false)} disabled={pendiente}>
              Volver
            </Boton>
            <Boton type="submit" pendiente={pendiente} disabled={deshabilitado}>
              {textoAccion}
            </Boton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------
// Reservar
// ------------------------------------------------------------

export interface InicioReserva {
  cancha: string;
  fecha: string;
  /** Minutos del día: de dónde a dónde arranca propuesta la reserva. */
  desde: number;
  hasta: number;
}

const ESTILO_FECHA: Record<FechaSerie["estado"], string> = {
  libre: "border-emerald-200 bg-emerald-50 text-emerald-800",
  ocupada: "border-bordo-200 bg-bordo-50 text-bordo-800",
  bloqueada: "border-slate-300 bg-slate-100 text-slate-700",
  cerrada: "border-slate-200 bg-slate-50 text-slate-500",
  pasada: "border-linea bg-superficie text-muted-foreground line-through",
};

export function DialogoReserva({
  open,
  onOpenChange,
  inicio,
  canchas,
  turnos,
  habiles,
  disciplinas,
  sinDisciplina,
  hoy,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  inicio: InicioReserva;
  canchas: Cancha[];
  turnos: Turno[];
  habiles: number[];
  disciplinas: DisciplinaOpcion[];
  /** Secretaría puede reservar sin disciplina (con motivo). */
  sinDisciplina: boolean;
  hoy: string;
}) {
  const [cancha, setCancha] = useState(inicio.cancha);
  const [fecha, setFecha] = useState(inicio.fecha);
  const apertura = turnos[0]?.minInicio ?? 0;
  const cierre = turnos[turnos.length - 1]?.minFin ?? 0;
  const opciones = useMemo(() => horasCada(apertura, cierre), [apertura, cierre]);
  const [desde, setDesde] = useState(inicio.desde);
  const [hasta, setHasta] = useState(Math.max(inicio.hasta, inicio.desde + DURACION_MINIMA_MIN));
  const unica = disciplinas.length === 1 && !sinDisciplina;
  const [disciplina, setDisciplina] = useState<string>(unica ? String(disciplinas[0].id) : "");
  const [motivo, setMotivo] = useState("");
  const [notas, setNotas] = useState("");
  const [repetir, setRepetir] = useState(false);
  const [dias, setDias] = useState<number[]>([diaSemana(inicio.fecha)]);
  const [fechaHasta, setFechaHasta] = useState(sumarDias(inicio.fecha, 7 * 8));
  const [omitir, setOmitir] = useState(false);
  const [previa, setPrevia] = useState<{ filas: FechaSerie[]; error: string | null; cargando: boolean }>({
    filas: [],
    error: null,
    cargando: false,
  });

  const horaDesde = aHora(desde);
  const horaHasta = aHora(hasta);
  const datosSerie = useMemo(
    () => ({ cancha, dias, desde: horaDesde, hasta: horaHasta, fechaDesde: fecha, fechaHasta }),
    [cancha, dias, horaDesde, horaHasta, fecha, fechaHasta]
  );

  // Vista previa de la serie (fechas libres y conflictos), con un respiro.
  useEffect(() => {
    if (!open || !repetir || dias.length === 0 || fechaHasta < fecha) return;
    let vigente = true;
    const t = setTimeout(async () => {
      setPrevia((p) => ({ ...p, cargando: true }));
      const r = await previsualizarSerieAction(datosSerie);
      if (!vigente) return;
      setPrevia(r.ok ? { filas: r.data, error: null, cargando: false } : { filas: [], error: r.error, cargando: false });
    }, 350);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
  }, [open, repetir, datosSerie, dias.length, fecha, fechaHasta]);

  const libres = previa.filas.filter((f) => f.estado === "libre").length;
  const conflictos = previa.filas.filter((f) => f.estado !== "libre" && f.estado !== "pasada");
  const disc = disciplina ? Number(disciplina) : null;
  const falta = !disc && !motivo.trim();

  async function ejecutar(): ReturnType<Ejecutar> {
    if (repetir) {
      const r = await crearSerieAction({
        ...datosSerie,
        disciplina: disc,
        motivo,
        notas,
        omitirConflictos: omitir,
      });
      if (!r.ok) return r;
      const om = r.data.omitidas.length;
      return {
        ok: true,
        mensaje: `Serie creada: ${r.data.creadas} reserva${r.data.creadas === 1 ? "" : "s"}${om ? ` (${om} fecha${om === 1 ? "" : "s"} salteada${om === 1 ? "" : "s"})` : ""}`,
      };
    }
    const r = await reservarAction({ cancha, fecha, desde: horaDesde, hasta: horaHasta, disciplina: disc, motivo, notas });
    if (!r.ok) return r;
    const c = canchas.find((x) => x.id === cancha);
    return { ok: true, mensaje: `Reservada ${c?.codigo ?? ""} · ${etiquetaDia(fecha, true)} · ${horaDesde}–${horaHasta}` };
  }

  return (
    <DialogoForm
      open={open}
      onOpenChange={onOpenChange}
      icono={repetir ? Repeat : CalendarPlus}
      titulo={repetir ? "Reservar todas las semanas" : "Reservar cancha"}
      descripcion={repetir ? "Para los entrenamientos de la temporada: se reservan todas las fechas libres." : undefined}
      textoAccion={repetir ? `Crear serie${libres ? ` (${libres})` : ""}` : "Reservar"}
      deshabilitado={falta || (repetir && (libres === 0 || (conflictos.length > 0 && !omitir) || previa.cargando))}
      ejecutar={ejecutar}
    >
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Cancha">
          <select className={claseControl} value={cancha} onChange={(e) => setCancha(e.target.value)}>
            {canchas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.codigo} · {SUPERFICIES[c.superficie]?.nombre ?? c.superficie}
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta={repetir ? "Desde el" : "Día"}>
          <input
            type="date"
            className={claseControl}
            value={fecha}
            min={hoy}
            onChange={(e) => {
              if (!e.target.value) return;
              setFecha(e.target.value);
              if (!repetir) setDias([diaSemana(e.target.value)]);
            }}
          />
        </Campo>
        <Campo etiqueta="De">
          <select
            className={claseControl}
            value={desde}
            onChange={(e) => {
              const v = Number(e.target.value);
              // Mantiene la duración elegida mientras entre en el horario.
              const fin = Math.min(cierre, v + Math.max(hasta - desde, DURACION_MINIMA_MIN));
              setDesde(v);
              setHasta(Math.max(fin, v + DURACION_MINIMA_MIN));
            }}
          >
            {opciones
              .filter((m) => m + DURACION_MINIMA_MIN <= cierre)
              .map((m) => (
                <option key={m} value={m}>
                  {aHora(m)}
                </option>
              ))}
          </select>
        </Campo>
        <Campo etiqueta="A">
          <select className={claseControl} value={hasta} onChange={(e) => setHasta(Number(e.target.value))}>
            {opciones
              .filter((m) => m >= desde + DURACION_MINIMA_MIN)
              .map((m) => (
                <option key={m} value={m}>
                  {aHora(m)} · {duracionTexto(m - desde)}
                </option>
              ))}
          </select>
        </Campo>
      </div>

      <Campo etiqueta="Disciplina">
        <select className={claseControl} value={disciplina} onChange={(e) => setDisciplina(e.target.value)} disabled={unica}>
          {!unica && <option value="">{sinDisciplina ? "Sin disciplina (indicar motivo)" : "Elegí la disciplina"}</option>}
          {disciplinas.map((d) => (
            <option key={d.id} value={d.id}>
              {d.nombre}
            </option>
          ))}
        </select>
      </Campo>
      <Campo etiqueta={disc ? "Motivo (opcional)" : "Motivo"}>
        <input
          className={claseControl}
          value={motivo}
          maxLength={120}
          placeholder={disc ? "Entrenamiento, partido…" : "Reunión, evento…"}
          onChange={(e) => setMotivo(e.target.value)}
        />
      </Campo>
      <Campo etiqueta="Notas (opcional)">
        <textarea className={cn(claseControl, "h-16 py-2")} value={notas} maxLength={500} onChange={(e) => setNotas(e.target.value)} />
      </Campo>

      <label className="flex items-center justify-between gap-3 rounded-xl border border-linea bg-superficie/50 px-3 py-2.5">
        <span className="flex items-center gap-2 text-sm">
          <Repeat className="size-4 text-bordo-700" />
          Repetir todas las semanas
        </span>
        <Switch checked={repetir} onCheckedChange={(v) => setRepetir(v)} />
      </label>

      <AnimatePresence initial={false}>
        {repetir && (
          <motion.div
            key="serie"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="space-y-3 overflow-hidden"
          >
            <div className="space-y-1">
              <span className="px-0.5 text-[10px] uppercase tracking-editorial text-muted-foreground">Días</span>
              <SelectorDias valor={dias} onChange={setDias} habiles={habiles} />
            </div>
            <Campo etiqueta="Hasta el">
              <input
                type="date"
                className={claseControl}
                value={fechaHasta}
                min={fecha}
                max={sumarDias(fecha, 400)}
                onChange={(e) => e.target.value && setFechaHasta(e.target.value)}
              />
            </Campo>
            <div className="rounded-xl border border-linea bg-white p-3">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-heading text-foreground">
                  {previa.cargando ? "Revisando fechas…" : `${libres} libre${libres === 1 ? "" : "s"}`}
                  {!previa.cargando && conflictos.length > 0 && (
                    <span className="text-rose-700"> · {conflictos.length} con conflicto</span>
                  )}
                </span>
                <span className="text-muted-foreground">{previa.filas.length} fechas</span>
              </div>
              {previa.error ? (
                <p className="text-xs text-rose-700">{previa.error}</p>
              ) : (
                <motion.ul layout className="flex max-h-36 flex-wrap gap-1 overflow-y-auto">
                  {previa.filas.map((f) => (
                    <motion.li
                      key={f.fecha}
                      layout
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      title={f.detalle ?? "Libre"}
                      className={cn("rounded-full border px-2 py-0.5 text-[11px] tabular-nums", ESTILO_FECHA[f.estado])}
                    >
                      {etiquetaDia(f.fecha, true)}
                    </motion.li>
                  ))}
                </motion.ul>
              )}
              {conflictos.length > 0 && (
                <label className="mt-3 flex items-start gap-2 text-xs text-foreground">
                  <input type="checkbox" className="mt-0.5 accent-bordo-800" checked={omitir} onChange={(e) => setOmitir(e.target.checked)} />
                  <span>
                    Crear igual, salteando las fechas con conflicto
                    <span className="block text-muted-foreground">{conflictos[0].detalle}</span>
                  </span>
                </label>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </DialogoForm>
  );
}

// ------------------------------------------------------------
// Detalle de una reserva o de un bloqueo
// ------------------------------------------------------------

export type Detalle =
  | { tipo: "reserva"; reserva: ReservaAgenda; cancha: Cancha | undefined }
  | { tipo: "bloqueo"; bloqueo: BloqueoAgenda; cancha: Cancha | undefined };

export function DialogoDetalle({
  detalle,
  onCerrar,
  puedeGestionar,
}: {
  detalle: Detalle | null;
  onCerrar: () => void;
  puedeGestionar: boolean;
}) {
  const [motivo, setMotivo] = useState("");
  const [confirmar, setConfirmar] = useState<"fecha" | "serie" | null>(null);
  const [pendiente, start] = useTransition();
  const router = useRouter();

  function cerrar(o: boolean) {
    if (o || pendiente) return;
    setMotivo("");
    setConfirmar(null);
    onCerrar();
  }

  function cancelar(que: "fecha" | "serie") {
    if (detalle?.tipo !== "reserva") return;
    const r = detalle.reserva;
    start(async () => {
      const res =
        que === "serie" && r.serie_id
          ? await cancelarSerieAction({ serie: r.serie_id, desde: fechaLocal(r.inicio), motivo })
          : await cancelarReservaAction({ reserva: r.id, motivo });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        que === "serie" ? `Serie cancelada desde el ${etiquetaDia(fechaLocal(r.inicio), true)} (${res.data} reservas)` : "Reserva cancelada"
      );
      cerrar(false);
      router.refresh();
    });
  }

  const abierto = detalle !== null;
  return (
    <Dialog open={abierto} onOpenChange={cerrar}>
      <DialogContent className="sm:max-w-md">
        {detalle?.tipo === "reserva" && (
          <>
            <DialogHeader>
              <div className="flex size-10 items-center justify-center rounded-full bg-bordo-800 text-white">
                <CalendarClock className="size-5" />
              </div>
              <DialogTitle className="font-heading text-lg text-bordo-950">{quienReserva(detalle.reserva)}</DialogTitle>
              <DialogDescription render={<div />}>
                {detalle.cancha?.codigo} · {etiquetaDia(fechaLocal(detalle.reserva.inicio))} · {horaLocal(detalle.reserva.inicio)} a{" "}
                {horaLocal(detalle.reserva.fin)}
              </DialogDescription>
            </DialogHeader>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              {detalle.reserva.disciplina && detalle.reserva.motivo && (
                <>
                  <dt className="text-muted-foreground">Motivo</dt>
                  <dd>{detalle.reserva.motivo}</dd>
                </>
              )}
              {detalle.reserva.notas && (
                <>
                  <dt className="text-muted-foreground">Notas</dt>
                  <dd className="whitespace-pre-line">{detalle.reserva.notas}</dd>
                </>
              )}
              <dt className="text-muted-foreground">Reservó</dt>
              <dd>{detalle.reserva.reservado_por_nombre ?? "—"}</dd>
              {detalle.reserva.serie_id && (
                <>
                  <dt className="text-muted-foreground">Serie</dt>
                  <dd className="flex items-center gap-1">
                    <Repeat className="size-3.5 text-bordo-700" />
                    Se repite todas las semanas
                  </dd>
                </>
              )}
            </dl>
            {detalle.reserva.puede_cancelar && (
              <div className="space-y-2 border-t border-linea pt-3">
                <Campo etiqueta="Motivo de la cancelación (opcional)">
                  <input className={claseControl} value={motivo} maxLength={200} onChange={(e) => setMotivo(e.target.value)} />
                </Campo>
                <AnimatePresence mode="wait" initial={false}>
                  {confirmar ? (
                    <motion.div
                      key="confirmar"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900"
                    >
                      <p>
                        {confirmar === "serie"
                          ? `Se cancelan todas las fechas de la serie desde el ${etiquetaDia(fechaLocal(detalle.reserva.inicio))}.`
                          : "Se cancela solo esta fecha."}{" "}
                        La cancha queda libre para otros.
                      </p>
                      <div className="flex justify-end gap-2">
                        <Boton variante="secundario" onClick={() => setConfirmar(null)} disabled={pendiente}>
                          No
                        </Boton>
                        <Boton
                          variante="peligro"
                          className="border-rose-600 bg-rose-600 text-white hover:bg-rose-700"
                          pendiente={pendiente}
                          onClick={() => cancelar(confirmar)}
                        >
                          Sí, cancelar
                        </Boton>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="botones"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      className="flex flex-wrap justify-end gap-2"
                    >
                      {detalle.reserva.serie_id && (
                        <Boton variante="peligro" onClick={() => setConfirmar("serie")}>
                          <Repeat className="size-4" />
                          Cancelar la serie desde acá
                        </Boton>
                      )}
                      <Boton variante="peligro" onClick={() => setConfirmar("fecha")}>
                        <Trash2 className="size-4" />
                        {detalle.reserva.serie_id ? "Cancelar esta fecha" : "Cancelar reserva"}
                      </Boton>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </>
        )}
        {detalle?.tipo === "bloqueo" && (
          <>
            <DialogHeader>
              <div className="flex size-10 items-center justify-center rounded-full bg-slate-200 text-slate-700">
                <Lock className="size-5" />
              </div>
              <DialogTitle className="font-heading text-lg text-bordo-950">
                {TIPOS_BLOQUEO[detalle.bloqueo.tipo] ?? "Bloqueada"}: {detalle.bloqueo.motivo}
              </DialogTitle>
              <DialogDescription render={<div />}>
                {detalle.bloqueo.cancha_id ? detalle.cancha?.codigo : "Toda la sede"} · {etiquetaDia(fechaLocal(detalle.bloqueo.inicio))} ·{" "}
                {horaLocal(detalle.bloqueo.inicio)} a {horaLocal(detalle.bloqueo.fin)}
              </DialogDescription>
            </DialogHeader>
            <p className="text-sm text-muted-foreground">
              {detalle.bloqueo.recurrente ? "Se repite todas las semanas. " : ""}
              En ese horario la cancha no se puede reservar.
              {puedeGestionar ? " Se cambia desde Canchas → Gestión → Bloqueos." : ""}
            </p>
          </>
        )}
        <DialogFooter>
          <Boton variante="secundario" onClick={() => cerrar(false)} disabled={pendiente}>
            Cerrar
          </Boton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
