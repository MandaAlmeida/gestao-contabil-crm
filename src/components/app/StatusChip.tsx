import { cn } from "@/lib/utils";

export type TomChip = "amber" | "green" | "red" | "blue" | "neutral" | "gold";

const CLASSES: Record<TomChip, string> = {
  amber: "bg-chip-amber text-chip-amber-fg",
  green: "bg-chip-green text-chip-green-fg",
  red: "bg-chip-red text-chip-red-fg",
  blue: "bg-chip-blue text-chip-blue-fg",
  neutral: "bg-chip-neutral text-chip-neutral-fg",
  gold: "bg-chip-gold text-chip-gold-fg",
};

/** Cor padrão de cada status do sistema. */
const TOM_POR_STATUS: Record<string, TomChip> = {
  Pendente: "amber",
  Pago: "green",
  Paga: "green",
  Concluído: "green",
  Renovado: "green",
  Vencido: "red",
  Vencida: "red",
  "Em Negociação": "blue",
  "Em negociação": "blue",
  Parcelado: "blue",
  Avisado: "neutral",
  Cancelado: "neutral",
  Fixa: "neutral",
  Variável: "neutral",
  A1: "neutral",
  A3: "neutral",
  Fiscal: "blue",
  Gerencial: "gold",
};

export function tomDoStatus(status: string): TomChip {
  if (status.startsWith("Parcelado")) return "blue";
  return TOM_POR_STATUS[status] ?? "neutral";
}

interface StatusChipProps {
  children: React.ReactNode;
  /** Quando omitido, a cor sai do texto do status. */
  tom?: TomChip;
  className?: string;
  title?: string;
}

export function StatusChip({ children, tom, className, title }: StatusChipProps) {
  const tomFinal = tom ?? (typeof children === "string" ? tomDoStatus(children) : "neutral");
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold",
        CLASSES[tomFinal],
        className,
      )}
    >
      {children}
    </span>
  );
}
