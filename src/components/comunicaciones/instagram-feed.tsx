"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bookmark, ChevronLeft, ChevronRight, Heart, ImageOff, Instagram, MessageCircle, Send } from "lucide-react";
import { cn } from "@/lib/utils";

/** Caption como en el feed: recortado a ~2 líneas con "más" para expandir. */
function Caption({ usuario, texto, recorte }: { usuario: string; texto: string; recorte: number }) {
  const [abierto, setAbierto] = useState(false);
  const largo = texto.length > recorte || texto.split("\n").length > 2;
  const visible = abierto || !largo ? texto : `${texto.split("\n").slice(0, 2).join(" ").slice(0, recorte).trimEnd()}…`;
  if (!texto.trim()) return <p className="text-xs italic text-muted-foreground">Sin texto</p>;
  return (
    <motion.p layout="position" className="whitespace-pre-line break-words text-[13px] leading-snug text-foreground">
      <span className="mr-1 font-semibold">{usuario}</span>
      {visible}
      {largo && (
        <button
          type="button"
          onClick={() => setAbierto((a) => !a)}
          className="ml-1 text-muted-foreground transition-colors hover:text-foreground"
        >
          {abierto ? "menos" : "más"}
        </button>
      )}
    </motion.p>
  );
}

function Imagen({ src, alt }: { src: string; alt: string }) {
  const [fallo, setFallo] = useState(false);
  if (fallo) {
    return (
      <div className="flex size-full flex-col items-center justify-center gap-1 bg-superficie text-xs text-muted-foreground">
        <ImageOff className="size-6" />
        No se pudo cargar
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element -- URLs del bucket o data: de la vista previa
  return <img src={src} alt={alt} onError={() => setFallo(true)} className="size-full object-cover" draggable={false} />;
}

/**
 * Vista previa de un post del feed de Instagram: encabezado de la cuenta,
 * imagen 4:5 (con flechas y puntos si es carrusel) y caption recortado.
 */
export function VistaFeed({
  usuario,
  fotoUrl,
  imagenes,
  caption,
  alt,
  recorte = 125,
  className,
  pie,
}: {
  usuario: string;
  fotoUrl?: string | null;
  imagenes: string[];
  caption: string;
  alt?: string | null;
  recorte?: number;
  className?: string;
  pie?: React.ReactNode;
}) {
  const [indice, setIndice] = useState(0);
  const [direccion, setDireccion] = useState(1);
  const total = imagenes.length;
  const actual = Math.min(indice, Math.max(total - 1, 0));

  function ir(delta: number) {
    setDireccion(delta);
    setIndice((i) => Math.min(Math.max(i + delta, 0), total - 1));
  }

  return (
    <div className={cn("overflow-hidden rounded-2xl border border-linea bg-white", className)}>
      <div className="flex items-center gap-2 px-3 py-2.5">
        {fotoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- URL de Meta que vence
          <img src={fotoUrl} alt="" className="size-7 rounded-full border border-linea object-cover" />
        ) : (
          <div className="flex size-7 items-center justify-center rounded-full bg-gradient-to-tr from-dorado-300 to-bordo-700">
            <Instagram className="size-3.5 text-white" />
          </div>
        )}
        <span className="truncate text-[13px] font-semibold">{usuario}</span>
      </div>

      <div className="relative aspect-[4/5] overflow-hidden bg-superficie">
        {total === 0 ? (
          <div className="flex size-full flex-col items-center justify-center gap-1 text-xs text-muted-foreground">
            <ImageOff className="size-6" />
            Sin imágenes
          </div>
        ) : (
          <AnimatePresence initial={false} custom={direccion} mode="popLayout">
            <motion.div
              key={`${actual}-${imagenes[actual]}`}
              custom={direccion}
              initial={{ x: `${direccion * 100}%`, opacity: 0.6 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: `${direccion * -100}%`, opacity: 0.6 }}
              transition={{ type: "spring", stiffness: 380, damping: 38 }}
              className="absolute inset-0"
            >
              <Imagen src={imagenes[actual]} alt={alt ?? ""} />
            </motion.div>
          </AnimatePresence>
        )}
        {total > 1 && (
          <>
            <span className="absolute right-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-medium text-white tabular-nums">
              {actual + 1}/{total}
            </span>
            {actual > 0 && (
              <motion.button
                type="button"
                aria-label="Anterior"
                whileTap={{ scale: 0.9 }}
                onClick={() => ir(-1)}
                className="absolute left-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 shadow-sm"
              >
                <ChevronLeft className="size-4" />
              </motion.button>
            )}
            {actual < total - 1 && (
              <motion.button
                type="button"
                aria-label="Siguiente"
                whileTap={{ scale: 0.9 }}
                onClick={() => ir(1)}
                className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 shadow-sm"
              >
                <ChevronRight className="size-4" />
              </motion.button>
            )}
          </>
        )}
      </div>

      <div className="space-y-1.5 px-3 pb-3 pt-2">
        <div className="flex items-center gap-3 text-foreground">
          <Heart className="size-5" />
          <MessageCircle className="size-5" />
          <Send className="size-5" />
          {total > 1 && (
            <div className="mx-auto flex gap-1">
              {imagenes.map((src, i) => (
                <motion.span
                  key={`${i}-${src}`}
                  animate={{ scale: i === actual ? 1 : 0.75, opacity: i === actual ? 1 : 0.4 }}
                  className="size-1.5 rounded-full bg-sky-600"
                />
              ))}
            </div>
          )}
          <Bookmark className={cn("size-5", total <= 1 && "ml-auto")} />
        </div>
        <Caption usuario={usuario} texto={caption} recorte={recorte} />
        {pie}
      </div>
    </div>
  );
}
