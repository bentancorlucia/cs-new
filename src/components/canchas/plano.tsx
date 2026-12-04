"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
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

/** Cámara del 3D. La perspectiva va en proporción al ancho (cqw) para que el
 * encuadre sea el mismo en un teléfono y en un monitor. */
const VISTA = { rotateX: 54, rotateZ: -36, perspectiva: 2.6, origenY: 0.3, piso: 0.94, margen: 0.035 };
/** Lo más alto (aros + losa elegida) y lo más bajo (canto del piso), en unidades del plano. */
const Z_TOPE = 50;
const Z_PISO = -5;
/** Grosor de la losa y alturas, en unidades del plano (se pasan a px con el ancho real). */
const GROSOR = 6.5;
const ALTURA = { base: 0, hover: 7, elegida: 14 };
const CANTO_PISO = 4;
/** Subsuelo: cuánto más abajo se dibuja en 3D (vista "explotada", para que se vea entero),
 * su placa y su margen alrededor de lo que contiene; en 2D va debajo del plano, a HUECO. */
const SUBSUELO = { prof: 440, placa: 4, margen: 10, tope: 30, hueco: 24 };

const resorte = { type: "spring" as const, stiffness: 260, damping: 26 };
const sinAnimar = { duration: 0 };

interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Rectángulo (con margen) que ocupan los elementos del subsuelo; null si no hay. */
function rectSubsuelo(elementos: ElementoPlano[]): Rect | null {
  const abajo = elementos.filter((e) => (e.nivel ?? 0) < 0);
  if (abajo.length === 0) return null;
  const m = SUBSUELO.margen;
  return {
    x0: Math.min(...abajo.map((e) => e.x)) - m,
    y0: Math.min(...abajo.map((e) => e.y)) - m,
    x1: Math.max(...abajo.map((e) => e.x + e.w)) + m,
    y1: Math.max(...abajo.map((e) => e.y + e.h)) + m,
  };
}

/**
 * Escala y desplazamiento del piso inclinado para que entre entero (con las
 * esquinas cercanas agrandadas por la perspectiva, los aros arriba y el
 * subsuelo abajo), la proporción del recuadro que lo aprovecha a lo ancho, y
 * el encuadre 2D (con el subsuelo debajo del plano). Puro: depende solo del
 * tamaño del plano y de dónde está el subsuelo.
 */
