import { SegmentedTabs, type SegmentOption } from "@/components/app/SegmentedTabs";
import { FilterDateRange, FilterSearch, FilterSelect } from "@/components/app/FilterField";

export type FiltersOption = {
  value: string;
  label: string;
};

interface FiltersBarProps {
  searchTerm?: string;
  onSearchTermChange?: (value: string) => void;
  searchPlaceholder?: string;
  showSearch?: boolean;

  responsavelOptions?: string[];
  responsavelValue?: string;
  onResponsavelChange?: (value: string) => void;
  responsavelLabel?: string;
  responsavelPlaceholder?: string;
  showResponsavel?: boolean;

  /** Rótulo do intervalo de datas (ex.: "Vencimento"). */
  dateLabel?: string;
  dateStartLabel?: string;
  dateEndLabel?: string;
  dateStartValue?: string;
  dateEndValue?: string;
  onDateStartChange?: (value: string) => void;
  onDateEndChange?: (value: string) => void;
  showDateRange?: boolean;

  /** Abas de status com contagem (linha 1). */
  tabs?: SegmentOption[];
  tabsValue?: string;
  onTabsChange?: (value: string) => void;

  /** Status como select (quando não há abas). */
  statusLabel?: string;
  statusValue?: string;
  statusOptions?: FiltersOption[];
  onStatusChange?: (value: string) => void;
  showStatus?: boolean;

  orderLabel?: string;
  orderValue?: string;
  orderOptions?: FiltersOption[];
  onOrderChange?: (value: string) => void;
  showOrder?: boolean;

  totalItems?: number;
  itemsPerPage?: number;
  onItemsPerPageChange?: (value: number) => void;
  showItemsPerPage?: boolean;
  itemsPerPageOptions?: number[];

  /** Filtros extras na linha 2 (antes de Ordenar). */
  extraFilters?: React.ReactNode;

  showClear?: boolean;
  onClear?: () => void;
  clearLabel?: string;
}

export function FiltersBar({
  searchTerm = "",
  onSearchTermChange,
  searchPlaceholder = "Cliente ou CNPJ",
  showSearch = true,

  responsavelOptions = [],
  responsavelValue = "todos",
  onResponsavelChange,
  responsavelLabel = "Responsável",
  showResponsavel = true,

  dateLabel = "Vencimento",
  dateStartValue = "",
  dateEndValue = "",
  onDateStartChange,
  onDateEndChange,
  showDateRange = true,

  tabs,
  tabsValue,
  onTabsChange,

  statusLabel = "Status",
  statusValue = "todos",
  statusOptions = [],
  onStatusChange,
  showStatus = false,

  orderLabel = "Ordenar",
  orderValue = "",
  orderOptions = [],
  onOrderChange,
  showOrder = true,

  totalItems = 0,
  itemsPerPage = 10,
  onItemsPerPageChange,
  showItemsPerPage = true,
  itemsPerPageOptions = [5, 10, 20, 50, 100],

  extraFilters,

  showClear = false,
  onClear,
  clearLabel = "Limpar filtros",
}: FiltersBarProps) {
  const shouldShowItemsPerPage = showItemsPerPage && totalItems > 11;
  const temAbas = !!(tabs && tabs.length && onTabsChange);
  const responsaveis = Array.from(new Set(responsavelOptions.filter(Boolean)));

  return (
    <div className="flex flex-col gap-3">
      {(temAbas || onClear) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {temAbas ? (
            <SegmentedTabs
              ariaLabel="Filtrar por status"
              options={tabs!}
              value={tabsValue ?? tabs![0].value}
              onChange={onTabsChange!}
            />
          ) : (
            <span />
          )}
          {onClear && (
            <button
              type="button"
              onClick={onClear}
              disabled={!showClear}
              className="text-[13px] text-link underline underline-offset-2 disabled:cursor-default disabled:text-muted-foreground disabled:no-underline disabled:opacity-70"
            >
              {clearLabel}
            </button>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {showSearch && (
          <FilterSearch
            value={searchTerm}
            onChange={(v) => onSearchTermChange?.(v)}
            placeholder={searchPlaceholder}
          />
        )}

        {showResponsavel && (
          <FilterSelect
            label={responsavelLabel}
            value={responsavelValue}
            onChange={(v) => onResponsavelChange?.(v)}
            options={[
              { value: "todos", label: "Todos" },
              ...responsaveis.map((r) => ({ value: r, label: r })),
            ]}
          />
        )}

        {showStatus && !temAbas && statusOptions.length > 0 && (
          <FilterSelect
            label={statusLabel}
            value={statusValue}
            onChange={(v) => onStatusChange?.(v)}
            options={statusOptions}
          />
        )}

        {extraFilters}

        {showDateRange && (
          <FilterDateRange
            label={dateLabel}
            start={dateStartValue}
            end={dateEndValue}
            onStartChange={(v) => onDateStartChange?.(v)}
            onEndChange={(v) => onDateEndChange?.(v)}
          />
        )}

        {showOrder && orderOptions.length > 0 && (
          <FilterSelect
            label={orderLabel}
            value={orderValue}
            onChange={(v) => onOrderChange?.(v)}
            options={orderOptions}
          />
        )}

        {shouldShowItemsPerPage && (
          <FilterSelect
            label="Por página"
            value={itemsPerPage.toString()}
            onChange={(v) => onItemsPerPageChange?.(Number(v))}
            options={itemsPerPageOptions.map((n) => ({ value: n.toString(), label: n.toString() }))}
          />
        )}
      </div>
    </div>
  );
}
