"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import type { LucideProps } from "lucide-react";
import {
  Package,
  ClipboardList,
  BarChart3,
  MonitorSmartphone,
  Truck,
  Tag,
  Calendar,
  Ticket,
  QrCode,
  Plus,
  Users,
  Dumbbell,
  Megaphone,
  UserCog,
  UserCircle,
  LogOut,
  Menu,
  X,
  ChevronLeft,
  ShoppingCart,
  ShieldCheck,
  LayoutDashboard,
  FileSpreadsheet,
  TicketPercent,
  Heart,
  Wallet,
  BookOpen,
  ListTree,
  NotebookPen,
  Scale,
  CalendarRange,
  DollarSign,
  Target,
  Waves,
  Landmark,
  Receipt,
  CreditCard,
  HandCoins,
  FileMinus,
  AlertTriangle,
  Layers,
  Tags,
  Mail,
  Send,
  History,
  MailX,
  Workflow,
  Settings,
  ClipboardCheck,
  Trophy,
  Instagram,
  LayoutGrid,
  Sparkles,
  MapPinned,
  SlidersHorizontal,
} from "lucide-react";
import { useRoles } from "@/hooks/use-roles";
import { RoleSwitcher } from "@/components/layout/role-switcher";
import {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetTitle,
} from "@/components/ui/sheet";
import { springBouncy, springSmooth } from "@/lib/motion";
import { createBrowserClient } from "@/lib/supabase/client";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<LucideProps>;
  exact?: boolean;
  /** Si se indica, el ítem solo se muestra a estos roles (además de los de la sección). */
  roles?: string[];
}