function encuadre(w: number, h: number, sub: Rect | null) {
  const { rotateX, rotateZ, perspectiva: P, origenY, piso: F, margen: m } = VISTA;
  const rad = (d: number) => (d * Math.PI) / 180;
  const [cz, sz, cx, sx] = [Math.cos(rad(rotateZ)), Math.sin(rad(rotateZ)), Math.cos(rad(rotateX)), Math.sin(rad(rotateX))];
  const fw = F;
  const fh = (F * h) / w;
  const un = F / w;

  const puntos: [number, number, number][] = [];
  for (const x of [0, w]) for (const y of [0, h]) for (const z of [Z_PISO, Z_TOPE]) puntos.push([x, y, z]);
  if (sub)
    for (const x of [sub.x0, sub.x1])
      for (const y of [sub.y0, sub.y1])
        for (const z of [-SUBSUELO.prof - SUBSUELO.placa, -SUBSUELO.prof + SUBSUELO.tope]) puntos.push([x, y, z]);

  // Caja proyectada (en anchos de recuadro) de todo el volumen.
  function caja(A: number, s: number, tx: number, ty: number) {
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [px, py, pz] of puntos) {
      const x = (px - w / 2) * un;
      const y = (py - h / 2) * un;
      const z = pz * un * s;
      const rx = x * cz - y * sz;
      const ry = x * sz + y * cz;
      const py2 = ry * cx - z * sx;
      const pz2 = ry * sx + z * cx;
      const f = P / (P - pz2);
      const X = 0.5 + (tx + s * rx) * f;
      const oy = A * origenY;
      const Y = oy + (A / 2 + ty + s * py2 - oy) * f;
      [x0, x1, y0, y1] = [Math.min(x0, X), Math.max(x1, X), Math.min(y0, Y), Math.max(y1, Y)];
    }
    return { x0, x1, y0, y1 };
  }

  function ajustar(A: number) {
    let [lo, hi, tx, ty] = [0.1, 1.6, 0, 0];
    for (let i = 0; i < 26; i++) {
      const s = (lo + hi) / 2;
      [tx, ty] = [0, 0];
      for (let k = 0; k < 4; k++) {
        const c = caja(A, s, tx, ty);
        tx += 0.5 - (c.x0 + c.x1) / 2;
        ty += A / 2 - (c.y0 + c.y1) / 2;
      }
      const c = caja(A, s, tx, ty);
      if (c.x0 >= m && c.x1 <= 1 - m && c.y0 >= m && c.y1 <= A - m) lo = s;
      else hi = s;
    }
    return { s: lo, tx, ty, ancho: caja(A, lo, tx, ty) };
  }

  // 2D: el subsuelo va debajo del plano.
  const desplazamiento = sub ? h - sub.y0 + SUBSUELO.hueco : 0;
  const alto2D = sub ? Math.max(h, sub.y1 + desplazamiento) : h;

  // El recuadro más bajo en el que el 3D ya llena el ancho (y que entra el 2D).
  let A = Math.max((h / w) * 1.05, alto2D * un * 0.97 + 2 * m);
  let r = ajustar(A);
  while (r.ancho.x1 - r.ancho.x0 < 1 - 2 * m - 0.004 && A < (h / w) * 2.2) {
    A += 0.01;
    r = ajustar(A);
  }
  const s2 = Math.min(0.97, (A - 2 * m) / (alto2D * un));
  return {
    aspecto: 1 / A,
    escala: r.s,
    desplazamiento,
    inclinado: { rotateX, rotateZ, scale: r.s, x: `${(r.tx / fw) * 100}%`, y: `${(r.ty / fh) * 100}%` },
    plano2d: { rotateX: 0, rotateZ: 0, scale: s2, x: "0%", y: `${(-((alto2D - h) / 2) * s2 * 100) / h}%` },
  };
}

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
  const sub = useMemo(() => rectSubsuelo(plano.elementos), [plano.elementos]);
  const camara = useMemo(() => encuadre(w, h, sub), [w, h, sub]);
  const marco = useRef<HTMLDivElement>(null);
  const [ancho, setAncho] = useState(0);
  useLayoutEffect(() => {
    const nodo = marco.current;
    if (!nodo) return;
    setAncho(nodo.clientWidth);
    const ro = new ResizeObserver(([e]) => setAncho(e.contentRect.width));
    ro.observe(nodo);
    return () => ro.disconnect();
  }, []);
  /** px por unidad del plano, en el plano del piso (antes de su scale). */
  const up = ((ancho || 900) * VISTA.piso) / w;
  /** Lo mismo para alturas en z: el scale del piso no las achica, así que van ya escaladas. */
  const u = up * camara.escala;
  const transicion = reducido ? sinAnimar : { duration: 0.8, ease: [0.16, 1, 0.3, 1] as const };
  const [hover, setHover] = useState<string | null>(null);
  const botones = useRef(new Map<string, HTMLButtonElement>());

  const porCodigo = new Map(canchas.map((c) => [c.codigo, c]));
  const enPlano = plano.elementos
    .filter((e) => e.tipo === "cancha" && e.codigo && porCodigo.has(e.codigo))
    .sort((a, b) => (b.nivel ?? 0) - (a.nivel ?? 0) || a.x - b.x || a.y - b.y);

  const arriba = plano.elementos.filter((e) => (e.nivel ?? 0) >= 0);
  const abajo = plano.elementos.filter((e) => (e.nivel ?? 0) < 0);

  function dibujar(el: ElementoPlano, key: string) {
    if (el.tipo === "zona") return <Zona key={key} el={el} w={w} h={h} u={u} tresD={tresD} transicion={transicion} />;
    if (el.tipo === "etiqueta") return <Etiqueta key={key} el={el} w={w} h={h} />;
    if (el.tipo === "escalera")
      return (el.nivel ?? 0) < 0 ? (
        <EscaleraLlegada key={key} el={el} w={w} h={h} up={up} u={u} tresD={tresD} reducido={reducido} />
      ) : (
        <BocaEscalera key={key} el={el} w={w} h={h} up={up} u={u} tresD={tresD} reducido={reducido} />
      );
    const cancha = el.codigo ? porCodigo.get(el.codigo) : undefined;
    if (!cancha) return <Hueco key={key} el={el} w={w} h={h} />;
    const estado = estados.get(cancha.id) ?? ({ tipo: "cerrado", motivo: "" } as EstadoCancha);
    // Puerta del gimnasio: donde llega una escalera de su mismo nivel, por detrás.
    const llegada = plano.elementos.find(
      (e) => e.tipo === "escalera" && (e.nivel ?? 0) === (el.nivel ?? 0) && e.y + e.h <= el.y && e.x < el.x + el.w && e.x + e.w > el.x
    );
    const puerta: [number, number] | null = llegada
      ? [Math.max(llegada.x, el.x) - el.x, Math.min(llegada.x + llegada.w, el.x + el.w) - el.x]
      : null;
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
        u={u}
        up={up}
        cancha={cancha}
        estado={estado}
        hora={hora}
        tresD={tresD}
        reducido={reducido}
        transicion={transicion}
        elegida={seleccion === cancha.id}
        encima={hover === cancha.id}
        atenuado={!!atenuado}
        puerta={puerta}
        onHover={(si) => setHover(si ? cancha.id : (prev) => (prev === cancha.id ? null : prev))}
        onElegir={() => onSeleccionar(cancha.id)}
      />
    );
  }

  // Flechas: moverse entre canchas de izquierda a derecha (el subsuelo al final).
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
      ref={marco}
      className={cn(
        "relative w-full select-none overflow-hidden rounded-2xl border border-linea bg-[radial-gradient(ellipse_at_50%_35%,#fffdf9_0%,#f3eee6_70%,#ebe4d9_100%)] [container-type:inline-size]",
        className
      )}
      style={{ aspectRatio: camara.aspecto }}
      onKeyDown={teclado}
      role="group"
      aria-label={`Plano de canchas, turno de las ${hora}`}
    >
      <div
        className="absolute inset-0 flex items-center justify-center"
        style={{ perspective: `${VISTA.perspectiva * 100}cqw`, perspectiveOrigin: `50% ${VISTA.origenY * 100}%` }}
      >
        <motion.div
          className="relative w-[94%] rounded-[1.4%] shadow-[0_30px_60px_-30px_rgba(26,26,26,0.35)]"
          style={{ aspectRatio: `${w} / ${h}`, transformStyle: "preserve-3d" }}
          initial={false}
          animate={tresD ? camara.inclinado : camara.plano2d}
          transition={transicion}
        >
          <Suelo huecos={arriba.filter((e) => e.tipo === "escalera")} w={w} h={h} />
          {/* Canto del piso (maqueta): frente y lado izquierdo. */}
          {tresD && <Canto grosor={CANTO_PISO * u} colores={["#d3c9b9", "#c4b9a7", "#b9ad9a", "#cbc0ae"]} />}
          {arriba.map((el, i) => dibujar(el, `a${i}`))}

          {sub && (
            <motion.div
              className="pointer-events-none absolute inset-0"
              style={{ transformStyle: "preserve-3d" }}
              initial={false}
              animate={tresD ? { z: -SUBSUELO.prof * u, y: 0 } : { z: 0, y: camara.desplazamiento * up }}
              transition={transicion}
            >
              <PlacaSubsuelo r={sub} up={up} u={u} tresD={tresD} reducido={reducido} />
              {/* preserve-3d hace de bloque contenedor: tiene que medir lo mismo que el piso. */}
              <div className="absolute inset-0" style={{ transformStyle: "preserve-3d" }}>
                {abajo.map((el, i) => dibujar(el, `b${i}`))}
              </div>
            </motion.div>
          )}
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

/** Turno ocupado solo en parte: pastilla mitad libre, mitad ocupada. */
const PASTILLA_PARCIAL: Partial<Record<EstadoCancha["tipo"], string>> = {
  reservada: "linear-gradient(90deg, #059669 0 50%, #730d32 50% 100%)",
  bloqueada: "linear-gradient(90deg, #059669 0 50%, #64748b 50% 100%)",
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
  /** px por unidad del plano: en altura (u) y en el plano (up). */
  u: number;
  up: number;
  cancha: Cancha;
  estado: EstadoCancha;
  hora: string;
  tresD: boolean;
  reducido: boolean;
  transicion: object;
  elegida: boolean;
  encima: boolean;
  atenuado: boolean;
  /** Gimnasio: tramo de la pared del fondo (en unidades, desde su borde izquierdo) que es puerta. */
  puerta?: [number, number] | null;
  onHover: (si: boolean) => void;
  onElegir: () => void;
}

