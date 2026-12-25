// Utilitários de prazo usados em todas as listas ("em X dias", "há X dias").
// Só formatação: nenhuma regra de negócio depende daqui.
import { differenceInCalendarDays } from "date-fns";

export type TomPrazo = "vencido" | "urgente" | "atencao" | "normal";

/** Converte "yyyy-MM-dd" (ou ISO) em Date local, sem deslocamento de fuso. */
export function dataLocal(valor: string | null | undefined): Date | null {
  if (!valor) return null;
  const somenteData = valor.slice(0, 10);
  const partes = somenteData.split("-").map(Number);
  if (partes.length === 3 && partes.every((n) => !Number.isNaN(n))) {
    return new Date(partes[0], partes[1] - 1, partes[2]);
  }
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? null : data;
}

/** Dias corridos de hoje até a data (negativo = já passou). */
export function diasAte(valor: string | null | undefined, hoje = new Date()): number | null {
  const data = dataLocal(valor);
  if (!data) return null;
  return differenceInCalendarDays(data, hoje);
}

export function textoPrazo(dias: number): string {
  if (dias === 0) return "hoje";
  if (dias === 1) return "amanhã";
  if (dias === -1) return "ontem";
  if (dias < 0) return `há ${Math.abs(dias)} dias`;
  return `em ${dias} dias`;
}

/** Texto curto para colunas "Faltam": "3 dias", "hoje", "atrasado 2d". */
export function textoFaltam(dias: number): string {
  if (dias === 0) return "hoje";
  if (dias < 0) return `há ${Math.abs(dias)} ${Math.abs(dias) === 1 ? "dia" : "dias"}`;
  return `${dias} ${dias === 1 ? "dia" : "dias"}`;
}

export function tomPrazo(dias: number): TomPrazo {
  if (dias < 0) return "vencido";
  if (dias <= 7) return "urgente";
  if (dias <= 15) return "atencao";
  return "normal";
}

export const CLASSE_TOM_PRAZO: Record<TomPrazo, string> = {
  vencido: "text-danger font-semibold",
  urgente: "text-danger font-semibold",
  atencao: "text-chip-amber-fg font-semibold",
  normal: "text-muted-foreground",
};

const DIAS_SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

export function diaSemanaCurto(valor: string): string {
  const data = dataLocal(valor);
  return data ? DIAS_SEMANA[data.getDay()] : "";
}

/** "dd/MM" */
export function diaMes(valor: string): string {
  const data = dataLocal(valor);
  if (!data) return "";
  return `${String(data.getDate()).padStart(2, "0")}/${String(data.getMonth() + 1).padStart(2, "0")}`;
}

export function hojeISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
