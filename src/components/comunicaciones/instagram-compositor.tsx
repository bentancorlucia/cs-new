"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ImagePlus,
  LayoutTemplate,
  Loader2,
  PauseCircle,
  RefreshCw,
  Search,
  ShoppingBag,
  Trash2,
  Upload,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { createBrowserClient } from "@/lib/supabase/client";
import { convertirAJpeg } from "@/lib/comunicaciones/imagen-jpeg";
import {
  LIMITE_ALT_TEXT,
  LIMITE_CAPTION,
  LIMITE_HASHTAGS,
  LIMITE_IMAGENES,
  contarHashtags,
  erroresCaption,
} from "@/lib/comunicaciones/instagram-caption";
import { formatoPrecio } from "@/lib/comunicaciones/ig-plantillas/tipos";
import type { MetaPlantilla } from "@/lib/comunicaciones/ig-plantillas";
import type { MotivoEspera, PublicacionIg } from "@/lib/comunicaciones/instagram-publicaciones";
import {
  crearPublicacion,
  editarPublicacion,
  vistaPreviaPlantilla,
} from "@/app/(dashboard)/comunicaciones/instagram/publicaciones/actions";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Boton, Campo, claseControl, claseEtiqueta } from "./ui";
import { VistaFeed } from "./instagram-feed";
import type { CuentaIg, ProductoElegible } from "./instagram-publicaciones";

const BUCKET = "instagram";

type Modo = "subida" | "tienda" | "libre";

type Item = {
  clave: string;
  /** URL pública en el bucket (null mientras sube). */
  url: string | null;
  /** Lo que se muestra: object URL local o la URL pública. */
  vista: string;
  nombre: string;
  estado: "subiendo" | "listo" | "error";
  error?: string;
  /** Subida en esta sesión del compositor (si se quita, se borra del bucket). */
  nueva: boolean;
};

type Previa = { imagenes: string[]; alt: string; caption: string; firma: string };

const claseArea =
  "block w-full resize-y rounded-lg border border-linea bg-white px-3 py-2 text-sm outline-none transition-all placeholder:text-muted-foreground/70 hover:border-bordo-200 focus:border-bordo-700 focus:ring-3 focus:ring-bordo-800/10 aria-invalid:border-rose-300";

function rutaDesdeUrl(url: string) {
  const marca = `/storage/v1/object/public/${BUCKET}/`;
  const i = url.indexOf(marca);
  return i >= 0 ? decodeURIComponent(url.slice(i + marca.length)) : null;
}

function valoresIniciales(p: MetaPlantilla | undefined) {
  return Object.fromEntries((p?.campos ?? []).map((c) => [c.clave, c.defecto ?? ""]));
}

/** Contador "x / máx" que se pone rojo al pasarse. */
function Contador({ valor, max, etiqueta }: { valor: number; max: number; etiqueta: string }) {
  const pasado = valor > max;
  return (
    <span className={cn("tabular-nums transition-colors", pasado ? "font-medium text-rose-700" : valor > max * 0.9 ? "text-dorado-800" : "")}>
      <motion.span key={valor} initial={{ opacity: 0.4, y: -2 }} animate={{ opacity: 1, y: 0 }} className="inline-block">
        {valor.toLocaleString("es-UY")}
      </motion.span>{" "}
      / {max.toLocaleString("es-UY")} {etiqueta}
    </span>
  );
}