function Losa({ ref, el, w, h, u, up, cancha, estado, hora, tresD, reducido, transicion, elegida, encima, atenuado, puerta, onHover, onElegir }: LosaProps) {
  const sup = SUPERFICIES[cancha.superficie] ?? SUPERFICIES.otro;
  const altura = elegida ? ALTURA.elegida : encima ? ALTURA.hover : ALTURA.base;
  const etiqueta = etiquetaEstado(estado);
  const mov = reducido ? sinAnimar : resorte;
  const equipo = new Set(cancha.equipamiento);
  const gimnasio = cancha.tipo === "gimnasio";
  const parcial = (estado.tipo === "reservada" || estado.tipo === "bloqueada") && !!estado.parcial;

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
        className="group pointer-events-auto cursor-pointer outline-none"
        style={{ ...caja(el, w, h), transformStyle: "preserve-3d" }}
        initial={false}
        animate={{ z: tresD ? (altura + GROSOR) * u : 0, scale: !tresD && (elegida || encima) ? 1.025 : 1 }}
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
          {gimnasio ? (
            <PisoGimnasio />
          ) : (
            <LineasCancha equipo={equipo} simbolos={!tresD} acostada={el.w > el.h} reducido={reducido} />
          )}
          {/* Luz cenital: más clara arriba a la izquierda. */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 block rounded-[3px]"
            style={{
              background:
                "linear-gradient(135deg, rgba(255,255,255,0.2) 0%, rgba(255,255,255,0.04) 45%, rgba(0,0,0,0.07) 100%)",
            }}
          />
          <AnimatePresence initial={false}>
            <motion.span
              key={estado.tipo + etiqueta}
              aria-hidden
              className="absolute inset-0 block rounded-[3px]"
              style={{ background: TINTE[estado.tipo] }}
              initial={{ opacity: 0 }}
              animate={{ opacity: (atenuado && estado.tipo !== "cerrado" ? 0.55 : 1) * (parcial ? 0.5 : 1) }}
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
              style={{ height: GROSOR * u, background: `linear-gradient(${sup.frente}, ${sup.lado})`, transformOrigin: "top", transform: "rotateX(-90deg)" }}
            />
            <span
              aria-hidden
              className="absolute right-full top-0 block h-full"
              style={{ width: GROSOR * u, background: sup.lado, transformOrigin: "right", transform: "rotateY(-90deg)" }}
            />
          </>
        )}

        {gimnasio ? (
          <>
            <ParedesGimnasio ancho={el.w} largo={el.h} puerta={puerta ?? null} up={up} uz={u} reducido={reducido} visible={tresD} />
            <Maquinas ancho={el.w} largo={el.h} up={up} uz={u} reducido={reducido} visible={tresD} />
          </>
        ) : (
          <Equipamiento equipo={equipo} ancho={el.w} largo={el.h} up={up} uz={u} reducido={reducido} visible={tresD} />
        )}

        {/* Rótulo: de frente a quien mira (deshace la inclinación); flota sobre la red. */}
        <motion.span
          className="pointer-events-none absolute left-1/2 top-1/2 block"
          style={{ transformStyle: "preserve-3d" }}
          initial={false}
          animate={{
            rotateZ: tresD ? -VISTA.rotateZ : 0,
            z: tresD ? (equipo.has("red_voley") ? RED.tope + 3 : 2) * u : 0,
          }}
          transition={transicion}
        >
          <motion.span
            className="block"
            style={{ transformStyle: "preserve-3d", transformOrigin: "50% 100%" }}
            initial={false}
            animate={{ rotateX: tresD ? -VISTA.rotateX : 0, x: "-50%", y: tresD ? "-92%" : "-50%" }}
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
                  style={{
                    fontSize: "clamp(8px, 1.75cqw, 12px)",
                    background: parcial ? PASTILLA_PARCIAL[estado.tipo] : undefined,
                  }}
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

/** Líneas de juego sutiles y, en el 2D, el equipamiento visto desde arriba. */
function LineasCancha({
  equipo,
  simbolos,
  acostada,
  reducido,
}: {
  equipo: Set<string>;
  simbolos: boolean;
  /** Más ancha que larga: el juego va de costado (líneas giradas). */
  acostada: boolean;
  reducido: boolean;
}) {
  const trazo = { vectorEffect: "non-scaling-stroke" as const, fill: "none" };
  return (
    <svg aria-hidden className="absolute inset-[7%] block h-[86%] w-[86%] overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
      <rect x="0" y="0" width="100" height="100" stroke="rgba(255,255,255,0.55)" strokeWidth="1.2" {...trazo} />
      <g transform={acostada ? "rotate(90 50 50)" : undefined}>
        <line x1="0" y1="50" x2="100" y2="50" stroke="rgba(255,255,255,0.5)" strokeWidth="1" {...trazo} />
        <ellipse cx="50" cy="50" rx="16" ry="9" stroke="rgba(255,255,255,0.45)" strokeWidth="1" {...trazo} />
        <motion.g initial={false} animate={{ opacity: simbolos ? 1 : 0 }} transition={{ duration: reducido ? 0 : 0.35 }}>
          {equipo.has("arcos") && (
            <>
              <rect x="40" y="-4.5" width="20" height="4.5" stroke="rgba(255,255,255,0.9)" strokeWidth="1.6" {...trazo} />
              <rect x="40" y="100" width="20" height="4.5" stroke="rgba(255,255,255,0.9)" strokeWidth="1.6" {...trazo} />
            </>
          )}
          {equipo.has("aros") && (
            <>
              <line x1="44" y1="1.5" x2="56" y2="1.5" stroke="rgba(255,255,255,0.9)" strokeWidth="2" {...trazo} />
              <ellipse cx="50" cy="4.5" rx="2.8" ry="1.9" stroke="#f97316" strokeWidth="1.6" {...trazo} />
              <line x1="44" y1="98.5" x2="56" y2="98.5" stroke="rgba(255,255,255,0.9)" strokeWidth="2" {...trazo} />
              <ellipse cx="50" cy="95.5" rx="2.8" ry="1.9" stroke="#f97316" strokeWidth="1.6" {...trazo} />
            </>
          )}
          {equipo.has("red_voley") && (
            <>
              <line x1="-5" y1="50" x2="105" y2="50" stroke="rgba(31,31,31,0.55)" strokeWidth="2.2" strokeDasharray="3 2" {...trazo} />
              <circle cx="-5" cy="50" r="1.2" fill="rgba(255,255,255,0.95)" />
              <circle cx="105" cy="50" r="1.2" fill="rgba(255,255,255,0.95)" />
            </>
          )}
        </motion.g>
      </g>
    </svg>
  );
}