interface NavSection {
  title: string;
  items: NavItem[];
  requiredRoles: string[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    title: "Tienda · Ventas",
    requiredRoles: ["super_admin", "tienda"],
    items: [
      { href: "/admin", label: "Resumen", icon: LayoutDashboard, exact: true },
      { href: "/admin/pedidos", label: "Pedidos", icon: ClipboardList },
      { href: "/admin/pos", label: "Punto de venta", icon: MonitorSmartphone, exact: true },
      { href: "/admin/pos/caja", label: "Caja", icon: Wallet },
      { href: "/pedidos-disciplinas", label: "Pedidos de disciplinas", icon: Dumbbell },
      { href: "/admin/donaciones", label: "Donaciones", icon: Heart },
      { href: "/admin/reportes", label: "Reportes", icon: FileSpreadsheet },
    ],
  },
  {
    title: "Tienda · Catálogo y stock",
    requiredRoles: ["super_admin", "tienda"],
    items: [
      { href: "/admin/productos", label: "Productos", icon: Package },
      { href: "/admin/categorias", label: "Categorías", icon: Tag },
      { href: "/admin/promocodes", label: "Promocodes", icon: TicketPercent },
      { href: "/admin/stock", label: "Stock", icon: BarChart3 },
    ],
  },
  {
    title: "Compras y proveedores",
    requiredRoles: ["super_admin", "tienda", "tesorero", "comision_fiscal"],
    items: [
      { href: "/admin/proveedores", label: "Proveedores", icon: Truck },
      { href: "/admin/compras", label: "Compras y pagos", icon: ShoppingCart },
      { href: "/admin/stock", label: "Stock valorizado", icon: BarChart3, roles: ["tesorero"] },
      { href: "/admin/pos/caja", label: "Caja del POS", icon: Wallet, roles: ["tesorero"] },
    ],
  },
  {
    title: "Tienda · Instagram",
    requiredRoles: ["super_admin", "secretaria", "tesorero", "tienda"],
    items: [
      { href: "/instagram", label: "Métricas", icon: Instagram, exact: true },
      { href: "/instagram/publicaciones", label: "Publicaciones", icon: LayoutGrid },
      { href: "/instagram/automatizacion", label: "Automatización", icon: Sparkles },
    ],
  },
  {
    title: "Contabilidad",
    requiredRoles: ["super_admin", "tesorero", "comision_fiscal"],
    items: [
      { href: "/contabilidad", label: "Resumen", icon: LayoutDashboard, exact: true },
      { href: "/contabilidad/asientos", label: "Libro diario", icon: NotebookPen },
      { href: "/contabilidad/mayor", label: "Libro mayor", icon: BookOpen },
      { href: "/contabilidad/balance", label: "Balances", icon: Scale },
      { href: "/contabilidad/presupuesto", label: "Presupuesto", icon: Target },
      { href: "/contabilidad/flujo-de-caja", label: "Flujo de caja", icon: Waves },
      { href: "/contabilidad/conciliacion", label: "Conciliación bancaria", icon: Landmark },
      { href: "/contabilidad/plan-de-cuentas", label: "Plan de cuentas", icon: ListTree },
      { href: "/contabilidad/ejercicios", label: "Ejercicios", icon: CalendarRange },
      { href: "/contabilidad/cotizaciones", label: "Cotizaciones", icon: DollarSign },
      { href: "/pedidos-disciplinas", label: "Cuenta de disciplinas", icon: Dumbbell, roles: ["super_admin", "tesorero"] },
      { href: "/admin/reportes", label: "Reportes de tienda", icon: FileSpreadsheet, roles: ["tesorero", "comision_fiscal"] },
    ],
  },
  {
    title: "Secretaría",
    requiredRoles: ["super_admin", "secretaria"],
    items: [
      { href: "/secretaria/socios", label: "Socios", icon: Users },
      { href: "/secretaria/planes", label: "Planes y cuotas", icon: Tags },
      { href: "/secretaria/disciplinas", label: "Disciplinas", icon: Dumbbell },
      { href: "/secretaria/staff", label: "Staff", icon: UserCog },
    ],
  },
  {
    title: "Cuotas de socios",
    requiredRoles: ["super_admin", "tesorero", "comision_fiscal"],
    items: [
      { href: "/cuotas", label: "Resumen", icon: LayoutDashboard, exact: true },
      { href: "/cuotas/cobros", label: "Cobros", icon: HandCoins },
      { href: "/cuotas/lotes", label: "Emisión de cuotas", icon: Layers },
      { href: "/cuotas/visa", label: "Débito Visa", icon: CreditCard },
      { href: "/cuotas/notas-credito", label: "Notas de crédito", icon: FileMinus },
      { href: "/cuotas/disciplinas", label: "Liquidación a disciplinas", icon: Receipt },
      { href: "/cuotas/cambios", label: "Cambios de socios", icon: ClipboardCheck },
      { href: "/cuotas/morosidad", label: "Morosidad", icon: AlertTriangle },
      { href: "/secretaria/planes", label: "Planes y precios", icon: Tags, roles: ["tesorero", "comision_fiscal"] },
      { href: "/secretaria/disciplinas", label: "Disciplinas", icon: Dumbbell, roles: ["tesorero", "comision_fiscal"] },
    ],
  },
  {
    title: "Canchas",
    requiredRoles: [
      "super_admin",
      "secretaria",
      "tesorero",
      "tienda",
      "comision_fiscal",
      "eventos",
      "scanner",
      "representante_disciplina",
    ],
    items: [
      { href: "/canchas", label: "Reservas", icon: MapPinned, exact: true },
      { href: "/canchas/gestion", label: "Gestión", icon: SlidersHorizontal, roles: ["super_admin", "secretaria"] },
    ],
  },
  {
    title: "Mi disciplina",
    requiredRoles: ["representante_disciplina"],
    items: [
      { href: "/disciplina", label: "Panel de la disciplina", icon: Trophy },
    ],
  },
  {
    title: "Comunicaciones",
    requiredRoles: ["super_admin", "secretaria", "tesorero", "tienda"],
    items: [
      { href: "/comunicaciones", label: "Resumen", icon: Mail, exact: true },
      { href: "/comunicaciones/envios", label: "Envíos", icon: Send },
      { href: "/comunicaciones/historial", label: "Historial", icon: History },
      { href: "/comunicaciones/plantillas", label: "Plantillas", icon: FileSpreadsheet, roles: ["super_admin", "secretaria"] },
      { href: "/comunicaciones/bajas", label: "Bajas", icon: MailX, roles: ["super_admin", "secretaria"] },
      { href: "/comunicaciones/automatizaciones", label: "Automatizaciones", icon: Workflow, roles: ["super_admin", "secretaria"] },
      { href: "/comunicaciones/popups", label: "Popups", icon: Megaphone },
      { href: "/comunicaciones/configuracion", label: "Configuración", icon: Settings, roles: ["super_admin", "secretaria", "tienda"] },
    ],
  },
  {
    title: "Eventos",
    requiredRoles: ["super_admin", "eventos", "scanner"],
    items: [
      { href: "/eventos/admin", label: "Eventos", icon: Calendar },
      { href: "/eventos/crear", label: "Crear evento", icon: Plus },
      { href: "/eventos/scanner", label: "Scanner", icon: QrCode },
    ],
  },
  {
    title: "Administración",
    requiredRoles: ["super_admin"],
    items: [
      { href: "/admin/roles", label: "Roles", icon: ShieldCheck },
    ],
  },
];

