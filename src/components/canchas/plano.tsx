"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";
import {
  SUPERFICIES,
  descripcionAccesible,
  etiquetaEstado,
  tamanoPlano,
  type Cancha,
  type ElementoPlano,
  type EstadoCancha,
  type Plano,
} from "@/lib/canchas/modelo";

/**
 * Plano de la sede: vista isométrica con CSS 3D (perspective + rotateX/rotateZ,
 * transform-style: preserve-3d) o plano 2D. Cada cancha es una losa-botón.
 *
 * Ojo con el 3D: ningún elemento de la cadena preserve-3d puede tener
 * opacity < 1, overflow, filter ni clip (aplanan). La opacidad se anima solo
 * en hojas (sombras, pastillas, capas de color).
 */

const INCLINACION = { rotateX: 56, rotateZ: -38, scale: 0.84, y: "3%" };
const PLANO_2D = { rotateX: 0, rotateZ: 0, scale: 0.97, y: "0%" };
/** Grosor de la losa (px del plano). */
const GROSOR = 9;
const ALTURA = { base: 0, hover: 10, elegida: 20 };

const resorte = { type: "spring" as const, stiffness: 260, damping: 26 };
const sinAnimar = { duration: 0 };

export interface PlanoProps {
  plano: Plano;
  canchas: Cancha[];
  estados: Map<string, EstadoCancha>;
  seleccion: string | null;
  onSeleccionar: (canchaId: string) => void;
  modo3d: boolean;
  reducido: boolean;
  /** "20:00": para el aria-label y para animar el cambio de turno. */
  hora: string;
  /** Turnos ya pasados o día cerrado: atenúa los estados. */
  atenuado?: boolean;
  className?: string;
}

export function PlanoSede({
  plano,
  canchas,
  estados,
  seleccion,
  onSeleccionar,
  modo3d,
  reducido,
  hora,
  atenuado,
  className,
}: PlanoProps) {
  const { w, h } = tamanoPlano(plano);
  const tresD = modo3d && !reducido;
  const transicion = reducido ? sinAnimar : { duration: 0.8, ease: [0.16, 1, 0.3, 1] as const };
  const [hover, setHover] = useState<string | null>(null);
  const botones = useRef(new Map<string, HTMLButtonElement>());

  const porCodigo = new Map(canchas.map((c) => [c.codigo, c]));
  const enPlano = plano.elementos
    .filter((e) => e.tipo === "cancha" && e.codigo && porCodigo.has(e.codigo))
    .sort((a, b) => a.x - b.x || a.y - b.y);

  // Flechas: moverse entre canchas de izquierda a derecha.
  function teclado(e: React.KeyboardEvent) {
    if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    const ids = enPlano.map((el) => porCodigo.get(el.codigo!)!.id);
    if (ids.length === 0) return;
    const actual = ids.findIndex((id) => botones.current.get(id) === document.activeElement);
    let i = actual;
    if (e.key === "Home") i = 0;
    else if (e.key === "End") i = ids.length - 1;
    else if (e.key === "ArrowRight" || e.key === "ArrowDown") i = actual < 0 ? 0 : (actual + 1) % ids.length;
    else i = actual < 0 ? ids.length - 1 : (actual - 1 + ids.length) % ids.length;
    e.preventDefault();
    botones.current.get(ids[i])?.focus();
  }

  return (
    <div
      className={cn(
        "relative w-full select-none overflow-hidden rounded-2xl border border-linea bg-[radial-gradient(ellipse_at_50%_35%,#fffdf9_0%,#f3eee6_70%,#ebe4d9_100%)] [container-type:inline-size]",
        className
      )}
      style={{ aspectRatio: `${w} / ${Math.round(h * 1.12)}` }}
      onKeyDown={teclado}
      role="group"
      aria-label={`Plano de canchas, turno de las ${hora}`}
    >
      <div className="absolute inset-0 flex items-center justify-center" style={{ perspective: "1600px", perspectiveOrigin: "50% 20%" }}>
        <motion.div
          className="relative w-[94%] rounded-[1.4%] bg-[#e6dfd3] shadow-[0_30px_60px_-30px_rgba(26,26,26,0.35)]"
          style={{
            aspectRatio: `${w} / ${h}`,
            transformStyle: "preserve-3d",
            backgroundImage:
              "linear-gradient(rgba(115,13,50,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(115,13,50,0.05) 1px, transparent 1px)",
            backgroundSize: "5% 9.4%",
          }}
          initial={false}
          animate={tresD ? INCLINACION : PLANO_2D}
          transition={transicion}
        >
          {plano.elementos.map((el, i) => {
            if (el.tipo === "zona") return <Zona key={`z${i}`} el={el} w={w} h={h} tresD={tresD} transicion={transicion} />;
            if (el.tipo === "etiqueta") return <Etiqueta key={`e${i}`} el={el} w={w} h={h} />;
            const cancha = el.codigo ? porCodigo.get(el.codigo) : undefined;
            if (!cancha) return <Hueco key={`h${i}`} el={el} w={w} h={h} />;
            const estado = estados.get(cancha.id) ?? ({ tipo: "cerrado", motivo: "" } as EstadoCancha);
            return (
              <Losa
                key={cancha.id}
                ref={(b) => {
                  if (b) botones.current.set(cancha.id, b);
                  else botones.current.delete(cancha.id);
                }}
                el={el}
                w={w}
                h={h}
                cancha={cancha}
                estado={estado}
                hora={hora}
                tresD={tresD}
                reducido={reducido}
                transicion={transicion}
                elegida={seleccion === cancha.id}
                encima={hover === cancha.id}
                atenuado={!!atenuado}
                onHover={(si) => setHover(si ? cancha.id : (prev) => (prev === cancha.id ? null : prev))}
                onElegir={() => onSeleccionar(cancha.id)}
              />
            );
          })}
        </motion.div>
      </div>
    </div>
  );
}

