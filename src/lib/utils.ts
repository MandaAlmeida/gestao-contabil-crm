import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Formata uma data no formato YYYY-MM-DD para DD/MM/YYYY
 * Evita problemas de timezone ao trabalhar diretamente com a string
 */
export function formatarDataBR(dataString: string): string {
  if (!dataString) return "";

  // Se já está no formato YYYY-MM-DD, converte diretamente (evita problemas de timezone)
  const partes = dataString.split("-");
  if (partes.length === 3) {
    const [ano, mes, dia] = partes;
    // Valida se são números válidos
    if (!isNaN(Number(ano)) && !isNaN(Number(mes)) && !isNaN(Number(dia))) {
      return `${dia}/${mes}/${ano}`;
    }
  }

  // Fallback: tenta usar Date mas ajustando para timezone local
  const data = new Date(dataString);
  if (isNaN(data.getTime())) return "";

  // Usa os componentes locais da data para evitar problemas de timezone
  const dia = String(data.getDate()).padStart(2, "0");
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const ano = data.getFullYear();

  return `${dia}/${mes}/${ano}`;
}

/**
 * Formata um número de telefone brasileiro
 * Exemplos:
 * - "3197891102" -> "(31) 9 9789-1102"
 * - "31997891102" -> "(31) 9 9789-1102"
 * - "31978911020" -> "(31) 9 7891-1020"
 */
export function formatarTelefone(telefone: string): string {
  if (!telefone) return "";

  // Remove todos os caracteres não numéricos
  const numeros = telefone.replace(/\D/g, "");

  // Se não tiver números suficientes, retorna como está
  if (numeros.length < 10) return telefone;

  // Formata para celular (11 dígitos) ou fixo (10 dígitos)
  if (numeros.length === 11) {
    // Celular: (XX) 9 XXXX-XXXX
    return `(${numeros.slice(0, 2)}) ${numeros.slice(2, 3)} ${numeros.slice(
      3,
      7
    )}-${numeros.slice(7)}`;
  } else if (numeros.length === 10) {
    // Fixo: (XX) XXXX-XXXX
    return `(${numeros.slice(0, 2)}) ${numeros.slice(2, 6)}-${numeros.slice(
      6
    )}`;
  }

  // Se tiver mais de 11 dígitos, formata os primeiros 11
  if (numeros.length > 11) {
    const numerosLimitados = numeros.slice(0, 11);
    return `(${numerosLimitados.slice(0, 2)}) ${numerosLimitados.slice(
      2,
      3
    )} ${numerosLimitados.slice(3, 7)}-${numerosLimitados.slice(7)}`;
  }

  return telefone;
}

/**
 * Verifica se um nome ou CNPJ correspondem a um termo de busca.
 * O CNPJ é comparado ignorando pontuação (pontos, barra, hífen),
 * então buscar só números encontra CNPJs salvos com ou sem máscara.
 */
export function matchesClienteSearch(
  nome: string | undefined | null,
  cnpj: string | undefined | null,
  termo: string
): boolean {
  const termoLimpo = termo.trim().toLowerCase();
  if (!termoLimpo) return true;

  const nomeCorresponde = (nome ?? "").toLowerCase().includes(termoLimpo);
  if (nomeCorresponde) return true;

  const cnpjSoDigitos = (cnpj ?? "").replace(/\D/g, "");
  const termoSoDigitos = termo.replace(/\D/g, "");
  if (termoSoDigitos) {
    return cnpjSoDigitos.includes(termoSoDigitos);
  }

  return (cnpj ?? "").toLowerCase().includes(termoLimpo);
}

const formatadorMoeda = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

/** "R$ 1.250,00"; negativos como "-R$ 609,90". */
export function formatarMoeda(valor: number | null | undefined): string {
  const numero = Number(valor) || 0;
  const texto = formatadorMoeda.format(Math.abs(numero)).replace(/ /g, " ");
  return numero < 0 ? `-${texto}` : texto;
}

/** Iniciais para avatar: "Usuário Teste" -> "UT". */
export function iniciais(nome: string | null | undefined): string {
  const partes = (nome ?? "").trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  const primeira = partes[0][0] ?? "";
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : "";
  return (primeira + ultima).toUpperCase();
}

/** Link do WhatsApp para um telefone brasileiro, com mensagem opcional. */
export function linkWhatsApp(telefone: string | null | undefined, mensagem?: string): string | null {
  const digitos = (telefone ?? "").replace(/\D/g, "");
  if (digitos.length < 10) return null;
  const numero = digitos.startsWith("55") && digitos.length >= 12 ? digitos : `55${digitos}`;
  const texto = mensagem ? `?text=${encodeURIComponent(mensagem)}` : "";
  return `https://wa.me/${numero}${texto}`;
}
