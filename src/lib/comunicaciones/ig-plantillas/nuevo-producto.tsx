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

export type NuevoProductoCampos = {
  etiqueta: string;
  pie: string;
};

export type NuevoProductoProps = {
  campos: NuevoProductoCampos;
  producto: ProductoPlantilla;
  recursos: RecursosPlantilla;
};

/**
 * Versión clara del hero: crema con un resplandor dorado y otro rosado, la
 * foto grande en una tarjeta blanca y, abajo, nombre y precio en bordó.
 */
export function NuevoProducto({ campos, producto, recursos }: NuevoProductoProps) {
  const nombre = producto.nombre.toUpperCase();
  const tamanoNombre = tamanoSegunLargo(nombre, [[14, 76], [22, 64], [32, 54], [44, 46]], 40);
  const hayPrecioSocio = producto.precioSocio !== null && producto.precioSocio < producto.precio;
  return (
    <div
      style={{
        width: ANCHO_IG,
        height: ALTO_IG,
        display: "flex",
        flexDirection: "column",
        padding: `72px ${MARGEN}px 64px ${MARGEN}px`,
        backgroundColor: COLORES.fondo,
        backgroundImage: FONDOS.claro,
        fontFamily: FUENTES.cuerpo,
        color: COLORES.texto,
      }}
    >
      <Marca escudo={recursos.escudo} color={COLORES.bordo} derecha={campos.etiqueta || undefined} colorDerecha={COLORES.bordo} />

      <div style={{ display: "flex", marginTop: 48 }}>
        <FotoProducto imagen={producto.imagen} escudo={recursos.escudo} ancho={920} alto={760} radio={32} fondo="claro" />
      </div>

      {/* Nombre y precio */}
      <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center", marginTop: 8 }}>
        {producto.categoria ? (
          <span style={{ ...ROTULO, fontSize: 18, color: "rgba(31,31,31,0.5)", marginBottom: 12 }}>{producto.categoria}</span>
        ) : null}
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 32 }}>
          <span
            style={{
              fontFamily: FUENTES.display,
              fontSize: tamanoNombre,
              fontWeight: 600,
              lineHeight: 0.95,
              letterSpacing: tamanoNombre * 0.03,
              wordSpacing: 6,
              color: COLORES.bordo,
              maxWidth: 600,
            }}
          >
            {nombre}
          </span>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", flexShrink: 0 }}>
            <span style={{ fontFamily: FUENTES.display, fontSize: 56, fontWeight: 600, lineHeight: 1, color: COLORES.texto }}>
              {formatoPrecio(producto.precio, producto.moneda)}
            </span>
            {hayPrecioSocio ? (
              <span style={{ ...ROTULO, fontSize: 18, color: COLORES.bordo, marginTop: 12 }}>
                {`Socios ${formatoPrecio(producto.precioSocio!, producto.moneda)}`}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {/* Pie */}
      <div style={{ display: "flex", flexDirection: "column" }}>
        <Filete color="rgba(115,13,50,0.16)" />
        <span style={{ ...ROTULO, fontSize: 18, color: "rgba(31,31,31,0.55)", marginTop: 22 }}>{campos.pie}</span>
      </div>
    </div>
  );
}

export const nuevoProducto = definirPlantilla<NuevoProductoCampos>({
  clave: "nuevo_producto",
  nombre: "Nuevo producto",
  descripcion: "Crema con un degradé suave, la foto grande del producto, su nombre y precio (y el de socio si tiene).",
  tipo: "producto",
  campos: [
    { clave: "etiqueta", etiqueta: "Etiqueta", max: 18, defecto: "Nuevo", placeholder: "Nuevo", ayuda: "Rótulo arriba a la derecha. Vacía para no mostrarla." },
    { clave: "pie", etiqueta: "Pie", max: 40, defecto: "clubseminario.com.uy/tienda", requerido: true },
  ],
  schema: z.object({
    etiqueta: z.string().trim().max(18, "La etiqueta tiene hasta 18 caracteres").default("Nuevo"),
    pie: z.string().trim().min(1, "Falta el pie").max(40, "El pie tiene hasta 40 caracteres").default("clubseminario.com.uy/tienda"),
  }),
  altText: (_campos, producto) =>
    producto
      ? `${producto.nombre}, nuevo en la tienda de Club Seminario, a ${formatoPrecio(producto.precio, producto.moneda)}.`
      : "Nuevo producto en la tienda de Club Seminario.",
  caption: (_campos, productos) => captionProductos(productos, "Nuevo en la tienda"),
  render: (props) => <NuevoProducto {...props} />,
});
