"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowDown, ExternalLink, ImageOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { fechaCorta } from "@/lib/comunicaciones/instagram-periodo";
import type { PostMetricas } from "@/lib/comunicaciones/instagram-metricas";
import { pill } from "./ui";

type Columna = "publicadoAt" | "alcance" | "interacciones" | "guardados" | "compartidos";
type Orden = { col: Columna; asc: boolean };

const METRICAS: { col: Exclude<Columna, "publicadoAt">; etiqueta: string }[] = [
  { col: "alcance", etiqueta: "Alcance" },
  { col: "interacciones", etiqueta: "Interacciones" },
  { col: "guardados", etiqueta: "Guardados" },
  { col: "compartidos", etiqueta: "Compartidos" },
];

const ESTILO_TIPO: Record<string, string> = {
  Reel: "border-violet-200 bg-violet-50 text-violet-800",
  Carrusel: "border-sky-200 bg-sky-50 text-sky-800",
  Video: "border-teal-200 bg-teal-50 text-teal-800",
  Foto: "border-bordo-100 bg-bordo-50 text-bordo-800",
};

const hora = new Intl.DateTimeFormat("es-UY", { timeStyle: "short", timeZone: "America/Montevideo" });
const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Montevideo" });

function fechaPost(iso: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  return `${fechaCorta(dia.format(d))} · ${hora.format(d)}`;
}

/** Ordena con los "sin dato" siempre al final, en cualquier dirección. */
function ordenar(posts: PostMetricas[], { col, asc }: Orden) {
  return [...posts].sort((a, b) => {
    const va = col === "publicadoAt" ? (a.publicadoAt ? Date.parse(a.publicadoAt) : null) : a[col];
    const vb = col === "publicadoAt" ? (b.publicadoAt ? Date.parse(b.publicadoAt) : null) : b[col];
    if (va === null && vb === null) return 0;
    if (va === null) return 1;
    if (vb === null) return -1;
    return asc ? va - vb : vb - va;
  });
}

function Valor({ v }: { v: number | null }) {
  return v === null ? (
    <span className="text-xs italic text-muted-foreground">sin dato</span>
  ) : (
    <span className="tabular-nums">{v.toLocaleString("es-UY")}</span>
  );
}

function Miniatura({ src, className }: { src: string | null; className?: string }) {
  const [fallo, setFallo] = useState(false);
  return (
    <div className={cn("relative shrink-0 overflow-hidden rounded-lg bg-superficie", className)}>
      {src && !fallo ? (
        // eslint-disable-next-line @next/next/no-img-element -- URL de Meta que vence; se refresca en cada sync
        <img src={src} alt="" loading="lazy" onError={() => setFallo(true)} className="size-full object-cover" />
      ) : (
        <div className="flex size-full items-center justify-center">
          <ImageOff className="size-4 text-muted-foreground" />
        </div>
      )}
    </div>
  );
}

function Encabezado({ col, etiqueta, orden, onOrden, derecha }: {
  col: Columna;
  etiqueta: string;
  orden: Orden;
  onOrden: (c: Columna) => void;
  derecha?: boolean;
}) {
  const activo = orden.col === col;
  return (
    <th className={cn("px-3 py-2.5 font-normal", derecha && "text-right")}>
      <motion.button
        type="button"
        whileTap={{ scale: 0.95 }}
        onClick={() => onOrden(col)}
        className={cn(
          "inline-flex items-center gap-1 rounded-md font-heading text-[11px] uppercase tracking-editorial transition-colors",
          activo ? "text-bordo-800" : "text-muted-foreground hover:text-foreground"
        )}
      >
        {etiqueta}
        <motion.span
          animate={{ rotate: activo && orden.asc ? 180 : 0, opacity: activo ? 1 : 0.3 }}
          transition={{ type: "spring", stiffness: 400, damping: 26 }}
          className="inline-flex"
        >
          <ArrowDown className="size-3" />
        </motion.span>
      </motion.button>
    </th>
  );
}

/** Un post que dejó de sincronizarse (más de 30 días) tiene totales a otra fecha: se aclara. */
function TotalesDistintos({ post, totalesAl }: { post: PostMetricas; totalesAl: string | null }) {
  if (!post.fechaMetricas || post.fechaMetricas === totalesAl) return null;
  return <div className="text-[10px] text-dorado-800">Totales al {fechaCorta(post.fechaMetricas)}</div>;
}

function Enlace({ href }: { href: string | null }) {
  if (!href) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <motion.a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      whileHover={{ y: -1 }}
      whileTap={{ scale: 0.95 }}
      className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-bordo-50 hover:text-bordo-800"
      aria-label="Abrir el post en Instagram"
      title="Abrir en Instagram"
    >
      <ExternalLink className="size-4" />
    </motion.a>
  );
}

