import { ReactNode, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Sidebar } from "@/components/app/Sidebar";
import { Topbar } from "@/components/app/Topbar";
import { NotificationPanel } from "@/components/NotificationPanel";
import { cn } from "@/lib/utils";

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    const saved = localStorage.getItem("sidebar-collapsed");
    return saved ? JSON.parse(saved) : false;
  });
  const [menuMobile, setMenuMobile] = useState(false);
  const [notificacoes, setNotificacoes] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    localStorage.setItem("sidebar-collapsed", JSON.stringify(collapsed));
  }, [collapsed]);

  useEffect(() => {
    setMenuMobile(false);
    setNotificacoes(false);
  }, [pathname]);

  return (
    <div className="flex min-h-screen w-full bg-background">
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 hidden border-r border-sidebar-border transition-[width] duration-200 lg:block",
          collapsed ? "w-16" : "w-[232px]",
        )}
      >
        <Sidebar collapsed={collapsed} />
      </aside>

      <Sheet open={menuMobile} onOpenChange={setMenuMobile}>
        <SheetContent side="left" className="w-[248px] border-sidebar-border p-0 [&>button]:text-sidebar-foreground">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <Sidebar onNavigate={() => setMenuMobile(false)} />
        </SheetContent>
      </Sheet>

      <div className={cn("flex min-w-0 flex-1 flex-col transition-[margin] duration-200", collapsed ? "lg:ml-16" : "lg:ml-[232px]")}>
        <Topbar
          sidebarCollapsed={collapsed}
          onToggleSidebar={() => setCollapsed((v) => !v)}
          onOpenMobileMenu={() => setMenuMobile(true)}
          onOpenNotifications={() => setNotificacoes(true)}
        />
        <main className="min-w-0 flex-1">{children}</main>
      </div>

      <NotificationPanel isOpen={notificacoes} onToggle={() => setNotificacoes((v) => !v)} />
    </div>
  );
}