// ------------------------------------------------------------
// Equipamiento 3D: arcos, aros y red de vóley
// ------------------------------------------------------------
// Medidas en unidades del plano (una cancha de fútbol 5 mide ~150 de ancho),
// exageradas como en una maqueta para que se lean.
// Lo que va sobre la tapa se mide con `up`; las alturas (z) con `uz`, porque
// el scale del piso no achica la profundidad.

const ARCO = { ancho: 30, alto: 13, fondo: 8, fondoAlto: 0.55, palo: 1.1 };
const ARO = { tablero: 15, tableroAlto: 9.5, tableroBase: 18, aro: 19.5, diametro: 6, poste: 25 };
const RED = { base: 9, tope: 16, poste: 17 };

const MALLA_BLANCA: React.CSSProperties = {
  backgroundColor: "rgba(255,255,255,0.12)",
  backgroundImage:
    "repeating-linear-gradient(0deg, rgba(255,255,255,0.75) 0 1px, transparent 1px 4px), repeating-linear-gradient(90deg, rgba(255,255,255,0.75) 0 1px, transparent 1px 4px)",
};
const MALLA_NEGRA: React.CSSProperties = {
  backgroundColor: "rgba(20,20,20,0.08)",
  backgroundImage:
    "repeating-linear-gradient(0deg, rgba(20,20,20,0.6) 0 1px, transparent 1px 4px), repeating-linear-gradient(90deg, rgba(20,20,20,0.6) 0 1px, transparent 1px 4px)",
};

interface Pieza {
  up: number;
  uz: number;
  reducido: boolean;
  visible: boolean;
  demora: number;
}

/**
 * Plano vertical con la base centrada en (x, y) de la tapa (px), a lo largo
 * de X o de Y. Se levanta girando desde el piso. `inclinacion` -90 = parado.
 */
function Parado({
  x,
  y,
  z = 0,
  ancho,
  alto,
  eje = "x",
  inclinacion = -90,
  reducido,
  visible,
  demora,
  className,
  style,
  children,
}: Omit<Pieza, "up" | "uz"> & {
  x: number;
  y: number;
  z?: number;
  ancho: number;
  alto: number;
  eje?: "x" | "y";
  inclinacion?: number;
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}) {
  return (
    <span
      className="absolute block"
      style={{
        left: x,
        top: y,
        width: 0,
        height: 0,
        transformStyle: "preserve-3d",
        transform: `translateZ(${z}px)${eje === "y" ? " rotateZ(90deg)" : ""}`,
      }}
    >
      <motion.span
        className={cn("absolute block", className)}
        style={{ left: -ancho / 2, top: -alto, width: ancho, height: alto, transformOrigin: "50% 100%", ...style }}
        initial={reducido ? false : { rotateX: 0, opacity: 0 }}
        animate={{ rotateX: visible ? inclinacion : 0, opacity: visible ? 1 : 0 }}
        transition={
          reducido
            ? sinAnimar
            : {
                rotateX: { type: "spring", stiffness: 170, damping: 17, delay: visible ? demora : 0 },
                opacity: { duration: 0.25, delay: visible ? demora : 0.15 },
              }
        }
      >
        {children}
      </motion.span>
    </span>
  );
}

/** Pieza horizontal (aro) a una altura z, centrada en (x, y). */
function Horizontal({
  x,
  y,
  z,
  lado,
  reducido,
  visible,
  demora,
  style,
}: Omit<Pieza, "up" | "uz"> & { x: number; y: number; z: number; lado: number; style?: React.CSSProperties }) {
  return (
    <motion.span
      className="absolute block rounded-full"
      style={{ left: x - lado / 2, top: y - lado / 2, width: lado, height: lado, ...style }}
      initial={reducido ? false : { z: 0, opacity: 0, scale: 0.4 }}
      animate={{ z: visible ? z : 0, opacity: visible ? 1 : 0, scale: visible ? 1 : 0.4 }}
      transition={reducido ? sinAnimar : { ...resorte, delay: visible ? demora : 0 }}
    />
  );
}

/** Poste: dos planos cruzados para que tenga cuerpo desde cualquier lado. */
function Poste({ x, y, alto, grueso, color, ...p }: Omit<Pieza, "up" | "uz"> & { x: number; y: number; alto: number; grueso: number; color: [string, string] }) {
  return (
    <>
      <Parado {...p} x={x} y={y} ancho={grueso} alto={alto} style={{ background: color[0] }} />
      <Parado {...p} x={x} y={y} ancho={grueso} alto={alto} eje="y" style={{ background: color[1] }} />
    </>
  );
}

function Equipamiento({
  equipo,
  ancho,
  largo,
  up,
  uz,
  reducido,
  visible = true,
}: {
  equipo: Set<string>;
  /** Medidas de la cancha en unidades del plano. */
  ancho: number;
  largo: number;
  up: number;
  uz: number;
  reducido: boolean;
  visible?: boolean;
}) {
  const arcos = equipo.has("arcos");
  const aros = equipo.has("aros");
  const red = equipo.has("red_voley");
  if (!arcos && !aros && !red) return null;
  const p = { up, uz, reducido, visible };
  // Una cancha más ancha que larga (el gimnasio) juega de costado: se dibuja
  // como si fuera vertical y se gira un cuarto de vuelta sobre su centro.
  const acostada = ancho > largo;
  const [W, H] = acostada ? [largo, ancho] : [ancho, largo];
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute block"
      style={{
        transformStyle: "preserve-3d",
        left: ((ancho - W) / 2) * up,
        top: ((largo - H) / 2) * up,
        width: W * up,
        height: H * up,
        transform: acostada ? "rotateZ(90deg)" : undefined,
      }}
    >
      {(arcos || aros) &&
        [0, 1].map((lado) => (
          // El extremo de abajo es el de arriba girado media vuelta.
          <span
            key={lado}
            className="absolute inset-0 block"
            style={{ transformStyle: "preserve-3d", transform: lado ? "rotateZ(180deg)" : undefined }}
          >
            <Extremo {...p} W={W} H={H} arcos={arcos} aros={aros} demora={0.1 + lado * 0.08} />
          </span>
        ))}
      {red && <RedVoley {...p} W={W} H={H} demora={0.2} />}
    </span>
  );
}

