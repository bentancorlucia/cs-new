import { lanzamiento } from "./lanzamiento";
import { nuevoProducto } from "./nuevo-producto";
import { partidoEvento } from "./partido-evento";
import type { CampoPlantilla, PlantillaIg } from "./tipos";

export * from "./tipos";

export type PlantillaCualquiera = PlantillaIg<Record<string, string>>;

/**
 * Registro central de plantillas de imagen para Instagram. Para sumar una,
 * crear su archivo (componente + definirPlantilla) y agregarla acá: la
 * pantalla de "Nueva publicación" la muestra sola.
 */
export const PLANTILLAS_IG: Record<string, PlantillaCualquiera> = {
  [nuevoProducto.clave]: nuevoProducto,
  [lanzamiento.clave]: lanzamiento,
  [partidoEvento.clave]: partidoEvento,
};

export function plantillaIg(clave: string | null | undefined): PlantillaCualquiera | null {
  return (clave && Object.hasOwn(PLANTILLAS_IG, clave) && PLANTILLAS_IG[clave]) || null;
}

/** Lo que la pantalla necesita de cada plantilla (serializable: va de server a client). */
export type MetaPlantilla = {
  clave: string;
  nombre: string;
  descripcion: string;
  tipo: "producto" | "libre";
  campos: CampoPlantilla[];
};

export function metaPlantillas(): MetaPlantilla[] {
  return Object.values(PLANTILLAS_IG).map(({ clave, nombre, descripcion, tipo, campos }) => ({
    clave,
    nombre,
    descripcion,
    tipo,
    campos,
  }));
}
