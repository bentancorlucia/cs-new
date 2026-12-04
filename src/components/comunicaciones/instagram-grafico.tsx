"use client";

import { motion } from "framer-motion";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { LineChart as IconoGrafico } from "lucide-react";
import { easeSmooth } from "@/lib/motion";
import { fechaCorta, fechaLarga } from "@/lib/comunicaciones/instagram-periodo";
import type { DiaCuenta } from "@/lib/comunicaciones/instagram-metricas";

const BORDO = "#730d32";
const DORADO = "#e8900a";
const numero = (v: number) => v.toLocaleString("es-UY");
const compacto = new Intl.NumberFormat("es-UY", { notation: "compact", maximumFractionDigits: 1 });

function Detalle({ active, payload }: { active?: boolean; payload?: { payload?: DiaCuenta }[] }) {
  const d = payload?.[0]?.payload;
  if (!active || !d) return null;
  const fila = (color: string, etiqueta: string, v: number | null) => (
    <div className="flex items-center justify-between gap-4">
      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
        <span className="size-2 rounded-full" style={{ background: color }} />
        {etiqueta}
      </span>
      <span className={v === null ? "italic text-muted-foreground" : "font-medium tabular-nums text-foreground"}>
        {v === null ? "sin dato" : numero(v)}
      </span>
    </div>
  );
  return (
    <div className="min-w-44 space-y-1 rounded-xl border border-linea bg-white px-3 py-2 text-xs shadow-elevated">
      <div className="font-heading text-foreground">{fechaLarga(d.fecha)}</div>
      {fila(BORDO, "Alcance", d.alcance)}
      {fila(DORADO, "Interacciones", d.interacciones)}
    </div>
  );
}

/**
 * Alcance e interacciones por día. Un día sin dato queda como hueco en la
 * línea (no cae a 0). La franja sombreada marca los días que Meta todavía
 * puede completar.
 */
export function GraficoInstagram({ dias, incompletoDesde }: { dias: DiaCuenta[]; incompletoDesde: string | null }) {
  const hayDatos = dias.some((d) => d.alcance !== null || d.interacciones !== null);
  if (!hayDatos) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="flex h-56 flex-col items-center justify-center gap-2 rounded-xl bg-superficie/60 px-4 text-center text-sm text-muted-foreground"
      >
        <IconoGrafico className="size-6 text-bordo-200" />
        Sin datos diarios en este período: el sync todavía no guardó métricas de estos días.
      </motion.div>
    );
  }
  const fin = dias.at(-1)?.fecha;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={easeSmooth}
      className="h-64 w-full sm:h-72"
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={dias} margin={{ top: 8, right: 4, bottom: 0, left: -4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f0ebe5" vertical={false} />
          {incompletoDesde && fin && (
            <ReferenceArea
              yAxisId="alcance"
              x1={incompletoDesde}
              x2={fin}
              fill="#f7b643"
              fillOpacity={0.12}
              strokeOpacity={0}
              ifOverflow="extendDomain"
            />
          )}
          <XAxis
            dataKey="fecha"
            tickFormatter={fechaCorta}
            tick={{ fontSize: 11, fill: "#6b7280" }}
            tickLine={false}
            axisLine={false}
            minTickGap={20}
          />
          <YAxis
            yAxisId="alcance"
            tick={{ fontSize: 11, fill: BORDO }}
            tickLine={false}
            axisLine={false}
            width={44}
            allowDecimals={false}
            tickFormatter={(v: number) => compacto.format(v)}
          />
          <YAxis
            yAxisId="interacciones"
            orientation="right"
            tick={{ fontSize: 11, fill: DORADO }}
            tickLine={false}
            axisLine={false}
            width={36}
            allowDecimals={false}
            tickFormatter={(v: number) => compacto.format(v)}
          />
          <Tooltip content={<Detalle />} cursor={{ stroke: BORDO, strokeOpacity: 0.15 }} />
          <Legend
            verticalAlign="top"
            align="right"
            height={28}
            iconType="circle"
            iconSize={8}
            wrapperStyle={{ fontSize: 12 }}
          />
          <Line
            yAxisId="alcance"
            type="monotone"
            dataKey="alcance"
            name="Alcance"
            stroke={BORDO}
            strokeWidth={2.5}
            dot={{ r: 2, fill: BORDO, strokeWidth: 0 }}
            activeDot={{ r: 5, fill: BORDO, stroke: "#fff", strokeWidth: 2 }}
            connectNulls={false}
            animationDuration={1100}
            animationEasing="ease-out"
          />
          <Line
            yAxisId="interacciones"
            type="monotone"
            dataKey="interacciones"
            name="Interacciones"
            stroke={DORADO}
            strokeWidth={2.5}
            dot={{ r: 2, fill: DORADO, strokeWidth: 0 }}
            activeDot={{ r: 5, fill: DORADO, stroke: "#fff", strokeWidth: 2 }}
            connectNulls={false}
            animationDuration={1100}
            animationBegin={150}
            animationEasing="ease-out"
          />
        </LineChart>
      </ResponsiveContainer>
    </motion.div>
  );
}