/** Arco y/o aro del extremo de arriba de la cancha (y crece hacia adentro). */
function Extremo({ W, H, up, uz, arcos, aros, demora, ...p }: Pieza & { W: number; H: number; arcos: boolean; aros: boolean }) {
  const cx = (W / 2) * up;
  const linea = H * 0.07;
  const A = Math.min(ARCO.ancho, W * 0.32);
  const fondo = ARCO.fondo;
  const caida = ARCO.alto * (1 - ARCO.fondoAlto);
  // Techo de la red: del travesaño baja hasta el fondo.
  const techoY = fondo * up;
  const techoZ = caida * uz;
  const yPoste = arcos ? linea - fondo - 3 : linea - 4;
  const yTablero = linea + 1;
  const yAro = yTablero + 0.4 + ARO.diametro / 2;
  const q = { ...p, demora };

  return (
    <>
      {arcos && (
        <>
          <Parado {...q} x={cx} y={(linea - fondo) * up} ancho={A * up} alto={ARCO.alto * ARCO.fondoAlto * uz} style={MALLA_BLANCA} />
          <Parado
            {...q}
            x={cx}
            y={linea * up}
            z={ARCO.alto * uz}
            ancho={A * up}
            alto={Math.hypot(techoY, techoZ)}
            inclinacion={(Math.atan2(techoZ, techoY) * 180) / Math.PI}
            style={MALLA_BLANCA}
          />
          {[-1, 1].map((s) => (
            <Parado
              key={s}
              {...q}
              x={cx + (s * A * up) / 2}
              y={(linea - fondo / 2) * up}
              ancho={fondo * up}
              alto={ARCO.alto * uz}
              eje="y"
              style={{ ...MALLA_BLANCA, clipPath: `polygon(0 ${(1 - ARCO.fondoAlto) * 100}%, 100% 0, 100% 100%, 0 100%)` }}
            />
          ))}
          {/* Palos y travesaño. */}
          <Parado
            {...q}
            x={cx}
            y={linea * up}
            ancho={A * up}
            alto={ARCO.alto * uz}
            style={{
              borderStyle: "solid",
              borderColor: "#fbfbfa",
              borderWidth: `${ARCO.palo * uz}px ${ARCO.palo * up}px 0`,
              boxShadow: "inset 0 0 0 0.5px rgba(0,0,0,0.12), 0 0 0 0.5px rgba(0,0,0,0.12)",
            }}
          />
        </>
      )}
      {aros && (
        <>
          <Poste {...q} x={cx} y={yPoste * up} alto={ARO.poste * uz} grueso={1.8 * up} color={["#4b5563", "#374151"]} />
          <Parado
            {...q}
            x={cx}
            y={((yPoste + yTablero) / 2) * up}
            z={(ARO.poste - 2.6) * uz}
            ancho={(yTablero - yPoste) * up}
            alto={1.8 * uz}
            eje="y"
            style={{ background: "#4b5563" }}
          />
          <Parado
            {...q}
            demora={demora + 0.06}
            x={cx}
            y={yTablero * up}
            z={ARO.tableroBase * uz}
            ancho={ARO.tablero * up}
            alto={ARO.tableroAlto * uz}
            style={{
              background: "rgba(255,255,255,0.93)",
              border: `${0.45 * up}px solid #374151`,
              borderRadius: 1,
              boxShadow: "0 0 0 0.5px rgba(0,0,0,0.15)",
            }}
          >
            <span
              className="absolute block"
              style={{ left: "34%", width: "32%", bottom: "10%", height: "40%", border: `${0.35 * up}px solid #dc4a12` }}
            />
          </Parado>
          {(["x", "y"] as const).map((eje) => (
            <Parado
              key={eje}
              {...q}
              demora={demora + 0.12}
              x={cx}
              y={yAro * up}
              z={(ARO.aro - 4) * uz}
              ancho={ARO.diametro * 0.92 * up}
              alto={4 * uz}
              eje={eje}
              style={{ ...MALLA_BLANCA, backgroundColor: "rgba(255,255,255,0.25)", clipPath: "polygon(0 0, 100% 0, 78% 100%, 22% 100%)" }}
            />
          ))}
          <Horizontal
            {...q}
            demora={demora + 0.12}
            x={cx}
            y={yAro * up}
            z={ARO.aro * uz}
            lado={ARO.diametro * up}
            style={{ border: `${Math.max(1.2, 0.55 * up)}px solid #ea580c` }}
          />
        </>
      )}
    </>
  );
}

/** Red de vóley sobre la línea de mitad, con postes y antenas. */
function RedVoley({ W, H, up, uz, demora, ...p }: Pieza & { W: number; H: number }) {
  const y = (H / 2) * up;
  const xi = W * 0.07 - 2;
  const xd = W * 0.93 + 2;
  const q = { ...p, demora };
  return (
    <>
      {[xi, xd].map((x) => (
        <Poste key={x} {...q} x={x * up} y={y} alto={RED.poste * uz} grueso={1.4 * up} color={["#e5e7eb", "#9ca3af"]} />
      ))}
      <Parado
        {...q}
        demora={demora + 0.08}
        x={(W / 2) * up}
        y={y}
        z={RED.base * uz}
        ancho={(xd - xi) * up}
        alto={(RED.tope - RED.base) * uz}
        style={{ ...MALLA_NEGRA, borderTop: `${0.7 * uz}px solid #fafafa`, borderBottom: `${0.3 * uz}px solid #fafafa` }}
      />
      {[W * 0.07, W * 0.93].map((x) => (
        <Parado
          key={x}
          {...q}
          demora={demora + 0.14}
          x={x * up}
          y={y}
          z={RED.base * uz}
          ancho={Math.max(1.5, 0.5 * up)}
          alto={(RED.tope - RED.base + 4.5) * uz}
          style={{
            background: `repeating-linear-gradient(0deg, #dc2626 0 ${uz}px, #fafafa ${uz}px ${2 * uz}px)`,
          }}
        />
      ))}
    </>
  );
}

// ------------------------------------------------------------
// Gimnasio: una sala, no una cancha
// ------------------------------------------------------------

