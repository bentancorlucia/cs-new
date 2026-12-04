import { z } from "zod";
import {
  ALTO_IG,
  ANCHO_IG,
  COLORES,
  FUENTES,
  definirPlantilla,
  formatoPrecio,
  tamanoSegunLargo,
  type ProductoPlantilla,
  type RecursosPlantilla,
} from "./tipos";
import { captionProductos } from "../instagram-caption";

export type LanzamientoCampos = {
  titular: string;
  bajada: string;
  pie: string;
};

export type LanzamientoProps = {
  campos: LanzamientoCampos;
  producto: ProductoPlantilla;
  recursos: RecursosPlantilla;
};

/** Fondo bordó con un titular grande en amarillo, el producto en una tarjeta clara y el precio. */
export function Lanzamiento({ campos, producto, recursos }: LanzamientoProps) {
  const titular = campos.titular.toUpperCase();
  const tamanoTitular = tamanoSegunLargo(titular, [[10, 150], [16, 116], [24, 92]], 76);
  const tamanoNombre = tamanoSegunLargo(producto.nombre, [[20, 52], [34, 44]], 38);
  return (
    <div
      style={{
        width: ANCHO_IG,
        height: ALTO_IG,
        display: "flex",
        flexDirection: "column",
        backgroundColor: COLORES.bordo,
        backgroundImage: `radial-gradient(circle at 85% 10%, #8f1a44 0%, ${COLORES.bordo} 45%, ${COLORES.bordoOscuro} 100%)`,
        fontFamily: FUENTES.cuerpo,
        color: COLORES.blanco,
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Escudo de fondo */}
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- lo dibuja Satori */}
      <img
        src={recursos.escudo}
        width={720}
        height={720}
        style={{ position: "absolute", right: -220, bottom: -160, opacity: 0.07, objectFit: "contain" }}
      />

      {/* Encabezado */}
      <div style={{ display: "flex", alignItems: "center", gap: 18, padding: "56px 72px 0 72px" }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- lo dibuja Satori */}
        <img src={recursos.escudo} width={70} height={70} style={{ objectFit: "contain" }} />
        <span style={{ fontSize: 24, fontWeight: 700, letterSpacing: 6, color: COLORES.amarillo }}>
          CLUB SEMINARIO · TIENDA
        </span>
      </div>

      {/* Titular */}
      <div style={{ display: "flex", flexDirection: "column", padding: "34px 72px 0 72px" }}>
        <span
          style={{
            fontFamily: FUENTES.display,
            fontSize: tamanoTitular,
            fontWeight: 700,
            lineHeight: 0.92,
            letterSpacing: 1,
            wordSpacing: 10,
            color: COLORES.amarillo,
            maxWidth: 936,
          }}
        >
          {titular}
        </span>
        {campos.bajada ? (
          <span style={{ fontSize: 34, fontWeight: 500, marginTop: 18, color: "#f4dfe6", maxWidth: 900 }}>
            {campos.bajada}
          </span>
        ) : null}
      </div>

      {/* Producto */}
      <div
        style={{
          display: "flex",
          margin: "40px 72px 0 72px",
          flexGrow: 1,
          borderRadius: 44,
          backgroundColor: COLORES.fondo,
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          boxShadow: "0 30px 60px rgba(0,0,0,0.35)",
        }}
      >
        {producto.imagen ? (
          // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- lo dibuja Satori
          <img src={producto.imagen} width={936} height={600} style={{ objectFit: "contain", width: 936, height: 600 }} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- lo dibuja Satori
          <img src={recursos.escudo} width={300} height={300} style={{ objectFit: "contain", opacity: 0.2 }} />
        )}
      </div>

      {/* Nombre, precio y pie */}
      <div
        style={{
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: 24,
          padding: "34px 72px 0 72px",
        }}
      >
        <span
          style={{
            fontFamily: FUENTES.display,
            fontSize: tamanoNombre,
            fontWeight: 600,
            lineHeight: 1.05,
            letterSpacing: 0.5,
            wordSpacing: 4,
            maxWidth: 600,
          }}
        >
          {producto.nombre}
        </span>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
          <span style={{ fontFamily: FUENTES.display, fontSize: 70, fontWeight: 700, lineHeight: 1 }}>
            {formatoPrecio(producto.precio, producto.moneda)}
          </span>
          {producto.precioSocio !== null && producto.precioSocio < producto.precio ? (
            <span style={{ fontSize: 28, fontWeight: 700, color: COLORES.amarillo, marginTop: 8 }}>
              {`Socios ${formatoPrecio(producto.precioSocio, producto.moneda)}`}
            </span>
          ) : null}
        </div>
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          margin: "30px 72px 52px 72px",
          paddingTop: 22,
          borderTop: "2px solid rgba(247,182,67,0.5)",
          fontSize: 26,
          fontWeight: 500,
          letterSpacing: 2,
        }}
      >
        <span>{campos.pie}</span>
        <div style={{ display: "flex", width: 90, height: 10, borderRadius: 999, backgroundColor: COLORES.amarillo }} />
      </div>
    </div>
  );
}

export const lanzamiento = definirPlantilla<LanzamientoCampos>({
  clave: "lanzamiento",
  nombre: "Lanzamiento",
  descripcion: "Fondo bordó con un titular grande en amarillo, el producto destacado y el precio.",
  tipo: "producto",
  campos: [
    { clave: "titular", etiqueta: "Titular", max: 30, defecto: "Ya disponible", requerido: true },
    {
      clave: "bajada",
      etiqueta: "Bajada",
      max: 70,
      defecto: "",
      placeholder: "Ej.: Edición limitada · Desde el 15 de diciembre",
    },
    { clave: "pie", etiqueta: "Pie", max: 40, defecto: "clubseminario.com.uy/tienda", requerido: true },
  ],
  schema: z.object({
    titular: z.string().trim().min(1, "Falta el titular").max(30, "El titular tiene hasta 30 caracteres").default("Ya disponible"),
    bajada: z.string().trim().max(70, "La bajada tiene hasta 70 caracteres").default(""),
    pie: z.string().trim().min(1, "Falta el pie").max(40, "El pie tiene hasta 40 caracteres").default("clubseminario.com.uy/tienda"),
  }),
  altText: (campos, producto) =>
    producto
      ? `${campos.titular}: ${producto.nombre} en la tienda de Club Seminario, a ${formatoPrecio(producto.precio, producto.moneda)}.`
      : `${campos.titular} en la tienda de Club Seminario.`,
  caption: (campos, productos) =>
    captionProductos(productos, [campos.titular, campos.bajada].filter(Boolean).join(" · ") || "Ya disponible"),
  render: (props) => <Lanzamiento {...props} />,
});
