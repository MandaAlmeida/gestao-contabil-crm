import { NavLink } from "react-router-dom";
import { LogOut } from "lucide-react";
import { MENU } from "@/lib/navegacao";
import { useContadoresMenu } from "@/hooks/useContadoresMenu";
import { useAuth } from "@/contexts/AuthContext";
import { isAmbienteTeste } from "@/components/AmbienteTesteBanner";
import { cn, iniciais } from "@/lib/utils";

interface SidebarProps {
  collapsed?: boolean;
  onNavigate?: () => void;
}

export function Sidebar({ collapsed = false, onNavigate }: SidebarProps) {
  const contadores = useContadoresMenu();
  const { user, logout } = useAuth();
  const nome = user?.displayName || "Usuário";

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className={cn("flex h-14 shrink-0 items-center border-b border-sidebar-border", collapsed ? "justify-center px-3" : "px-[18px]")}>
        {collapsed ? (
          <div className="mx-auto flex h-8 w-8 items-center justify-center overflow-hidden">
            <img src="/logo.png" alt="Gold Tech Sistemas" className="h-8 max-w-none object-cover object-left" style={{ width: 120 }} />
          </div>
        ) : (
          <img src="/logo.png" alt="Gold Tech Sistemas" className="block h-auto max-h-10 w-[132px] object-contain object-left" />
        )}
      </div>

      <nav aria-label="Menu principal" className="flex flex-1 flex-col gap-3.5 overflow-y-auto px-2.5 py-2.5">
        {MENU.map((grupo) => (
          <div key={grupo.label} className="flex flex-col gap-px">
            {collapsed ? (
              <div className="mx-2.5 mb-1 mt-1 border-t border-sidebar-border" aria-hidden="true" />
            ) : (
              <div className="px-2.5 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-sidebar-muted">
                {grupo.label}
              </div>
            )}
            {grupo.itens.map((item) => {
              const contador = item.contador ? contadores[item.contador] : undefined;
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/"}
                  onClick={onNavigate}
                  title={collapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    cn(
                      "relative flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                      collapsed && "justify-center px-0",
                      isActive
                        ? "bg-sidebar-active font-semibold text-sidebar-active-foreground"
                        : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                    )
                  }
                >
                  <Icon className="h-[17px] w-[17px] shrink-0" strokeWidth={1.8} aria-hidden="true" />
                  {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                  {contador && (
                    <span
                      title={contador.titulo}
                      className={cn(
                        "inline-flex h-5 min-w-5 items-center justify-center rounded px-1.5 text-xs font-bold tabular-nums",
                        contador.tom === "alerta" ? "bg-sidebar-alert text-sidebar-alert-foreground" : "bg-sidebar-badge text-sidebar-badge-foreground",
                        collapsed && "absolute -right-0.5 -top-0.5 h-4 min-w-4 px-1 text-[10px]",
                      )}
                    >
                      <span className="sr-only">{contador.titulo}: </span>
                      {contador.valor}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>

      <div className={cn("flex items-center gap-2.5 border-t border-sidebar-border p-3", collapsed && "justify-center")}>
        <div
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-xs font-bold text-primary-foreground"
          aria-hidden="true"
          title={collapsed ? nome : undefined}
        >
          {iniciais(nome)}
        </div>
        {!collapsed && (
          <>
            <div className="min-w-0 flex-1 leading-snug">
              <div className="truncate text-[13px] font-semibold text-sidebar-accent-foreground">{nome}</div>
              <div className="truncate text-xs text-sidebar-muted">{user?.email}</div>
            </div>
            {/* No ambiente de teste não há login, então não existe sessão para encerrar */}
            {!isAmbienteTeste && (
              <button
                type="button"
                onClick={() => void logout()}
                aria-label="Sair"
                title="Sair"
                className="flex h-8 w-8 items-center justify-center rounded-md text-sidebar-muted transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              >
                <LogOut className="h-[17px] w-[17px]" strokeWidth={1.8} />
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
