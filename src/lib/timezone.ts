export const URUGUAY_TZ = "America/Montevideo";
const URUGUAY_OFFSET_HOURS = 3;

export function uruguayNowParts(): { year: number; month: number; day: number } {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: URUGUAY_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const [year, month, day] = fmt.format(new Date()).split("-").map(Number);
  return { year, month, day };
}

export function uruguayDayStartUTC(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day, URUGUAY_OFFSET_HOURS, 0, 0));
}

export function uruguayDateKey(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d) : d;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: URUGUAY_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/**
 * "YYYY-MM-DDTHH:mm" en hora de Montevideo (lo que da un input
 * datetime-local) → instante en ISO (UTC). Uruguay es UTC−3 fijo desde 2015.
 * Devuelve null si el valor no es una fecha y hora válida.
 */
export function uruguayLocalToISO(valor: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(valor.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, s] = m.map(Number);
  const ms = Date.UTC(y, mo - 1, d, h + URUGUAY_OFFSET_HOURS, mi, Number.isNaN(s) ? 0 : s);
  const fecha = new Date(ms);
  return Number.isNaN(fecha.getTime()) ? null : fecha.toISOString();
}

/** Instante → "YYYY-MM-DDTHH:mm" en hora de Montevideo (para un input datetime-local). */
export function isoToUruguayLocal(instante: string | Date): string {
  const ms = (typeof instante === "string" ? Date.parse(instante) : instante.getTime()) - URUGUAY_OFFSET_HOURS * 3600_000;
  return new Date(ms).toISOString().slice(0, 16);
}

/** Fecha y hora legible en Montevideo: "4 dic., 19:30". */
export function formatUruguayFechaHora(instante: string | Date): string {
  return new Intl.DateTimeFormat("es-UY", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: URUGUAY_TZ,
  }).format(typeof instante === "string" ? new Date(instante) : instante);
}
