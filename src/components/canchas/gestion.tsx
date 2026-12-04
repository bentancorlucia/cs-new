"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  CalendarOff,
  CalendarRange,
  Eye,
  LayoutGrid,
  Lock,
  MapPinned,
  Pencil,
  Plus,
  Power,
  Repeat,
  Save,
  Settings2,
  Sun,
  Trash2,
  Warehouse,
} from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { Boton, Campo, EncabezadoPagina, Panel, Vacio, claseControl } from "@/components/compras/ui";
import { DialogoForm, SelectorDias } from "@/components/canchas/dialogos";
import { PlanoSede } from "@/components/canchas/plano";
import { cn } from "@/lib/utils";
import { parsearPlano } from "@/lib/canchas/esquemas";
import {
  DEPORTES,
  DIAS_SEMANA,
  EQUIPAMIENTO,
  LISTA_DEPORTES,
  SUPERFICIES,
  TIPOS_BLOQUEO,
  TIPOS_ESPACIO,
  etiquetaDia,
  fechaLocal,
  horaLocal,
  leerPlano,
  nombreEquipamiento,
  turnosDeSede,
  aHora,
  horasCada,
  type Cancha,
  type EstadoCancha,
  type Sede,
  type Superficie,
  type TipoBloqueo,
  type TipoEspacio,
} from "@/lib/canchas/modelo";
import {
  borrarCanchaAction,
  crearBloqueoAction,
  crearBloqueoRecurrenteAction,
  eliminarBloqueoAction,
  guardarCanchaAction,
  guardarSedeAction,
} from "@/app/(dashboard)/canchas/gestion/actions";

export interface BloqueoPuntual {
  id: string;
  cancha_id: string | null;
  inicio: string;
  fin: string;
  tipo: TipoBloqueo;
  motivo: string;
}

export interface BloqueoSemanal {
  id: string;
  cancha_id: string | null;
  dias: number[];
  hora_inicio: string;
  hora_fin: string;
  desde: string;
  hasta: string | null;
  tipo: TipoBloqueo;
  motivo: string;
  activo: boolean;
}

type Pestana = "sede" | "canchas" | "bloqueos";

const HORAS = Array.from({ length: 37 }, (_, i) => {
  const m = 6 * 60 + i * 30;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
});

const PLANO_NUEVO = JSON.stringify(
  {
    viewBox: "0 0 680 360",
    elementos: [{ tipo: "cancha", codigo: "C1", x: 40, y: 40, w: 280, h: 280 }],
  },
  null,
  2
);

