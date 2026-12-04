import { z } from "zod";
import { Filete, Marca } from "./comunes";
import {
  ALTO_IG,
  ANCHO_IG,
  COLORES,
  FONDOS,
  FUENTES,
  MARGEN,
  ROTULO,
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

/** Un dato de la ficha (día, hora, lugar): rótulo chico y el valor debajo. */
function Dato({ rotulo, valor, tamano }: { rotulo: string; valor: string; tamano: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <span style={{ ...ROTULO, fontSize: 18, color: "rgba(255,255,255,0.5)" }}>{rotulo}</span>
      <span
        style={{
          fontFamily: FUENTES.display,
          fontSize: tamano,
          fontWeight: 600,
          lineHeight: 1.05,
          letterSpacing: 0.5,
          wordSpacing: 4,
          marginTop: 12,
        }}
      >
        {valor}
      </span>
    </div>
  );
}

/**
 * Afiche de noche: casi negro bordó con la luz dorada subiendo desde abajo,
 * título enorme en blanco y una ficha limpia con día, hora y lugar.
 */
export function PartidoEvento({ campos, recursos }: PartidoEventoProps) {
  const titulo = campos.titulo.toUpperCase();
  const partes = titulo.split(/\s+VS\.?\s+/);
  const equipos = partes.length === 2 && partes[0] && partes[1] ? (partes as [string, string]) : null;
  // Con dos equipos manda el nombre más largo (van en líneas separadas).
  const tamanoTitulo = equipos
    ? tamanoSegunLargo(equipos[0].length >= equipos[1].length ? equipos[0] : equipos[1], [[9, 136], [12, 112], [16, 92], [22, 72]], 60)
    : tamanoSegunLargo(titulo, [[12, 132], [20, 108], [30, 88], [44, 72]], 60);
  const estiloTitulo = {
    fontFamily: FUENTES.display,
    fontSize: tamanoTitulo,
    fontWeight: 600,
    lineHeight: 0.92,
    letterSpacing: tamanoTitulo * 0.04,
    wordSpacing: 8,
    maxWidth: 920,
  } as const;
  const tamanoFecha = tamanoSegunLargo(campos.fecha, [[18, 46], [26, 40]], 34);
  return (
    <div
      style={{
        width: ANCHO_IG,
        height: ALTO_IG,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: `72px ${MARGEN}px 64px ${MARGEN}px`,
        backgroundColor: "#1c020b",
        backgroundImage: FONDOS.noche,
        fontFamily: FUENTES.cuerpo,
        color: COLORES.blanco,
      }}
    >
      <Marca
        escudo={recursos.escudo}
        color="rgba(255,255,255,0.78)"
        derecha={campos.categoria || undefined}
        colorDerecha={COLORES.amarillo}
      />

      <div style={{ display: "flex", flexDirection: "column", gap: 72 }}>
        {/* Título: si es un partido ("A vs. B"), un equipo por línea con el "vs" chico en dorado */}
        {equipos ? (
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={estiloTitulo}>{equipos[0]}</span>
            <span
              style={{
                fontFamily: FUENTES.display,
                fontSize: Math.round(tamanoTitulo * 0.42),
                fontWeight: 600,
                letterSpacing: 2,
                color: COLORES.amarillo,
                margin: `${Math.round(tamanoTitulo * 0.12)}px 0`,
              }}
            >
              vs
            </span>
            <span style={estiloTitulo}>{equipos[1]}</span>
          </div>
        ) : (
          <span style={estiloTitulo}>{titulo}</span>
        )}

        {/* Ficha */}
        <div style={{ display: "flex", flexDirection: "column" }}>
          <Filete color="rgba(255,255,255,0.2)" />
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 40,
              marginTop: 36,
            }}
          >
            <Dato rotulo="Día" valor={campos.fecha} tamano={tamanoFecha} />
            {campos.hora ? (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "flex-end",
                }}
              >
                <span
                  style={{
                    ...ROTULO,
                    fontSize: 18,
                    color: "rgba(255,255,255,0.5)",
                  }}
                >
                  Hora
                </span>
                <span
                  style={{
                    fontFamily: FUENTES.display,
                    fontSize: 46,
                    fontWeight: 600,
                    lineHeight: 1.05,
                    marginTop: 12,
                    color: COLORES.amarillo,
                  }}
                >
                  {campos.hora}
                </span>
              </div>
            ) : null}
          </div>
          {campos.lugar ? (
            <div style={{ display: "flex", marginTop: 40 }}>
              <Dato rotulo="Lugar" valor={campos.lugar} tamano={campos.lugar.length > 34 ? 32 : 38} />
            </div>
          ) : null}
          <div style={{ display: "flex", marginTop: 48 }}>
            <Filete color="rgba(255,255,255,0.2)" />
          </div>
          <span
            style={{
              ...ROTULO,
              fontSize: 18,
              color: "rgba(255,255,255,0.6)",
              marginTop: 22,
            }}
          >
            {campos.pie}
          </span>
        </div>
      </div>
    </div>
  );
}

export const partidoEvento = definirPlantilla<PartidoEventoCampos>({
  clave: "partido_evento",
  nombre: "Partido / evento",
  descripcion: "Afiche de noche con luz dorada: título grande, día, hora y lugar.",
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
