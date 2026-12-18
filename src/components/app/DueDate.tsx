import { CLASSE_TOM_PRAZO, diasAte, textoPrazo, tomPrazo } from "@/lib/prazo";
import { cn, formatarDataBR } from "@/lib/utils";

interface DueDateProps {
  data: string | null | undefined;
  /** Item já resolvido (pago/concluído): mostra a data sem alerta. */
  resolvido?: boolean;
  /** Texto exibido no lugar do prazo quando resolvido. */
  textoResolvido?: string;
  className?: string;
}

/** Data em negrito + "em X dias" colorido conforme a urgência. */
export function DueDate({ data, resolvido, textoResolvido, className }: DueDateProps) {
  if (!data) return <span className="text-muted-foreground">—</span>;
  const dias = diasAte(data);
  return (
    <div className={cn("leading-tight", className)}>
      <div className="font-semibold tabular-nums">{formatarDataBR(data)}</div>
      {dias !== null && (
        <div className={cn("text-xs", resolvido ? "text-muted-foreground" : CLASSE_TOM_PRAZO[tomPrazo(dias)])}>
          {resolvido ? (textoResolvido ?? "") : textoPrazo(dias)}
        </div>
      )}
    </div>
  );
}