/** Piso de goma: borde y marcas de la zona libre (las máquinas van en 3D). */
function PisoGimnasio() {
  return (
    <svg aria-hidden className="absolute inset-[4%] block h-[92%] w-[92%]" viewBox="0 0 100 100" preserveAspectRatio="none">
      <rect x="0" y="0" width="100" height="100" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <rect x="46" y="42" width="34" height="46" fill="none" stroke="rgba(247,182,67,0.5)" strokeWidth="1" strokeDasharray="3 2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

const PARED = { alto: 19 };

/**
 * Paredes del fondo (las dos lejanas a quien mira, como una maqueta en
 * corte), con ventanas altas y una puerta donde llega la escalera. Solo en
 * 3D: en 2D se pliegan.
 */
function ParedesGimnasio({
  ancho,
  largo,
  puerta,
  up,
  uz,
  reducido,
  visible,
}: {
  ancho: number;
  largo: number;
  puerta: [number, number] | null;
  up: number;
  uz: number;
  reducido: boolean;
  visible: boolean;
}) {
  const alto = PARED.alto * uz;
  const pared = (eje: "x" | "y"): React.CSSProperties => ({
    background: `linear-gradient(${eje === "x" ? "#f1ebe1, #e4dccf" : "#e3dbcd, #d3c9b9"})`,
    boxShadow: "inset 0 0 0 0.5px rgba(0,0,0,0.12)",
  });
  const ventanas: React.CSSProperties = {
    position: "absolute",
    left: "6%",
    right: "6%",
    top: "14%",
    height: "24%",
    background: "repeating-linear-gradient(90deg, rgba(122,155,190,0.55) 0 14px, transparent 14px 20px)",
  };
  // Tramos de la pared del fondo, salteando la puerta.
  const tramos: [number, number][] = puerta
    ? [
        [0, puerta[0]],
        [puerta[1], ancho],
      ].filter(([a, b]) => b - a > 1) as [number, number][]
    : [[0, ancho]];
  const p = { reducido, visible };
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 block" style={{ transformStyle: "preserve-3d" }}>
      {tramos.map(([a, b], i) => (
        <Parado key={a} {...p} demora={0.1 + i * 0.04} x={((a + b) / 2) * up} y={0} ancho={(b - a) * up} alto={alto} style={pared("x")}>
          <span style={ventanas} />
        </Parado>
      ))}
      {puerta && (
        // Dintel sobre la puerta.
        <Parado
          {...p}
          demora={0.14}
          x={((puerta[0] + puerta[1]) / 2) * up}
          y={0}
          z={alto * 0.72}
          ancho={(puerta[1] - puerta[0]) * up}
          alto={alto * 0.28}
          style={pared("x")}
        />
      )}
      <Parado {...p} demora={0.18} x={ancho * up} y={(largo / 2) * up} ancho={largo * up} alto={alto} eje="y" style={pared("y")}>
        <span style={ventanas} />
      </Parado>
    </span>
  );
}

type Colores = [tapa: string, frente: string, lado: string];
const HIERRO: Colores = ["#3a3f47", "#23272d", "#2c3036"];
const ACERO: Colores = ["#d4d8de", "#9aa1ab", "#aab0b9"];
const BORDO: Colores = ["#8a1a40", "#5e0a28", "#6b0d2f"];
const GRIS: Colores = ["#7b8390", "#4b5563", "#5b6472"];

/** Caja 3D (tapa, frente y lado izquierdo: las caras que se ven), en unidades. */
function Caja({ x, y, z = 0, a, l, alto, colores, up, uz }: { x: number; y: number; z?: number; a: number; l: number; alto: number; colores: Colores; up: number; uz: number }) {
  const [tapa, frente, lado] = colores;
  const [X, Y, A, L, Z, H] = [x * up, y * up, a * up, l * up, z * uz, alto * uz];
  return (
    <>
      <span className="absolute block" style={{ left: X, top: Y, width: A, height: L, background: tapa, transform: `translateZ(${Z + H}px)` }} />
      <span
        className="absolute block"
        style={{ left: X, top: Y + L - H, width: A, height: H, background: frente, transformOrigin: "50% 100%", transform: `translateZ(${Z}px) rotateX(-90deg)` }}
      />
      <span
        className="absolute block"
        style={{
          left: X - L / 2,
          top: Y + L / 2 - H,
          width: L,
          height: H,
          background: lado,
          transformOrigin: "50% 100%",
          transform: `translateZ(${Z}px) rotateZ(90deg) rotateX(-90deg)`,
        }}
      />
    </>
  );
}

type Dibujo = (x: number, y: number) => React.ReactNode;

/** Máquinas del gimnasio: racks con barra, bancos, cintas, mancuernero y colchonetas. */
function Maquinas({ ancho, largo, up, uz, reducido, visible }: { ancho: number; largo: number; up: number; uz: number; reducido: boolean; visible: boolean }) {
  // Posiciones pensadas para 180 × 120; se estiran con el gimnasio. Las
  // máquinas se dibujan TAM veces más grandes que en la realidad (maqueta):
  // se pasa la unidad agrandada y la posición achicada en la misma proporción.
  const TAM = 1.4;
  const [fx, fy] = [ancho / 180, largo / 120];
  const c = { up: up * TAM, uz: uz * TAM };

  const rack: Dibujo = (x, y) => (
    <>
      {[
        [0, 0],
        [9.8, 0],
        [0, 9.8],
        [9.8, 9.8],
      ].map(([dx, dy]) => (
        <Caja key={`${dx}-${dy}`} {...c} x={x + dx} y={y + dy} a={1.2} l={1.2} alto={18} colores={HIERRO} />
      ))}
      <Caja {...c} x={x} y={y} z={16.8} a={11} l={1.2} alto={1.2} colores={HIERRO} />
      <Caja {...c} x={x} y={y + 9.8} z={16.8} a={11} l={1.2} alto={1.2} colores={HIERRO} />
      {/* Barra con discos */}
      <Caja {...c} x={x - 4} y={y + 5.1} z={11} a={19} l={0.8} alto={0.8} colores={ACERO} />
      <Caja {...c} x={x - 3} y={y + 3.2} z={9.2} a={1.3} l={4.6} alto={4.6} colores={BORDO} />
      <Caja {...c} x={x + 12.7} y={y + 3.2} z={9.2} a={1.3} l={4.6} alto={4.6} colores={BORDO} />
    </>
  );
  const banco: Dibujo = (x, y) => (
    <>
      <Caja {...c} x={x + 0.6} y={y + 1} a={3} l={11} alto={2.4} colores={GRIS} />
      <Caja {...c} x={x} y={y} z={2.4} a={4.2} l={13} alto={1.6} colores={BORDO} />
    </>
  );
  const cinta: Dibujo = (x, y) => (
    <>
      <Caja {...c} x={x} y={y} a={7} l={16} alto={2} colores={HIERRO} />
      <Caja {...c} x={x + 0.3} y={y + 0.6} z={2} a={0.9} l={0.9} alto={9} colores={GRIS} />
      <Caja {...c} x={x + 5.8} y={y + 0.6} z={2} a={0.9} l={0.9} alto={9} colores={GRIS} />
      <Caja {...c} x={x} y={y} z={11} a={7} l={2.6} alto={1.6} colores={HIERRO} />
    </>
  );
  const mancuernero: Dibujo = (x, y) => {
    const largoRack = (56 * fy) / TAM;
    const n = Math.max(3, Math.floor(largoRack / 4.2));
    return (
      <>
        <Caja {...c} x={x} y={y} a={5} l={largoRack} alto={4.5} colores={GRIS} />
        {Array.from({ length: n }, (_, i) => (
          <Caja key={i} {...c} x={x + 0.5} y={y + 1 + i * 4.2} z={4.5} a={4} l={1.6} alto={1.6} colores={HIERRO} />
        ))}
      </>
    );
  };

  const piezas: { dibujo: Dibujo; x: number; y: number }[] = [
    { dibujo: rack, x: 12, y: 28 },
    { dibujo: rack, x: 12, y: 72 },
    { dibujo: banco, x: 40, y: 26 },
    { dibujo: banco, x: 40, y: 70 },
    { dibujo: cinta, x: 92, y: 8 },
    { dibujo: cinta, x: 108, y: 8 },
    { dibujo: cinta, x: 124, y: 8 },
    { dibujo: mancuernero, x: 164, y: 30 },
  ];

  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 block" style={{ transformStyle: "preserve-3d" }}>
      {/* Colchonetas */}
      {[86, 101, 116].map((x) => (
        <span
          key={x}
          className="absolute block rounded-[2px]"
          style={{ left: x * fx * up, top: 54 * fy * up, width: 13 * up, height: 26 * fy * up, background: "#5d7ea6", boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.25)" }}
        />
      ))}
      {piezas.map((p, i) => (
        <motion.span
          key={i}
          className="absolute inset-0 block"
          style={{ transformStyle: "preserve-3d" }}
          initial={reducido ? false : { scaleZ: 0.02 }}
          animate={{ scaleZ: visible ? 1 : 0.02 }}
          transition={reducido ? sinAnimar : { type: "spring", stiffness: 200, damping: 20, delay: visible ? 0.15 + i * 0.04 : 0 }}
        >
          {p.dibujo((p.x * fx) / TAM, (p.y * fy) / TAM)}
        </motion.span>
      ))}
    </span>
  );
}

// ------------------------------------------------------------
// Suelo, subsuelo y escaleras
// ------------------------------------------------------------

/** Piso de la planta, con agujeros donde hay escaleras (para ver los escalones). */
function Suelo({ huecos, w, h }: { huecos: ElementoPlano[]; w: number; h: number }) {
  const capas = ["linear-gradient(#000 0 0)", ...huecos.map(() => "linear-gradient(#000 0 0)")].join(", ");
  const tamanos = ["100% 100%", ...huecos.map((e) => `${(e.w / w) * 100}% ${(e.h / h) * 100}%`)].join(", ");
  // background-position en %: (contenedor - capa) * p.
  const pos = (v: number, t: number, total: number) => (t >= total ? 0 : (v / (total - t)) * 100);
  const posiciones = ["0 0", ...huecos.map((e) => `${pos(e.x, e.w, w)}% ${pos(e.y, e.h, h)}%`)].join(", ");
  const mascara: React.CSSProperties = huecos.length
    ? {
        WebkitMaskImage: capas,
        maskImage: capas,
        WebkitMaskSize: tamanos,
        maskSize: tamanos,
        WebkitMaskPosition: posiciones,
        maskPosition: posiciones,
        WebkitMaskRepeat: "no-repeat",
        maskRepeat: "no-repeat",
        WebkitMaskComposite: "xor",
        maskComposite: "exclude",
      }
    : {};
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute inset-0 block rounded-[inherit] bg-[#e6dfd3]"
      style={{
        backgroundImage:
          "linear-gradient(rgba(115,13,50,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(115,13,50,0.05) 1px, transparent 1px)",
        backgroundSize: "5% 9.4%",
        ...mascara,
      }}
    />
  );
}

/** Canto de una placa (frente y lado izquierdo), colgando de su padre posicionado. */
function Canto({ grosor, colores }: { grosor: number; colores: [string, string, string, string] }) {
  return (
    <>
      <span
        aria-hidden
        className="pointer-events-none absolute left-0 top-full block w-full"
        style={{ height: grosor, background: `linear-gradient(${colores[0]}, ${colores[1]})`, transformOrigin: "top", transform: "rotateX(-90deg)" }}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute right-full top-0 block h-full"
        style={{ width: grosor, background: `linear-gradient(90deg, ${colores[2]}, ${colores[3]})`, transformOrigin: "right", transform: "rotateY(-90deg)" }}
      />
    </>
  );
}

/** Placa del subsuelo, con su rótulo y (en 3D) guías verticales hasta la planta. */
function PlacaSubsuelo({ r, up, u, tresD, reducido }: { r: Rect; up: number; u: number; tresD: boolean; reducido: boolean }) {
  const [W, H] = [(r.x1 - r.x0) * up, (r.y1 - r.y0) * up];
  const guia: React.CSSProperties = { background: "repeating-linear-gradient(0deg, rgba(115,13,50,0.4) 0 5px, transparent 5px 10px)" };
  return (
    <span aria-hidden className="absolute block" style={{ left: r.x0 * up, top: r.y0 * up, width: W, height: H, transformStyle: "preserve-3d" }}>
      <span
        className="absolute inset-0 block rounded-[6px] bg-[#d6cfc2]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(26,26,26,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(26,26,26,0.05) 1px, transparent 1px)",
          backgroundSize: "16px 16px",
          boxShadow: "inset 0 0 0 1px rgba(0,0,0,0.08), 0 24px 40px -24px rgba(26,26,26,0.4)",
        }}
      />
      <span
        className="absolute right-[2.5%] top-[3%] block font-heading uppercase tracking-editorial text-[#7d7466]"
        style={{ fontSize: "clamp(7px, 1.4cqw, 11px)" }}
      >
        Subsuelo
      </span>
      {tresD && <Canto grosor={SUBSUELO.placa * u} colores={["#c2b8a7", "#b3a894", "#a89d8a", "#bdb29f"]} />}
      {[
        [0, 0],
        [W, 0],
        [0, H],
        [W, H],
      ].map(([x, y]) => (
        <Parado key={`${x}-${y}`} x={x} y={y} ancho={1.5} alto={SUBSUELO.prof * u} reducido={reducido} visible={tresD} demora={0.35} style={guia} />
      ))}
    </span>
  );
}

