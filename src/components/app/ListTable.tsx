import { forwardRef } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

/** Cartão branco que envolve barra de lote, tabela e rodapé. */
export function ListCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("overflow-hidden rounded-lg border bg-card", className)}>{children}</div>;
}

/** Rolagem horizontal da tabela com largura mínima. */
export function ListScroll({ children, minWidth = 1000 }: { children: React.ReactNode; minWidth?: number }) {
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full border-collapse text-sm" style={{ minWidth }}>
        {children}
      </table>
    </div>
  );
}

export function Th({ children, className, align }: { children?: React.ReactNode; className?: string; align?: "right" | "center" }) {
  return (
    <th
      scope="col"
      className={cn(
        "h-9 whitespace-nowrap border-b bg-subtle px-3 text-xs font-semibold text-muted-foreground",
        align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left",
        className,
      )}
    >
      {children}
    </th>
  );
}

export const Tr = forwardRef<HTMLTableRowElement, React.HTMLAttributes<HTMLTableRowElement> & { selected?: boolean }>(
  ({ className, selected, ...props }, ref) => (
    <tr
      ref={ref}
      className={cn("border-b border-divider transition-colors last:border-b-0 hover:bg-row-hover", selected && "bg-chip-amber/30", className)}
      {...props}
    />
  ),
);
Tr.displayName = "Tr";

export function Td({ children, className, align, ...props }: React.TdHTMLAttributes<HTMLTableCellElement> & { align?: "right" | "center" }) {
  return (
    <td
      className={cn(
        "px-3 py-2.5 align-middle",
        align === "right" ? "text-right tabular-nums" : align === "center" ? "text-center" : "",
        className,
      )}
      {...props}
    >
      {children}
    </td>
  );
}

/** Cliente em negrito + CNPJ cinza abaixo. */
export function ClienteCell({ nome, detalhe }: { nome: React.ReactNode; detalhe?: React.ReactNode }) {
  return (
    <div className="min-w-0 leading-tight">
      <div className="font-semibold">{nome}</div>
      {detalhe && <div className="mt-0.5 text-xs tabular-nums text-muted-foreground">{detalhe}</div>}
    </div>
  );
}

/** Linha vazia de tabela. */
export function EmptyRow({ colSpan, children }: { colSpan: number; children: React.ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-10 text-center text-muted-foreground">
        {children}
      </td>
    </tr>
  );
}

/** Barra de lote acima da tabela: checkbox geral + dica ou ações. */
export function BatchBar({
  total,
  selecionados,
  onToggleAll,
  dica,
  children,
}: {
  total: number;
  selecionados: number;
  onToggleAll: (marcar: boolean) => void;
  dica: string;
  children?: React.ReactNode;
}) {
  const estado = selecionados === 0 ? false : selecionados === total ? true : "indeterminate";
  return (
    <div className="flex min-h-[44px] flex-wrap items-center gap-3 border-b px-4 py-2 text-[13px]">
      <Checkbox
        checked={estado}
        disabled={total === 0}
        onCheckedChange={(v) => onToggleAll(v === true)}
        aria-label="Selecionar todos desta página"
      />
      {selecionados === 0 ? (
        <span className="text-muted-foreground">{dica}</span>
      ) : (
        <>
          <span className="font-semibold tabular-nums">
            {selecionados} {selecionados === 1 ? "selecionado" : "selecionados"}
          </span>
          <div className="flex flex-wrap items-center gap-2">{children}</div>
          <button type="button" onClick={() => onToggleAll(false)} className="text-muted-foreground underline underline-offset-2">
            Limpar seleção
          </button>
        </>
      )}
    </div>
  );
}