const BOTTOM_ITEMS: NavItem[] = [
  { href: "/mi-cuenta", label: "Mi cuenta", icon: UserCircle },
];

/** Find the label of the current active page for the mobile top bar */
function getActivePageLabel(pathname: string): string {
  for (const section of NAV_SECTIONS) {
    for (const item of section.items) {
      const match = item.exact
        ? pathname === item.href
        : pathname === item.href || pathname.startsWith(item.href + "/");
      if (match) return item.label;
    }
  }
  for (const item of BOTTOM_ITEMS) {
    if (pathname === item.href || pathname.startsWith(item.href + "/")) {
      return item.label;
    }
  }
  return "Panel";
}

function SidebarNavItem({
  item,
  pathname,
  collapsed,
  onNavigate,
}: {
  item: NavItem;
  pathname: string;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const isActive = item.exact
    ? pathname === item.href
    : pathname === item.href || pathname.startsWith(item.href + "/");
  const Icon = item.icon;

  return (
    <motion.div
      className="relative"
      whileHover={{ x: collapsed ? 0 : 4 }}
      transition={springBouncy}
    >
      {isActive && (
        <motion.div
          layoutId="sidebar-active-indicator"
          className="absolute left-0 top-1 bottom-1 w-0.5 bg-bordo-800 rounded-full"
          transition={springSmooth}
        />
      )}
      <Link
        href={item.href}
        onClick={onNavigate}
        className={`
          flex items-center gap-3 rounded-lg px-3 py-2.5 lg:py-2 text-sm font-body font-medium transition-colors duration-150
          ${collapsed ? "justify-center px-2" : ""}
          ${
            isActive
              ? "bg-bordo-50 text-bordo-800"
              : "text-muted-foreground hover:bg-superficie hover:text-foreground"
          }
        `}
        title={collapsed ? item.label : undefined}
      >
        <Icon className="size-[18px] shrink-0" strokeWidth={1.5} />
        {!collapsed && <span>{item.label}</span>}
      </Link>
    </motion.div>
  );
}

function SidebarContent({
  pathname,
  collapsed,
  onLogout,
  onNavigate,
}: {
  pathname: string;
  collapsed: boolean;
  onLogout: () => void;
  onNavigate?: () => void;
}) {
  const { hasAnyRole } = useRoles();

  const visibleSections = NAV_SECTIONS.filter((section) => hasAnyRole(section.requiredRoles))
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => !item.roles || hasAnyRole(item.roles)),
    }))
    .filter((section) => section.items.length > 0);

  return (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className={`px-4 py-5 ${collapsed ? "text-center" : ""}`}>
        <Link href="/" onClick={onNavigate} className="inline-block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/escudo/logo-cs.png" alt="Club Seminario" className={collapsed ? "size-8 mx-auto" : "size-9"} />
        </Link>
      </div>

      {/* Role Switcher */}
      {!collapsed && (
        <div className="px-3 mb-4">
          <RoleSwitcher />
        </div>
      )}

      {/* Navigation sections */}
      <nav className="flex-1 overflow-y-auto px-3 space-y-6">
        <AnimatePresence mode="wait">
          {visibleSections.map((section) => (
            <motion.div
              key={section.title}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
            >
              {!collapsed && (
                <h3 className="font-heading uppercase tracking-editorial text-xs text-muted-foreground mb-2 px-3">
                  {section.title}
                </h3>
              )}
              <div className="space-y-0.5">
                {section.items.map((item) => (
                  <SidebarNavItem
                    key={item.href}
                    item={item}
                    pathname={pathname}
                    collapsed={collapsed}
                    onNavigate={onNavigate}
                  />
                ))}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </nav>

      {/* Bottom section */}
      <div className="mt-auto border-t border-linea px-3 py-3 space-y-0.5">
        {BOTTOM_ITEMS.map((item) => (
          <SidebarNavItem
            key={item.href}
            item={item}
            pathname={pathname}
            collapsed={collapsed}
            onNavigate={onNavigate}
          />
        ))}
        <button
          onClick={onLogout}
          className={`
            flex items-center gap-3 rounded-lg px-3 py-2.5 lg:py-2 text-sm font-body font-medium w-full
            text-muted-foreground hover:bg-superficie hover:text-foreground transition-colors duration-150
            ${collapsed ? "justify-center px-2" : ""}
          `}
          title={collapsed ? "Cerrar sesión" : undefined}
        >
          <LogOut className="size-[18px] shrink-0" strokeWidth={1.5} />
          {!collapsed && <span>Cerrar sesión</span>}
        </button>
      </div>
    </div>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Close mobile sheet on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const handleLogout = async () => {
    const supabase = createBrowserClient();
    await supabase.auth.signOut();
    window.location.href = "/login";
  };

  const closeMobile = () => setMobileOpen(false);

  const pageLabel = getActivePageLabel(pathname);

  return (
    <>
      {/* Mobile top bar */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-40 flex items-center gap-3 bg-white/95 backdrop-blur-sm border-b border-linea px-4 h-14">
        <button
          onClick={() => setMobileOpen(true)}
          className="p-2 -ml-2 rounded-lg hover:bg-superficie transition-colors"
        >
          <Menu className="size-5 text-foreground" />
          <span className="sr-only">Menú</span>
        </button>
        <div className="flex items-center gap-2 min-w-0">
          <Link href="/" className="shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/escudo/logo-cs.png" alt="Club Seminario" className="size-7" />
          </Link>
          <span className="text-linea select-none">/</span>
          <span className="font-heading text-sm text-muted-foreground truncate">
            {pageLabel}
          </span>
        </div>
      </div>
      {/* Spacer for fixed mobile bar */}
      <div className="lg:hidden h-14 shrink-0" />

      {/* Mobile Sheet */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="left"
          showCloseButton={false}
          className="w-[85vw] max-w-xs p-0 border-none"
        >
          <SheetTitle className="sr-only">Panel de navegación</SheetTitle>
          <div className="flex justify-end p-2">
            <button
              onClick={closeMobile}
              className="p-2 text-muted-foreground hover:text-foreground transition-colors"
            >
              <X className="size-5" />
            </button>
          </div>
          <SidebarContent
            pathname={pathname}
            collapsed={false}
            onLogout={handleLogout}
            onNavigate={closeMobile}
          />
        </SheetContent>
      </Sheet>

      {/* Desktop Sidebar */}
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 72 : 260 }}
        transition={springSmooth}
        className="hidden lg:flex flex-col h-screen bg-white sticky top-0 shadow-[inset_-1px_0_0_0_rgba(26,26,26,0.06)]"
      >
        <SidebarContent
          pathname={pathname}
          collapsed={collapsed}
          onLogout={handleLogout}
        />

        {/* Collapse toggle */}
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="absolute -right-3 top-7 size-6 rounded-full bg-white border border-linea shadow-card flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
        >
          <motion.div
            animate={{ rotate: collapsed ? 180 : 0 }}
            transition={{ duration: 0.2 }}
          >
            <ChevronLeft className="size-3.5" />
          </motion.div>
        </button>
      </motion.aside>
    </>
  );
}