/** Posts del período con sus totales acumulados (la última foto de métricas de cada uno). */
export function PostsInstagram({ posts, totalesAl }: { posts: PostMetricas[]; totalesAl: string | null }) {
  const [orden, setOrden] = useState<Orden>({ col: "publicadoAt", asc: false });
  const lista = ordenar(posts, orden);
  const cambiar = (col: Columna) => setOrden((o) => (o.col === col ? { col, asc: !o.asc } : { col, asc: false }));

  return (
    <>
      {/* Mobile: tarjetas, con el orden como pills */}
      <div className="space-y-3 p-3 md:hidden">
        <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-0.5">
          {[{ col: "publicadoAt" as const, etiqueta: "Fecha" }, ...METRICAS].map((c) => {
            const activo = orden.col === c.col;
            return (
              <motion.button
                key={c.col}
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => cambiar(c.col)}
                className={cn(
                  "relative inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                  activo ? "text-bordo-800" : "text-muted-foreground"
                )}
              >
                {activo && (
                  <motion.span
                    layoutId="orden-posts-ig"
                    className="absolute inset-0 rounded-full bg-bordo-50 ring-1 ring-bordo-100"
                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  />
                )}
                <span className="relative">{c.etiqueta}</span>
                {activo && (
                  <motion.span animate={{ rotate: orden.asc ? 180 : 0 }} className="relative inline-flex">
                    <ArrowDown className="size-3" />
                  </motion.span>
                )}
              </motion.button>
            );
          })}
        </div>
        <ul className="space-y-2">
          <AnimatePresence initial={false}>
            {lista.map((p, i) => (
              <motion.li
                key={p.mediaId}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3, delay: Math.min(i, 10) * 0.03 }}
                className="rounded-xl border border-linea p-3"
              >
                <div className="flex items-start gap-3">
                  <Miniatura src={p.miniatura} className="size-14" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className={cn(pill, ESTILO_TIPO[p.tipo] ?? "border-linea bg-superficie text-foreground/70")}>{p.tipo}</span>
                      <span className="text-xs tabular-nums text-muted-foreground">{fechaPost(p.publicadoAt)}</span>
                    </div>
                    <TotalesDistintos post={p} totalesAl={totalesAl} />
                    {p.caption && <p className="mt-1 line-clamp-2 text-xs text-foreground/80">{p.caption}</p>}
                  </div>
                  <Enlace href={p.permalink} />
                </div>
                <dl className="mt-3 grid grid-cols-4 gap-2 text-center">
                  {METRICAS.map((m) => (
                    <div key={m.col} className="rounded-lg bg-superficie/70 px-1 py-1.5">
                      <dt className="truncate text-[10px] text-muted-foreground">{m.etiqueta}</dt>
                      <dd className="text-sm">
                        <Valor v={p[m.col]} />
                      </dd>
                    </div>
                  ))}
                </dl>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      </div>

      {/* Desktop: tabla */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead className="bg-superficie/70 text-left">
            <tr>
              <th className="px-3 py-2.5 font-heading text-[11px] font-normal uppercase tracking-editorial text-muted-foreground">
                Post
              </th>
              <Encabezado col="publicadoAt" etiqueta="Fecha" orden={orden} onOrden={cambiar} />
              <th className="px-3 py-2.5 font-heading text-[11px] font-normal uppercase tracking-editorial text-muted-foreground">
                Tipo
              </th>
              {METRICAS.map((m) => (
                <Encabezado key={m.col} col={m.col} etiqueta={m.etiqueta} orden={orden} onOrden={cambiar} derecha />
              ))}
              <th className="px-3 py-2.5">
                <span className="sr-only">Link</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <AnimatePresence initial={false}>
              {lista.map((p, i) => (
                <motion.tr
                  key={p.mediaId}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.3, delay: Math.min(i, 12) * 0.025 }}
                  className="border-b border-linea transition-colors last:border-0 hover:bg-bordo-50/50"
                >
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-3">
                      <Miniatura src={p.miniatura} className="size-11" />
                      <p className="line-clamp-2 max-w-64 text-xs text-foreground/80">{p.caption || "Sin texto"}</p>
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs tabular-nums text-muted-foreground">
                    {fechaPost(p.publicadoAt)}
                    <TotalesDistintos post={p} totalesAl={totalesAl} />
                  </td>
                  <td className="px-3 py-2">
                    <span className={cn(pill, ESTILO_TIPO[p.tipo] ?? "border-linea bg-superficie text-foreground/70")}>{p.tipo}</span>
                  </td>
                  {METRICAS.map((m) => (
                    <td key={m.col} className="px-3 py-2 text-right">
                      <Valor v={p[m.col]} />
                    </td>
                  ))}
                  <td className="px-3 py-2 text-right">
                    <Enlace href={p.permalink} />
                  </td>
                </motion.tr>
              ))}
            </AnimatePresence>
          </tbody>
        </table>
      </div>
    </>
  );
}
