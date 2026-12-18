import { forwardRef } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface IconActionProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon: LucideIcon;
  label: string;
  tom?: "padrao" | "perigo";
}

/** Botão de ícone 32px usado nas linhas (histórico, editar, excluir...). */
export const IconAction = forwardRef<HTMLButtonElement, IconActionProps>(
  ({ icon: Icon, label, tom = "padrao", className, ...props }, ref) => (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40",
        tom === "perigo" && "hover:text-danger",
        className,
      )}
      {...props}
    >
      <Icon className="h-[17px] w-[17px]" strokeWidth={1.8} />
    </button>
  ),
);
IconAction.displayName = "IconAction";

/** Link de ícone (ex.: WhatsApp). Desabilitado quando não há href. */
export function IconLink({
  icon: Icon,
  label,
  href,
  semHrefTitulo,
}: {
  icon: LucideIcon;
  label: string;
  href: string | null;
  semHrefTitulo?: string;
}) {
  const classe =
    "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-chip-green-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  if (!href) {
    return (
      <span aria-disabled="true" title={semHrefTitulo ?? "Cliente sem telefone cadastrado"} className={cn(classe, "cursor-not-allowed opacity-40 hover:bg-transparent hover:text-muted-foreground")}>
        <Icon className="h-[17px] w-[17px]" strokeWidth={1.8} />
        <span className="sr-only">{label} indisponível</span>
      </span>
    );
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" aria-label={label} title={label} className={classe}>
      <Icon className="h-[17px] w-[17px]" strokeWidth={1.8} />
    </a>
  );
}

/** Contêiner das ações à direita da linha. */
export function RowActions({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("flex items-center justify-end gap-0.5 whitespace-nowrap", className)}>{children}</div>;
}
