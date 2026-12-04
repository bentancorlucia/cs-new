/**
 * Períodos de las métricas de Instagram. Fechas YYYY-MM-DD del calendario
 * de Montevideo (UTC-3 todo el año). Los períodos terminan ayer: el sync
 * guarda las métricas de cuenta de días completos.
 */

export type Periodo = "7d" | "28d" | "mes";

export const PERIODOS: { valor: Periodo; etiqueta: string }[] = [
  { valor: "7d", etiqueta: "Últimos 7 días" },
  { valor: "28d", etiqueta: "Últimos 28 días" },
  { valor: "mes", etiqueta: "Mes anterior" },
];

export const PERIODO_DEFECTO: Periodo = "28d";

/** Meta tarda hasta 48 h en completar las métricas de un día. */
export const DIAS_INCOMPLETOS = 2;

export const OFFSET_UY = "-03:00";

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export function esPeriodo(v: unknown): v is Periodo {
  return v === "7d" || v === "28d" || v === "mes";
}

/** Fecha (YYYY-MM-DD) en Montevideo. */
export function fechaUy(d: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Montevideo" }).format(d);
}

export function sumarDias(fecha: string, dias: number) {
  return new Date(Date.parse(`${fecha}T00:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);
}

/** Instante (ISO) en que empieza ese día en Montevideo. */
export function inicioDiaIso(fecha: string) {
  return new Date(`${fecha}T00:00:00${OFFSET_UY}`).toISOString();
}

export type Rango = { desde: string; hasta: string; dias: string[] };

export function rangoPeriodo(periodo: Periodo, hoy: string): Rango {
  let desde: string;
  let hasta: string;
  if (periodo === "mes") {
    const [a, m] = hoy.split("-").map(Number);
    const primero = `${a}-${String(m).padStart(2, "0")}-01`;
    hasta = sumarDias(primero, -1);
    desde = `${hasta.slice(0, 7)}-01`;
  } else {
    hasta = sumarDias(hoy, -1);
    desde = sumarDias(hoy, periodo === "7d" ? -7 : -28);
  }
  const dias: string[] = [];
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) dias.push(f);
  return { desde, hasta, dias };
}

function partes(fecha: string) {
  const [a, m, d] = fecha.split("-").map(Number);
  return { a, mes: MESES[m - 1], d };
}

/** "3 nov" */
export function fechaCorta(fecha: string) {
  const p = partes(fecha);
  return `${p.d} ${p.mes}`;
}

/** "3 nov 2026" */
export function fechaLarga(fecha: string) {
  const p = partes(fecha);
  return `${p.d} ${p.mes} ${p.a}`;
}

/** "1 al 28 nov 2026", "25 oct al 21 nov 2026", "28 dic 2025 al 3 ene 2026". */
export function etiquetaRango(desde: string, hasta: string) {
  if (desde === hasta) return fechaLarga(desde);
  const a = partes(desde);
  const b = partes(hasta);
  if (a.a !== b.a) return `${fechaLarga(desde)} al ${fechaLarga(hasta)}`;
  if (a.mes !== b.mes) return `${a.d} ${a.mes} al ${b.d} ${b.mes} ${b.a}`;
  return `${a.d} al ${b.d} ${b.mes} ${b.a}`;
}

/** Primer día del rango que puede estar incompleto, o null si el rango ya está completo. */
export function inicioIncompleto(rango: Rango, hoy: string) {
  const limite = sumarDias(hoy, -DIAS_INCOMPLETOS);
  if (rango.hasta < limite) return null;
  return limite < rango.desde ? rango.desde : limite;
}
