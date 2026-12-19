import { useMemo, useState } from "react";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useClientes } from "@/hooks/useClientes";
import { useFinanceiro } from "@/hooks/useFinanceiro";
import { useServicos } from "@/hooks/useServicos";
import { useConfirmationDialog } from "@/components/ConfirmationDialog";
import { Financeiro } from "@/types/crm";
import { Pencil, Trash2, History, RefreshCw } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  calcularStatusFinanceiro,
  sincronizarStatusFinanceiros,
} from "@/lib/financeiro";
import { formatarDataBR, formatarMoeda, matchesClienteSearch } from "@/lib/utils";
import { ExportButtons } from "@/components/ExportButtons";
import { usePagination } from "@/hooks/usePagination";
import { FiltersBar } from "@/components/FiltersBar";
import { HistoricoPagamentosDialog } from "@/components/HistoricoPagamentosDialog";
import { CreateFinancer } from "@/components/CreateFinancer";
import { useNotificationContext } from "@/contexts/NotificationContext";
import { useAuth } from "@/contexts/AuthContext";
import { excluirNotificacoesItem } from "@/utils/notificacoes";
import { PageContent, PageHeader } from "@/components/app/PageHeader";
import { StatStrip } from "@/components/app/StatStrip";
import { StatusChip } from "@/components/app/StatusChip";
import { DueDate } from "@/components/app/DueDate";
import { FilterSelect } from "@/components/app/FilterField";
import { BatchBar, ClienteCell, EmptyRow, ListCard, ListScroll, Td, Th, Tr } from "@/components/app/ListTable";
import { IconAction, RowActions } from "@/components/app/RowActions";
import { PaginationControls } from "@/components/PaginationControls";
import { useSelecao } from "@/hooks/useSelecao";
import { useFiltroDaRota } from "@/hooks/useFiltroDaRota";

/* =========================
   UTIL — DATAS LOCAL
========================= */
function ajustarDataLocal(dataString: string | undefined): Date {
  if (!dataString) return new Date();
  if (dataString.includes("T")) return new Date(dataString);
  const [ano, mes, dia] = dataString.split("-").map(Number);
  return new Date(ano, mes - 1, dia, 0, 0, 0);
}

