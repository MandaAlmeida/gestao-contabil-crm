import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface PaginationControlsProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onNext: () => void;
  onPrevious: () => void;
  startIndex: number;
  endIndex: number;
  totalItems: number;
  itemLabel?: string;
}

/** Rodapé da tabela: "2 de 2 cobranças" + Anterior / páginas / Próxima. */
export function PaginationControls({
  currentPage,
  totalPages,
  onPageChange,
  onNext,
  onPrevious,
  startIndex,
  endIndex,
  totalItems,
  itemLabel = "itens",
}: PaginationControlsProps) {
  const paginas = Math.max(totalPages, 1);
  const mostrados = totalItems === 0 ? 0 : endIndex - startIndex;
  const resumo =
    paginas > 1
      ? `${startIndex + 1}–${endIndex} de ${totalItems} ${itemLabel}`
      : `${mostrados} de ${totalItems} ${itemLabel}`;

  const numeros = Array.from({ length: paginas }, (_, i) => i + 1).filter(
    (p) => p === 1 || p === paginas || Math.abs(p - currentPage) <= 1,
  );

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-divider px-4 py-2.5 text-[13px]">
      <span className="tabular-nums text-muted-foreground">{resumo}</span>
      <nav aria-label="Paginação" className="flex items-center gap-1.5">
        <Button variant="outline" size="sm" onClick={onPrevious} disabled={currentPage <= 1} className="font-medium">
          Anterior
        </Button>
        {paginas > 1 &&
          numeros.map((p, i) => (
            <span key={p} className="flex items-center gap-1.5">
              {i > 0 && numeros[i - 1] !== p - 1 && <span className="text-muted-foreground">…</span>}
              <button
                type="button"
                onClick={() => onPageChange(p)}
                aria-current={p === currentPage ? "page" : undefined}
                className={cn(
                  "h-[30px] min-w-[30px] rounded-md px-2 tabular-nums",
                  p === currentPage ? "bg-segment font-semibold" : "text-muted-foreground hover:bg-accent",
                )}
              >
                {p}
              </button>
            </span>
          ))}
        <Button variant="outline" size="sm" onClick={onNext} disabled={currentPage >= paginas} className="font-medium">
          Próxima
        </Button>
      </nav>
    </div>
  );
}
