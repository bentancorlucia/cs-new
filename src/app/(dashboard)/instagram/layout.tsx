import { redirect } from "next/navigation";
import { permisosComunicaciones } from "@/lib/comunicaciones/server";
import { NavInstagram } from "@/components/comunicaciones/instagram-nav";

/** Tienda · Instagram: métricas, publicaciones y automatización. */
export default async function InstagramLayout({ children }: { children: React.ReactNode }) {
  const { puedeVer } = await permisosComunicaciones();
  if (!puedeVer) redirect("/mi-cuenta");
  return (
    <div className="space-y-5 pb-8">
      <NavInstagram />
      {children}
    </div>
  );
}
