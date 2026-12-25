import { useLocation } from "react-router-dom";
import { FlaskConical, Menu, PanelLeft } from "lucide-react";
import { localizarRota } from "@/lib/navegacao";
import { isAmbienteTeste } from "@/components/AmbienteTesteBanner";
import { NotificationButton } from "@/components/NotificationButton";
import { GlobalSearch } from "@/components/app/GlobalSearch";

interface TopbarProps {
  onToggleSidebar: () => void;
  onOpenMobileMenu: () => void;
  onOpenNotifications: () => void;
  sidebarCollapsed: boolean;
}

export function Topbar({ onToggleSidebar, onOpenMobileMenu, onOpenNotifications, sidebarCollapsed }: TopbarProps) {
  const { pathname } = useLocation();
  const rota = localizarRota(pathname);

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-card px-4 sm:px-7">
      <button
        type="button"
        onClick={onOpenMobileMenu}
        aria-label="Abrir menu"
        className="-ml-1.5 flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground lg:hidden"
      >
        <Menu className="h-[18px] w-[18px]" />
      </button>
      <button
        type="button"
        onClick={onToggleSidebar}
        aria-label={sidebarCollapsed ? "Expandir menu" : "Recolher menu"}
        title={sidebarCollapsed ? "Expandir menu" : "Recolher menu"}
        className="-ml-3 hidden h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground lg:flex"
      >
        <PanelLeft className="h-[17px] w-[17px]" strokeWidth={1.8} />
      </button>

      <nav aria-label="Você está em" className="min-w-0 flex-1 truncate text-[13px]">
        {rota && (
          <>
            <span className="text-muted-foreground">{rota.grupo}</span>
            <span className="mx-1.5 text-muted-foreground/50" aria-hidden="true">/</span>
            <span className="font-semibold" aria-current="page">{rota.titulo}</span>
          </>
        )}
      </nav>

      <div className="flex shrink-0 items-center gap-2.5">
        <GlobalSearch />
        {isAmbienteTeste && (
          <span
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-chip-amber px-2 py-1 text-xs font-semibold text-chip-amber-fg"
            title="Sem banco de dados e sem login: tudo fica salvo apenas neste navegador"
          >
            <FlaskConical className="h-3.5 w-3.5 sm:hidden" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">Ambiente de teste</span>
          </span>
        )}
        <NotificationButton onClick={onOpenNotifications} />
      </div>
    </header>
  );
}
