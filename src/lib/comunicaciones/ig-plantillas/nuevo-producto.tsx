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

export type NuevoProductoCampos = {
  etiqueta: string;
  pie: string;
};

export type NuevoProductoProps = {
  campos: NuevoProductoCampos;
  producto: ProductoPlantilla;
  recursos: RecursosPlantilla;
};

/** Fondo claro, foto grande del producto, nombre y precio (y el de socio si tiene). */
export function NuevoProducto({ campos, producto, recursos }: NuevoProductoProps) {
  const nombre = producto.nombre.toUpperCase();
  const tamanoNombre = tamanoSegunLargo(nombre, [[14, 92], [22, 78], [32, 64], [44, 54]], 46);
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
        position: "relative",
      }}
    >
      {/* Franja superior */}
      <div style={{ display: "flex", height: 18, width: "100%", backgroundColor: COLORES.bordo }} />
      <div style={{ display: "flex", height: 6, width: "100%", backgroundColor: COLORES.amarillo }} />

      {/* Encabezado */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "40px 64px 0 64px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- lo dibuja Satori */}
          <img src={recursos.escudo} width={84} height={84} style={{ objectFit: "contain" }} />
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 30, fontWeight: 700, color: COLORES.bordo, letterSpacing: 1 }}>Club Seminario</span>
            <span style={{ fontSize: 22, fontWeight: 500, color: COLORES.textoSuave, letterSpacing: 4 }}>
              TIENDA OFICIAL
            </span>
          </div>
        </div>
        {campos.etiqueta ? (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              padding: "14px 30px",
              borderRadius: 999,
              backgroundColor: COLORES.amarillo,
              color: COLORES.bordoOscuro,
              fontFamily: FUENTES.display,
              fontSize: 30,
              fontWeight: 700,
              letterSpacing: 2,
            }}
          >
            {campos.etiqueta.toUpperCase()}
          </div>
        ) : null}
      </div>

      {/* Foto */}
      <div
        style={{
          display: "flex",
          margin: "36px 64px 0 64px",
          height: 760,
          borderRadius: 40,
          backgroundColor: COLORES.blanco,
          border: `2px solid #eee7df`,
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        }}
      >
        {producto.imagen ? (
          // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- lo dibuja Satori
          <img src={producto.imagen} width={952} height={760} style={{ objectFit: "contain", width: 952, height: 760 }} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- lo dibuja Satori
          <img src={recursos.escudo} width={360} height={360} style={{ objectFit: "contain", opacity: 0.18 }} />
        )}
      </div>

      {/* Nombre y precio */}
      <div style={{ display: "flex", flexDirection: "column", padding: "36px 64px 0 64px", flexGrow: 1 }}>
        {producto.categoria ? (
          <span style={{ fontSize: 24, fontWeight: 500, letterSpacing: 5, color: COLORES.textoSuave }}>
            {producto.categoria.toUpperCase()}
          </span>
        ) : null}
        <span
          style={{
            fontFamily: FUENTES.display,
            fontSize: tamanoNombre,
            fontWeight: 700,
            lineHeight: 0.98,
            letterSpacing: 1.5,
            wordSpacing: 6,
            color: COLORES.bordo,
            marginTop: 8,
            maxWidth: 952,
          }}
        >
          {nombre}
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 24, marginTop: 22 }}>
          <span style={{ fontFamily: FUENTES.display, fontSize: 64, fontWeight: 700, color: COLORES.texto }}>
            {formatoPrecio(producto.precio, producto.moneda)}
          </span>
          {producto.precioSocio !== null && producto.precioSocio < producto.precio ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "10px 22px",
                borderRadius: 16,
                backgroundColor: COLORES.bordo,
                color: COLORES.blanco,
                fontSize: 30,
                fontWeight: 700,
              }}
            >
              <span style={{ color: COLORES.amarillo }}>Socios</span>
              <span>{formatoPrecio(producto.precioSocio, producto.moneda)}</span>
            </div>
          ) : null}
        </div>
      </div>

      {/* Pie */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          height: 76,
          backgroundColor: COLORES.bordo,
          color: COLORES.blanco,
          fontSize: 28,
          fontWeight: 500,
          letterSpacing: 2,
        }}
      >
        {campos.pie}
      </div>
    </div>
  );
}

export const nuevoProducto = definirPlantilla<NuevoProductoCampos>({
  clave: "nuevo_producto",
  nombre: "Nuevo producto",
  descripcion: "Fondo claro con la foto grande del producto, su nombre y precio (y el precio de socio si tiene).",
  tipo: "producto",
  campos: [
    { clave: "etiqueta", etiqueta: "Etiqueta", max: 18, defecto: "Nuevo", placeholder: "Nuevo", ayuda: "Va arriba a la derecha. Vacía para no mostrarla." },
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
