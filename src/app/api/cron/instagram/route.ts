import { NextRequest, NextResponse } from "next/server";
import { correrInstagram } from "@/lib/comunicaciones/instagram-worker";

export const maxDuration = 60;

// GET /api/cron/instagram — Vercel Cron cada 10 minutos (ver vercel.json).
// Publica lo aprobado (si está habilitado y la cuenta tiene permiso) y, una
// vez por día desde las 06:30 de Montevideo, sincroniza posts y métricas.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  try {
    return NextResponse.json(await correrInstagram({ presupuestoMs: 50_000 }));
  } catch (e) {
    console.error("[instagram] cron:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