export function GestionCanchas({
  sedes,
  sede,
  canchas,
  puntuales,
  semanales,
  hoy,
  pestana: pestanaInicial,
}: {
  sedes: Sede[];
  sede: Sede | null;
  canchas: Cancha[];
  puntuales: BloqueoPuntual[];
  semanales: BloqueoSemanal[];
  hoy: string;
  pestana: Pestana;
}) {
  const [pestana, setPestana] = useState<Pestana>(sede ? pestanaInicial : "sede");
  const pestanas: { id: Pestana; etiqueta: string; icono: typeof Settings2 }[] = [
    { id: "sede", etiqueta: "Sede y plano", icono: Settings2 },
    { id: "canchas", etiqueta: `Canchas${sede ? ` (${canchas.length})` : ""}`, icono: LayoutGrid },
    { id: "bloqueos", etiqueta: "Bloqueos", icono: Lock },
  ];

  return (
    <div className="min-w-0 space-y-4 pb-10">
      <EncabezadoPagina
        eyebrow="Canchas · Gestión"
        titulo={sede?.nombre ?? "Nueva sede"}
        descripcion="Horarios, plano, canchas y bloqueos del Colegio. Lo que se cambia acá lo ven todos al instante."
      >
        {sede && (
          <motion.div whileHover={{ y: -1 }} whileTap={{ scale: 0.97 }}>
            <Link
              href={`/canchas?sede=${sede.id}`}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-linea bg-white px-3 text-sm font-medium hover:border-bordo-200"
            >
              <Eye className="size-4" />
              Ver reservas
            </Link>
          </motion.div>
        )}
      </EncabezadoPagina>

      <div className="flex flex-wrap items-center gap-1">
        {sedes.map((s) => (
          <Link
            key={s.id}
            href={`/canchas/gestion?sede=${s.id}`}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors",
              s.id === sede?.id ? "border-bordo-800 bg-bordo-800 text-white" : "border-linea bg-white hover:border-bordo-200",
              !s.activa && "opacity-60"
            )}
          >
            <MapPinned className="size-3.5" />
            {s.nombre}
          </Link>
        ))}
        <Link
          href="/canchas/gestion?sede=nueva"
          className={cn(
            "inline-flex h-9 items-center gap-1.5 rounded-full border border-dashed px-3 text-sm transition-colors",
            !sede ? "border-bordo-800 text-bordo-800" : "border-linea text-muted-foreground hover:border-bordo-200 hover:text-foreground"
          )}
        >
          <Plus className="size-3.5" />
          Nueva sede
        </Link>
      </div>

      {sede && (
        <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-linea">
          {pestanas.map((p) => (
            <button
              key={p.id}
              role="tab"
              type="button"
              aria-selected={pestana === p.id}
              onClick={() => setPestana(p.id)}
              className={cn(
                "relative inline-flex shrink-0 items-center gap-1.5 px-3 pb-2.5 pt-1 text-sm transition-colors",
                pestana === p.id ? "text-bordo-800" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <p.icono className="size-4" />
              {p.etiqueta}
              {pestana === p.id && (
                <motion.span layoutId="pestana-gestion" className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-bordo-800" />
              )}
            </button>
          ))}
        </div>
      )}

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={pestana}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22 }}
        >
          {pestana === "sede" && <FormSede sede={sede} canchas={canchas} />}
          {pestana === "canchas" && sede && <ListaCanchas sede={sede} canchas={canchas} />}
          {pestana === "bloqueos" && sede && (
            <Bloqueos sede={sede} canchas={canchas} puntuales={puntuales} semanales={semanales} hoy={hoy} />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

// ------------------------------------------------------------
// Sede y plano
// ------------------------------------------------------------

function FormSede({ sede, canchas }: { sede: Sede | null; canchas: Cancha[] }) {
  const router = useRouter();
  const [pendiente, start] = useTransition();
  const [f, setF] = useState({
    nombre: sede?.nombre ?? "",
    direccion: sede?.direccion ?? "",
    hora_apertura: sede?.hora_apertura ?? "19:00",
    hora_cierre: sede?.hora_cierre ?? "22:00",
    duracion_turno_min: sede?.duracion_turno_min ?? 60,
    dias_habiles: sede?.dias_habiles ?? [1, 2, 3, 4, 5],
    orden: sede?.orden ?? 0,
    activa: sede?.activa ?? true,
  });
  const [plano, setPlano] = useState(sede ? JSON.stringify(sede.plano, null, 2) : PLANO_NUEVO);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  const lectura = useMemo(() => parsearPlano(plano), [plano]);
  const turnos = turnosDeSede(f);
  const estados = useMemo(() => new Map<string, EstadoCancha>(canchas.map((c) => [c.id, { tipo: "libre" }])), [canchas]);
  const codigosPlano = lectura.ok ? lectura.plano.elementos.filter((e) => e.tipo === "cancha").map((e) => e.codigo) : [];
  const sinUbicar = canchas.filter((c) => !codigosPlano.includes(c.codigo));
  const sinCancha = codigosPlano.filter((c) => !canchas.some((x) => x.codigo === c));

  function guardar() {
    setError(null);
    start(async () => {
      const r = await guardarSedeAction({ ...f, id: sede?.id ?? null, plano });
      if (!r.ok) {
        setError(r.error);
        toast.error(r.error);
        return;
      }
      toast.success(sede ? "Sede guardada" : "Sede creada: ahora cargá sus canchas");
      if (!sede) router.push(`/canchas/gestion?sede=${r.data}&tab=canchas`);
      else router.refresh();
    });
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <Panel titulo="Datos y horario" icono={Settings2}>
        <div className="space-y-3 p-4">
          <Campo etiqueta="Nombre">
            <input className={claseControl} value={f.nombre} maxLength={80} onChange={(e) => set("nombre", e.target.value)} />
          </Campo>
          <Campo etiqueta="Dirección">
            <input className={claseControl} value={f.direccion} maxLength={160} onChange={(e) => set("direccion", e.target.value)} />
          </Campo>
          <div className="grid grid-cols-3 gap-2">
            <Campo etiqueta="Abre">
              <select className={claseControl} value={f.hora_apertura} onChange={(e) => set("hora_apertura", e.target.value)}>
                {HORAS.slice(0, -1).map((h) => (
                  <option key={h}>{h}</option>
                ))}
              </select>
            </Campo>
            <Campo etiqueta="Cierra">
              <select className={claseControl} value={f.hora_cierre} onChange={(e) => set("hora_cierre", e.target.value)}>
                {HORAS.slice(1).map((h) => (
                  <option key={h}>{h}</option>
                ))}
              </select>
            </Campo>
            <Campo etiqueta="Turno">
              <select
                className={claseControl}
                value={f.duracion_turno_min}
                onChange={(e) => set("duracion_turno_min", Number(e.target.value))}
              >
                {[30, 45, 60, 90, 120].map((m) => (
                  <option key={m} value={m}>
                    {m} min
                  </option>
                ))}
              </select>
            </Campo>
          </div>
          <div className="space-y-1">
            <span className="px-0.5 text-[10px] uppercase tracking-editorial text-muted-foreground">Días que abre</span>
            <SelectorDias valor={f.dias_habiles} onChange={(d) => set("dias_habiles", d)} />
          </div>
          <div className="rounded-xl bg-superficie/70 px-3 py-2 text-xs text-muted-foreground">
            Turnos: {turnos.length ? turnos.map((t) => t.inicio).join(" · ") : "el horario no se divide en turnos enteros"}
            {turnos.length > 0 && ". Los turnos ordenan la vista; las reservas pueden ser a cualquier hora en pasos de 15 minutos."}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Campo etiqueta="Orden">
              <input
                type="number"
                min={0}
                max={999}
                className={claseControl}
                value={f.orden}
                onChange={(e) => set("orden", Number(e.target.value) || 0)}
              />
            </Campo>
            <label className="flex items-end justify-between gap-2 pb-2.5">
              <span className="text-sm">Habilitada</span>
              <Switch checked={f.activa} onCheckedChange={(v) => set("activa", v)} />
            </label>
          </div>
          <AnimatePresence>
            {error && (
              <motion.p
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
              >
                {error}
              </motion.p>
            )}
          </AnimatePresence>
          <Boton onClick={guardar} pendiente={pendiente} disabled={!lectura.ok || !f.nombre.trim()} className="w-full">
            <Save className="size-4" />
            {sede ? "Guardar sede" : "Crear sede"}
          </Boton>
        </div>
      </Panel>

      <Panel titulo="Plano" icono={MapPinned}>
        <div className="space-y-3 p-4">
          <p className="text-xs text-muted-foreground">
            Rectángulos en unidades del <code>viewBox</code>. <code>cancha</code> se une por <code>codigo</code> con las canchas de la
            sede; <code>zona</code> se dibuja rayada y no se reserva; <code>etiqueta</code> es un texto en el piso.
          </p>
          {lectura.ok ? (
            <PlanoSede
              plano={leerPlano(lectura.plano)}
              canchas={canchas}
              estados={estados}
              seleccion={null}
              onSeleccionar={() => {}}
              modo3d={false}
              reducido
              hora=""
            />
          ) : (
            <div className="flex aspect-[2/1] items-center justify-center rounded-2xl border border-dashed border-rose-200 bg-rose-50/50 text-sm text-rose-700">
              {lectura.error}
            </div>
          )}
          {(sinUbicar.length > 0 || sinCancha.length > 0) && (
            <div className="space-y-0.5 text-xs text-dorado-800">
              {sinUbicar.length > 0 && <p>Sin ubicar en el plano: {sinUbicar.map((c) => c.codigo).join(", ")}</p>}
              {sinCancha.length > 0 && <p>En el plano pero no cargadas: {sinCancha.join(", ")}</p>}
            </div>
          )}
          <textarea
            aria-label="Plano en JSON"
            spellCheck={false}
            className={cn(claseControl, "h-72 py-2 font-mono text-xs leading-relaxed", !lectura.ok && "border-rose-300")}
            value={plano}
            onChange={(e) => setPlano(e.target.value)}
          />
        </div>
      </Panel>
    </div>
  );
}

// ------------------------------------------------------------
// Canchas
// ------------------------------------------------------------

function ListaCanchas({ sede, canchas }: { sede: Sede; canchas: Cancha[] }) {
  const [editando, setEditando] = useState<Cancha | "nueva" | null>(null);
  const [borrar, setBorrar] = useState<string | null>(null);
  const [pendiente, start] = useTransition();
  const router = useRouter();
  const enPlano = new Set(sede.plano.elementos.filter((e) => e.tipo === "cancha").map((e) => e.codigo));

  function activar(c: Cancha) {
    start(async () => {
      const r = await guardarCanchaAction({ ...c, activa: !c.activa });
      if (!r.ok) toast.error(r.error);
      else {
        toast.success(c.activa ? `${c.codigo} desactivada` : `${c.codigo} habilitada`);
        router.refresh();
      }
    });
  }

  function confirmarBorrar(c: Cancha) {
    start(async () => {
      const r = await borrarCanchaAction(c.id);
      setBorrar(null);
      if (!r.ok) toast.error(r.error);
      else {
        toast.success(`${c.codigo} borrada`);
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Boton onClick={() => setEditando("nueva")}>
          <Plus className="size-4" />
          Nueva cancha
        </Boton>
      </div>
      {canchas.length === 0 ? (
        <Vacio icono={LayoutGrid} titulo="Esta sede no tiene canchas" texto="Cargalas con el mismo código que tienen en el plano." />
      ) : (
        <motion.ul
          className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
          initial="hidden"
          animate="visible"
          variants={{ visible: { transition: { staggerChildren: 0.05 } } }}
        >
          <AnimatePresence initial={false}>
            {canchas.map((c) => {
              const sup = SUPERFICIES[c.superficie] ?? SUPERFICIES.otro;
              return (
                <motion.li
                  key={c.id}
                  layout
                  variants={{ hidden: { opacity: 0, y: 12 }, visible: { opacity: 1, y: 0 } }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  whileHover={{ y: -2 }}
                  className={cn("overflow-hidden rounded-2xl border bg-white transition-shadow hover:shadow-card-hover", c.activa ? "border-linea" : "border-dashed border-slate-300 opacity-70")}
                >
                  <div className="flex h-12 items-center justify-between px-3" style={{ backgroundColor: sup.tapa, backgroundImage: sup.textura }}>
                    <span className="font-display text-2xl tracking-tight text-white drop-shadow">{c.codigo}</span>
                    <span className="flex gap-1">
                      {!c.activa && <span className="rounded-full bg-black/40 px-2 py-0.5 text-[11px] text-white">Desactivada</span>}
                      {!enPlano.has(c.codigo) && <span className="rounded-full bg-dorado-300 px-2 py-0.5 text-[11px] text-bordo-950">Fuera del plano</span>}
                    </span>
                  </div>
                  <div className="space-y-2 p-3 text-sm">
                    <div className="flex items-center gap-2 font-heading">
                      {c.nombre}
                      {c.tipo === "gimnasio" && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 font-sans text-[11px] text-slate-600">Gimnasio</span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                      <span>{sup.nombre}</span>
                      <span className="inline-flex items-center gap-1">
                        {c.cubierta ? <Warehouse className="size-3" /> : <Sun className="size-3" />}
                        {c.cubierta ? "Cubierta" : "Afuera"}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1 text-xs">
                      {c.deportes.map((d) => (
                        <span key={d} className="rounded-full bg-bordo-50 px-2 py-0.5 text-bordo-800">
                          {DEPORTES[d as keyof typeof DEPORTES] ?? d}
                        </span>
                      ))}
                      {c.equipamiento.map((e) => (
                        <span key={e} className="rounded-full bg-superficie px-2 py-0.5">
                          {nombreEquipamiento(e)}
                        </span>
                      ))}
                    </div>
                    <AnimatePresence mode="wait" initial={false}>
                      {borrar === c.id ? (
                        <motion.div
                          key="b"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          className="flex items-center justify-between gap-2 rounded-lg bg-rose-50 p-2 text-xs text-rose-800"
                        >
                          ¿Borrar {c.codigo}? Solo si nunca tuvo reservas.
                          <span className="flex gap-1">
                            <Boton variante="secundario" className="h-8 px-2" onClick={() => setBorrar(null)}>
                              No
                            </Boton>
                            <Boton variante="peligro" className="h-8 px-2" pendiente={pendiente} onClick={() => confirmarBorrar(c)}>
                              Borrar
                            </Boton>
                          </span>
                        </motion.div>
                      ) : (
                        <motion.div key="a" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex gap-1 pt-1">
                          <Boton variante="secundario" className="h-8 px-2.5 text-xs" onClick={() => setEditando(c)}>
                            <Pencil className="size-3.5" />
                            Editar
                          </Boton>
                          <Boton variante="secundario" className="h-8 px-2.5 text-xs" disabled={pendiente} onClick={() => activar(c)}>
                            <Power className="size-3.5" />
                            {c.activa ? "Desactivar" : "Habilitar"}
                          </Boton>
                          <Boton variante="peligro" className="ml-auto h-8 px-2.5 text-xs" onClick={() => setBorrar(c.id)} aria-label={`Borrar ${c.codigo}`}>
                            <Trash2 className="size-3.5" />
                          </Boton>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </motion.ul>
      )}
      {editando && (
        <DialogoCancha
          key={editando === "nueva" ? "nueva" : editando.id}
          sede={sede}
          cancha={editando === "nueva" ? null : editando}
          siguienteOrden={canchas.reduce((m, c) => Math.max(m, c.orden), 0) + 1}
          onCerrar={() => setEditando(null)}
        />
      )}
    </div>
  );
}

function DialogoCancha({
  sede,
  cancha,
  siguienteOrden,
  onCerrar,
}: {
  sede: Sede;
  cancha: Cancha | null;
  siguienteOrden: number;
  onCerrar: () => void;
}) {
  const [f, setF] = useState({
    codigo: cancha?.codigo ?? "",
    nombre: cancha?.nombre ?? "",
    tipo: (cancha?.tipo ?? "cancha") as TipoEspacio,
    superficie: (cancha?.superficie ?? "hormigon") as Superficie,
    cubierta: cancha?.cubierta ?? true,
    deportes: cancha?.deportes ?? [],
    equipamiento: cancha?.equipamiento ?? [],
    notas: cancha?.notas ?? "",
    orden: cancha?.orden ?? siguienteOrden,
    activa: cancha?.activa ?? true,
  });
  const [otro, setOtro] = useState("");
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const alternar = (k: "deportes" | "equipamiento", v: string) =>
    set(k, f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v]);
  const esCancha = f.tipo === "cancha";
  // Arcos, aros y red son de cancha: un gimnasio solo lleva lo que se cargue a mano.
  const equipos = [...new Set([...(esCancha ? Object.keys(EQUIPAMIENTO) : []), ...f.equipamiento])];
  const nombreTipo = TIPOS_ESPACIO[f.tipo].toLowerCase();

  return (
    <DialogoForm
      open
      onOpenChange={(o) => !o && onCerrar()}
      icono={cancha ? Pencil : Plus}
      titulo={cancha ? `Editar ${cancha.codigo}` : `Nuevo espacio en ${sede.nombre}`}
      textoAccion={cancha ? "Guardar" : `Crear ${nombreTipo}`}
      deshabilitado={!f.codigo.trim() || !f.nombre.trim()}
      ejecutar={async () => {
        const fila = esCancha
          ? f
          : { ...f, deportes: [], equipamiento: f.equipamiento.filter((e) => !(e in EQUIPAMIENTO)) };
        const r = await guardarCanchaAction({ ...fila, id: cancha?.id ?? null, sede_id: sede.id });
        const mensaje = esCancha ? (cancha ? "Cancha guardada" : "Cancha creada") : cancha ? "Gimnasio guardado" : "Gimnasio creado";
        return r.ok ? { ok: true, mensaje } : r;
      }}
    >
      <Campo etiqueta="Tipo" ayuda="Un gimnasio se reserva igual, pero no es una cancha: sin deportes, arcos, aros ni red">
        <div role="radiogroup" className="flex gap-1 rounded-xl bg-superficie p-1">
          {(Object.keys(TIPOS_ESPACIO) as TipoEspacio[]).map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={f.tipo === t}
              onClick={() =>
                setF((x) => ({
                  ...x,
                  tipo: t,
                  superficie: t === "gimnasio" && x.superficie !== "goma" ? "goma" : x.superficie,
                }))
              }
              className={cn(
                "relative flex-1 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                f.tipo === t ? "text-white" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {f.tipo === t && (
                <motion.span layoutId="tipo-espacio" className="absolute inset-0 rounded-lg bg-bordo-800" transition={{ type: "spring", stiffness: 420, damping: 32 }} />
              )}
              <span className="relative">{TIPOS_ESPACIO[t]}</span>
            </button>
          ))}
        </div>
      </Campo>
      <div className="grid grid-cols-[6rem_1fr] gap-3">
        <Campo etiqueta="Código" ayuda="Como en el plano">
          <input className={cn(claseControl, "uppercase")} value={f.codigo} maxLength={12} onChange={(e) => set("codigo", e.target.value.toUpperCase())} />
        </Campo>
        <Campo etiqueta="Nombre">
          <input className={claseControl} value={f.nombre} maxLength={60} onChange={(e) => set("nombre", e.target.value)} />
        </Campo>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Superficie">
          <select className={claseControl} value={f.superficie} onChange={(e) => set("superficie", e.target.value as Superficie)}>
            {(Object.keys(SUPERFICIES) as Superficie[]).map((s) => (
              <option key={s} value={s}>
                {SUPERFICIES[s].nombre}
              </option>
            ))}
          </select>
        </Campo>
        <label className="flex items-end justify-between gap-2 pb-2.5">
          <span className="text-sm">{f.cubierta ? "Cubierta" : "Afuera"}</span>
          <Switch checked={f.cubierta} onCheckedChange={(v) => set("cubierta", v)} />
        </label>
      </div>
      {esCancha && (
      <div className="space-y-1">
        <span className="px-0.5 text-[10px] uppercase tracking-editorial text-muted-foreground">Deportes</span>
        <div className="flex flex-wrap gap-1">
          {LISTA_DEPORTES.map((d) => (
            <ChipToggle key={d} activo={f.deportes.includes(d)} onClick={() => alternar("deportes", d)}>
              {DEPORTES[d]}
            </ChipToggle>
          ))}
        </div>
      </div>
      )}
      <div className="space-y-1">
        <span className="px-0.5 text-[10px] uppercase tracking-editorial text-muted-foreground">Equipamiento</span>
        <div className="flex flex-wrap gap-1">
          {equipos.map((e) => (
            <ChipToggle key={e} activo={f.equipamiento.includes(e)} onClick={() => alternar("equipamiento", e)}>
              {nombreEquipamiento(e)}
            </ChipToggle>
          ))}
          <input
            className="h-8 w-32 rounded-full border border-dashed border-linea bg-white px-3 text-xs outline-none focus:border-bordo-700"
            placeholder="+ Otro (Enter)"
            value={otro}
            maxLength={40}
            onChange={(e) => setOtro(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && otro.trim()) {
                e.preventDefault();
                if (!f.equipamiento.includes(otro.trim())) set("equipamiento", [...f.equipamiento, otro.trim()]);
                setOtro("");
              }
            }}
          />
        </div>
      </div>
      <Campo etiqueta="Notas">
        <input className={claseControl} value={f.notas} maxLength={300} onChange={(e) => set("notas", e.target.value)} />
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Orden">
          <input type="number" min={0} max={999} className={claseControl} value={f.orden} onChange={(e) => set("orden", Number(e.target.value) || 0)} />
        </Campo>
        <label className="flex items-end justify-between gap-2 pb-2.5">
          <span className="text-sm">Habilitada</span>
          <Switch checked={f.activa} onCheckedChange={(v) => set("activa", v)} />
        </label>
      </div>
    </DialogoForm>
  );
}

function ChipToggle({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.92 }}
      aria-pressed={activo}
      onClick={onClick}
      className={cn(
        "h-8 rounded-full border px-3 text-xs transition-colors",
        activo ? "border-bordo-800 bg-bordo-800 text-white" : "border-linea bg-white hover:border-bordo-200"
      )}
    >
      {children}
    </motion.button>
  );
}

// ------------------------------------------------------------
// Bloqueos
// ------------------------------------------------------------

function Bloqueos({
  sede,
  canchas,
  puntuales,
  semanales,
  hoy,
}: {
  sede: Sede;
  canchas: Cancha[];
  puntuales: BloqueoPuntual[];
  semanales: BloqueoSemanal[];
  hoy: string;
}) {
  const [nuevo, setNuevo] = useState<"semanal" | "puntual" | null>(null);
  const codigo = (id: string | null) => (id ? (canchas.find((c) => c.id === id)?.codigo ?? "—") : "Toda la sede");

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel
        titulo="Semanales (alquileres del Colegio)"
        icono={Repeat}
        accion={
          <Boton className="h-8 px-2.5 text-xs" onClick={() => setNuevo("semanal")}>
            <Plus className="size-3.5" />
            Nuevo
          </Boton>
        }
      >
        <ListaBloqueos
          vacio="Sin bloqueos semanales"
          filas={semanales.map((b) => ({
            id: b.id,
            recurrente: true,
            titulo: `${codigo(b.cancha_id)} · ${b.dias.map((d) => DIAS_SEMANA[d - 1].corto).join(", ")} · ${b.hora_inicio.slice(0, 5)} a ${b.hora_fin.slice(0, 5)}`,
            detalle: `${TIPOS_BLOQUEO[b.tipo] ?? b.tipo}: ${b.motivo}`,
            vigencia: `Desde el ${etiquetaDia(b.desde, true)}${b.hasta ? ` hasta el ${etiquetaDia(b.hasta, true)}` : ", sin fin"}`,
            vencido: !!b.hasta && b.hasta < hoy,
          }))}
        />
      </Panel>
      <Panel
        titulo="Puntuales (feriados, mantenimiento, eventos)"
        icono={CalendarOff}
        accion={
          <Boton className="h-8 px-2.5 text-xs" onClick={() => setNuevo("puntual")}>
            <Plus className="size-3.5" />
            Nuevo
          </Boton>
        }
      >
        <ListaBloqueos
          vacio="Sin bloqueos puntuales próximos"
          filas={puntuales.map((b) => {
            const d1 = fechaLocal(b.inicio);
            const d2 = fechaLocal(new Date(Date.parse(b.fin) - 1).toISOString());
            return {
              id: b.id,
              recurrente: false,
              titulo: `${codigo(b.cancha_id)} · ${etiquetaDia(d1, true)}${d2 !== d1 ? ` al ${etiquetaDia(d2, true)}` : ""} · ${horaLocal(b.inicio)} a ${horaLocal(b.fin)}`,
              detalle: `${TIPOS_BLOQUEO[b.tipo] ?? b.tipo}: ${b.motivo}`,
              vigencia: null,
              vencido: d2 < hoy,
            };
          })}
        />
      </Panel>
      {nuevo && (
        <DialogoBloqueo
          tipo={nuevo}
          sede={sede}
          canchas={canchas}
          hoy={hoy}
          onCerrar={() => setNuevo(null)}
        />
      )}
    </div>
  );
}

function ListaBloqueos({
  filas,
  vacio,
}: {
  filas: { id: string; recurrente: boolean; titulo: string; detalle: string; vigencia: string | null; vencido: boolean }[];
  vacio: string;
}) {
  const [borrar, setBorrar] = useState<string | null>(null);
  const [pendiente, start] = useTransition();
  const router = useRouter();

  function eliminar(id: string, recurrente: boolean) {
    start(async () => {
      const r = await eliminarBloqueoAction(id, recurrente);
      setBorrar(null);
      if (!r.ok) toast.error(r.error);
      else {
        toast.success("Bloqueo eliminado: el horario queda libre");
        router.refresh();
      }
    });
  }

  if (filas.length === 0) return <p className="px-4 py-8 text-center text-sm text-muted-foreground">{vacio}</p>;
  return (
    <ul className="divide-y divide-linea">
      <AnimatePresence initial={false}>
        {filas.map((f, i) => (
          <motion.li
            key={f.id}
            layout
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: f.vencido ? 0.55 : 1, x: 0 }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ delay: i * 0.03 }}
            className="flex items-start gap-3 px-4 py-3"
          >
            <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600">
              {f.recurrente ? <Repeat className="size-4" /> : <CalendarRange className="size-4" />}
            </span>
            <div className="min-w-0 flex-1 text-sm">
              <div className="font-medium">{f.titulo}</div>
              <div className="text-xs text-muted-foreground">{f.detalle}</div>
              {f.vigencia && <div className="text-xs text-muted-foreground">{f.vigencia}</div>}
            </div>
            <AnimatePresence mode="wait" initial={false}>
              {borrar === f.id ? (
                <motion.span key="c" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="flex gap-1">
                  <Boton variante="secundario" className="h-8 px-2 text-xs" onClick={() => setBorrar(null)}>
                    No
                  </Boton>
                  <Boton variante="peligro" className="h-8 px-2 text-xs" pendiente={pendiente} onClick={() => eliminar(f.id, f.recurrente)}>
                    Eliminar
                  </Boton>
                </motion.span>
              ) : (
                <motion.span key="b" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <Boton variante="peligro" className="h-8 px-2" aria-label="Eliminar bloqueo" onClick={() => setBorrar(f.id)}>
                    <Trash2 className="size-3.5" />
                  </Boton>
                </motion.span>
              )}
            </AnimatePresence>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}

function DialogoBloqueo({
  tipo,
  sede,
  canchas,
  hoy,
  onCerrar,
}: {
  tipo: "semanal" | "puntual";
  sede: Sede;
  canchas: Cancha[];
  hoy: string;
  onCerrar: () => void;
}) {
  const turnos = turnosDeSede(sede);
  const [cancha, setCancha] = useState<string>("");
  const [tipoBloqueo, setTipoBloqueo] = useState<TipoBloqueo>(tipo === "semanal" ? "colegio" : "otro");
  const [motivo, setMotivo] = useState(tipo === "semanal" ? "Alquiler Colegio Seminario" : "");
  const [desde, setDesde] = useState(turnos[0]?.inicio ?? sede.hora_apertura);
  const [hasta, setHasta] = useState(turnos[turnos.length - 1]?.fin ?? sede.hora_cierre);
  const [diaCompleto, setDiaCompleto] = useState(tipo === "puntual");
  const [fechaDesde, setFechaDesde] = useState(hoy);
  const [fechaHasta, setFechaHasta] = useState(hoy);
  const [dias, setDias] = useState<number[]>([]);
  const [sinFin, setSinFin] = useState(true);
  const [confirmar, setConfirmar] = useState(false);
  const [pideConfirmar, setPideConfirmar] = useState(false);
  // Cada 15 minutos, como las reservas (el Colegio puede alquilar 19:30–21:00).
  const horas = horasCada(turnos[0]?.minInicio ?? 0, turnos[turnos.length - 1]?.minFin ?? 0).map(aHora);

  async function ejecutar() {
    const r =
      tipo === "semanal"
        ? await crearBloqueoRecurrenteAction({
            sede: sede.id,
            cancha: cancha || null,
            dias,
            desde,
            hasta,
            vigenciaDesde: fechaDesde,
            vigenciaHasta: sinFin ? null : fechaHasta,
            tipo: tipoBloqueo,
            motivo,
            cancelarConflictos: confirmar,
          })
        : await crearBloqueoAction({
            sede: sede.id,
            cancha: cancha || null,
            fechaDesde,
            fechaHasta,
            desde: diaCompleto ? "00:00" : desde,
            hasta: diaCompleto ? "24:00" : hasta,
            tipo: tipoBloqueo,
            motivo,
            cancelarConflictos: confirmar,
          });
    if (!r.ok) {
      if (/Confirmá/.test(r.error)) setPideConfirmar(true);
      return r;
    }
    const n = r.data.canceladas;
    return { ok: true as const, mensaje: `Bloqueo creado${n ? ` y ${n} reserva${n === 1 ? "" : "s"} cancelada${n === 1 ? "" : "s"}` : ""}` };
  }

  return (
    <DialogoForm
      open
      onOpenChange={(o) => !o && onCerrar()}
      icono={tipo === "semanal" ? Repeat : CalendarOff}
      titulo={tipo === "semanal" ? "Bloqueo semanal" : "Bloqueo puntual"}
      descripcion={
        tipo === "semanal"
          ? "Para los horarios fijos que alquila el Colegio Seminario: la cancha queda bloqueada todas las semanas."
          : "Un feriado, mantenimiento o evento: la cancha (o toda la sede) queda bloqueada en ese rango."
      }
      textoAccion={confirmar ? "Bloquear y cancelar reservas" : "Bloquear"}
      deshabilitado={!motivo.trim() || (tipo === "semanal" && dias.length === 0) || (pideConfirmar && !confirmar)}
      ejecutar={ejecutar}
    >
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Cancha">
          <select className={claseControl} value={cancha} onChange={(e) => setCancha(e.target.value)}>
            <option value="">Toda la sede</option>
            {canchas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.codigo} · {c.nombre}
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="Tipo">
          <select className={claseControl} value={tipoBloqueo} onChange={(e) => setTipoBloqueo(e.target.value as TipoBloqueo)}>
            {(Object.keys(TIPOS_BLOQUEO) as TipoBloqueo[]).map((t) => (
              <option key={t} value={t}>
                {t === "otro" ? "Otro" : TIPOS_BLOQUEO[t]}
              </option>
            ))}
          </select>
        </Campo>
      </div>
      <Campo etiqueta="Motivo">
        <input className={claseControl} value={motivo} maxLength={120} onChange={(e) => setMotivo(e.target.value)} />
      </Campo>

      {tipo === "semanal" && (
        <div className="space-y-1">
          <span className="px-0.5 text-[10px] uppercase tracking-editorial text-muted-foreground">Días</span>
          <SelectorDias valor={dias} onChange={setDias} habiles={sede.dias_habiles} />
        </div>
      )}

      {tipo === "puntual" && (
        <label className="flex items-center justify-between gap-3 rounded-xl border border-linea bg-superficie/50 px-3 py-2.5 text-sm">
          Todo el día
          <Switch checked={diaCompleto} onCheckedChange={(v) => setDiaCompleto(v)} />
        </label>
      )}

      {!(tipo === "puntual" && diaCompleto) && (
        <div className="grid grid-cols-2 gap-3">
          <Campo etiqueta="De">
            <select className={claseControl} value={desde} onChange={(e) => setDesde(e.target.value)}>
              {horas.slice(0, -1).map((h) => (
                <option key={h}>{h}</option>
              ))}
            </select>
          </Campo>
          <Campo etiqueta="A">
            <select className={claseControl} value={hasta} onChange={(e) => setHasta(e.target.value)}>
              {horas.filter((h) => h > desde).map((h) => (
                <option key={h}>{h}</option>
              ))}
            </select>
          </Campo>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta={tipo === "semanal" ? "Vigente desde" : "Desde el"}>
          <input type="date" className={claseControl} value={fechaDesde} onChange={(e) => e.target.value && setFechaDesde(e.target.value)} />
        </Campo>
        {tipo === "semanal" && sinFin ? (
          <label className="flex items-end justify-between gap-2 pb-2.5 text-sm">
            Sin fin
            <Switch checked={sinFin} onCheckedChange={(v) => setSinFin(v)} />
          </label>
        ) : (
          <Campo etiqueta={tipo === "semanal" ? "Hasta" : "Hasta el"}>
            <input
              type="date"
              className={claseControl}
              value={fechaHasta}
              min={fechaDesde}
              onChange={(e) => e.target.value && setFechaHasta(e.target.value)}
            />
          </Campo>
        )}
      </div>
      {tipo === "semanal" && !sinFin && (
        <button type="button" className="text-xs text-bordo-800 hover:underline" onClick={() => setSinFin(true)}>
          Sin fecha de fin
        </button>
      )}

      <AnimatePresence>
        {pideConfirmar && (
          <motion.label
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="flex items-start gap-2 rounded-xl border border-dorado-300 bg-dorado-50 p-3 text-xs"
          >
            <input type="checkbox" className="mt-0.5 accent-bordo-800" checked={confirmar} onChange={(e) => setConfirmar(e.target.checked)} />
            <span>Cancelar esas reservas (quedan canceladas con el motivo del bloqueo).</span>
          </motion.label>
        )}
      </AnimatePresence>
    </DialogoForm>
  );
}
