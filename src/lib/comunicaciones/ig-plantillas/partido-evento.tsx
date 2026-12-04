import { z } from "zod";
import {
  ALTO_IG,
  ANCHO_IG,
  COLORES,
  FUENTES,
  definirPlantilla,
  tamanoSegunLargo,
  type RecursosPlantilla,
} from "./tipos";

export type PartidoEventoCampos = {
  categoria: string;
  titulo: string;
  fecha: string;
  hora: string;
  lugar: string;
  pie: string;
};

export type PartidoEventoProps = {
  campos: PartidoEventoCampos;
  recursos: RecursosPlantilla;
};

/** Anuncio de un partido o evento: bordó arriba con el título, banda amarilla con día y hora, lugar abajo. */
export function PartidoEvento({ campos, recursos }: PartidoEventoProps) {
  const titulo = campos.titulo.toUpperCase();
  const tamanoTitulo = tamanoSegunLargo(titulo, [[12, 128], [20, 104], [30, 86], [44, 70]], 58);
  return (
    <div
      style={{
        width: ANCHO_IG,
        height: ALTO_IG,
        display: "flex",
        flexDirection: "column",
        backgroundColor: COLORES.fondo,
        fontFamily: FUENTES.cuerpo,
        color: COLORES.texto,
      }}
    >
      {/* Bloque bordó */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          height: 760,
          padding: "64px 72px 56px 72px",
          backgroundColor: COLORES.bordo,
          backgroundImage: `linear-gradient(160deg, #8f1a44 0%, ${COLORES.bordo} 40%, ${COLORES.bordoOscuro} 100%)`,
          color: COLORES.blanco,
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- lo dibuja Satori */}
        <img
          src={recursos.escudo}
          width={640}
          height={640}
          style={{ position: "absolute", right: -170, top: 60, opacity: 0.08, objectFit: "contain" }}
        />
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- lo dibuja Satori */}
          <img src={recursos.escudo} width={92} height={92} style={{ objectFit: "contain" }} />
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 30, fontWeight: 700, letterSpacing: 1 }}>Club Seminario</span>
            {campos.categoria ? (
              <span style={{ fontSize: 24, fontWeight: 500, letterSpacing: 5, color: COLORES.amarillo }}>
                {campos.categoria.toUpperCase()}
              </span>
            ) : null}
          </div>
        </div>
        <span
          style={{
            fontFamily: FUENTES.display,
            fontSize: tamanoTitulo,
            fontWeight: 700,
            lineHeight: 0.95,
            letterSpacing: 1.5,
            wordSpacing: 8,
            maxWidth: 936,
          }}
        >
          {titulo}
        </span>
      </div>

      {/* Banda amarilla: día y hora */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 32,
          padding: "0 72px",
          height: 230,
          backgroundColor: COLORES.amarillo,
          color: COLORES.bordoOscuro,
        }}
      >
        <span
          style={{
            fontFamily: FUENTES.display,
            fontSize: tamanoSegunLargo(campos.fecha, [[16, 64], [26, 52]], 44),
            fontWeight: 600,
            lineHeight: 1.05,
            letterSpacing: 0.5,
            wordSpacing: 4,
            maxWidth: 640,
          }}
        >
          {campos.fecha}
        </span>
        {campos.hora ? (
          <span style={{ fontFamily: FUENTES.display, fontSize: 104, fontWeight: 700, lineHeight: 1 }}>
            {campos.hora}
          </span>
        ) : null}
      </div>

      {/* Lugar y pie */}
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flexGrow: 1, padding: "52px 72px 52px 72px" }}>
        {campos.lugar ? (
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 24, fontWeight: 500, letterSpacing: 5, color: COLORES.textoSuave }}>LUGAR</span>
            <span style={{ fontSize: 46, fontWeight: 700, color: COLORES.bordo, marginTop: 6, maxWidth: 936 }}>
              {campos.lugar}
            </span>
          </div>
        ) : (
          <div style={{ display: "flex" }} />
        )}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontSize: 26, fontWeight: 500, letterSpacing: 2, color: COLORES.textoSuave }}>{campos.pie}</span>
          <div style={{ display: "flex", gap: 10 }}>
            <div style={{ display: "flex", width: 60, height: 12, borderRadius: 999, backgroundColor: COLORES.bordo }} />
            <div style={{ display: "flex", width: 24, height: 12, borderRadius: 999, backgroundColor: COLORES.amarillo }} />
          </div>
        </div>
      </div>
    </div>
  );
}

export const partidoEvento = definirPlantilla<PartidoEventoCampos>({
  clave: "partido_evento",
  nombre: "Partido / evento",
  descripcion: "Anuncio de un partido o evento del club: título grande, día, hora y lugar.",
  tipo: "libre",
  campos: [
    { clave: "categoria", etiqueta: "Deporte o categoría", max: 40, defecto: "", placeholder: "Ej.: Rugby · Primera" },
    { clave: "titulo", etiqueta: "Título", max: 50, defecto: "", placeholder: "Ej.: Seminario vs. Old Boys", requerido: true },
    { clave: "fecha", etiqueta: "Día", max: 34, defecto: "", placeholder: "Ej.: Sábado 14 de diciembre", requerido: true },
    { clave: "hora", etiqueta: "Hora", max: 8, defecto: "", placeholder: "Ej.: 15:30" },
    { clave: "lugar", etiqueta: "Lugar", max: 60, defecto: "", placeholder: "Ej.: Cancha del club, Carrasco" },
    { clave: "pie", etiqueta: "Pie", max: 40, defecto: "@clubseminario", requerido: true },
  ],
  schema: z.object({
    categoria: z.string().trim().max(40, "La categoría tiene hasta 40 caracteres").default(""),
    titulo: z.string().trim().min(1, "Falta el título").max(50, "El título tiene hasta 50 caracteres"),
    fecha: z.string().trim().min(1, "Falta el día").max(34, "El día tiene hasta 34 caracteres"),
    hora: z.string().trim().max(8, "La hora tiene hasta 8 caracteres").default(""),
    lugar: z.string().trim().max(60, "El lugar tiene hasta 60 caracteres").default(""),
    pie: z.string().trim().min(1, "Falta el pie").max(40, "El pie tiene hasta 40 caracteres").default("@clubseminario"),
  }),
  altText: (c) =>
    [c.titulo, [c.fecha, c.hora].filter(Boolean).join(", "), c.lugar].filter(Boolean).join(". ") + ". Club Seminario.",
  caption: (c) => {
    const cuando = [c.fecha, c.hora ? `${c.hora} h` : ""].filter(Boolean).join(", ");
    const lineas = [[c.categoria, c.titulo].filter(Boolean).join(" · "), cuando, c.lugar ? `Lugar: ${c.lugar}` : ""];
    return [...lineas.filter(Boolean), "", "¡Te esperamos! #ClubSeminario"].join("\n");
  },
  render: (props) => <PartidoEvento {...props} />,
});