export function CompositorInstagram({
  abierto,
  onCerrar,
  editar,
  cuenta,
  productos,
  plantillas,
  motivosEspera,
}: {
  abierto: boolean;
  onCerrar: () => void;
  editar: PublicacionIg | null;
  cuenta: CuentaIg;
  productos: ProductoElegible[];
  plantillas: MetaPlantilla[];
  motivosEspera: MotivoEspera[];
}) {
  return (
    <Dialog open={abierto} onOpenChange={(o) => !o && onCerrar()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-0 sm:max-w-5xl">
        {abierto && (
          <Formulario
            key={editar?.id ?? "nueva"}
            editar={editar}
            cuenta={cuenta}
            productos={productos}
            plantillas={plantillas}
            motivosEspera={motivosEspera}
            onCerrar={onCerrar}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function Formulario({
  editar,
  cuenta,
  productos,
  plantillas,
  motivosEspera,
  onCerrar,
}: {
  editar: PublicacionIg | null;
  cuenta: CuentaIg;
  productos: ProductoElegible[];
  plantillas: MetaPlantilla[];
  motivosEspera: MotivoEspera[];
  onCerrar: () => void;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createBrowserClient(), []);
  const deTienda = plantillas.filter((p) => p.tipo === "producto");
  const libres = plantillas.filter((p) => p.tipo === "libre");

  const [modo, setModo] = useState<Modo>("subida");
  const [items, setItems] = useState<Item[]>(() =>
    (editar?.imagenes ?? []).map((url, i) => ({ clave: `e${i}`, url, vista: url, nombre: `Imagen ${i + 1}`, estado: "listo", nueva: false }))
  );
  const [caption, setCaption] = useState(editar?.caption ?? "");
  const [captionTocado, setCaptionTocado] = useState(Boolean(editar?.caption));
  const [alt, setAlt] = useState(editar?.alt_text ?? "");
  const [altTocado, setAltTocado] = useState(Boolean(editar?.alt_text));

  // Plantillas
  const [plantillaTienda, setPlantillaTienda] = useState(deTienda[0]?.clave ?? "");
  const [plantillaLibre, setPlantillaLibre] = useState(libres[0]?.clave ?? "");
  const clavePlantilla = modo === "tienda" ? plantillaTienda : plantillaLibre;
  const meta = plantillas.find((p) => p.clave === clavePlantilla);
  const [campos, setCampos] = useState<Record<string, Record<string, string>>>(() =>
    Object.fromEntries(plantillas.map((p) => [p.clave, valoresIniciales(p)]))
  );
  const [elegidos, setElegidos] = useState<number[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [generando, startGenerar] = useTransition();
  const [guardando, startGuardar] = useTransition();
  const archivoRef = useRef<HTMLInputElement>(null);
  const vistasLocales = useRef<string[]>([]);

  useEffect(() => {
    const locales = vistasLocales.current;
    return () => locales.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const firmaActual = JSON.stringify({ clavePlantilla, campos: campos[clavePlantilla], elegidos: modo === "tienda" ? elegidos : [] });
  const previaVigente = previa !== null && previa.firma === firmaActual;
  const usaPlantilla = !editar && modo !== "subida";

  const imagenesVista = usaPlantilla ? (previa?.imagenes ?? []) : items.map((i) => i.vista);
  const errorCaption = erroresCaption(caption);
  const subiendo = items.some((i) => i.estado === "subiendo");
  const listas = items.filter((i) => i.estado === "listo" && i.url);

  const faltantes: string[] = [];
  if (usaPlantilla) {
    if (modo === "tienda" && elegidos.length === 0) faltantes.push("Elegí al menos un producto");
    if (!previaVigente) faltantes.push("Generá la vista previa con los datos actuales");
  } else {
    if (listas.length === 0) faltantes.push("Subí al menos una imagen");
    if (subiendo) faltantes.push("Esperá a que terminen de subir las imágenes");
  }
  if (errorCaption) faltantes.push(errorCaption);
  if (alt.length > LIMITE_ALT_TEXT) faltantes.push(`El texto alternativo tiene hasta ${LIMITE_ALT_TEXT} caracteres`);

  // --------------------------------------------------------------
  // Subida de imágenes (se convierten a JPEG en el navegador)
  // --------------------------------------------------------------
  async function subirArchivos(archivos: FileList | null) {
    if (!archivos?.length) return;
    const lugar = LIMITE_IMAGENES - items.length;
    const lista = Array.from(archivos).slice(0, Math.max(lugar, 0));
    if (archivos.length > lista.length) toast.warning(`Un post lleva hasta ${LIMITE_IMAGENES} imágenes`);
    const nuevos: Item[] = lista.map((f, i) => ({
      clave: `n${Date.now()}-${i}`,
      url: null,
      vista: "",
      nombre: f.name,
      estado: "subiendo",
      nueva: true,
    }));
    setItems((prev) => [...prev, ...nuevos]);

    await Promise.all(
      lista.map(async (archivo, i) => {
        const clave = nuevos[i].clave;
        try {
          const { blob, recortada } = await convertirAJpeg(archivo);
          const vista = URL.createObjectURL(blob);
          vistasLocales.current.push(vista);
          setItems((prev) => prev.map((it) => (it.clave === clave ? { ...it, vista } : it)));
          const ruta = `subidas/${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.jpg`;
          const { error } = await supabase.storage.from(BUCKET).upload(ruta, blob, { contentType: "image/jpeg", upsert: false });
          if (error) throw new Error(error.message);
          const url = supabase.storage.from(BUCKET).getPublicUrl(ruta).data.publicUrl;
          setItems((prev) => prev.map((it) => (it.clave === clave ? { ...it, url, estado: "listo" } : it)));
          if (recortada) toast.info(`«${archivo.name}» se recortó al formato que acepta el feed`);
        } catch (e) {
          const mensaje = e instanceof Error ? e.message : "No se pudo subir";
          setItems((prev) => prev.map((it) => (it.clave === clave ? { ...it, estado: "error", error: mensaje } : it)));
          toast.error(`«${archivo.name}»: ${mensaje}`);
        }
      })
    );
  }

  function quitar(item: Item) {
    setItems((prev) => prev.filter((i) => i.clave !== item.clave));
    if (item.nueva && item.url) {
      const ruta = rutaDesdeUrl(item.url);
      if (ruta) void supabase.storage.from(BUCKET).remove([ruta]);
    }
  }

  function mover(indice: number, delta: number) {
    setItems((prev) => {
      const destino = indice + delta;
      if (destino < 0 || destino >= prev.length) return prev;
      const copia = [...prev];
      [copia[indice], copia[destino]] = [copia[destino], copia[indice]];
      return copia;
    });
  }

  // --------------------------------------------------------------
  // Plantillas
  // --------------------------------------------------------------
  function alternarProducto(id: number) {
    setElegidos((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= LIMITE_IMAGENES ? prev : [...prev, id]
    );
  }

  function generar() {
    if (modo === "tienda" && elegidos.length === 0) {
      toast.error("Elegí al menos un producto");
      return;
    }
    const firma = firmaActual;
    startGenerar(async () => {
      const r = await vistaPreviaPlantilla({
        plantilla: clavePlantilla,
        campos: campos[clavePlantilla] ?? {},
        productoIds: modo === "tienda" ? elegidos : [],
      });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      setPrevia({ ...r.data, firma });
      if (!captionTocado) setCaption(r.data.caption);
      if (!altTocado) setAlt(r.data.alt);
    });
  }

  // --------------------------------------------------------------
  // Guardar
  // --------------------------------------------------------------
  function guardar() {
    if (faltantes.length) {
      toast.error(faltantes[0]);
      return;
    }
    startGuardar(async () => {
      const r = editar
        ? await editarPublicacion({ id: editar.id, imagenes: listas.map((i) => i.url!), caption, altText: alt })
        : modo === "subida"
          ? await crearPublicacion({ modo: "subida", cuentaId: cuenta.id, imagenes: listas.map((i) => i.url!), caption, altText: alt })
          : await crearPublicacion({
              modo: "plantilla",
              cuentaId: cuenta.id,
              plantilla: clavePlantilla,
              campos: campos[clavePlantilla] ?? {},
              productoIds: modo === "tienda" ? elegidos : [],
              caption,
              altText: alt,
            });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success(editar ? "Borrador actualizado" : "Borrador guardado: falta aprobarlo");
      onCerrar();
      router.refresh();
    });
  }

  const productosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return q ? productos.filter((p) => p.nombre.toLowerCase().includes(q) || p.categoria?.toLowerCase().includes(q)) : productos;
  }, [busqueda, productos]);

  const modos: { valor: Modo; etiqueta: string; icono: typeof Upload; deshabilitado?: boolean }[] = [
    { valor: "subida", etiqueta: "Desde cero", icono: Upload },
    { valor: "tienda", etiqueta: "Desde la tienda", icono: ShoppingBag, deshabilitado: deTienda.length === 0 },
    { valor: "libre", etiqueta: "Con plantilla", icono: LayoutTemplate, deshabilitado: libres.length === 0 },
  ];

  return (
    <div className="grid lg:grid-cols-[1fr_340px]">
      {/* Formulario */}
      <div className="space-y-5 p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="font-heading text-lg text-bordo-950">
            {editar ? "Editar borrador" : "Nueva publicación"}
          </DialogTitle>
          <DialogDescription>
            Para <span className="font-medium text-foreground">@{cuenta.username}</span>. Se guarda como borrador: sale
            recién cuando alguien la aprueba.
          </DialogDescription>
        </DialogHeader>

        {!editar && (
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-linea bg-superficie/50 p-1">
            {modos.map((m) => {
              const on = modo === m.valor;
              return (
                <button
                  key={m.valor}
                  type="button"
                  disabled={m.deshabilitado}
                  onClick={() => setModo(m.valor)}
                  className={cn(
                    "relative inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition-colors disabled:opacity-40 sm:text-sm",
                    on ? "text-bordo-900" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {on && (
                    <motion.span
                      layoutId="modo-compositor-ig"
                      className="absolute inset-0 rounded-lg bg-white shadow-sm ring-1 ring-linea"
                      transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    />
                  )}
                  <m.icono className="relative size-4" />
                  <span className="relative">{m.etiqueta}</span>
                </button>
              );
            })}
          </div>
        )}

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={editar ? "editar" : modo}
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -12 }}
            transition={{ duration: 0.2 }}
            className="space-y-4"
          >
            {(editar || modo === "subida") && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className={claseEtiqueta}>Imágenes</span>
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    {items.length} / {LIMITE_IMAGENES}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  <AnimatePresence mode="popLayout">
                    {items.map((it, i) => (
                      <motion.div
                        key={it.clave}
                        layout
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.85 }}
                        className={cn(
                          "group relative aspect-[4/5] overflow-hidden rounded-lg border bg-superficie",
                          it.estado === "error" ? "border-rose-300" : "border-linea"
                        )}
                      >
                        {it.vista && (
                          // eslint-disable-next-line @next/next/no-img-element -- object URL o URL del bucket
                          <img src={it.vista} alt="" className="size-full object-cover" />
                        )}
                        {it.estado === "subiendo" && (
                          <div className="absolute inset-0 flex items-center justify-center bg-white/60">
                            <Loader2 className="size-5 animate-spin text-bordo-700" />
                          </div>
                        )}
                        {it.estado === "error" && (
                          <div className="absolute inset-0 flex items-center justify-center bg-rose-50/90 p-1 text-center text-[10px] text-rose-800">
                            {it.error}
                          </div>
                        )}
                        <span className="absolute left-1 top-1 rounded bg-black/55 px-1 text-[10px] font-medium text-white tabular-nums">
                          {i + 1}
                        </span>
                        <div className="absolute inset-x-0 bottom-0 flex justify-between bg-gradient-to-t from-black/60 to-transparent p-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
                          <div className="flex gap-0.5">
                            <button type="button" aria-label="Mover antes" disabled={i === 0} onClick={() => mover(i, -1)} className="rounded bg-white/85 p-0.5 disabled:opacity-30">
                              <ArrowLeft className="size-3" />
                            </button>
                            <button type="button" aria-label="Mover después" disabled={i === items.length - 1} onClick={() => mover(i, 1)} className="rounded bg-white/85 p-0.5 disabled:opacity-30">
                              <ArrowRight className="size-3" />
                            </button>
                          </div>
                          <button type="button" aria-label="Quitar" onClick={() => quitar(it)} className="rounded bg-white/85 p-0.5 text-rose-700">
                            <Trash2 className="size-3" />
                          </button>
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                  {items.length < LIMITE_IMAGENES && (
                    <motion.button
                      layout
                      type="button"
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => archivoRef.current?.click()}
                      className="flex aspect-[4/5] flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-bordo-200 bg-bordo-50/40 text-[11px] font-medium text-bordo-800 transition-colors hover:bg-bordo-50"
                    >
                      <ImagePlus className="size-5" />
                      Sumar
                    </motion.button>
                  )}
                </div>
                <input
                  ref={archivoRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    void subirArchivos(e.target.files);
                    e.target.value = "";
                  }}
                />
                <p className="text-[11px] text-muted-foreground">
                  De 1 a {LIMITE_IMAGENES} imágenes (2 o más arman un carrusel). Se convierten a JPEG y, si hace falta, se
                  recortan al formato del feed (de 4:5 vertical a 1,91:1 horizontal).
                </p>
              </div>
            )}

            {!editar && modo === "tienda" && (
              <div className="space-y-3">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className={claseEtiqueta}>Productos activos</span>
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      {elegidos.length} elegido(s){elegidos.length > 1 ? " · carrusel" : ""}
                    </span>
                  </div>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                      value={busqueda}
                      onChange={(e) => setBusqueda(e.target.value)}
                      placeholder="Buscar producto o categoría"
                      className={cn(claseControl, "pl-9")}
                    />
                  </div>
                  <div className="max-h-56 space-y-1 overflow-y-auto rounded-xl border border-linea p-1">
                    {productosFiltrados.length === 0 ? (
                      <p className="px-3 py-6 text-center text-xs text-muted-foreground">
                        {productos.length === 0 ? "No hay productos activos en la tienda" : "Sin resultados"}
                      </p>
                    ) : (
                      productosFiltrados.map((p) => {
                        const on = elegidos.includes(p.id);
                        const orden = elegidos.indexOf(p.id) + 1;
                        return (
                          <motion.button
                            key={p.id}
                            type="button"
                            whileTap={{ scale: 0.99 }}
                            onClick={() => alternarProducto(p.id)}
                            className={cn(
                              "flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors",
                              on ? "bg-bordo-50 ring-1 ring-bordo-100" : "hover:bg-superficie"
                            )}
                          >
                            <span
                              className={cn(
                                "flex size-5 shrink-0 items-center justify-center rounded-md border text-[10px] font-semibold transition-colors",
                                on ? "border-bordo-700 bg-bordo-800 text-white" : "border-linea bg-white"
                              )}
                            >
                              {on ? orden : ""}
                            </span>
                            {p.imagen ? (
                              // eslint-disable-next-line @next/next/no-img-element -- miniatura del bucket de productos
                              <img src={p.imagen} alt="" className="size-9 shrink-0 rounded-md border border-linea object-cover" />
                            ) : (
                              <div className="size-9 shrink-0 rounded-md bg-superficie" />
                            )}
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium">{p.nombre}</span>
                              <span className="block truncate text-[11px] text-muted-foreground">
                                {formatoPrecio(p.precio, p.moneda)}
                                {p.precioSocio !== null && p.precioSocio < p.precio && ` · Socios ${formatoPrecio(p.precioSocio, p.moneda)}`}
                                {" · "}
                                {p.stock > 0 ? `${p.stock} en stock` : "sin stock"}
                              </span>
                            </span>
                            {on && <Check className="size-4 shrink-0 text-bordo-700" />}
                          </motion.button>
                        );
                      })
                    )}
                  </div>
                </div>
                <SelectorPlantilla opciones={deTienda} valor={plantillaTienda} onChange={setPlantillaTienda} />
              </div>
            )}

            {!editar && modo === "libre" && <SelectorPlantilla opciones={libres} valor={plantillaLibre} onChange={setPlantillaLibre} />}

            {usaPlantilla && meta && (
              <div className="space-y-3 rounded-xl border border-linea bg-superficie/40 p-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  {meta.campos.map((c) => (
                    <Campo key={c.clave} etiqueta={`${c.etiqueta}${c.requerido ? "" : " (opcional)"}`} ayuda={c.ayuda}>
                      <input
                        value={campos[meta.clave]?.[c.clave] ?? ""}
                        maxLength={c.max}
                        placeholder={c.placeholder}
                        onChange={(e) =>
                          setCampos((prev) => ({ ...prev, [meta.clave]: { ...prev[meta.clave], [c.clave]: e.target.value } }))
                        }
                        className={claseControl}
                      />
                    </Campo>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Boton variante={previaVigente ? "secundario" : "dorado"} pendiente={generando} onClick={generar}>
                    {previa ? <RefreshCw className="size-4" /> : <Wand2 className="size-4" />}
                    {previa ? "Actualizar vista previa" : "Generar vista previa"}
                  </Boton>
                  <AnimatePresence>
                    {previa && !previaVigente && !generando && (
                      <motion.span
                        initial={{ opacity: 0, x: -4 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0 }}
                        className="text-xs text-dorado-800"
                      >
                        Cambiaste datos: actualizá la vista previa antes de guardar.
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Caption */}
        <div className="space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={claseEtiqueta}>Texto (caption)</span>
            <span className="flex gap-3 text-[11px] text-muted-foreground">
              <Contador valor={caption.length} max={LIMITE_CAPTION} etiqueta="caracteres" />
              <Contador valor={contarHashtags(caption)} max={LIMITE_HASHTAGS} etiqueta="hashtags" />
            </span>
          </div>
          <textarea
            value={caption}
            onChange={(e) => {
              setCaption(e.target.value);
              setCaptionTocado(true);
            }}
            rows={7}
            aria-invalid={Boolean(errorCaption)}
            placeholder={usaPlantilla ? "Se propone al generar la vista previa; lo podés editar." : "Escribí el texto del post"}
            className={claseArea}
          />
          {usaPlantilla && modo === "tienda" && (
            <p className="text-[11px] text-muted-foreground">
              Los links a la tienda llevan utm_source=instagram, utm_medium=organic y utm_campaign con el slug del producto.
              Instagram no los hace clicables en el texto: sirven si se copian o si se usan en la bio o en historias.
            </p>
          )}
        </div>

        <Campo
          etiqueta="Texto alternativo (accesibilidad)"
          ayuda="Describe la imagen para quien usa lector de pantalla. Se usa en todas las imágenes del post."
          error={alt.length > LIMITE_ALT_TEXT ? `Hasta ${LIMITE_ALT_TEXT} caracteres` : null}
        >
          <input
            value={alt}
            onChange={(e) => {
              setAlt(e.target.value);
              setAltTocado(true);
            }}
            placeholder="Ej.: Camiseta titular bordó con vivos amarillos"
            className={claseControl}
          />
        </Campo>
      </div>

      {/* Vista previa */}
      <aside className="space-y-3 border-t border-linea bg-superficie/50 p-4 sm:p-6 lg:border-l lg:border-t-0">
        <span className={claseEtiqueta}>Vista previa</span>
        <AnimatePresence mode="wait">
          <motion.div
            key={usaPlantilla ? previa?.firma ?? "sin" : "subida"}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: generando ? 0.5 : 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
          >
            <VistaFeed usuario={cuenta.username} fotoUrl={cuenta.foto_url} imagenes={imagenesVista} caption={caption} alt={alt} />
          </motion.div>
        </AnimatePresence>
        {motivosEspera.length > 0 && (
          <p className="flex gap-1.5 text-[11px] leading-snug text-dorado-900">
            <PauseCircle className="mt-px size-3 shrink-0" />
            Al aprobarla va a quedar en espera: la publicación está deshabilitada (
            {motivosEspera.map((m) => (m.clave === "interruptor" ? "interruptor apagado" : "falta permiso")).join(", ")}).
          </p>
        )}
        <div className="space-y-2 pt-1">
          <AnimatePresence>
            {faltantes.length > 0 && (
              <motion.ul
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="space-y-0.5 text-[11px] text-muted-foreground"
              >
                {faltantes.map((f) => (
                  <li key={f}>· {f}</li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>
          <div className="flex gap-2">
            <Boton variante="secundario" className="flex-1" onClick={onCerrar} disabled={guardando}>
              Cerrar
            </Boton>
            <Boton className="flex-1" pendiente={guardando} disabled={faltantes.length > 0} onClick={guardar}>
              {editar ? "Guardar cambios" : "Guardar borrador"}
            </Boton>
          </div>
        </div>
      </aside>
    </div>
  );
}

function SelectorPlantilla({
  opciones,
  valor,
  onChange,
}: {
  opciones: MetaPlantilla[];
  valor: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-2">
      <span className={claseEtiqueta}>Plantilla</span>
      <div className="grid gap-2 sm:grid-cols-2">
        {opciones.map((p) => {
          const on = p.clave === valor;
          return (
            <motion.button
              key={p.clave}
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => onChange(p.clave)}
              className={cn(
                "rounded-xl border px-3 py-2.5 text-left transition-colors",
                on ? "border-bordo-700 bg-bordo-50" : "border-linea bg-white hover:border-bordo-200"
              )}
            >
              <span className="flex items-center gap-1.5 text-sm font-medium">
                <LayoutTemplate className={cn("size-4", on ? "text-bordo-700" : "text-muted-foreground")} />
                {p.nombre}
              </span>
              <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">{p.descripcion}</span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
