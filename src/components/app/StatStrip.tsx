import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

export type TomValor = "padrao" | "positivo" | "negativo" | "atencao" | "info";

const CLASSE_VALOR: Record<TomValor, string> = {
  padrao: "text-foreground",
  positivo: "text-chip-green-fg",
  negativo: "text-danger",
  atencao: "text-chip-amber-fg",
  info: "text-chip-blue-fg",
};

export interface StatItem {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  tom?: TomValor;
  /** Torna a célula um link para a lista correspondente. */
  to?: string;
  state?: unknown;
  onClick?: () => void;
  title?: string;
}

/** Faixa fina de totais: um cartão branco dividido em células. */
export function StatStrip({ items, className }: { items: StatItem[]; className?: string }) {
  return (
    <div
      className={cn(
        "grid overflow-hidden rounded-lg border bg-card [grid-template-columns:repeat(auto-fit,minmax(160px,1fr))]",
        className,
      )}
    >
      {items.map((item) => {
        const conteudo = (
          <>
            <div className="text-xs text-muted-foreground">{item.label}</div>
            <div
              className={cn(
                "mt-1 text-[19px] font-bold leading-tight tabular-nums",
                CLASSE_VALOR[item.tom ?? "padrao"],
              )}
            >
              {item.value}
            </div>
            {item.sub && <div className="mt-1 text-xs text-muted-foreground">{item.sub}</div>}
          </>
        );
        const classe =
          "-mb-px -mr-px flex flex-col items-start justify-start border-b border-r border-divider px-4 py-3 text-left";
        const interativo = "transition-colors hover:bg-row-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";
        if (item.to) {
          return (
            <Link key={item.label} to={item.to} state={item.state} title={item.title} className={cn(classe, interativo)}>
              {conteudo}
            </Link>
          );
        }
        if (item.onClick) {
          return (
            <button key={item.label} type="button" onClick={item.onClick} title={item.title} className={cn(classe, interativo)}>
              {conteudo}
            </button>
          );
        }
        return (
          <div key={item.label} className={classe} title={item.title}>
            {conteudo}
          </div>
        );
      })}
    </div>
  );
}