function caja(el: ElementoPlano, w: number, h: number): React.CSSProperties {
  return {
    position: "absolute",
    left: `${(el.x / w) * 100}%`,
    top: `${(el.y / h) * 100}%`,
    width: `${(el.w / w) * 100}%`,
    height: `${(el.h / h) * 100}%`,
  };
}

// ------------------------------------------------------------
// Losa (cancha)
// ------------------------------------------------------------

const ESTILO_PASTILLA: Record<EstadoCancha["tipo"], string> = {
  libre: "bg-emerald-600 text-white",
  reservada: "bg-bordo-800 text-white",
  bloqueada: "bg-slate-500 text-white",
  cerrado: "bg-slate-800/85 text-slate-100",
};

const TINTE: Record<EstadoCancha["tipo"], string> = {
  libre: "transparent",
  reservada: "rgba(115,13,50,0.38)",
  bloqueada: "repeating-linear-gradient(135deg, rgba(71,85,105,0.42) 0 6px, rgba(71,85,105,0.22) 6px 12px)",
  cerrado: "rgba(30,30,30,0.45)",
};

interface LosaProps {
  ref: React.Ref<HTMLButtonElement>;
  el: ElementoPlano;
  w: number;
  h: number;
  cancha: Cancha;
  estado: EstadoCancha;
  hora: string;
  tresD: boolean;
  reducido: boolean;
  transicion: object;
  elegida: boolean;
  encima: boolean;
  atenuado: boolean;
  onHover: (si: boolean) => void;
  onElegir: () => void;
}