const ESCALON = { cantidad: 7, alto: 3.4 };
const pisada = (i: number, n: number) =>
  `linear-gradient(rgba(40,30,20,${(0.04 + (i / n) * 0.3).toFixed(2)}), rgba(40,30,20,${(0.04 + (i / n) * 0.3).toFixed(2)})), #ddd6ca`;
const contrahuella = (i: number, n: number) =>
  `linear-gradient(rgba(40,30,20,${(0.1 + (i / n) * 0.3).toFixed(2)}), rgba(40,30,20,${(0.1 + (i / n) * 0.3).toFixed(2)})), #bdb4a6`;

interface PropsEscalera {
  el: ElementoPlano;
  w: number;
  h: number;
  up: number;
  u: number;
  tresD: boolean;
  reducido: boolean;
}

/** Boca de la escalera en la planta: un hueco con escalones que bajan hacia adelante, baranda y cartel. */
function BocaEscalera({ el, w, h, up, u, tresD, reducido }: PropsEscalera) {
  const [W, H] = [el.w * up, el.h * up];
  const { cantidad: n } = ESCALON;
  const r = ESCALON.alto * u;
  const d = H / n;
  const baranda: React.CSSProperties = {
    background:
      "linear-gradient(#374151, #374151) top / 100% 2px no-repeat, repeating-linear-gradient(90deg, #4b5563 0 1.5px, transparent 1.5px 9px)",
  };
  const p = { reducido, visible: true, demora: 0 };
  return (
    <span aria-hidden className="pointer-events-none absolute block" style={{ ...caja(el, w, h), transformStyle: "preserve-3d" }}>
      {/* Paredes del pozo */}
      <Parado {...p} x={W / 2} y={0} ancho={W} alto={n * r} inclinacion={90} style={{ background: "#968d80" }} />
      <Parado {...p} x={0} y={H / 2} ancho={H} alto={n * r} eje="y" inclinacion={90} style={{ background: "#a8a093" }} />
      <Parado {...p} x={W} y={H / 2} ancho={H} alto={n * r} eje="y" inclinacion={90} style={{ background: "#8b8275" }} />
      {Array.from({ length: n }, (_, i) => (
        <span
          key={`p${i}`}
          className="absolute left-0 block w-full"
          style={{ top: i * d, height: d, background: pisada(i, n), borderTop: "1px solid rgba(255,255,255,0.45)", transform: `translateZ(${-(i + 1) * r}px)` }}
        />
      ))}
      {Array.from({ length: n }, (_, i) => (
        <Parado key={`c${i}`} {...p} x={W / 2} y={i * d} z={-i * r} ancho={W} alto={r} inclinacion={90} style={{ background: contrahuella(i, n) }} />
      ))}
      {/* Baranda en tres lados (se entra por adelante) */}
      <Parado reducido={reducido} visible={tresD} demora={0.2} x={W / 2} y={0} ancho={W} alto={4.5 * u} style={baranda} />
      <Parado reducido={reducido} visible={tresD} demora={0.24} x={0} y={H / 2} ancho={H} alto={4.5 * u} eje="y" style={baranda} />
      <Parado reducido={reducido} visible={tresD} demora={0.24} x={W} y={H / 2} ancho={H} alto={4.5 * u} eje="y" style={baranda} />
      {el.texto && (
        <span
          className="absolute left-1/2 block -translate-x-1/2 whitespace-nowrap rounded-full bg-white/90 px-[1cqw] py-[0.2cqw] font-heading font-medium text-bordo-800 shadow-sm"
          style={{ top: `calc(100% + 3px)`, fontSize: "clamp(7px, 1.35cqw, 11px)" }}
        >
          ↓ {el.texto}
        </span>
      )}
    </span>
  );
}

