import { z } from "zod";
import { FotoProducto, Filete, Marca } from "./comunes";
import {
  ALTO_IG,
  ANCHO_IG,
  COLORES,
  FONDOS,
  FUENTES,
  MARGEN,
  ROTULO,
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

/**
 * El hero de la tienda hecho pieza: bordó con la luz dorada abajo, titular
 * enorme en blanco, el producto en una tarjeta y el precio en dorado.
 */
export function Lanzamiento({ campos, producto, recursos }: LanzamientoProps) {
  const titular = campos.titular.toUpperCase();
  const tamanoTitular = tamanoSegunLargo(titular, [[10, 128], [16, 104], [24, 84]], 70);
  const tamanoNombre = tamanoSegunLargo(producto.nombre, [[22, 40], [36, 34]], 30);
  const hayPrecioSocio = producto.precioSocio !== null && producto.precioSocio < producto.precio;
  return (
    <div
      style={{
        width: ANCHO_IG,
        height: ALTO_IG,
        display: "flex",
        flexDirection: "column",
        padding: `72px ${MARGEN}px 64px ${MARGEN}px`,
        backgroundColor: COLORES.bordo,
        backgroundImage: FONDOS.hero,
        fontFamily: FUENTES.cuerpo,
        color: COLORES.blanco,
      }}
    >
      <Marca escudo={recursos.escudo} color="rgba(255,255,255,0.78)" derecha="Tienda" colorDerecha={COLORES.amarillo} />

      {/* Titular */}
      <div style={{ display: "flex", flexDirection: "column", marginTop: 64 }}>
        <span
          style={{
            fontFamily: FUENTES.display,
            fontSize: tamanoTitular,
            fontWeight: 600,
            lineHeight: 0.92,
            letterSpacing: tamanoTitular * 0.04,
            wordSpacing: 8,
            maxWidth: 920,
          }}
        >
          {titular}
        </span>
        {campos.bajada ? (
          <span style={{ fontSize: 30, fontWeight: 500, lineHeight: 1.35, marginTop: 22, color: "rgba(255,255,255,0.74)", maxWidth: 820 }}>
            {campos.bajada}
          </span>
        ) : null}
      </div>

      {/* Producto */}
      <div style={{ display: "flex", marginTop: 52 }}>
        <FotoProducto imagen={producto.imagen} escudo={recursos.escudo} ancho={920} alto={campos.bajada ? 650 : 720} />
      </div>

      {/* Nombre y precio */}
      <div style={{ display: "flex", flexGrow: 1, alignItems: "center", justifyContent: "space-between", gap: 32 }}>
        <span
          style={{
            fontFamily: FUENTES.display,
            fontSize: tamanoNombre,
            fontWeight: 600,
            lineHeight: 1.08,
            letterSpacing: 0.5,
            maxWidth: 520,
          }}
        >
          {producto.nombre}
        </span>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
          <span style={{ fontFamily: FUENTES.display, fontSize: 64, fontWeight: 600, lineHeight: 1, color: COLORES.amarillo }}>
            {formatoPrecio(producto.precio, producto.moneda)}
          </span>
          {hayPrecioSocio ? (
            <span style={{ ...ROTULO, fontSize: 18, color: "rgba(255,255,255,0.7)", marginTop: 12 }}>
              {`Socios ${formatoPrecio(producto.precioSocio!, producto.moneda)}`}
            </span>
          ) : null}
        </div>
      </div>

      {/* Pie */}
      <div style={{ display: "flex", flexDirection: "column" }}>
        <Filete color="rgba(255,255,255,0.18)" />
        <span style={{ ...ROTULO, fontSize: 18, color: "rgba(255,255,255,0.6)", marginTop: 22 }}>{campos.pie}</span>
      </div>
    </div>
  );
}

export const lanzamiento = definirPlantilla<LanzamientoCampos>({
  clave: "lanzamiento",
  nombre: "Lanzamiento",
  descripcion: "Como el hero de la tienda: bordó con luz dorada, titular grande, el producto y el precio.",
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
