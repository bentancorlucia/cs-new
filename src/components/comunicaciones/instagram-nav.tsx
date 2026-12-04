"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { BarChart3, LayoutGrid, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

const SUBTABS = [
  { href: "/instagram", etiqueta: "Métricas", icono: BarChart3, exacto: true },
  { href: "/instagram/publicaciones", etiqueta: "Publicaciones", icono: LayoutGrid },
  { href: "/instagram/automatizacion", etiqueta: "Automatización", icono: Sparkles },
];

/** Subpestañas de Instagram: métricas, publicaciones y automatización. */
export function NavInstagram() {
  const pathname = usePathname();
  return (
    <motion.nav
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      aria-label="Instagram"
      className="flex gap-4 border-b border-linea"
    >
      {SUBTABS.map((t) => {
        const on = t.exacto ? pathname === t.href : pathname === t.href || pathname.startsWith(`${t.href}/`);
        const Icono = t.icono;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={on ? "page" : undefined}
            className={cn(
              "relative inline-flex items-center gap-1.5 px-1 pb-2.5 pt-1 text-sm font-medium transition-colors",
              on ? "text-bordo-800" : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icono className="size-4" />
            {t.etiqueta}
            {on && (
              <motion.span
                layoutId="subtab-instagram"
                className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-bordo-800"
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
              />
            )}
          </Link>
        );
      })}
    </motion.nav>
  );
}
