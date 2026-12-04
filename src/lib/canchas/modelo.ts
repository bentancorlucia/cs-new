/**
 * Modelo de canchas: tipos, nombres y la lógica de turnos y estados.
 * Puro (sin acceso a la base): se usa en el servidor y en el navegador.
 * Todas las fechas "YYYY-MM-DD" y horas "HH:MM" son de Montevideo.
 */
import { isoToUruguayLocal, uruguayDateKey, uruguayLocalToISO } from "@/lib/timezone";

export const ROLES_VER_CANCHAS = [
  "super_admin",
  "secretaria",
  "tesorero",
  "tienda",
  "comision_fiscal",
  "eventos",
  "scanner",
  "representante_disciplina",
] as const;
export const ROLES_GESTION_CANCHAS = ["super_admin", "secretaria"] as const;

// ------------------------------------------------------------
// Catálogos
// ------------------------------------------------------------

export type Superficie = "pasto_sintetico" | "hormigon" | "parquet" | "goma" | "otro";

/** Un espacio reservable es una cancha o un gimnasio (sala, no se juega). */
export const TIPOS_ESPACIO = { cancha: "Cancha", gimnasio: "Gimnasio" } as const;
export type TipoEspacio = keyof typeof TIPOS_ESPACIO;

export const SUPERFICIES: Record<Superficie, { nombre: string; tapa: string; frente: string; lado: string; textura: string }> = {
  pasto_sintetico: {
    nombre: "Pasto sintético",
    tapa: "#3f9a4f",
    frente: "#25693a",
    lado: "#1d5530",
    textura:
      "repeating-linear-gradient(90deg, rgba(255,255,255,0.07) 0 14%, rgba(0,0,0,0.04) 14% 28%)",
  },
  hormigon: {
    nombre: "Hormigón",
    tapa: "#a9aaa8",
    frente: "#7a7b79",
    lado: "#656664",
    textura:
      "radial-gradient(circle at 20% 30%, rgba(255,255,255,0.12) 0 1px, transparent 1.5px), radial-gradient(circle at 70% 60%, rgba(0,0,0,0.08) 0 1px, transparent 1.5px)",
  },
  parquet: {
    nombre: "Parquet",
    tapa: "#c99358",
    frente: "#946336",
    lado: "#7c522c",
    textura:
      "repeating-linear-gradient(0deg, rgba(90,50,20,0.14) 0 1px, transparent 1px 9px), repeating-linear-gradient(90deg, rgba(255,255,255,0.06) 0 22%, rgba(0,0,0,0.04) 22% 44%)",
  },
  goma: {
    nombre: "Goma",
    tapa: "#4a505b",
    frente: "#2f343c",
    lado: "#262a31",
    textura:
      "linear-gradient(rgba(255,255,255,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.07) 1px, transparent 1px), radial-gradient(circle at 30% 40%, rgba(255,255,255,0.08) 0 1px, transparent 1.5px)",
  },
  otro: {
    nombre: "Otro",
    tapa: "#b8b2a7",
    frente: "#8b857b",
    lado: "#77716a",
    textura: "none",
  },
};

export const DEPORTES = {
  futbol: "Fútbol",
  hockey: "Hockey",
  basquet: "Básquet",
  voley: "Vóley",
  handball: "Handball",
} as const;
export type Deporte = keyof typeof DEPORTES;
export const LISTA_DEPORTES = Object.keys(DEPORTES) as Deporte[];

export const EQUIPAMIENTO: Record<string, string> = {
  arcos: "Arcos",
  aros: "Aros",
  red_voley: "Red de vóley",
};

export function nombreEquipamiento(e: string): string {
  return EQUIPAMIENTO[e] ?? e;
}

export const TIPOS_BLOQUEO = {
  colegio: "Colegio",
  mantenimiento: "Mantenimiento",
  evento: "Evento",
  otro: "Bloqueada",
} as const;
export type TipoBloqueo = keyof typeof TIPOS_BLOQUEO;

export const DIAS_SEMANA = [
  { n: 1, corto: "Lun", inicial: "L", largo: "lunes" },
  { n: 2, corto: "Mar", inicial: "M", largo: "martes" },
  { n: 3, corto: "Mié", inicial: "M", largo: "miércoles" },
  { n: 4, corto: "Jue", inicial: "J", largo: "jueves" },
  { n: 5, corto: "Vie", inicial: "V", largo: "viernes" },
  { n: 6, corto: "Sáb", inicial: "S", largo: "sábado" },
  { n: 7, corto: "Dom", inicial: "D", largo: "domingo" },
] as const;

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

// ------------------------------------------------------------
// Tipos (lo que devuelven contexto() y agenda())
// ------------------------------------------------------------

