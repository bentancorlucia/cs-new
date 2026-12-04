import { NavInstagram } from "@/components/comunicaciones/instagram-nav";

export default function InstagramLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-5">
      <NavInstagram />
      {children}
    </div>
  );
}