function Losa({ ref, el, w, h, cancha, estado, hora, tresD, reducido, transicion, elegida, encima, atenuado, onHover, onElegir }: LosaProps) {
  const sup = SUPERFICIES[cancha.superficie] ?? SUPERFICIES.otro;
  const altura = elegida ? ALTURA.elegida : encima ? ALTURA.hover : ALTURA.base;
  const etiqueta = etiquetaEstado(estado);
  const mov = reducido ? sinAnimar : resorte;

  return (
    <>
      {/* Sombra en el piso: crece y se difumina cuando la losa sube. */}
      {tresD && (
        <motion.div
          aria-hidden
          style={{ ...caja(el, w, h), borderRadius: 4, background: "rgba(26,26,26,0.55)", filter: "blur(6px)" }}
          initial={false}
          animate={{ opacity: altura === 0 ? 0 : elegida ? 0.38 : 0.22, scale: elegida ? 1.04 : 1 }}
          transition={mov}
        />
      )}
      <motion.button
        ref={ref}
        type="button"
        aria-pressed={elegida}
        aria-label={descripcionAccesible(cancha, estado, hora)}
        onClick={onElegir}
        onPointerEnter={() => onHover(true)}
        onPointerLeave={() => onHover(false)}
        onFocus={() => onHover(true)}
        onBlur={() => onHover(false)}
        className="group cursor-pointer outline-none"
        style={{ ...caja(el, w, h), transformStyle: "preserve-3d" }}
        initial={false}
        animate={{ z: tresD ? altura + GROSOR : 0, scale: !tresD && (elegida || encima) ? 1.025 : 1 }}
        transition={mov}
        whileTap={reducido ? undefined : { scale: 0.985 }}
      >
        {/* Tapa */}
        <span
          className="absolute inset-0 block rounded-[3px] transition-shadow duration-300 group-focus-visible:shadow-[0_0_0_3px_#f7b643]"
          style={{
            backgroundColor: sup.tapa,
            backgroundImage: sup.textura,
            boxShadow: elegida
              ? "0 0 0 3px #730d32, 0 0 0 6px rgba(115,13,50,0.18), inset 0 0 0 1px rgba(255,255,255,0.25)"
              : "inset 0 0 0 1px rgba(255,255,255,0.28), inset 0 -2px 0 rgba(0,0,0,0.08)",
          }}
        >
          <LineasCancha />
          <AnimatePresence initial={false}>
            <motion.span
              key={estado.tipo + etiqueta}
              aria-hidden
              className="absolute inset-0 block rounded-[3px]"
              style={{ background: TINTE[estado.tipo] }}
              initial={{ opacity: 0 }}
              animate={{ opacity: atenuado && estado.tipo !== "cerrado" ? 0.55 : 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reducido ? 0 : 0.35 }}
            />
          </AnimatePresence>
        </span>

        {/* Caras laterales: grosor de la losa (solo en 3D). */}
        {tresD && (
          <>
            <span
              aria-hidden
              className="absolute left-0 top-full block w-full"
              style={{ height: GROSOR, background: sup.frente, transformOrigin: "top", transform: "rotateX(-90deg)" }}
            />
            <span
              aria-hidden
              className="absolute right-full top-0 block h-full"
              style={{ width: GROSOR, background: sup.lado, transformOrigin: "right", transform: "rotateY(-90deg)" }}
            />
          </>
        )}

        {/* Rótulo: de frente a quien mira (deshace la inclinación). */}
        <motion.span
          className="pointer-events-none absolute left-1/2 top-1/2 block"
          style={{ transformStyle: "preserve-3d" }}
          initial={false}
          animate={{ rotateZ: tresD ? 38 : 0 }}
          transition={transicion}
        >
          <motion.span
            className="block"
            style={{ transformStyle: "preserve-3d", transformOrigin: "50% 100%" }}
            initial={false}
            animate={{ rotateX: tresD ? -56 : 0, x: "-50%", y: tresD ? "-92%" : "-50%" }}
            transition={transicion}
          >
            <span className="flex flex-col items-center gap-[0.5cqw]">
              <span
                className={cn(
                  "rounded-md px-[1.1cqw] font-display leading-none tracking-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]",
                  elegida && "bg-bordo-800"
                )}
                style={{ fontSize: "clamp(12px, 3.6cqw, 24px)" }}
              >
                {cancha.codigo}
              </span>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={`${hora}-${estado.tipo}-${etiqueta}`}
                  initial={reducido ? false : { opacity: 0, y: 6, scale: 0.85 }}
                  animate={{ opacity: atenuado ? 0.7 : 1, y: 0, scale: 1 }}
                  exit={reducido ? undefined : { opacity: 0, y: -6, scale: 0.85 }}
                  transition={{ duration: reducido ? 0 : 0.3, ease: [0.33, 1, 0.68, 1] }}
                  className={cn(
                    "block max-w-[24cqw] truncate whitespace-nowrap rounded-full px-[1.2cqw] py-[0.3cqw] font-heading font-medium leading-tight shadow-sm",
                    ESTILO_PASTILLA[estado.tipo]
                  )}
                  style={{ fontSize: "clamp(8px, 1.75cqw, 12px)" }}
                >
                  {etiqueta}
                </motion.span>
              </AnimatePresence>
            </span>
          </motion.span>
        </motion.span>
      </motion.button>
    </>
  );
}

