import { Search } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

const CAIXA =
  "flex h-9 items-center gap-2 rounded-md border border-input bg-card px-2.5 text-[13px] focus-within:border-ring focus-within:ring-1 focus-within:ring-ring";

export interface FilterOption {
  value: string;
  label: string;
}

/** Select compacto com o rótulo dentro: "Responsável  Todos ▾". */
export function FilterSelect({
  label,
  value,
  onChange,
  options,
  className,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: FilterOption[];
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        aria-label={label}
        className={cn(
          "h-9 w-auto min-w-0 gap-2 px-2.5 text-[13px] [&>span]:font-semibold",
          className,
        )}
      >
        <span className="shrink-0 !font-normal text-muted-foreground">{label}</span>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** "Vencimento [de] até [até]" num único campo. */
export function FilterDateRange({
  label,
  start,
  end,
  onStartChange,
  onEndChange,
  className,
}: {
  label: string;
  start: string;
  end: string;
  onStartChange: (value: string) => void;
  onEndChange: (value: string) => void;
  className?: string;
}) {
  return (
    <div className={cn(CAIXA, "min-w-0", className)}>
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <input
        type="date"
        aria-label={`${label}: data inicial`}
        value={start}
        onChange={(e) => onStartChange(e.target.value)}
        className="w-[6.9rem] min-w-0 bg-transparent font-medium tabular-nums outline-none"
      />
      <span className="shrink-0 text-muted-foreground">até</span>
      <input
        type="date"
        aria-label={`${label}: data final`}
        value={end}
        onChange={(e) => onEndChange(e.target.value)}
        className="w-[6.9rem] min-w-0 bg-transparent font-medium tabular-nums outline-none"
      />
    </div>
  );
}

export function FilterSearch({
  value,
  onChange,
  placeholder,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <label className={cn(CAIXA, "min-w-[180px] flex-1 basis-48 cursor-text", className)}>
      <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="sr-only">Buscar</span>
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-full w-full min-w-0 bg-transparent outline-none placeholder:text-muted-foreground"
      />
    </label>
  );
}
