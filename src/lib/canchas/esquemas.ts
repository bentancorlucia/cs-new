import { z } from "zod";
import { DURACION_MINIMA_MIN, LISTA_DEPORTES, PASO_RESERVA_MIN, aMinutos, esFecha } from "@/lib/canchas/modelo";

/**
 * Validación de los formularios de canchas (cliente y Server Actions). Las
 * reglas de fondo (horario, superposición, bloqueos) las aplica la base.
 */

const fecha = z.string().refine(esFecha, "Fecha inválida");
const hora = z.string().regex(/^([01]\d|2[0-4]):[0-5]\d$/, "Hora inválida");
const texto = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres`)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));
const dias = z
  .array(z.number().int().min(1).max(7))
  .min(1, "Elegí al menos un día")
  .transform((d) => [...new Set(d)].sort());
const disciplina = z.number().int().positive().nullable();

/** Reservas: en pasos de 15 minutos y de al menos 30 (lo mismo que exige la base). */
const enPasos = (v: { desde: string; hasta: string }) =>
  aMinutos(v.desde) % PASO_RESERVA_MIN === 0 && aMinutos(v.hasta) % PASO_RESERVA_MIN === 0;
const dura = (v: { desde: string; hasta: string }) => aMinutos(v.hasta) - aMinutos(v.desde) >= DURACION_MINIMA_MIN;
const MENSAJE_PASOS = "Elegí horas en punto, y cuarto, y media o menos cuarto";
const MENSAJE_DURA = `La reserva dura al menos ${DURACION_MINIMA_MIN} minutos`;

export const reservaSchema = z
  .object({
    cancha: z.uuid(),
    fecha,
    desde: hora,
    hasta: hora,
    disciplina,
    motivo: texto(120),
    notas: texto(500),
  })
  .refine((v) => v.hasta > v.desde, { message: "El fin tiene que ser posterior al inicio", path: ["hasta"] })
  .refine(enPasos, { message: MENSAJE_PASOS, path: ["desde"] })
  .refine(dura, { message: MENSAJE_DURA, path: ["hasta"] })
  .refine((v) => v.disciplina !== null || !!v.motivo, { message: "Indicá la disciplina o el motivo", path: ["motivo"] });
export type ReservaInput = z.input<typeof reservaSchema>;

export const serieSchema = z
  .object({
    cancha: z.uuid(),
    dias,
    desde: hora,
    hasta: hora,
    fechaDesde: fecha,
    fechaHasta: fecha,
    disciplina,
    motivo: texto(120),
    notas: texto(500),
    omitirConflictos: z.boolean().default(false),
  })
  .refine((v) => v.hasta > v.desde, { message: "El fin tiene que ser posterior al inicio", path: ["hasta"] })
  .refine(enPasos, { message: MENSAJE_PASOS, path: ["desde"] })
  .refine(dura, { message: MENSAJE_DURA, path: ["hasta"] })
  .refine((v) => v.fechaHasta >= v.fechaDesde, { message: "La fecha final es anterior a la inicial", path: ["fechaHasta"] })
  .refine((v) => v.disciplina !== null || !!v.motivo, { message: "Indicá la disciplina o el motivo", path: ["motivo"] });
export type SerieInput = z.input<typeof serieSchema>;

export const previaSerieSchema = z.object({
  cancha: z.uuid(),
  dias,
  desde: hora,
  hasta: hora,
  fechaDesde: fecha,
  fechaHasta: fecha,
});

export const cancelarReservaSchema = z.object({ reserva: z.uuid(), motivo: texto(200) });
export const cancelarSerieSchema = z.object({ serie: z.uuid(), desde: fecha, motivo: texto(200) });

export const TIPOS_BLOQUEO_VALIDOS = ["colegio", "mantenimiento", "evento", "otro"] as const;

export const bloqueoSchema = z
  .object({
    sede: z.uuid(),
    cancha: z.uuid().nullable(),
    fechaDesde: fecha,
    fechaHasta: fecha,
    desde: hora,
    hasta: hora,
    tipo: z.enum(TIPOS_BLOQUEO_VALIDOS),
    motivo: z.string().trim().min(1, "Escribí el motivo").max(120),
    cancelarConflictos: z.boolean().default(false),
  })
  .refine((v) => `${v.fechaHasta}T${v.hasta}` > `${v.fechaDesde}T${v.desde}`, {
    message: "El fin tiene que ser posterior al inicio",
    path: ["hasta"],
  });
export type BloqueoInput = z.input<typeof bloqueoSchema>;

export const bloqueoRecurrenteSchema = z
  .object({
    sede: z.uuid(),
    cancha: z.uuid().nullable(),
    dias,
    desde: hora,
    hasta: hora,
    vigenciaDesde: fecha,
    vigenciaHasta: fecha.nullable(),
    tipo: z.enum(TIPOS_BLOQUEO_VALIDOS),
    motivo: z.string().trim().min(1, "Escribí el motivo").max(120),
    cancelarConflictos: z.boolean().default(false),
  })
  .refine((v) => v.hasta > v.desde, { message: "El fin tiene que ser posterior al inicio", path: ["hasta"] })
  .refine((v) => !v.vigenciaHasta || v.vigenciaHasta >= v.vigenciaDesde, {
    message: "La vigencia termina antes de empezar",
    path: ["vigenciaHasta"],
  });
export type BloqueoRecurrenteInput = z.input<typeof bloqueoRecurrenteSchema>;

export const canchaSchema = z.object({
  id: z.uuid().nullable(),
  sede_id: z.uuid(),
  codigo: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9][A-Z0-9-]{0,11}$/, "Código: letras, números o guion (hasta 12)"),
  nombre: z.string().trim().min(1, "Escribí el nombre").max(60),
  tipo: z.enum(["cancha", "gimnasio"]),
  superficie: z.enum(["pasto_sintetico", "hormigon", "parquet", "goma", "otro"]),
  cubierta: z.boolean(),
  deportes: z.array(z.enum(LISTA_DEPORTES as [string, ...string[]])),
  equipamiento: z.array(z.string().trim().min(1).max(40)).max(12),
  notas: texto(300),
  orden: z.number().int().min(0).max(999),
  activa: z.boolean(),
});
export type CanchaInput = z.input<typeof canchaSchema>;

const planoElemento = z.object({
  tipo: z.enum(["cancha", "zona", "etiqueta", "escalera"]),
  codigo: z.string().trim().min(1).optional(),
  texto: z.string().trim().min(1).optional(),
  /** -1: subsuelo (debajo de la planta, mismas x/y). */
  nivel: z.number().int().min(-1).max(0).optional(),
  x: z.number(),
  y: z.number(),
  w: z.number().positive(),
  h: z.number().positive(),
});

export const planoSchema = z
  .object({
    viewBox: z.string().regex(/^0 0 [1-9]\d{1,4} [1-9]\d{1,4}$/, 'viewBox: "0 0 ancho alto"'),
    elementos: z.array(planoElemento),
  })
  .superRefine((p, ctx) => {
    p.elementos.forEach((e, i) => {
      if (e.tipo === "cancha" && !e.codigo) ctx.addIssue({ code: "custom", message: `Elemento ${i + 1}: la cancha necesita "codigo"` });
      if (e.tipo === "etiqueta" && !e.texto) ctx.addIssue({ code: "custom", message: `Elemento ${i + 1}: la etiqueta necesita "texto"` });
    });
  });

/** Valida el JSON del editor del plano. */
export function parsearPlano(textoJson: string): { ok: true; plano: z.infer<typeof planoSchema> } | { ok: false; error: string } {
  let crudo: unknown;
  try {
    crudo = JSON.parse(textoJson);
  } catch {
    return { ok: false, error: "No es un JSON válido" };
  }
  const p = planoSchema.safeParse(crudo);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Plano inválido" };
  return { ok: true, plano: p.data };
}

export const sedeSchema = z
  .object({
    id: z.uuid().nullable(),
    nombre: z.string().trim().min(1, "Escribí el nombre").max(80),
    direccion: texto(160),
    hora_apertura: hora,
    hora_cierre: hora,
    duracion_turno_min: z.number().int().min(15).max(240),
    dias_habiles: dias,
    plano: z.string(),
    orden: z.number().int().min(0).max(999),
    activa: z.boolean(),
  })
  .refine((v) => v.hora_cierre > v.hora_apertura, { message: "El cierre tiene que ser después de la apertura", path: ["hora_cierre"] })
  .refine(
    (v) => {
      const [ha, ma] = v.hora_apertura.split(":").map(Number);
      const [hc, mc] = v.hora_cierre.split(":").map(Number);
      return (hc * 60 + mc - (ha * 60 + ma)) % v.duracion_turno_min === 0;
    },
    { message: "El horario tiene que dividirse en turnos enteros", path: ["duracion_turno_min"] }
  );
export type SedeInput = z.input<typeof sedeSchema>;