/** Líneas de juego sutiles (decorativas). */
function LineasCancha() {
  return (
    <svg aria-hidden className="absolute inset-[7%] block h-[86%] w-[86%] overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
      <rect x="0" y="0" width="100" height="100" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
      <line x1="0" y1="50" x2="100" y2="50" stroke="rgba(255,255,255,0.5)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <ellipse cx="50" cy="50" rx="16" ry="9" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

// ------------------------------------------------------------
// Zona, etiqueta y cancha sin cargar
// ------------------------------------------------------------

function Zona({ el, w, h, tresD, transicion }: { el: ElementoPlano; w: number; h: number; tresD: boolean; transicion: object }) {
  return (
    <motion.div
      aria-hidden
      className="pointer-events-none"
      style={{ ...caja(el, w, h), transformStyle: "preserve-3d" }}
      initial={false}
      animate={{ z: tresD ? 4 : 0 }}
      transition={transicion}
    >
      <span
        className="absolute inset-0 flex items-center justify-center rounded-[3px] border border-[#cfc6b8]"
        style={{
          background: "repeating-linear-gradient(135deg, #ddd5c8 0 5px, #cfc5b6 5px 10px)",
        }}
      >
        {el.texto && (
          <span className="font-heading uppercase tracking-editorial text-[#7d7466]" style={{ fontSize: "clamp(7px, 1.4cqw, 11px)" }}>
            {el.texto}
          </span>
        )}
      </span>
      {tresD && (
        <span
          className="absolute left-0 top-full block w-full"
          style={{ height: 4, background: "#bcb2a3", transformOrigin: "top", transform: "rotateX(-90deg)" }}
        />
      )}
    </motion.div>
  );
}

function Etiqueta({ el, w, h }: { el: ElementoPlano; w: number; h: number }) {
  return (
    <div aria-hidden className="pointer-events-none flex items-center justify-center" style={caja(el, w, h)}>
      <span
        className="rounded-full border border-dashed border-[#b9ae9e] px-[1.4cqw] py-[0.3cqw] font-heading uppercase tracking-editorial text-[#857b6c]"
        style={{ fontSize: "clamp(7px, 1.5cqw, 11px)" }}
      >
        {el.texto}
      </span>
    </div>
  );
}

function Hueco({ el, w, h }: { el: ElementoPlano; w: number; h: number }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none flex items-center justify-center rounded-[3px] border border-dashed border-[#b9ae9e]"
      style={caja(el, w, h)}
    >
      <span className="font-heading text-[#857b6c]" style={{ fontSize: "clamp(8px, 1.6cqw, 12px)" }}>
        {el.codigo ?? "?"}
      </span>
    </div>
  );
}
