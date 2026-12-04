import { COLORES, ROTULO } from "./tipos";

/** Piezas chicas que comparten las plantillas (mismas reglas de Satori que en tipos.ts). */

/** Escudo + "Club Seminario" en rótulo; a la derecha, opcional, otro rótulo. */
export function Marca({
  escudo,
  color,
  derecha,
  colorDerecha,
}: {
  escudo: string;
  color: string;
  derecha?: string;
  colorDerecha?: string;
}) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- lo dibuja Satori */}
        <img src={escudo} width={52} height={52} style={{ objectFit: "contain" }} />
        <span style={{ ...ROTULO, color }}>Club Seminario</span>
      </div>
      {derecha ? <span style={{ ...ROTULO, color: colorDerecha ?? color }}>{derecha}</span> : null}
    </div>
  );
}

/**
 * Foto del producto en una tarjeta blanca (las fotos de tienda suelen venir
 * con fondo blanco, así el producto "flota"). Sin foto, una tarjeta
 * translúcida con el escudo, para que no parezca un hueco.
 */
export function FotoProducto({
  imagen,
  escudo,
  ancho,
  alto,
  radio = 28,
  fondo = "oscuro",
}: {
  imagen: string | null;
  escudo: string;
  ancho: number;
  alto: number;
  radio?: number;
  /** Sobre qué fondo va (define la tarjeta cuando no hay foto). */
  fondo?: "oscuro" | "claro";
}) {
  const relleno = Math.round(Math.min(ancho, alto) * 0.06);
  const vacia = fondo === "oscuro" ? "rgba(255,255,255,0.06)" : "rgba(115,13,50,0.04)";
  const borde = fondo === "oscuro" ? "rgba(255,255,255,0.14)" : "rgba(115,13,50,0.12)";
  return (
    <div
      style={{
        display: "flex",
        width: ancho,
        height: alto,
        borderRadius: radio,
        backgroundColor: imagen ? COLORES.blanco : vacia,
        border: imagen ? "none" : `1.5px solid ${borde}`,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}
    >
      {imagen ? (
        // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- lo dibuja Satori
        <img
          src={imagen}
          width={ancho - relleno * 2}
          height={alto - relleno * 2}
          style={{ objectFit: "contain", width: ancho - relleno * 2, height: alto - relleno * 2 }}
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- lo dibuja Satori
        <img src={escudo} width={200} height={200} style={{ objectFit: "contain" }} />
      )}
    </div>
  );
}

/** Línea fina de separación. */
export function Filete({ color }: { color: string }) {
  return <div style={{ display: "flex", width: "100%", height: 1.5, backgroundColor: color }} />;
}