export interface ElementoPlano {
  /** escalera: hueco en el piso de su nivel (con `texto`, cartel "↓ texto"). */
  tipo: "cancha" | "zona" | "etiqueta" | "escalera";
  codigo?: string;
  texto?: string;
  /** 0 (o sin dato): planta principal. -1: subsuelo, debajo de la planta, mismas x/y. */
  nivel?: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Plano {
  viewBox: string;
  elementos: ElementoPlano[];
}

export interface Sede {
  id: string;
  nombre: string;
  direccion: string | null;
  hora_apertura: string;
  hora_cierre: string;
  duracion_turno_min: number;
  dias_habiles: number[];
  plano: Plano;
  orden: number;
  activa: boolean;
}

export interface Cancha {
  id: string;
  sede_id: string;
  codigo: string;
  nombre: string;
  tipo: TipoEspacio;
  superficie: Superficie;
  cubierta: boolean;
  deportes: string[];
  equipamiento: string[];
  notas: string | null;
  orden: number;
  activa: boolean;
}

export interface ReservaAgenda {
  id: string;
  cancha_id: string;
  inicio: string;
  fin: string;
  disciplina_id: number | null;
  disciplina: string | null;
  motivo: string | null;
  notas: string | null;
  serie_id: string | null;
  reservado_por_nombre: string | null;
  created_at: string;
  puede_cancelar: boolean;
}

export interface BloqueoAgenda {
  bloqueo_id: string;
  recurrente: boolean;
  cancha_id: string | null;
  inicio: string;
  fin: string;
  tipo: TipoBloqueo;
  motivo: string;
}

export interface Agenda {
  desde: string;
  hasta: string;
  canchas: Cancha[];
  reservas: ReservaAgenda[];
  bloqueos: BloqueoAgenda[];
}

export interface DisciplinaOpcion {
  id: number;
  nombre: string;
  propia: boolean;
}

export interface Contexto {
  puede_gestionar: boolean;
  sedes: Sede[];
  disciplinas: DisciplinaOpcion[];
}

// ------------------------------------------------------------
// Plano
// ------------------------------------------------------------

const PLANO_VACIO: Plano = { viewBox: "0 0 680 360", elementos: [] };

/** Lee el plano de la base sin confiar en su forma (la base ya la valida). */
export function leerPlano(valor: unknown): Plano {
  if (!valor || typeof valor !== "object") return PLANO_VACIO;
  const v = valor as { viewBox?: unknown; elementos?: unknown };
  const viewBox = typeof v.viewBox === "string" && /^0 0 \d+ \d+$/.test(v.viewBox) ? v.viewBox : PLANO_VACIO.viewBox;
  const elementos = Array.isArray(v.elementos)
    ? v.elementos.filter(
        (e): e is ElementoPlano =>
          !!e &&
          typeof e === "object" &&
          ["cancha", "zona", "etiqueta", "escalera"].includes((e as ElementoPlano).tipo) &&
          ((e as ElementoPlano).nivel === undefined || typeof (e as ElementoPlano).nivel === "number") &&
          ["x", "y", "w", "h"].every((k) => typeof (e as unknown as Record<string, unknown>)[k] === "number")
      )
    : [];
  return { viewBox, elementos };
}

export function tamanoPlano(plano: Plano): { w: number; h: number } {
  const [, , w, h] = plano.viewBox.split(" ").map(Number);
  return { w: w || 680, h: h || 360 };
}

// ------------------------------------------------------------
// Fechas
// ------------------------------------------------------------

function partes(fecha: string): [number, number, number] {
  const [y, m, d] = fecha.split("-").map(Number);
  return [y, m, d];
}

export function esFecha(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = partes(v);
  const f = new Date(Date.UTC(y, m - 1, d));
  return f.getUTCFullYear() === y && f.getUTCMonth() === m - 1 && f.getUTCDate() === d;
}

export function sumarDias(fecha: string, n: number): string {
  const [y, m, d] = partes(fecha);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** 1 = lunes … 7 = domingo. */
export function diaSemana(fecha: string): number {
  const [y, m, d] = partes(fecha);
  const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return w === 0 ? 7 : w;
}

export function lunesDe(fecha: string): string {
  return sumarDias(fecha, 1 - diaSemana(fecha));
}

/** "jueves 4 de diciembre" (o "jue 4/12" corta). */
export function etiquetaDia(fecha: string, corta = false): string {
  const [, m, d] = partes(fecha);
  const dia = DIAS_SEMANA[diaSemana(fecha) - 1];
  return corta ? `${dia.corto} ${d}/${m}` : `${dia.largo} ${d} de ${MESES[m - 1]}`;
}

/** Instante ISO de una fecha y hora de Montevideo ("24:00" = fin del día). */
export function instante(fecha: string, hora: string): string {
  return uruguayLocalToISO(`${fecha}T${hora.slice(0, 5)}`) ?? `${fecha}T00:00:00.000Z`;
}

export function horaLocal(iso: string): string {
  return isoToUruguayLocal(iso).slice(11, 16);
}

export function fechaLocal(iso: string): string {
  return uruguayDateKey(iso);
}

// ------------------------------------------------------------
// Turnos
// ------------------------------------------------------------

export interface Turno {
  /** "19:00" */
  inicio: string;
  /** "20:00" ("24:00" si cierra a medianoche) */
  fin: string;
  minInicio: number;
  minFin: number;
}

export function aMinutos(hora: string): number {
  const [h, m] = hora.split(":").map(Number);
  return h * 60 + (m || 0);
}

export function aHora(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

/** Las reservas empiezan y terminan en múltiplos de 15 minutos (19:15, 20:30…). */
export const PASO_RESERVA_MIN = 15;
/** Duración mínima de una reserva (la base exige lo mismo). */
export const DURACION_MINIMA_MIN = 60;

/** Horas elegibles entre apertura y cierre, cada `paso` minutos (en minutos del día). */
export function horasCada(desde: number, hasta: number, paso = PASO_RESERVA_MIN): number[] {
  const inicio = Math.ceil(desde / paso) * paso;
  const horas: number[] = [];
  for (let m = inicio; m <= hasta; m += paso) horas.push(m);
  return horas;
}

/** Minutos desde la medianoche de `fecha` (Montevideo) hasta el instante. */
export function minutosDelDia(fecha: string, iso: string): number {
  return Math.round((Date.parse(iso) - Date.parse(instante(fecha, "00:00"))) / 60000);
}

/** "1 h 30 min", "45 min", "2 h". */
export function duracionTexto(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function turnosDeSede(sede: Pick<Sede, "hora_apertura" | "hora_cierre" | "duracion_turno_min">): Turno[] {
  const ini = aMinutos(sede.hora_apertura);
  const fin = aMinutos(sede.hora_cierre);
  const paso = Math.max(15, sede.duracion_turno_min);
  const turnos: Turno[] = [];
  for (let m = ini; m + paso <= fin; m += paso) {
    turnos.push({ inicio: aHora(m), fin: aHora(m + paso), minInicio: m, minFin: m + paso });
  }
  return turnos;
}

export function abiertaEl(sede: Pick<Sede, "dias_habiles" | "activa">, fecha: string): boolean {
  return sede.activa && sede.dias_habiles.includes(diaSemana(fecha));
}

export function rangoTurno(fecha: string, turno: Pick<Turno, "inicio" | "fin">): { inicio: string; fin: string } {
  return { inicio: instante(fecha, turno.inicio), fin: instante(fecha, turno.fin) };
}

/** El turno en curso o el próximo de hoy; otro día, el primero. */
export function turnoPorDefecto(turnos: Turno[], fecha: string, hoy: string, ahoraIso: string): number {
  if (fecha !== hoy || turnos.length === 0) return 0;
  const ahora = aMinutos(horaLocal(ahoraIso));
  const i = turnos.findIndex((t) => t.minFin > ahora);
  return i === -1 ? turnos.length - 1 : i;
}

export function yaPaso(fin: string, ahoraIso: string): boolean {
  return Date.parse(fin) <= Date.parse(ahoraIso);
}

function seSolapan(a: { inicio: string; fin: string }, b: { inicio: string; fin: string }): boolean {
  return Date.parse(a.inicio) < Date.parse(b.fin) && Date.parse(a.fin) > Date.parse(b.inicio);
}

// ------------------------------------------------------------
// Estado de una cancha en un rango
// ------------------------------------------------------------

/** Un rato libre dentro del rango consultado ("20:00" a "20:30"). */
export interface Rato {
  desde: string;
  hasta: string;
}

/**
 * Estado de la cancha en un rango (un turno). Las reservas no tienen por qué
 * coincidir con los turnos: si el rango está ocupado solo en parte, `libres`
 * dice qué ratos quedan libres (vacío: ocupado entero).
 */
export type EstadoCancha =
  | { tipo: "libre" }
  | { tipo: "reservada"; reserva: ReservaAgenda; libres: Rato[]; parcial: string | null; otras: number }
  | { tipo: "bloqueada"; bloqueo: BloqueoAgenda; libres: Rato[]; parcial: string | null }
  | { tipo: "cerrado"; motivo: string };

/** Ratos de [inicio, fin) que no tapa ningún intervalo. */
function ratosLibres(rango: { inicio: string; fin: string }, ocupados: { inicio: string; fin: string }[]): Rato[] {
  const ini = Date.parse(rango.inicio);
  const fin = Date.parse(rango.fin);
  const tramos = ocupados
    .map((o) => [Math.max(ini, Date.parse(o.inicio)), Math.min(fin, Date.parse(o.fin))] as const)
    .filter(([a, b]) => b > a)
    .sort((x, y) => x[0] - y[0]);
  const libres: Rato[] = [];
  let cursor = ini;
  for (const [a, b] of tramos) {
    if (a > cursor) libres.push({ desde: horaLocal(new Date(cursor).toISOString()), hasta: horaLocal(new Date(a).toISOString()) });
    cursor = Math.max(cursor, b);
  }
  if (cursor < fin) libres.push({ desde: horaLocal(new Date(cursor).toISOString()), hasta: horaLocal(new Date(fin).toISOString()) });
  return libres;
}

export function estadoEn(
  sede: Sede,
  cancha: Cancha,
  fecha: string,
  rango: { inicio: string; fin: string },
  agenda: Pick<Agenda, "reservas" | "bloqueos">
): EstadoCancha {
  if (!sede.activa) return { tipo: "cerrado", motivo: "Sede no habilitada" };
  if (!abiertaEl(sede, fecha)) return { tipo: "cerrado", motivo: "Cerrado ese día" };
  if (!cancha.activa) return { tipo: "cerrado", motivo: "Cancha no habilitada" };
  const reservas = agenda.reservas
    .filter((r) => r.cancha_id === cancha.id && seSolapan(r, rango))
    .sort((a, b) => Date.parse(a.inicio) - Date.parse(b.inicio));
  const bloqueos = agenda.bloqueos
    .filter((b) => (b.cancha_id === null || b.cancha_id === cancha.id) && seSolapan(b, rango))
    .sort((a, b) => Date.parse(a.inicio) - Date.parse(b.inicio));
  const libres = reservas.length || bloqueos.length ? ratosLibres(rango, [...reservas, ...bloqueos]) : [];
  const parcial = etiquetaParcial(libres, rango);
  if (reservas.length) return { tipo: "reservada", reserva: reservas[0], libres, parcial, otras: reservas.length - 1 };
  if (bloqueos.length) return { tipo: "bloqueada", bloqueo: bloqueos[0], libres, parcial };
  return { tipo: "libre" };
}

export function quienReserva(r: Pick<ReservaAgenda, "disciplina" | "motivo">): string {
  return r.disciplina ?? r.motivo ?? "Reservada";
}

/** "Libre hasta 20:30", "Libre desde 20:30" o "Libre a ratos" si el turno está ocupado en parte. */
export function etiquetaParcial(libres: Rato[], rango: { inicio: string; fin: string }): string | null {
  if (libres.length === 0) return null;
  if (libres.length === 1) {
    const [l] = libres;
    if (l.desde === horaLocal(rango.inicio)) return `Libre hasta ${l.hasta}`;
    if (l.hasta === horaLocal(rango.fin)) return `Libre desde ${l.desde}`;
    return `Libre ${l.desde}–${l.hasta}`;
  }
  return "Libre a ratos";
}

export function etiquetaEstado(e: EstadoCancha): string {
  switch (e.tipo) {
    case "libre":
      return "Libre";
    case "reservada":
      return e.parcial ?? (e.otras ? `${quienReserva(e.reserva)} +${e.otras}` : quienReserva(e.reserva));
    case "bloqueada":
      return e.parcial ?? TIPOS_BLOQUEO[e.bloqueo.tipo] ?? "Bloqueada";
    case "cerrado":
      return "Cerrado";
  }
}

/** "G1, hormigón, libre a las 20:00" */
export function descripcionAccesible(cancha: Cancha, e: EstadoCancha, hora: string): string {
  const sup = cancha.tipo === "gimnasio" ? "gimnasio" : (SUPERFICIES[cancha.superficie]?.nombre.toLowerCase() ?? "");
  const estado =
    e.tipo === "libre"
      ? "libre"
      : e.tipo === "reservada"
        ? `reservada por ${quienReserva(e.reserva)} de ${horaLocal(e.reserva.inicio)} a ${horaLocal(e.reserva.fin)}${libresTexto(e.libres)}`
        : e.tipo === "bloqueada"
          ? `bloqueada: ${e.bloqueo.motivo}${libresTexto(e.libres)}`
          : "cerrada";
  return `${cancha.codigo}, ${sup}, ${estado} a las ${hora}`;
}

function libresTexto(libres: Rato[]): string {
  return libres.length ? `; libre ${libres.map((l) => `de ${l.desde} a ${l.hasta}`).join(" y ")}` : "";
}
