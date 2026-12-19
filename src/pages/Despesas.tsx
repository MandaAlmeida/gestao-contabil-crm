import { useEffect, useMemo, useState } from "react";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, Pencil, Trash2, History } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useDespesas } from "@/hooks/useDespesas";
import { useClientes } from "@/hooks/useClientes";
import { useConfirmationDialog } from "@/components/ConfirmationDialog";
import { HistoricoPagamentosDialog } from "@/components/HistoricoPagamentosDialog";
import type { Despesa } from "@/types/despesas";
import { usePagination } from "@/hooks/usePagination";
import { PaginationControls } from "@/components/PaginationControls";
import { formatarDataBR, formatarMoeda } from "@/lib/utils";
import { FiltersBar } from "@/components/FiltersBar";
import { PageContent, PageHeader } from "@/components/app/PageHeader";
import { StatStrip } from "@/components/app/StatStrip";
import { StatusChip } from "@/components/app/StatusChip";
import { DueDate } from "@/components/app/DueDate";
import { FilterSelect } from "@/components/app/FilterField";
import { BatchBar, ClienteCell, EmptyRow, ListCard, ListScroll, Td, Th, Tr } from "@/components/app/ListTable";
import { IconAction, RowActions } from "@/components/app/RowActions";
import { useSelecao } from "@/hooks/useSelecao";
import { useFiltroDaRota } from "@/hooks/useFiltroDaRota";

interface FormState {
  descricao: string;
  contabilidade: string;
  valor: string;
  data: string;
  fixo: boolean;
  pago: boolean;
  recebedor: string;
}

const DEFAULT_FORM: FormState = {
  descricao: "",
  contabilidade: "",
  valor: "",
  data: new Date().toISOString().split("T")[0],
  fixo: false,
  pago: false,
  recebedor: "",
};

const adicionarMes = (dataString: string): string => {
  if (!dataString) {
    const hoje = new Date();
    return hoje.toISOString().split("T")[0];
  }

  const partes = dataString.split("-");
  if (partes.length !== 3) {
    return dataString;
  }

  const ano = parseInt(partes[0], 10);
  const mes = parseInt(partes[1], 10);
  const dia = parseInt(partes[2], 10);

  let novoAno = ano;
  let novoMes = mes + 1;

  if (novoMes > 12) {
    novoMes = 1;
    novoAno += 1;
  }

  // Garante que o dia não ultrapasse os dias do mês
  const ultimoDiaDoMes = new Date(novoAno, novoMes, 0).getDate();
  const novoDia = Math.min(dia, ultimoDiaDoMes);

  return `${novoAno}-${String(novoMes).padStart(2, "0")}-${String(
    novoDia
  ).padStart(2, "0")}`;
};

