import { cn } from "@/lib/utils";

export interface SegmentOption<T extends string = string> {
  value: T;
  label: string;
  count?: number;
}

interface SegmentedTabsProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  className?: string;
}

/** Abas segmentadas (fundo bege, ativa em branco) com contagem opcional. */
export function SegmentedTabs<T extends string>({ options, value, onChange, ariaLabel, className }: SegmentedTabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn("inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-lg bg-segment p-[3px]", className)}
    >
      {options.map((option) => {
        const ativo = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={ativo}
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              ativo ? "bg-card font-semibold text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
            {option.count !== undefined && (
              <span className={cn("tabular-nums", ativo ? "text-foreground" : "text-muted-foreground")}>{option.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