/** Pie de la escalera en el subsuelo: escalones que suben hacia el fondo, con zancas a los lados. */
function EscaleraLlegada({ el, w, h, up, u, reducido }: PropsEscalera) {
  const [W, H] = [el.w * up, el.h * up];
  const { cantidad: n } = ESCALON;
  const r = ESCALON.alto * u;
  const d = H / n;
  const p = { reducido, visible: true, demora: 0.2 };
  const zanca: React.CSSProperties = { background: "#a1988a", clipPath: "polygon(0 0, 100% 100%, 0 100%)" };
  return (
    <span aria-hidden className="pointer-events-none absolute block" style={{ ...caja(el, w, h), transformStyle: "preserve-3d" }}>
      <Parado {...p} x={0} y={H / 2} ancho={H} alto={n * r} eje="y" style={zanca} />
      <Parado {...p} x={W} y={H / 2} ancho={H} alto={n * r} eje="y" style={{ ...zanca, background: "#8f8679" }} />
      {Array.from({ length: n }, (_, i) => (
        <Parado key={`c${i}`} {...p} x={W / 2} y={(i + 1) * d} z={(n - i - 1) * r} ancho={W} alto={r} style={{ background: contrahuella(n - i, n) }} />
      ))}
      {Array.from({ length: n }, (_, i) => (
        <span
          key={`p${i}`}
          className="absolute left-0 block w-full"
          style={{ top: i * d, height: d, background: pisada(n - i - 1, n), borderBottom: "1px solid rgba(255,255,255,0.45)", transform: `translateZ(${(n - i) * r}px)` }}
        />
      ))}
    </span>
  );
}

// ------------------------------------------------------------
// Zona, etiqueta y cancha sin cargar
// ------------------------------------------------------------

function Zona({ el, w, h, u, tresD, transicion }: { el: ElementoPlano; w: number; h: number; u: number; tresD: boolean; transicion: object }) {
  return (
    <motion.div
      aria-hidden
      className="pointer-events-none"
      style={{ ...caja(el, w, h), transformStyle: "preserve-3d" }}
      initial={false}
      animate={{ z: tresD ? 3 * u : 0 }}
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
          style={{ height: 3 * u, background: "#bcb2a3", transformOrigin: "top", transform: "rotateX(-90deg)" }}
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