export default function FinanceiroPage() {
  const { clientes } = useClientes();
  const { user } = useAuth();
  const { servicos, createServico, deleteServico } = useServicos();
  const {
    financeiros: financeirosRaw,
    createFinanceiro,
    updateFinanceiro,
    deleteFinanceiro,
    refresh: refreshFinanceiros,
  } = useFinanceiro();
  const { showConfirmation, ConfirmationDialogComponent } =
    useConfirmationDialog();

  const [searchTerm, setSearchTerm] = useState("");
  const [searchResponsavel, setSearchResponsavel] = useState("todos");
  const [filtroDataInicio, setFiltroDataInicio] = useState("");
  const [filtroDataFim, setFiltroDataFim] = useState("");
  const [filtroStatus, setFiltroStatus] = useState<
    Financeiro["status"] | "todos"
  >("todos");
  const [filtroForma, setFiltroForma] = useState("todas");
  const [ordenacao, setOrdenacao] = useState<{
    campo: "clienteNome" | "dataVencimento" | "valorMensalidade" | "status";
    direcao: "asc" | "desc";
  }>({ campo: "dataVencimento", direcao: "asc" });
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Financeiro | null>(null);
  const { toast } = useToast();
  const [historicoDialogOpen, setHistoricoDialogOpen] = useState(false);
  const [selectedItemHistorico, setSelectedItemHistorico] =
    useState<Financeiro | null>(null);
  const { removeNotificationItem, fetchNotifications } = useNotificationContext();

  const [formData, setFormData] = useState({
    clienteId: "",
    dataVencimento: "",
    valorMensalidade: "",
    valorServico: 0,
    servicoId: null,
    status: "Pendente",
    meioPagamento: "Pix" as "Pix" | "Boleto",
    observacoes: "",
  });

  const resetForm = () => {
    setFormData({
      clienteId: "",
      dataVencimento: "",
      valorMensalidade: "",
      status: "Pendente",
      meioPagamento: "Pix",
      valorServico: 0,
      servicoId: null,
      observacoes: "",
    });
    setEditingItem(null);
  };

  const alterarMes = (dataString: string, delta: number): string => {
    if (!dataString) return new Date().toISOString().split("T")[0];
    const [anoStr, mesStr, diaStr] = dataString.split("-");
    if (!anoStr || !mesStr || !diaStr) return dataString;

    let ano = parseInt(anoStr, 10);
    let mes = parseInt(mesStr, 10) + delta;
    const dia = parseInt(diaStr, 10);

    if (mes > 12) {
      mes = 1;
      ano++;
    } else if (mes < 1) {
      mes = 12;
      ano--;
    }

    const ultimoDia = new Date(ano, mes, 0).getDate();
    const novoDia = Math.min(dia, ultimoDia);
    return `${ano}-${String(mes).padStart(2, "0")}-${String(novoDia).padStart(2, "0")}`;
  };

  const adicionarMes = (data: string) => alterarMes(data, 1);
  const removerMes = (data: string) => alterarMes(data, -1);

  const handleTogglePagamento = async (item: Financeiro) => {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const hojeStr = hoje.toISOString().split("T")[0];
    const historico = item.historicoPagamentos || [];

    try {
      if (item.status === "Pago") {
        // Remove apenas o último pagamento adicionado
        const ultimoPagamento = historico[historico.length - 1];
        const historicoAtualizado = historico.slice(0, -1);

        // Volta o vencimento para o do pagamento removido
        const novoVencimento =
          ultimoPagamento?.dataVencimento || removerMes(item.dataVencimento);

        const statusAjustado = calcularStatusFinanceiro({
          status: "Pendente",
          dataPagamento: null,
          dataVencimento: novoVencimento,
          historicoPagamentos: historicoAtualizado,
        });

        await updateFinanceiro(item.id, {
          historicoPagamentos: historicoAtualizado,
          status: statusAjustado,
          dataVencimento: novoVencimento,
        });
        await refreshFinanceiros();
        toast({
          title: "Pagamento desfeito.",
          description: `${item.clienteNome} voltou para pendente.`,
        });
        return;
      }

      const vencimentoDate = new Date(item.dataVencimento + "T00:00:00");
      const pagamentoDate = new Date(hojeStr + "T00:00:00");
      const emDia = pagamentoDate <= vencimentoDate;

      const novoPagamento = {
        id: `${item.id}-${item.dataVencimento}-${Date.now()}`,
        dataVencimento: item.dataVencimento,
        dataPagamento: hojeStr,
        emDia,
        meioPagamento: item.meioPagamento || "Pix",
      };

      const historicoAtualizado = [...historico, novoPagamento];
      const novoVencimento = adicionarMes(item.dataVencimento);

      await updateFinanceiro(item.id, {
        historicoPagamentos: historicoAtualizado,
        status: "Pago",
        dataVencimento: novoVencimento,
      });
      await excluirNotificacoesItem(item.id, "pagamento");
      await refreshFinanceiros();

      toast({
        title: emDia
          ? "Pagamento em dia registrado!"
          : "Pagamento atrasado registrado!",
        description: `${item.clienteNome} foi marcado como pago.`,
      });
    } catch (error) {
      toast({ title: "Erro ao atualizar pagamento", variant: "destructive" });
    }
  };

  const getToggleTitle = (item: Financeiro) => {
    if (item.status === "Pago") return "Marcar como pendente";
    if (item.status === "Pendente") return "Marcar como pago";
    if (item.status === "Vencido") return "Marcar como pendente";
    return "Alterar status";
  };

  const handleEdit = (item: Financeiro) => {
    setEditingItem(item);
    setFormData({
      clienteId: item.clienteId,
      dataVencimento: item.dataVencimento,
      valorMensalidade: String(item.valorMensalidade),
      status: item.status,
      meioPagamento: item.meioPagamento,
      observacoes: item.observacoes || "",
      valorServico: Number(item.valorServico) || 0,
      servicoId: item.servicoId || null,
    });
    setIsDialogOpen(true);
  };

  const handleDelete = async (
    id: string,
    clientName: string,
    serviceId?: string,
  ) => {
    await showConfirmation(
      "Excluir financeiro?",
      "Esta ação não pode ser desfeita.",
      async () => {
        await removeNotificationItem(user.uid, clientName, "pagamento");
        await removeNotificationItem(user.uid, clientName, "servico");
        await deleteFinanceiro(id);
        if (serviceId) await deleteServico(serviceId);
        toast({ title: "Financeiro excluído com sucesso!" });
        setTimeout(() => fetchNotifications(), 300);
        refreshFinanceiros();
      },
    );
  };

  const handleDeleteHistorico = async (
    financeiroItem: Financeiro,
    historicoId: string,
  ) => {
    // O pagamento mais recente é o último adicionado ao histórico
    const historicoAtual = financeiroItem.historicoPagamentos || [];
    const pagamentoMaisRecente = historicoAtual[historicoAtual.length - 1];

    if (historicoId !== pagamentoMaisRecente?.id) {
      toast({
        title: "Não é possível apagar este pagamento",
        description: "Você deve apagar os pagamentos mais recentes primeiro.",
        variant: "destructive",
      });
      return;
    }

    const historicoAtualizado = (
      financeiroItem.historicoPagamentos || []
    ).filter((h) => h.id !== historicoId);
    const pagamentoApagado = financeiroItem.historicoPagamentos?.find(
      (h) => h.id === historicoId,
    );
    const dataVencimentoAnterior =
      pagamentoApagado?.dataVencimento || financeiroItem.dataVencimento;

    const statusAjustado = calcularStatusFinanceiro({
      status: "Pendente",
      dataPagamento: null,
      dataVencimento: dataVencimentoAnterior,
      historicoPagamentos: historicoAtualizado,
    });

    try {
      await updateFinanceiro(financeiroItem.id, {
        historicoPagamentos: historicoAtualizado,
        dataVencimento: dataVencimentoAnterior,
        status: statusAjustado,
      });
      await refreshFinanceiros();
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
    financeiroItem: Financeiro,
    historicoId: string,
    novaData: string,
    novoMeio: "Pix" | "Boleto",
  ) => {
    const historicoAtualizado = (financeiroItem.historicoPagamentos || []).map(
      (h) => {
        if (h.id === historicoId) {
          const vencimento = new Date(h.dataVencimento + "T00:00:00");
          const dataPagamento = new Date(novaData + "T00:00:00");
          vencimento.setHours(0, 0, 0, 0);
          dataPagamento.setHours(0, 0, 0, 0);
          return {
            ...h,
            dataPagamento: novaData,
            meioPagamento: novoMeio,
            emDia: dataPagamento <= vencimento,
          };
        }
        return h;
      },
    );

    try {
      await updateFinanceiro(financeiroItem.id, {
        historicoPagamentos: historicoAtualizado,
      });
      await refreshFinanceiros();
      toast({ title: "Histórico atualizado." });
      const financeiroAtualizado = financeirosRaw.find(
        (f) => f.id === financeiroItem.id,
      );
      if (financeiroAtualizado) setSelectedItemHistorico(financeiroAtualizado);
    } catch (error) {
      toast({ title: "Erro ao atualizar histórico", variant: "destructive" });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cliente = clientes.find((c) => c.id === formData.clienteId);
    if (!cliente) return;

    try {
      const hoje = new Date();
      const vencimento = ajustarDataLocal(formData.dataVencimento);
      const mesmoMes =
        hoje.getMonth() === vencimento.getMonth() &&
        hoje.getFullYear() === vencimento.getFullYear();
      let statusValid: Financeiro["status"] =
        formData.status === "Pago"
          ? "Pago"
          : mesmoMes
            ? "Pendente"
            : vencimento < hoje
              ? "Vencido"
              : "Pendente";

      let currentServicoId = formData.servicoId;

      // Só cria serviço se houver valor e não houver ID vinculado
      if (!currentServicoId && Number(formData.valorServico) > 0) {
        currentServicoId = await createServico({
          clienteId: formData.clienteId,
          clienteCNPJ: cliente.cnpj,
          clienteNome: cliente.nome,
          responsavel: cliente.responsavel || "",
          descricao: "Mensalidade gerada automaticamente",
          dataVencimento: formData.dataVencimento,
          valorMensalidade: Number(formData.valorServico), // Enviando como número
          status: statusValid,
          meioPagamento: formData.meioPagamento,
          observacoes: formData.observacoes || "",
          ativo: true,
        });
      }

      // Objeto de limpeza para evitar campos undefined
      const payload = {
        clienteId: formData.clienteId,
        clienteNome: cliente.nome,
        clienteCNPJ: cliente.cnpj,
        dataVencimento: formData.dataVencimento,
        valorMensalidade: Number(formData.valorMensalidade),
        valorServico: Number(formData.valorServico), // Forçando Number aqui
        servicoId: currentServicoId || null,
        status: statusValid,
        meioPagamento: formData.meioPagamento,
        observacoes: formData.observacoes || "",
        updatedAt: new Date().toISOString(),
        ativo: true,
      };

      if (editingItem) {
        // Se o valor do serviço foi zerado e existe um serviço vinculado, apaga o serviço
        if (Number(formData.valorServico) === 0 && formData.servicoId) {
          await deleteServico(formData.servicoId);
          payload.servicoId = null;
        }
        await updateFinanceiro(editingItem.id, payload);
        toast({ title: "Financeiro atualizado!" });
      } else {
        // Para criação, o hasValidTimestamps exige createdAt
        const newPayload = {
          ...payload,
          createdAt: new Date().toISOString(),
        };
        await createFinanceiro(newPayload);
        toast({ title: "Financeiro criado!" });
      }

      resetForm();
      setIsDialogOpen(false);
      refreshFinanceiros();
    } catch (error) {
      console.error("Erro no Firebase:", error);
      toast({
        title: "Erro de permissão ou validação",
        variant: "destructive",
      });
    }
  };

  const parseDate = (date: string) => {
    if (!date) return null;
    const d = new Date(date + "T00:00:00");
    d.setHours(0, 0, 0, 0);
    return d;
  };

  const itensSemStatus = useMemo(() => {
    return financeirosRaw.filter((item) => {
      const cliente = clientes.find((c) => c.id === item.clienteId);
      const matchesSearch = matchesClienteSearch(item.clienteNome, item.clienteCNPJ, searchTerm);
      const matchesResponsavel =
        searchResponsavel === "todos" ||
        (cliente && cliente.responsavel === searchResponsavel);

      let matchesData = true;
      if (filtroDataInicio && filtroDataFim) {
        const inicio = new Date(filtroDataInicio + "T00:00:00");
        const fim = new Date(filtroDataFim + "T23:59:59");

        // 1. Verifica se a data de vencimento atual está dentro do período
        const dataVencAtual = new Date(item.dataVencimento + "T00:00:00");
        let dataNoPeriodo = dataVencAtual >= inicio && dataVencAtual <= fim;

        // 2. Se a data atual não estiver no período, verifica se existe alguma parcela no histórico cujo vencimento caia no período
        if (
          !dataNoPeriodo &&
          item.historicoPagamentos &&
          item.historicoPagamentos.length > 0
        ) {
          dataNoPeriodo = item.historicoPagamentos.some((p) => {
            const dataVencHist = new Date(
              (p.dataVencimento || item.dataVencimento) + "T00:00:00",
            );
            return dataVencHist >= inicio && dataVencHist <= fim;
          });
        }

        matchesData = dataNoPeriodo;
      }

      const matchesForma =
        filtroForma === "todas" || item.meioPagamento === filtroForma;

      return matchesSearch && matchesResponsavel && matchesData && matchesForma;
    });
  }, [
    financeirosRaw,
    clientes,
    searchTerm,
    searchResponsavel,
    filtroDataInicio,
    filtroDataFim,
    filtroForma,
  ]);

  const filteredItems = useMemo(
    () =>
      itensSemStatus.filter(
        (item) => filtroStatus === "todos" || item.status === filtroStatus,
      ),
    [itensSemStatus, filtroStatus],
  );

  const responsaveisDisponiveis = useMemo(
    () => Array.from(new Set(clientes.map((c) => c.responsavel))).sort(),
    [clientes],
  );
  const clientesComFinanceiro = useMemo(
    () => new Set(filteredItems.map((f) => f.clienteId)),
    [filteredItems],
  );
  const clientesDisponiveisFormulario = useMemo(() => {
    let lista = !editingItem
      ? clientes.filter((c) => !clientesComFinanceiro.has(c.id))
      : clientes.filter(
          (c) =>
            !clientesComFinanceiro.has(c.id) || c.id === editingItem.clienteId,
        );
    return [...lista].sort((a, b) =>
      a.nome
        .trim()
        .localeCompare(b.nome.trim(), "pt-BR", { sensitivity: "base" }),
    );
  }, [clientes, clientesComFinanceiro, editingItem]);

  const itemsOrdenados = useMemo(() => {
    const items = [...filteredItems];
    items.sort((a, b) => {
      let comp = 0;
      switch (ordenacao.campo) {
        case "clienteNome":
          comp = a.clienteNome.localeCompare(b.clienteNome, "pt-BR");
          break;
        case "dataVencimento":
          comp =
            parseDate(a.dataVencimento)!.getTime() -
            parseDate(b.dataVencimento)!.getTime();
          break;
        case "valorMensalidade":
          comp = a.valorMensalidade - b.valorMensalidade;
          break;
        case "status":
          comp = a.status.localeCompare(b.status);
          break;
      }
      return ordenacao.direcao === "asc" ? comp : -comp;
    });
    return items;
  }, [filteredItems, ordenacao]);

  const {
    currentPage,
    totalPages,
    paginatedItems: pagination,
    nextPage,
    previousPage,
    goToPage,
    startIndex,
    endIndex,
    totalItems,
    itemsPerPage,
    setItemsPerPage,
  } = usePagination(itemsOrdenados, 10);

  // ==========================================
  // LÓGICA DE TOTAIS (MANTENDO A REGRA CORRETA)
  // ==========================================
  const totaisCalculados = useMemo(() => {
    let financeiroRecebido = 0;
    let financeiroAReceber = 0;
    let financeiroVencido = 0;
    let financeiroAtraso = 0;

    let servicoRecebido = 0;
    let servicoAReceber = 0;
    let servicoVencido = 0;
    let servicoAtraso = 0;

    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    const inicio = filtroDataInicio
      ? ajustarDataLocal(filtroDataInicio)
      : new Date(hoje.getFullYear(), hoje.getMonth(), 1);
    inicio.setHours(0, 0, 0, 0);

    const fim = filtroDataFim
      ? ajustarDataLocal(filtroDataFim)
      : new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0);
    fim.setHours(23, 59, 59, 999);

    filteredItems.forEach((item) => {
      const valorFin = Number(item.valorMensalidade) || 0;
      const valorServ = Number(item.valorServico) || 0;

      const vencimentoBase = ajustarDataLocal(item.dataVencimento);
      vencimentoBase.setHours(0, 0, 0, 0);

      // Variável para saber especificamente se a parcela atual do item foi paga
      let vencimentoAtualPago = false;

      // 1. Processa Entradas Reais (Histórico e Fallback)
      if (item.historicoPagamentos && item.historicoPagamentos.length > 0) {
        item.historicoPagamentos.forEach((hp) => {
          if (!hp.dataPagamento) return;
          const dPag = ajustarDataLocal(hp.dataPagamento);
          dPag.setHours(0, 0, 0, 0);
          const dVenc = ajustarDataLocal(
            hp.dataVencimento || item.dataVencimento,
          );
          dVenc.setHours(0, 0, 0, 0);

          // Verifica se ESSE registro no histórico é a quitação do vencimento atual
          if (dVenc.getTime() === vencimentoBase.getTime()) {
            vencimentoAtualPago = true;
          }

          // Se o pagamento caiu dentro do mês do filtro (Março, por exemplo)
          if (dPag >= inicio && dPag <= fim) {
            const mesmoMesEAno =
              dPag.getMonth() === dVenc.getMonth() &&
              dPag.getFullYear() === dVenc.getFullYear();

            // Se for um pagamento feito no mês do filtro, mas o vencimento era de antes
            if (!mesmoMesEAno && dPag > dVenc) {
              financeiroAtraso += valorFin;
              servicoAtraso += valorServ;
            } else {
              financeiroRecebido += valorFin;
              servicoRecebido += valorServ;
            }
          }
        });
      } else if (item.status === "Pago") {
        // Fallback antigo
        const dPag = ajustarDataLocal(
          item.dataPagamento || item.dataVencimento,
        );
        dPag.setHours(0, 0, 0, 0);
        const dVenc = ajustarDataLocal(item.dataVencimento);
        dVenc.setHours(0, 0, 0, 0);

        vencimentoAtualPago = true;

        if (dPag >= inicio && dPag <= fim) {
          const mesmoMes =
            dPag.getMonth() === dVenc.getMonth() &&
            dPag.getFullYear() === dVenc.getFullYear();
          if (!mesmoMes && dPag > dVenc) {
            financeiroAtraso += valorFin;
            servicoAtraso += valorServ;
          } else {
            financeiroRecebido += valorFin;
            servicoRecebido += valorServ;
          }
        }
      }

      // 2. Processa os Valores Em Aberto (A Receber e Vencido)
      // Só entra aqui se o VENCIMENTO DESTE MÊS não foi pago
      // 2. Processa os Valores Em Aberto (A Receber e Vencido)
      if (!vencimentoAtualPago && item.status !== "Pago") {
        // Se a data cai dentro da janela filtrada (ex: mês atual), soma APENAS no A Receber
        if (vencimentoBase >= inicio && vencimentoBase <= fim) {
          financeiroAReceber += valorFin;
          servicoAReceber += valorServ;
        }
        // Se a data for ANTERIOR ao início do filtro (ex: meses passados), é Vencido
        else if (vencimentoBase < inicio) {
          financeiroVencido += valorFin;
          servicoVencido += valorServ;
        }
      }
    });

    return {
      financeiro: {
        recebido: financeiroRecebido,
        aReceber: financeiroAReceber,
        vencido: financeiroVencido,
        atraso: financeiroAtraso,
      },
      servico: {
        recebido: servicoRecebido,
        aReceber: servicoAReceber,
        vencido: servicoVencido,
        atraso: servicoAtraso,
      },
      total: {
        recebido: financeiroRecebido + servicoRecebido,
        aReceber: financeiroAReceber + servicoAReceber,
        vencido: financeiroVencido + servicoVencido,
        atraso: financeiroAtraso + servicoAtraso,
      },
    };
  }, [filteredItems, filtroDataInicio, filtroDataFim]);

  const statusOpcoes: Financeiro["status"][] = ["Pendente", "Pago", "Vencido"];

  useFiltroDaRota((filtro) => {
    if (filtro.busca !== undefined) {
      // Vinda da busca: limpa os outros filtros para o resultado não ficar escondido
      setSearchResponsavel("todos"); setFiltroDataInicio(""); setFiltroDataFim(""); setFiltroStatus("todos"); setFiltroForma("todas");
      setSearchTerm(filtro.busca);
    }
    if (filtro.statusFilter && statusOpcoes.includes(filtro.statusFilter as Financeiro["status"])) {
      setFiltroStatus(filtro.statusFilter as Financeiro["status"]);
    }
    if (filtro.responsavelFilter) setSearchResponsavel(filtro.responsavelFilter);
  });

  const contagemStatus = useMemo(() => {
    const contagem = { todos: itensSemStatus.length, Pendente: 0, Pago: 0, Vencido: 0 };
    itensSemStatus.forEach((f) => {
      contagem[f.status] += 1;
    });
    return contagem;
  }, [itensSemStatus]);

  const selecao = useSelecao(pagination.map((f) => f.id));
  const [baixandoLote, setBaixandoLote] = useState(false);

  const handleBaixaEmLote = async () => {
    const itens = pagination.filter((f) => selecao.estaSelecionado(f.id) && f.status !== "Pago");
    if (itens.length === 0) {
      toast({ title: "Nenhuma cobrança em aberto selecionada." });
      return;
    }
    setBaixandoLote(true);
    try {
      for (const item of itens) {
        await handleTogglePagamento(item);
      }
      selecao.limpar();
    } finally {
      setBaixandoLote(false);
    }
  };

  const totalMensalidades = filteredItems.reduce((acc, f) => acc + (Number(f.valorMensalidade) || 0), 0);
  const totalServicosVinculados = filteredItems.reduce((acc, f) => acc + (Number(f.valorServico) || 0), 0);
  const mesReferencia = new Date().toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const periodoTotais =
    filtroDataInicio || filtroDataFim
      ? `${filtroDataInicio ? formatarDataBR(filtroDataInicio) : "início"} a ${filtroDataFim ? formatarDataBR(filtroDataFim) : "fim do mês"}`
      : mesReferencia;
  const detalheOrigem = (fin: number, serv: number) =>
    `mensalidades ${formatarMoeda(fin)} · serviços ${formatarMoeda(serv)}`;

  return (
    <Layout>
      <PageContent>
        <PageHeader
          title="Mensalidades"
          subtitle={`Cobranças mensais dos clientes · ${periodoTotais}`}
          actions={
            <>
              <Button
                variant="outline"
                size="icon"
                className="h-9 w-9"
                onClick={async () => {
                  await sincronizarStatusFinanceiros();
                  await refreshFinanceiros();
                }}
                title="Sincronizar e atualizar status no banco de dados"
                aria-label="Sincronizar status"
              >
                <RefreshCw className="h-4 w-4" />
              </Button>
              <ExportButtons
                data={filteredItems}
                filtroDataInicio={filtroDataInicio}
                filtroDataFim={filtroDataFim}
              />
              <CreateFinancer
                isDialogOpen={isDialogOpen}
                setIsDialogOpen={setIsDialogOpen}
                resetForm={resetForm}
                editingItem={editingItem}
                formData={formData}
                setFormData={setFormData}
                handleSubmit={handleSubmit}
                clientesDisponiveisFormulario={clientesDisponiveisFormulario}
                servicos={servicos}
              />
            </>
          }
        />

        <StatStrip
          items={[
            {
              label: "Recebido",
              value: formatarMoeda(totaisCalculados.total.recebido),
              tom: "positivo",
              sub: detalheOrigem(totaisCalculados.financeiro.recebido, totaisCalculados.servico.recebido),
            },
            {
              label: "A receber",
              value: formatarMoeda(totaisCalculados.total.aReceber),
              tom: "atencao",
              sub: detalheOrigem(totaisCalculados.financeiro.aReceber, totaisCalculados.servico.aReceber),
            },
            {
              label: "Vencido",
              value: formatarMoeda(totaisCalculados.total.vencido),
              tom: totaisCalculados.total.vencido > 0 ? "negativo" : "padrao",
              sub: detalheOrigem(totaisCalculados.financeiro.vencido, totaisCalculados.servico.vencido),
            },
            {
              label: "Pago em atraso",
              value: formatarMoeda(totaisCalculados.total.atraso),
              sub: detalheOrigem(totaisCalculados.financeiro.atraso, totaisCalculados.servico.atraso),
            },
          ]}
        />

        <FiltersBar
          tabs={[
            { value: "todos", label: "Todos", count: contagemStatus.todos },
            { value: "Pendente", label: "Pendentes", count: contagemStatus.Pendente },
            { value: "Pago", label: "Pagos", count: contagemStatus.Pago },
            { value: "Vencido", label: "Vencidos", count: contagemStatus.Vencido },
          ]}
          tabsValue={filtroStatus}
          onTabsChange={(value) => setFiltroStatus(value as Financeiro["status"] | "todos")}
          searchTerm={searchTerm}
          onSearchTermChange={setSearchTerm}
          searchPlaceholder="Cliente ou CNPJ"
          responsavelOptions={responsaveisDisponiveis}
          responsavelValue={searchResponsavel}
          onResponsavelChange={setSearchResponsavel}
          extraFilters={
            <FilterSelect
              label="Forma"
              value={filtroForma}
              onChange={setFiltroForma}
              options={[
                { value: "todas", label: "Todas" },
                { value: "Pix", label: "Pix" },
                { value: "Boleto", label: "Boleto" },
              ]}
            />
          }
          dateLabel="Vencimento"
          dateStartValue={filtroDataInicio}
          dateEndValue={filtroDataFim}
          onDateStartChange={setFiltroDataInicio}
          onDateEndChange={setFiltroDataFim}
          orderValue={`${ordenacao.campo}-${ordenacao.direcao}`}
          orderOptions={[
            { value: "dataVencimento-asc", label: "Vencimento (mais próximo)" },
            { value: "dataVencimento-desc", label: "Vencimento (mais distante)" },
            { value: "clienteNome-asc", label: "Cliente (A–Z)" },
            { value: "clienteNome-desc", label: "Cliente (Z–A)" },
            { value: "valorMensalidade-desc", label: "Valor (maior)" },
            { value: "valorMensalidade-asc", label: "Valor (menor)" },
            { value: "status-asc", label: "Status (A–Z)" },
            { value: "status-desc", label: "Status (Z–A)" },
          ]}
          onOrderChange={(value) => {
            const [campo, direcao] = value.split("-") as [
              "clienteNome" | "dataVencimento" | "valorMensalidade" | "status",
              "asc" | "desc",
            ];
            setOrdenacao({ campo, direcao });
          }}
          totalItems={totalItems}
          itemsPerPage={itemsPerPage}
          onItemsPerPageChange={(value) => setItemsPerPage(Number(value))}
          showClear={
            !!(
              searchTerm ||
              filtroDataInicio ||
              filtroDataFim ||
              filtroStatus !== "todos" ||
              searchResponsavel !== "todos" ||
              filtroForma !== "todas"
            )
          }
          onClear={() => {
            setSearchTerm("");
            setFiltroDataInicio("");
            setFiltroDataFim("");
            setFiltroStatus("todos");
            setSearchResponsavel("todos");
            setFiltroForma("todas");
          }}
        />

        <ListCard>
          <BatchBar
            total={pagination.length}
            selecionados={selecao.quantidade}
            onToggleAll={selecao.alternarTodos}
            dica="Selecione cobranças para dar baixa em lote"
          >
            <Button size="sm" onClick={handleBaixaEmLote} disabled={baixandoLote}>
              {baixandoLote ? "Dando baixa…" : "Dar baixa nas selecionadas"}
            </Button>
          </BatchBar>
          <ListScroll>
            <thead>
              <tr>
                <Th className="w-10 pl-4"><span className="sr-only">Selecionar</span></Th>
                <Th>Cliente</Th>
                <Th>Vencimento</Th>
                <Th align="right">Valor</Th>
                <Th>Serviço vinculado</Th>
                <Th>Forma</Th>
                <Th>Status</Th>
                <Th align="right"><span className="sr-only">Ações</span></Th>
              </tr>
            </thead>
            <tbody>
              {pagination.map((item) => {
                const servico = item.servicoId ? servicos.find((s) => s.id === item.servicoId) : null;
                const pago = item.status === "Pago";
                return (
                  <Tr key={item.id} selected={selecao.estaSelecionado(item.id)}>
                    <Td className="w-10 pl-4">
                      <Checkbox
                        checked={selecao.estaSelecionado(item.id)}
                        onCheckedChange={(v) => selecao.alternar(item.id, v === true)}
                        aria-label={`Selecionar ${item.clienteNome}`}
                      />
                    </Td>
                    <Td>
                      <ClienteCell nome={item.clienteNome} detalhe={item.clienteCNPJ} />
                    </Td>
                    <Td>
                      <DueDate data={item.dataVencimento} resolvido={pago} textoResolvido="próxima cobrança" />
                    </Td>
                    <Td align="right" className="font-medium">
                      {formatarMoeda(item.valorMensalidade)}
                    </Td>
                    <Td className="text-[13px]">
                      {item.servicoId ? (
                        servico ? (
                          <span className="tabular-nums">{formatarMoeda(servico.valorMensalidade)}</span>
                        ) : (
                          <span className="text-muted-foreground">Serviço não encontrado</span>
                        )
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </Td>
                    <Td className="text-[13px]">{item.meioPagamento || "—"}</Td>
                    <Td>
                      <StatusChip>{item.status}</StatusChip>
                    </Td>
                    <Td>
                      <RowActions>
                        <Button
                          variant="outline"
                          size="sm"
                          className="mr-1.5 min-w-[84px]"
                          onClick={() => handleTogglePagamento(item)}
                          title={getToggleTitle(item)}
                        >
                          {pago ? "Desfazer" : "Dar baixa"}
                        </Button>
                        <IconAction
                          icon={History}
                          label="Ver histórico de pagamentos"
                          onClick={() => {
                            setSelectedItemHistorico(item);
                            setHistoricoDialogOpen(true);
                          }}
                        />
                        <IconAction icon={Pencil} label="Editar" onClick={() => handleEdit(item)} />
                        <IconAction
                          icon={Trash2}
                          label="Excluir"
                          tom="perigo"
                          onClick={() => handleDelete(item.id, item.clienteNome, item.servicoId)}
                        />
                      </RowActions>
                    </Td>
                  </Tr>
                );
              })}
              {filteredItems.length === 0 && (
                <EmptyRow colSpan={8}>Nenhuma cobrança encontrada com esses filtros.</EmptyRow>
              )}
            </tbody>
            {filteredItems.length > 0 && (
              <tfoot>
                <tr className="border-t bg-subtle font-bold">
                  <Td />
                  <Td>Total ({filteredItems.length})</Td>
                  <Td />
                  <Td align="right">{formatarMoeda(totalMensalidades)}</Td>
                  <Td className="tabular-nums">{totalServicosVinculados > 0 ? formatarMoeda(totalServicosVinculados) : ""}</Td>
                  <Td colSpan={3} />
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
            itemLabel="cobranças"
          />
        </ListCard>
      </PageContent>
      {ConfirmationDialogComponent}
      <HistoricoPagamentosDialog
        isOpen={historicoDialogOpen}
        onOpenChange={setHistoricoDialogOpen}
        item={selectedItemHistorico}
        onDeleteHistorico={handleDeleteHistorico}
        onEditHistorico={handleEditHistorico}
      />
    </Layout>
  );
}
