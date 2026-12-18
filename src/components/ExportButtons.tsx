import { generateFinanceiroPDF, generateFinanceiroExcel } from "@/lib/pdfGenerator";
import { Financeiro } from "@/types/crm";
import { ExportMenu } from "@/components/app/ExportMenu";

interface ExportButtonsProps {
  data: Financeiro[];
  filtroDataInicio?: string;
  filtroDataFim?: string;
}

export function ExportButtons({ data, filtroDataInicio, filtroDataFim }: ExportButtonsProps) {
  const dateRange =
    filtroDataInicio && filtroDataFim ? { start: filtroDataInicio, end: filtroDataFim } : undefined;
  const hoje = new Date().toISOString().split("T")[0];

  return (
    <ExportMenu
      disabled={data.length === 0}
      onPdf={() =>
        generateFinanceiroPDF(data, { title: "Relatório Financeiro", filename: `financeiro-${hoje}.pdf`, dateRange })
      }
      onExcel={() =>
        generateFinanceiroExcel(data, { title: "Relatório Financeiro", filename: `financeiro-${hoje}.xlsx`, dateRange })
      }
    />
  );
}
