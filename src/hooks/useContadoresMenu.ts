import { useMemo } from "react";
import type { Certificado, Financeiro, Servico, Sintegra } from "@/types/crm";
import { normalizarFinanceiros } from "@/lib/financeiro";
import { normalizarSintegras } from "@/lib/sintegra";
import { diasAte } from "@/lib/prazo";
import { useTarefasVencendo } from "@/hooks/useTask";
import { useColecaoAoVivo } from "@/hooks/useColecaoAoVivo";
import type { ChaveContador } from "@/lib/navegacao";

export interface Contador {
  valor: number;
  tom: "atencao" | "alerta";
  titulo: string;
}

/** Pendências exibidas como selo ao lado de cada item do menu. */
export function useContadoresMenu(): Partial<Record<ChaveContador, Contador>> {
  const financeiros = useColecaoAoVivo<Financeiro>("financeiro");
  const servicos = useColecaoAoVivo<Servico>("servicos");
  const certificados = useColecaoAoVivo<Certificado>("certificados");
  const sintegras = useColecaoAoVivo<Sintegra>("sintegra");
  const { tarefasAlertar, tarefasVencida } = useTarefasVencendo();

  return useMemo(() => {
    const resultado: Partial<Record<ChaveContador, Contador>> = {};

    const fins = normalizarFinanceiros(financeiros);
    const mensalidadesAbertas = fins.filter((f) => f.status !== "Pago");
    const mensalidadesVencidas = mensalidadesAbertas.filter((f) => f.status === "Vencido").length;
    if (mensalidadesAbertas.length) {
      resultado.mensalidades = {
        valor: mensalidadesAbertas.length,
        tom: mensalidadesVencidas ? "alerta" : "atencao",
        titulo: `${mensalidadesAbertas.length} mensalidade(s) em aberto${mensalidadesVencidas ? `, ${mensalidadesVencidas} vencida(s)` : ""}`,
      };
    }

    const servicosAbertos = servicos.filter(
      (s) => !fins.some((f) => f.servicoId === s.id && f.status === "Pago"),
    ).length;
    if (servicosAbertos) {
      resultado.servicos = { valor: servicosAbertos, tom: "atencao", titulo: `${servicosAbertos} serviço(s) a receber` };
    }

    // Mesma regra do menu anterior: ≤10 dias (ou vencido) vermelho, ≤30 amarelo; renovados ficam fora.
    let vermelho = 0;
    let amarelo = 0;
    certificados.forEach((c) => {
      if (c.status === "Renovado" || !c.dataVencimento) return;
      const dias = diasAte(c.dataVencimento);
      if (dias === null) return;
      if (dias <= 10) vermelho++;
      else if (dias <= 30) amarelo++;
    });
    if (vermelho + amarelo > 0) {
      resultado.certificados = {
        valor: vermelho + amarelo,
        tom: vermelho ? "alerta" : "atencao",
        titulo: `${vermelho} vencido(s) ou vencendo em até 10 dias · ${amarelo} em até 30 dias`,
      };
    }

    const sintegrasPendentes = normalizarSintegras(sintegras).filter((s) => s.status !== "Concluído");
    if (sintegrasPendentes.length) {
      const vencidos = sintegrasPendentes.filter((s) => s.status === "Vencido").length;
      resultado.sintegra = {
        valor: sintegrasPendentes.length,
        tom: vencidos ? "alerta" : "atencao",
        titulo: `${sintegrasPendentes.length} Sintegra pendente(s)`,
      };
    }

    const tarefas = tarefasAlertar.length + tarefasVencida.length;
    if (tarefas) {
      resultado.calendario = {
        valor: tarefas,
        tom: tarefasVencida.length ? "alerta" : "atencao",
        titulo: `${tarefasVencida.length} tarefa(s) atrasada(s) · ${tarefasAlertar.length} começando em breve`,
      };
    }

    return resultado;
  }, [financeiros, servicos, certificados, sintegras, tarefasAlertar, tarefasVencida]);
}