export default function DespesasPage() {
  // Estados
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Despesa | null>(null);
  const [formState, setFormState] = useState<FormState>(DEFAULT_FORM);
  const [isSaving, setIsSaving] = useState(false);
  const [filtroTipo, setFiltroTipo] = useState("todas");
  const [historicoDialogOpen, setHistoricoDialogOpen] = useState(false);
  const [selectedItemHistorico, setSelectedItemHistorico] = useState<Despesa | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [filtroDataInicio, setFiltroDataInicio] = useState("");
  const [filtroDataFim, setFiltroDataFim] = useState("");
  const [filtroStatus, setFiltroStatus] = useState<
    "todos" | "pago" | "pendente" | "vencida"
  >("todos");
  const [ordenacao, setOrdenacao] = useState<{
    campo: "descricao" | "data" | "valor" | "status";
    direcao: "asc" | "desc";
  }>({ campo: "data", direcao: "desc" });
  const [agora, setAgora] = useState(() => new Date());

  // Hooks customizados
  const { toast } = useToast();
  const { despesas, createDespesa, updateDespesa, deleteDespesa } = useDespesas();
  const { clientes } = useClientes();
  const { showConfirmation, ConfirmationDialogComponent } = useConfirmationDialog();

  useEffect(() => {
    // Mantem status sincronizado com virada de dia/mes mesmo sem interacao do usuario.
    const interval = setInterval(() => setAgora(new Date()), 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  // Função auxiliar para determinar o status real da despesa baseado no histórico
  const obterStatusDespesa = (
    despesa: Despesa
  ): "pago" | "vencida" | "pendente" => {

    const historico = despesa.historicoPagamentos || [];

    // Último pagamento adicionado ao histórico
    const ultimoPagamento = historico[historico.length - 1];

    const hoje = new Date(agora);
    hoje.setHours(0, 0, 0, 0);

    const dataUltimoPagamento =
      ultimoPagamento?.dataPagamento || ultimoPagamento?.dataVencimento;
    const ultimaDataPaga = dataUltimoPagamento
      ? new Date(dataUltimoPagamento + "T00:00:00")
      : null;

    const pagoNoMesAtual =
      !!ultimaDataPaga &&
      ultimaDataPaga.getMonth() === hoje.getMonth() &&
      ultimaDataPaga.getFullYear() === hoje.getFullYear();

    // Mantem como pago enquanto estivermos no mesmo mes em que o ultimo pagamento foi feito.
    if (pagoNoMesAtual) {
      return "pago";
    }

    // Fallback para despesas nao fixas antigas (sem historico), que devem continuar pagas.
    if (!despesa.fixo && despesa.pago) {
      return "pago";
    }

    // Verifica a data da despesa
    const despesaData = new Date(despesa.data + "T00:00:00");
    despesaData.setHours(0, 0, 0, 0);

    if (despesaData < hoje) return "vencida";

    return "pendente";
  };

  const responsaveisDisponiveis = useMemo(
    () =>
      Array.from(
        new Set(clientes.map((cliente) => cliente.responsavel))
      ).sort(),
    [clientes]
  );

  const despesasSemStatus = useMemo(() => {
    const termo = searchTerm.trim().toLowerCase();

    return despesas.filter((despesa) => {
      // Filtro por busca (descrição, contabilidade ou recebedor)
      const matchesSearch =
        !termo ||
        despesa.descricao?.toLowerCase().includes(termo) ||
        despesa.contabilidade?.toLowerCase().includes(termo) ||
        despesa.recebedor?.toLowerCase().includes(termo);

      // Filtro por data
      const despesaData = new Date(despesa.data + "T00:00:00");
      despesaData.setHours(0,0,0,0);

      const matchesDataInicio =
        !filtroDataInicio || despesaData >= new Date(filtroDataInicio + "T00:00:00");

      const dataFimLimit = filtroDataFim ? new Date(filtroDataFim + "T23:59:59") : null;
      const matchesDataFim =
        !dataFimLimit || despesaData <= dataFimLimit;

      const matchesTipo =
        filtroTipo === "todas" || (filtroTipo === "fixa" ? despesa.fixo : !despesa.fixo);

      return matchesSearch && matchesDataInicio && matchesDataFim && matchesTipo;
    });
  }, [despesas, searchTerm, filtroDataInicio, filtroDataFim, filtroTipo]);

  const despesasFiltradas = useMemo(() => {
    // Obter status real baseado no histórico
    return despesasSemStatus.filter(
      (despesa) => filtroStatus === "todos" || filtroStatus === obterStatusDespesa(despesa),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [despesasSemStatus, filtroStatus, agora]);

  const despesasOrdenadas = useMemo(() => {
    const items = [...despesasFiltradas];
    items.sort((a, b) => {
      let comparacao = 0;

      switch (ordenacao.campo) {
        case "descricao":
          comparacao = a.descricao.localeCompare(b.descricao, "pt-BR", {
            sensitivity: "base",
          });
          break;
        case "data":
          comparacao = a.data.localeCompare(b.data);
          // Se as datas forem iguais, ordenar por createdAt
          if (comparacao === 0) {
            comparacao = b.createdAt.localeCompare(a.createdAt);
          }
          break;
        case "valor":
          comparacao = a.valor - b.valor;
          break;
        case "status":
          const statusA = obterStatusDespesa(a);
          const statusB = obterStatusDespesa(b);
          
          // Ordem: vencida < pendente < pago
          const statusOrder: Record<string, number> = {
            vencida: 0,
            pendente: 1,
            pago: 2,
          };
          
          comparacao = statusOrder[statusA] - statusOrder[statusB];
          break;
      }

      return ordenacao.direcao === "asc" ? comparacao : -comparacao;
    });
    return items;
  }, [despesasFiltradas, ordenacao]);

  const {
    currentPage,
    totalPages,
    paginatedItems,
    nextPage,
    previousPage,
    goToPage,
    startIndex,
    endIndex,
    totalItems,
    itemsPerPage,
    setItemsPerPage,
  } = usePagination(despesasOrdenadas, 10);

  // ==========================================
  // CÁLCULO DE TOTAIS SIMPLIFICADO E PRECISO
  // ==========================================
  const totaisCalculados = useMemo(() => {
    let despesaPaga = 0;
    let despesaAPagar = 0;
    let despesaVencida = 0;
    let despesaAtraso = 0;

    despesasFiltradas.forEach((item) => {
      // Assegura conversão correta mesmo que por acidente o DB traga string com vírgula
      const valorStr = String(item.valor || 0).replace(",", ".");
      const valorFin = Number(valorStr) || 0;

      const status = obterStatusDespesa(item);

      if (status === "pago") {
        let emAtraso = false;
        
        if (item.historicoPagamentos && item.historicoPagamentos.length > 0) {
          // Pega o pagamento mais recente no histórico
          const ultimoPagamento = [...item.historicoPagamentos].sort(
            (a, b) => new Date(b.dataPagamento || 0).getTime() - new Date(a.dataPagamento || 0).getTime()
          )[0];
          
          if (ultimoPagamento && ultimoPagamento.dataPagamento && ultimoPagamento.dataVencimento) {
            const dPag = new Date(ultimoPagamento.dataPagamento + "T00:00:00");
            const dVenc = new Date(ultimoPagamento.dataVencimento + "T00:00:00");
            dPag.setHours(0,0,0,0); dVenc.setHours(0,0,0,0);
            
            // REGRA: Considerar EM DIA se foi pago no mesmo mês/ano
            const mesmoMes = dPag.getMonth() === dVenc.getMonth() && dPag.getFullYear() === dVenc.getFullYear();
            
            // Se pagou DEPOIS do vencimento E não foi no mesmo mês
            if (dPag > dVenc && !mesmoMes) {
              emAtraso = true;
            }
          } else if (ultimoPagamento && ultimoPagamento.emDia === false) {
             // Fallback
             emAtraso = true;
          }
        } else if ((item as any).dataPagamento) {
          // Fallback para despesas sem histórico
          const dPag = new Date((item as any).dataPagamento + "T00:00:00");
          const dVenc = new Date(item.data + "T00:00:00");
          dPag.setHours(0,0,0,0); dVenc.setHours(0,0,0,0);
          
          const mesmoMes = dPag.getMonth() === dVenc.getMonth() && dPag.getFullYear() === dVenc.getFullYear();
          if (dPag > dVenc && !mesmoMes) {
             emAtraso = true;
          }
        }

        if (emAtraso) {
          despesaAtraso += valorFin;
        } else {
          despesaPaga += valorFin;
        }
      } else if (status === "vencida") {
        despesaVencida += valorFin;
      } else if (status === "pendente") {
        despesaAPagar += valorFin;
      }
    });

    return {
      pago: despesaPaga,
      aPagar: despesaAPagar,
      vencida: despesaVencida,
      atraso: despesaAtraso,
    };
  }, [despesasFiltradas]);

  const resetForm = () => {
    setFormState(DEFAULT_FORM);
    setEditingItem(null);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const valorNormalizado = formState.valor.replace(",", ".");
    const valorNumber = Number(valorNormalizado);

    if (Number.isNaN(valorNumber) || valorNumber <= 0) {
      toast({
        title: "Valor inválido",
        description: "Informe um valor numérico maior que zero.",
        variant: "destructive",
      });
      return;
    }

    setIsSaving(true);
    try {
      if (editingItem) {
        await updateDespesa(editingItem.id, {
          descricao: formState.descricao.trim(),
          contabilidade: formState.contabilidade.trim() || null,
          valor: valorNumber,
          data: formState.data,
          fixo: formState.fixo,
          pago: formState.pago,
          recebedor: formState.recebedor === "none" ? null : (formState.recebedor.trim() || null),
        });
        toast({ title: "Despesa atualizada com sucesso!" });
      } else {
        await createDespesa({
          descricao: formState.descricao.trim(),
          contabilidade: formState.contabilidade.trim() || null,
          valor: valorNumber,
          data: formState.data,
          fixo: formState.fixo,
          pago: formState.pago,
          recebedor: formState.recebedor === "none" ? null : (formState.recebedor.trim() || null),
          ativo: true,
        });
        toast({ title: "Despesa registrada com sucesso!" });
      }
      resetForm();
      setIsDialogOpen(false);
    } catch (error) {
      toast({
        title: editingItem
          ? "Erro ao atualizar despesa"
          : "Erro ao registrar despesa",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleEdit = (despesa: Despesa) => {
    setEditingItem(despesa);
    setFormState({
      descricao: despesa.descricao,
      contabilidade: despesa.contabilidade || "",
      valor: despesa.valor.toString().replace(".", ","),
      data: despesa.data,
      fixo: despesa.fixo,
      pago: despesa.pago,
      recebedor: despesa.recebedor || "none",
    });
    setIsDialogOpen(true);
  };

  const removerMes = (data: string) => {
    const d = new Date(data + "T00:00:00");
    d.setMonth(d.getMonth() - 1);
    return d.toISOString().split("T")[0];
  };

  const handleTogglePago = async (despesa: Despesa) => {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const hojeStr = hoje.toISOString().split("T")[0];

    const historico = despesa.historicoPagamentos || [];

    try {
      const statusAtual = obterStatusDespesa(despesa);

      // ==========================
      // DESFAZER PAGAMENTO
      // ==========================
      if (statusAtual === "pago") {
        // REMOVE APENAS O ÚLTIMO PAGAMENTO ADICIONADO
        const ultimoPagamento = historico[historico.length - 1];
        const historicoAtualizado = historico.slice(0, -1);

        // VOLTA DATA SE FOR FIXO (para o vencimento do pagamento removido)
        let novaData = despesa.data;
        if (despesa.fixo) {
          novaData = ultimoPagamento?.dataVencimento || removerMes(despesa.data);
        }

        await updateDespesa(despesa.id, {
          historicoPagamentos: historicoAtualizado,
          data: novaData,
          pago: false,
          dataPagamento: null,
        });

        toast({
          title: "Pagamento desfeito.",
          description: despesa.fixo
            ? `Vencimento voltou para ${formatarDataBR(novaData)}`
            : `${despesa.descricao} voltou para pendente.`,
        });

        return;
      }

      // ==========================
      // REGISTRAR PAGAMENTO
      // ==========================

      const vencimentoDate = new Date(despesa.data + "T00:00:00");
      const pagamentoDate = new Date(hojeStr + "T00:00:00");

      // REGRA: Considerar EM DIA se foi pago até o vencimento OU no mesmo mês
      const mesmoMes = pagamentoDate.getMonth() === vencimentoDate.getMonth() && pagamentoDate.getFullYear() === vencimentoDate.getFullYear();
      const emDia = pagamentoDate <= vencimentoDate || mesmoMes;

      const novoPagamento = {
        id: `${despesa.id}-${despesa.data}-${Date.now()}`,
        dataVencimento: despesa.data,
        dataPagamento: hojeStr,
        emDia,
        meioPagamento: "Pix" as const,
      };

      const historicoAtualizado = [...historico, novoPagamento];

      const novaData = despesa.fixo
        ? adicionarMes(despesa.data)
        : despesa.data;

      await updateDespesa(despesa.id, {
        historicoPagamentos: historicoAtualizado,
        data: novaData,
        pago: true,
        dataPagamento: hojeStr,
      });

      toast({
        title: emDia
          ? "Pagamento em dia registrado!"
          : "Pagamento atrasado registrado!",
        description: despesa.fixo
          ? `Próximo vencimento em ${formatarDataBR(novaData)}`
          : `${despesa.descricao} foi marcado como pago.`,
      });

    } catch (error) {
      toast({
        title: "Erro ao atualizar despesa",
        variant: "destructive",
      });
    }
  };

  const handleDeleteHistorico = async (despesaItem: Despesa, historicoId: string) => {
    // O pagamento mais recente é o último adicionado ao histórico
    const historicoAtual = despesaItem.historicoPagamentos || [];
    const pagamentoMaisRecente = historicoAtual[historicoAtual.length - 1];

    if (historicoId !== pagamentoMaisRecente?.id) {
      toast({
        title: "Não é possível apagar este pagamento",
        description: "Você deve apagar os pagamentos mais recentes primeiro.",
        variant: "destructive",
      });
      return;
    }

    const historicoAtualizado = (despesaItem.historicoPagamentos || []).filter(
      h => h.id !== historicoId
    );

    const pagamentoApagado = despesaItem.historicoPagamentos?.find(h => h.id === historicoId);
    const dataVencimentoAnterior = pagamentoApagado?.dataVencimento || despesaItem.data;

    try {
      await updateDespesa(despesaItem.id, {
        historicoPagamentos: historicoAtualizado,
        data: dataVencimentoAnterior,
        pago: false,
        dataPagamento: null,
      });

      toast({
        title: "Pagamento removido do histórico.",
        description: `Data de vencimento voltou para ${formatarDataBR(dataVencimentoAnterior)}.`,
      });

      setHistoricoDialogOpen(false);
      setSelectedItemHistorico(null);
    } catch (error) {
      toast({ title: "Erro ao remover do histórico", variant: "destructive" });
    }
  };

  const handleEditHistorico = async (
    despesaItem: Despesa,
    historicoId: string,
    novaData: string,
    novoMeio: "Pix" | "Boleto"
  ) => {
    const historicoAtualizado = (despesaItem.historicoPagamentos || []).map(h => {
      if (h.id === historicoId) {
        const vencimento = new Date(h.dataVencimento + "T00:00:00");
        const dataPagamento = new Date(novaData + "T00:00:00");
        vencimento.setHours(0, 0, 0, 0);
        dataPagamento.setHours(0, 0, 0, 0);
        
        // REGRA: Considerar EM DIA se foi pago até o vencimento OU no mesmo mês
        const mesmoMes = dataPagamento.getMonth() === vencimento.getMonth() && dataPagamento.getFullYear() === vencimento.getFullYear();
        const emDia = dataPagamento <= vencimento || mesmoMes;

        return {
          ...h,
          dataPagamento: novaData,
          meioPagamento: novoMeio,
          emDia,
        };
      }
      return h;
    });

    try {
      await updateDespesa(despesaItem.id, {
        historicoPagamentos: historicoAtualizado,
      });

      toast({
        title: "Histórico atualizado.",
      });

      const despesaAtualizada = despesas.find(d => d.id === despesaItem.id);
      if (despesaAtualizada) {
        setSelectedItemHistorico(despesaAtualizada);
      }
    } catch (error) {
      toast({ title: "Erro ao atualizar histórico", variant: "destructive" });
    }
  };

  const handleRemover = async (despesa: Despesa) => {
    showConfirmation(
      "Excluir Despesa",
      `Tem certeza que deseja excluir a despesa "${despesa.descricao}"? Esta ação não pode ser desfeita.`,
      async () => {
        try {
          await deleteDespesa(despesa.id);
          toast({ title: "Despesa removida." });
        } catch (error) {
          toast({
            title: "Erro ao remover despesa",
            variant: "destructive",
          });
        }
      },
      {
        confirmText: "Excluir",
        cancelText: "Cancelar",
        variant: "destructive"
      }
    );
  };

  const STATUS_LABEL: Record<"pago" | "pendente" | "vencida", string> = {
    pago: "Pago",
    pendente: "Pendente",
    vencida: "Vencido",
  };

  useFiltroDaRota((filtro) => {
    if (filtro.busca !== undefined) {
      // Vinda da busca: limpa os outros filtros para o resultado não ficar escondido
      setFiltroTipo("todas"); setFiltroDataInicio(""); setFiltroDataFim(""); setFiltroStatus("todos");
      setSearchTerm(filtro.busca);
    }
  });

  const contagemStatus = useMemo(() => {
    const contagem = { todos: despesasSemStatus.length, pago: 0, pendente: 0, vencida: 0 };
    despesasSemStatus.forEach((d) => {
      contagem[obterStatusDespesa(d)] += 1;
    });
    return contagem;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [despesasSemStatus, agora]);

  const qtdAPagar = despesasFiltradas.filter((d) => obterStatusDespesa(d) === "pendente").length;
  const totalValor = despesasFiltradas.reduce((acc, d) => acc + (Number(d.valor) || 0), 0);

  const selecao = useSelecao(paginatedItems.map((d) => d.id));
  const [pagandoLote, setPagandoLote] = useState(false);
  const [historicoGeralAberto, setHistoricoGeralAberto] = useState(false);

  const handlePagarEmLote = async () => {
    const itens = paginatedItems.filter((d) => selecao.estaSelecionado(d.id) && obterStatusDespesa(d) !== "pago");
    if (itens.length === 0) {
      toast({ title: "Nenhuma despesa em aberto selecionada." });
      return;
    }
    setPagandoLote(true);
    try {
      for (const item of itens) {
        await handleTogglePago(item);
      }
      selecao.limpar();
    } finally {
      setPagandoLote(false);
    }
  };

  const pagamentosRegistrados = useMemo(
    () =>
      despesas
        .flatMap((d) =>
          (d.historicoPagamentos || []).map((h) => ({ ...h, descricao: d.descricao, valor: d.valor, recebedor: d.recebedor })),
        )
        .sort((a, b) => (b.dataPagamento || "").localeCompare(a.dataPagamento || "")),
    [despesas],
  );

  return (
    <Layout>
      <PageContent>
        <PageHeader
          title="Despesas"
          subtitle="Gastos do escritório e despesas recorrentes"
          actions={
            <>
              <Button variant="outline" onClick={() => setHistoricoGeralAberto(true)}>
                Histórico
              </Button>
              <Dialog
                open={isDialogOpen}
                onOpenChange={(open) => {
                  setIsDialogOpen(open);
                  if (!open) {
                    resetForm();
                  }
                }}
              >
                <DialogTrigger asChild>
                  <Button>
                    <Plus />
                    Nova despesa
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-lg" onCloseAutoFocus={e => e.preventDefault()}>
                  <DialogHeader>
                    <DialogTitle>
                      {editingItem ? "Editar despesa" : "Nova despesa"}
                    </DialogTitle>
                  </DialogHeader>

                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="descricao">Descrição</Label>
                      <Input
                        id="descricao"
                        value={formState.descricao}
                        onChange={(event) =>
                          setFormState((prev) => ({
                            ...prev,
                            descricao: event.target.value,
                          }))
                        }
                        required
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="contabilidade">
                        Contabilidade (opcional)
                      </Label>
                      <Input
                        id="contabilidade"
                        value={formState.contabilidade}
                        onChange={(event) =>
                          setFormState((prev) => ({
                            ...prev,
                            contabilidade: event.target.value,
                          }))
                        }
                        placeholder="Informe a contabilidade, se aplicável"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="recebedor">
                        Recebedor (opcional)
                      </Label>
                      <Select
                        value={formState.recebedor}
                        onValueChange={(value) =>
                          setFormState((prev) => ({
                            ...prev,
                            recebedor: value,
                          }))
                        }
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione o responsável" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Nenhum</SelectItem>
                          {responsaveisDisponiveis.map((responsavel, index) => (
                            <SelectItem
                              key={`responsavel-${index}-${responsavel}`}
                              value={responsavel}
                            >
                              {responsavel}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="valor">Valor</Label>
                        <Input
                          id="valor"
                          value={formState.valor}
                          onChange={(event) =>
                            setFormState((prev) => ({
                              ...prev,
                              valor: event.target.value,
                            }))
                          }
                          placeholder="0,00"
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="data">Data</Label>
                        <Input
                          id="data"
                          type="date"
                          value={formState.data}
                          onChange={(event) =>
                            setFormState((prev) => ({
                              ...prev,
                              data: event.target.value,
                            }))
                          }
                          required
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="flex items-center justify-between rounded-md border border-border px-3 py-2">
                        <div>
                          <Label htmlFor="fixo" className="text-sm">
                            Despesa fixa
                          </Label>
                          <p className="text-xs text-muted-foreground">
                            Mantém a despesa como recorrente
                          </p>
                        </div>
                        <Switch
                          id="fixo"
                          checked={formState.fixo}
                          onCheckedChange={(checked) =>
                            setFormState((prev) => ({ ...prev, fixo: checked }))
                          }
                        />
                      </div>
                      <div className="flex items-center justify-between rounded-md border border-border px-3 py-2">
                        <div>
                          <Label htmlFor="pago" className="text-sm">
                            Pago
                          </Label>
                          <p className="text-xs text-muted-foreground">
                            Marque se a despesa já foi quitada
                          </p>
                        </div>
                        <Switch
                          id="pago"
                          checked={formState.pago}
                          onCheckedChange={(checked) =>
                            setFormState((prev) => ({ ...prev, pago: checked }))
                          }
                        />
                      </div>
                    </div>

                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          resetForm();
                          setIsDialogOpen(false);
                        }}
                      >
                        Cancelar
                      </Button>
                      <Button type="submit" disabled={isSaving}>
                        {editingItem ? "Salvar" : "Adicionar"}
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            </>
          }
        />

        <StatStrip
          items={[
            { label: "Pagas", value: formatarMoeda(totaisCalculados.pago), tom: "positivo" },
            {
              label: "A pagar",
              value: formatarMoeda(totaisCalculados.aPagar),
              tom: "atencao",
              sub: `${qtdAPagar} ${qtdAPagar === 1 ? "despesa" : "despesas"}`,
            },
            {
              label: "Vencidas",
              value: formatarMoeda(totaisCalculados.vencida),
              tom: totaisCalculados.vencida > 0 ? "negativo" : "padrao",
            },
            { label: "Pagas em atraso", value: formatarMoeda(totaisCalculados.atraso) },
          ]}
        />

        <FiltersBar
          tabs={[
            { value: "todos", label: "Todas", count: contagemStatus.todos },
            { value: "pendente", label: "A pagar", count: contagemStatus.pendente },
            { value: "pago", label: "Pagas", count: contagemStatus.pago },
            { value: "vencida", label: "Vencidas", count: contagemStatus.vencida },
          ]}
          tabsValue={filtroStatus}
          onTabsChange={(v) => setFiltroStatus(v as typeof filtroStatus)}
          searchTerm={searchTerm}
          onSearchTermChange={setSearchTerm}
          searchPlaceholder="Descrição, contabilidade ou recebedor"
          showResponsavel={false}
          dateLabel="Vencimento"
          dateStartValue={filtroDataInicio}
          dateEndValue={filtroDataFim}
          onDateStartChange={setFiltroDataInicio}
          onDateEndChange={setFiltroDataFim}
          extraFilters={
            <FilterSelect
              label="Tipo"
              value={filtroTipo}
              onChange={setFiltroTipo}
              options={[
                { value: "todas", label: "Todas" },
                { value: "fixa", label: "Fixa" },
                { value: "avulsa", label: "Avulsa" },
              ]}
            />
          }
          orderValue={`${ordenacao.campo}-${ordenacao.direcao}`}
          orderOptions={[
            { value: "data-desc", label: "Vencimento (mais distante)" },
            { value: "data-asc", label: "Vencimento (mais próximo)" },
            { value: "descricao-asc", label: "Descrição (A–Z)" },
            { value: "descricao-desc", label: "Descrição (Z–A)" },
            { value: "valor-desc", label: "Valor (maior)" },
            { value: "valor-asc", label: "Valor (menor)" },
            { value: "status-asc", label: "Status (vencidas primeiro)" },
            { value: "status-desc", label: "Status (pagas primeiro)" },
          ]}
          onOrderChange={(value) => {
            const [campo, direcao] = value.split("-") as ["descricao" | "data" | "valor" | "status", "asc" | "desc"];
            setOrdenacao({ campo, direcao });
          }}
          totalItems={totalItems}
          itemsPerPage={itemsPerPage}
          onItemsPerPageChange={(value) => setItemsPerPage(Number(value))}
          showClear={!!(searchTerm || filtroDataInicio || filtroDataFim || filtroStatus !== "todos" || filtroTipo !== "todas")}
          onClear={() => {
            setSearchTerm("");
            setFiltroDataInicio("");
            setFiltroDataFim("");
            setFiltroStatus("todos");
            setFiltroTipo("todas");
          }}
        />

        <ListCard>
          <BatchBar
            total={paginatedItems.length}
            selecionados={selecao.quantidade}
            onToggleAll={selecao.alternarTodos}
            dica="Selecione despesas para pagar em lote"
          >
            <Button size="sm" onClick={handlePagarEmLote} disabled={pagandoLote}>
              {pagandoLote ? "Pagando…" : "Pagar selecionadas"}
            </Button>
          </BatchBar>
          <ListScroll>
            <thead>
              <tr>
                <Th className="w-10 pl-4"><span className="sr-only">Selecionar</span></Th>
                <Th>Descrição</Th>
                <Th>Contabilidade</Th>
                <Th>Recebedor</Th>
                <Th align="right">Valor</Th>
                <Th>Próx. vencimento</Th>
                <Th>Tipo</Th>
                <Th>Status</Th>
                <Th align="right"><span className="sr-only">Ações</span></Th>
              </tr>
            </thead>
            <tbody>
              {paginatedItems.map((despesa) => {
                const status = obterStatusDespesa(despesa);
                return (
                  <Tr key={despesa.id} selected={selecao.estaSelecionado(despesa.id)}>
                    <Td className="w-10 pl-4">
                      <Checkbox
                        checked={selecao.estaSelecionado(despesa.id)}
                        onCheckedChange={(v) => selecao.alternar(despesa.id, v === true)}
                        aria-label={`Selecionar ${despesa.descricao}`}
                      />
                    </Td>
                    <Td className="font-semibold">{despesa.descricao}</Td>
                    <Td className="text-[13px]">{despesa.contabilidade || <span className="text-muted-foreground">—</span>}</Td>
                    <Td className="text-[13px]">{despesa.recebedor || <span className="text-muted-foreground">—</span>}</Td>
                    <Td align="right" className="whitespace-nowrap font-medium">{formatarMoeda(despesa.valor)}</Td>
                    <Td>
                      <DueDate data={despesa.data} resolvido={status === "pago"} textoResolvido={despesa.fixo ? "próximo vencimento" : "paga"} />
                    </Td>
                    <Td>
                      <StatusChip tom="neutral">{despesa.fixo ? "Fixa" : "Avulsa"}</StatusChip>
                    </Td>
                    <Td>
                      <StatusChip>{STATUS_LABEL[status]}</StatusChip>
                    </Td>
                    <Td>
                      <RowActions>
                        <Button
                          variant="outline"
                          size="sm"
                          className="mr-1.5 min-w-[64px]"
                          onClick={() => handleTogglePago(despesa)}
                          title={status === "pago" ? "Marcar como pendente" : "Marcar como pago"}
                        >
                          {status === "pago" ? "Desfazer" : "Pagar"}
                        </Button>
                        <IconAction
                          icon={History}
                          label="Ver histórico de pagamentos"
                          onClick={() => {
                            setSelectedItemHistorico(despesa);
                            setHistoricoDialogOpen(true);
                          }}
                        />
                        <IconAction icon={Pencil} label="Editar" onClick={() => handleEdit(despesa)} />
                        <IconAction icon={Trash2} label="Excluir" tom="perigo" onClick={() => handleRemover(despesa)} />
                      </RowActions>
                    </Td>
                  </Tr>
                );
              })}
              {despesasOrdenadas.length === 0 && (
                <EmptyRow colSpan={9}>
                  {despesas.length === 0 ? "Nenhuma despesa cadastrada até o momento." : "Nenhuma despesa encontrada com esses filtros."}
                </EmptyRow>
              )}
            </tbody>
            {despesasOrdenadas.length > 0 && (
              <tfoot>
                <tr className="border-t bg-subtle font-bold">
                  <Td />
                  <Td>Total ({despesasOrdenadas.length})</Td>
                  <Td />
                  <Td />
                  <Td align="right" className="whitespace-nowrap">{formatarMoeda(totalValor)}</Td>
                  <Td colSpan={4} />
                </tr>
              </tfoot>
            )}
          </ListScroll>
          <PaginationControls
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={goToPage}
            onNext={nextPage}
            onPrevious={previousPage}
            startIndex={startIndex}
            endIndex={endIndex}
            totalItems={totalItems}
            itemLabel="despesas"
          />
        </ListCard>
      </PageContent>

      <Dialog open={historicoGeralAberto} onOpenChange={setHistoricoGeralAberto}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Histórico de pagamentos de despesas</DialogTitle>
          </DialogHeader>
          {pagamentosRegistrados.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">Nenhum pagamento de despesa registrado ainda.</p>
          ) : (
            <div className="overflow-hidden rounded-md border">
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    <Th>Pago em</Th>
                    <Th>Despesa</Th>
                    <Th>Vencimento</Th>
                    <Th align="right">Valor</Th>
                    <Th>Situação</Th>
                  </tr>
                </thead>
                <tbody>
                  {pagamentosRegistrados.map((p) => (
                    <Tr key={p.id}>
                      <Td className="tabular-nums">{formatarDataBR(p.dataPagamento)}</Td>
                      <Td>
                        <ClienteCell nome={p.descricao} detalhe={p.recebedor || undefined} />
                      </Td>
                      <Td className="tabular-nums">{formatarDataBR(p.dataVencimento)}</Td>
                      <Td align="right">{formatarMoeda(p.valor)}</Td>
                      <Td>
                        <StatusChip tom={p.emDia ? "green" : "amber"}>{p.emDia ? "Em dia" : "Atrasado"}</StatusChip>
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <HistoricoPagamentosDialog
        isOpen={historicoDialogOpen}
        onOpenChange={setHistoricoDialogOpen}
        item={selectedItemHistorico}
        onDeleteHistorico={handleDeleteHistorico}
        onEditHistorico={handleEditHistorico}
      />
      {ConfirmationDialogComponent}
    </Layout>
  );
}