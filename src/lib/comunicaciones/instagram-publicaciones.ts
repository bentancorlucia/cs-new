/**
 * Estado de una publicación de Instagram tal como lo ve la pantalla. "En
 * espera" no es un estado de la base: es una aprobada cuya hora ya llegó
 * pero que el cron no publica (interruptor apagado o la cuenta sin
 * instagram_content_publish). Cuando se habilita, sale sola.
 */

export const PERMISO_PUBLICAR_IG = "instagram_content_publish";

export type PublicacionIg = {
  id: string;
  cuenta_id: string;
  tipo: string;
  caption: string;
  imagenes: string[];
  alt_text: string | null;
  origen: string;
  plantilla: string | null;
  estado: string;
  programada_para: string | null;
  permalink: string | null;
  error: string | null;
  intentos: number;
  aprobado_at: string | null;
  publicada_at: string | null;
  created_at: string;
};

export type GrupoIg = "borradores" | "programadas" | "en_espera" | "publicadas" | "fallidas" | "canceladas";

export const GRUPOS_IG: { valor: GrupoIg; etiqueta: string }[] = [
  { valor: "borradores", etiqueta: "Borradores" },
  { valor: "programadas", etiqueta: "Programadas" },
  { valor: "en_espera", etiqueta: "En espera" },
  { valor: "publicadas", etiqueta: "Publicadas" },
  { valor: "fallidas", etiqueta: "Fallidas" },
  { valor: "canceladas", etiqueta: "Canceladas" },
];

export function grupoIg(p: Pick<PublicacionIg, "estado" | "programada_para">, ahoraMs: number): GrupoIg {
  switch (p.estado) {
    case "borrador":
      return "borradores";
    case "aprobada":
      return p.programada_para && Date.parse(p.programada_para) > ahoraMs ? "programadas" : "en_espera";
    case "publicando":
      return "en_espera";
    case "publicada":
      return "publicadas";
    case "fallida":
      return "fallidas";
    default:
      return "canceladas";
  }
}

export type MotivoEspera = { clave: "interruptor" | "permiso"; texto: string };

/**
 * Por qué lo aprobado no sale (vacío = se publica en la próxima corrida del
 * cron, cada 10 minutos).
 */
export function motivosEspera(permisosCuenta: string[], publicacionHabilitada: boolean): MotivoEspera[] {
  const motivos: MotivoEspera[] = [];
  if (!publicacionHabilitada) {
    motivos.push({
      clave: "interruptor",
      texto: "El interruptor está apagado (INSTAGRAM_PUBLICACION_HABILITADA no es «true»).",
    });
  }
  if (!permisosCuenta.includes(PERMISO_PUBLICAR_IG)) {
    motivos.push({
      clave: "permiso",
      texto: `La cuenta no tiene el permiso ${PERMISO_PUBLICAR_IG}: hay que volver a conectarla con una configuración de Meta que lo incluya.`,
    });
  }
  return motivos;
}
