import { useMemo, useState } from "react";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useClientes } from "@/hooks/useClientes";
import { useRenovacao } from "@/hooks/useRenovacao";
import { Certificado, Renovacao, StatusRenovacao } from "@/types/crm";
import { Plus, Pencil, Trash2, RefreshCw, History, MessageCircle, MoreHorizontal } from "lucide-react";
import { useTarefas } from "@/hooks/useTarefas";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { usePagination } from "@/hooks/usePagination";
import { PaginationControls } from "@/components/PaginationControls";
import { cn, formatarDataBR, formatarMoeda, linkWhatsApp, matchesClienteSearch } from "@/lib/utils";
import { StatusSelect } from "@/components/StatusSelect";
import { FiltersBar } from "@/components/FiltersBar";
import { useConfirmationDialog } from "@/components/ConfirmationDialog";
import { generateRenovacaoPDF, generateRenovacaoExcel } from "@/lib/pdfGenerator";
import { SelectClienteComBusca } from "@/components/SelectClienteComBusca";
import { HistoricoPagamentosDialog } from "@/components/HistoricoPagamentosDialog";
import { calcularStatusRenovacao } from "@/lib/renovacao";
import { PageContent, PageHeader } from "@/components/app/PageHeader";
import { StatStrip } from "@/components/app/StatStrip";
import { StatusChip } from "@/components/app/StatusChip";
import { FilterSelect } from "@/components/app/FilterField";
import { DueDate } from "@/components/app/DueDate";
import { ExportMenu } from "@/components/app/ExportMenu";
import { ClienteCell, EmptyRow, ListCard, ListScroll, Td, Th, Tr } from "@/components/app/ListTable";
import { IconAction, IconLink, RowActions } from "@/components/app/RowActions";
import { useFiltroDaRota } from "@/hooks/useFiltroDaRota";
import { CLASSE_TOM_PRAZO, diasAte, textoPrazo, tomPrazo } from "@/lib/prazo";

export default function RenovacoesPage() {
  // 1. Hooks Customizados
  const { addTarefa, tarefas, deleteTarefa, updateTarefa } = useTarefas();
  const { clientes } = useClientes();
  const { renovacoes, resumoMesAtual, createRenovacao, updateRenovacao, deleteRenovacao, refresh, vencemNesteMes } = useRenovacao();
  const { showConfirmation, ConfirmationDialogComponent } = useConfirmationDialog();
  const { toast } = useToast();

  const [isSyncing, setIsSyncing] = useState(false);

  // 2. Estados (States)
  const [searchTerm, setSearchTerm] = useState("");
  const [searchResponsavel, setSearchResponsavel] = useState("todos");
  const [filtroDataInicio, setFiltroDataInicio] = useState("");
  const [filtroDataFim, setFiltroDataFim] = useState("");
  const [filtroStatus, setFiltroStatus] = useState<Renovacao["status"] | "todos">("todos");
  const [ordenacao, setOrdenacao] = useState<{
    campo: "clienteNome" | "dataRenovacao" | "valorRenovacao" | "status";
    direcao: "asc" | "desc";
  }>({ campo: "dataRenovacao", direcao: "asc" });
  
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Renovacao | null>(null);

  const [historicoDialogOpen, setHistoricoDialogOpen] = useState(false);
  const [selectedItemHistorico, setSelectedItemHistorico] = useState<Renovacao | null>(null);

  const [formData, setFormData] = useState({
    clienteId: "",
    dataRenovacao: "",
    valorRenovacao: "",
    status: "Pendente" as Renovacao["status"],
    parcela: null as Renovacao["parcela"],
    observacoes: "",
  });

  // 3. Memoização (Dados derivados)
  const clientesComRenovacao = useMemo(
    () => new Set(renovacoes.map((r) => r.clienteId)),
    [renovacoes]
  );

  const responsaveisDisponiveis = useMemo(
    () => Array.from(new Set(clientes.map((cliente) => cliente.responsavel))).sort(),
    [clientes]
  );

  const filteredItems = useMemo(() => {
    const parseDate = (dateStr?: string) => {
      if (!dateStr) return null;
      const [y, m, d] = dateStr.split("-");
      return new Date(Number(y), Number(m) - 1, Number(d));
    };

    const clientesMap = new Map(clientes.map((c) => [c.id, c]));

    return renovacoes.filter((item) => {
      const cliente = clientesMap.get(item.clienteId);

      const matchesSearch = matchesClienteSearch(item.clienteNome, item.clienteCNPJ, searchTerm);

      const matchesResponsavel =
        searchResponsavel === "todos" ||
        (cliente && cliente.responsavel === searchResponsavel);

      const itemData = parseDate(item.dataRenovacao);
      const dataInicio = parseDate(filtroDataInicio);
      const dataFim = parseDate(filtroDataFim);

      const matchesDataInicio = !dataInicio || (itemData && itemData >= dataInicio);
      const matchesDataFim = !dataFim || (itemData && itemData <= dataFim);
      const matchesStatus = filtroStatus === "todos" || item.status === filtroStatus;

      return (
        matchesSearch &&
        matchesResponsavel &&
        matchesDataInicio &&
        matchesDataFim &&
        matchesStatus
      );
    });
  }, [
    renovacoes,
    clientes,
    searchTerm,
    searchResponsavel,
    filtroDataInicio,
    filtroDataFim,
    filtroStatus,
  ]);

  const itemsOrdenados = useMemo(() => {
    const items = [...filteredItems];
    items.sort((a, b) => {
      let comparacao = 0;
      switch (ordenacao.campo) {
        case "clienteNome":
          comparacao = a.clienteNome.localeCompare(b.clienteNome, "pt-BR", { sensitivity: "base" });
          break;
        case "dataRenovacao":
          comparacao = new Date(a.dataRenovacao).getTime() - new Date(b.dataRenovacao).getTime();
          break;
        case "valorRenovacao":
          comparacao = a.valorRenovacao - b.valorRenovacao;
          break;
        case "status":
          comparacao = a.status.localeCompare(b.status, "pt-BR", { sensitivity: "base" });
          break;
      }
      return ordenacao.direcao === "asc" ? comparacao : -comparacao;
    });
    return items;
  }, [filteredItems, ordenacao]);

  const totaisPorStatus = useMemo(() => {
    return filteredItems.reduce(
      (acc, item) => {
        if (item.status === "Renovado") acc.renovado += item.valorRenovacao;
        else if (item.status === "Pendente") acc.pendente += item.valorRenovacao;
        else if (item.status === "Em Negociação") acc.negociacao += item.valorRenovacao;
        else if (item.status === "Parcelado") acc.parcelado += item.valorRenovacao;
        else if (item.status === "Avisado") acc.avisado += item.valorRenovacao;
        return acc;
      },
      { renovado: 0, pendente: 0, negociacao: 0, parcelado: 0, avisado: 0 }
    );
  }, [filteredItems]);

  const totalGeral = useMemo(() => {
    return Object.values(totaisPorStatus).reduce((acc, val) => acc + val, 0);
  }, [totaisPorStatus]);

  // 4. Paginação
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
  } = usePagination(itemsOrdenados, 10);

  // 5. Handlers (Funções de ação)
  const handleSincronizarTarefas = async () => {
    setIsSyncing(true);
    let tarefasCriadas = 0;

    // TROQUE AQUI: De 'renovacoes' para 'renovacoesProcessadas'
    const renovacoesPendentes = renovacoesProcessadas.filter(r => r.status === "Pendente");

        for (const renovacao of renovacoesPendentes) {
      // 2. Busca na lista de tarefas se JÁ EXISTE uma com o mesmo Cliente E Título
      const temTarefa = tarefas.some(t => 
        t.clienteId === renovacao.clienteId && 
        t.titulo?.trim().toUpperCase() === "RENOVAÇÃO ANUAL"
      );

      // 3. Se não encontrar a tarefa, cria uma nova com os dados da imagem
      if (!temTarefa) {
        try {
          await addTarefa({
            titulo: "RENOVAÇÃO ANUAL",
            descricao: renovacao.observacoes || "",
            data: `${renovacao.dataRenovacao}T00:00:00`,
            horaInicio: "08:00",
            horaFim: "17:00",
            prioridade: "Média",
            concluida: false,
            ativo: true,
            clienteId: renovacao.clienteId,
            clienteNome: renovacao.clienteNome,
            categoria: "", 
            createdAt: "",
            updatedAt: ""
          });
          tarefasCriadas++;
        } catch (error) {
          console.error("Erro ao criar tarefa para o cliente:", renovacao.clienteNome);
        }
      }
    }

    setIsSyncing(false);
    
    // 4. Feedbacks na tela para você saber exatamente o que houve
    if (tarefasCriadas > 0) {
      toast({ 
        title: `${tarefasCriadas} tarefa(s) de renovação criada(s) com sucesso!`, 
        variant: "default" 
      });
    } else if (renovacoesPendentes.length === 0) {
      toast({ 
        title: "Nenhuma ação realizada", 
        description: "Você não possui nenhuma renovação com o status 'Pendente'.",
        variant: "destructive" 
      });
    } else {
      toast({ 
        title: "Tudo certo!", 
        description: "Todas as suas renovações pendentes já possuem uma tarefa 'RENOVAÇÃO ANUAL'.",
        variant: "default" 
      });
    }
  };

  const handleGeneratePDF = async () => {
    await generateRenovacaoPDF(filteredItems, {
      title: "Relatório de Renovações",
      filename: `renovacoes-${new Date().toISOString().split("T")[0]}.pdf`,
      dateRange:
        filtroDataInicio && filtroDataFim
          ? { start: filtroDataInicio, end: filtroDataFim }
          : undefined,
    });
  };

  const handleGenerateExcel = () => {
    generateRenovacaoExcel(filteredItems, {
      title: "Relatório de Renovações",
      filename: `renovacoes-${new Date().toISOString().split("T")[0]}.xlsx`,
      dateRange:
        filtroDataInicio && filtroDataFim
          ? { start: filtroDataInicio, end: filtroDataFim }
          : undefined,
    });
  };

  const resetForm = () => {
    setFormData({
      clienteId: "",
      dataRenovacao: "",
      valorRenovacao: "",
      status: "Pendente",
      parcela: null,
      observacoes: "",
    });
    setEditingItem(null);
  };

const createRenovacaoTasks = async (
  numParcelas: number, 
  valorTotal: number, 
  dataBase: string, 
  observacoes: string, 
  clienteId: string, 
  clienteNome: string,
  status: string,
  mudouEstrutura: boolean
) => {
  const [ano, mes, dia] = dataBase.split("-").map(Number);
  let manteveTarefaDoMes = false;

  // 1. Limpeza: Se mudou algo, apaga as tarefas antigas (exceto a do mês atual se for para Renovado)
  if (mudouEstrutura) {
    const hoje = new Date();
    const mesAtual = hoje.getMonth();
    const anoAtual = hoje.getFullYear();

    const tarefasAntigas = tarefas.filter(t => 
      t.clienteId === clienteId && 
      t.titulo?.trim().toUpperCase().startsWith("RENOVAÇÃO ANUAL")
    );

    for (const t of tarefasAntigas) {
      const dataTarefa = t.data ? new Date(t.data) : null;
      // Verifica se a tarefa pertence ao mês em que estamos
      const isMesAtual = dataTarefa && dataTarefa.getMonth() === mesAtual && dataTarefa.getFullYear() === anoAtual;

      // REGRA NOVA: Ao mudar para Renovado, preserva a tarefa do mês atual (marca como concluída) e apaga as futuras
      if (status === "Renovado" && isMesAtual && !manteveTarefaDoMes) {
        try { 
          await updateTarefa(t.id, { 
            concluida: true, 
            titulo: "RENOVAÇÃO ANUAL",
            descricao: observacoes || ""
          });
          manteveTarefaDoMes = true; // Garante que preservou a tarefa base
        } catch(e) { console.error("Erro ao atualizar tarefa:", e); }
      } else {
        // Se for do futuro, ou se for outro status, apaga
        try { await deleteTarefa(t.id); } catch(e) { console.error("Erro ao deletar:", e); }
      }
    }
  }

  // 2. Criação baseada no Status
  if (status === "Parcelado") {
    const valorMensal = valorTotal / numParcelas;
    
    // Cria as parcelas do ANO ATUAL
    for (let i = 0; i < numParcelas; i++) {
      const dataParcela = new Date(ano, (mes - 1) + i, dia);
      const dataFormatada = `${dataParcela.getFullYear()}-${String(dataParcela.getMonth() + 1).padStart(2, '0')}-${String(dataParcela.getDate()).padStart(2, '0')}`;
      
      await addTarefa({
        titulo: `RENOVAÇÃO ANUAL - Parcela ${i + 1}/${numParcelas}`,
        descricao: `Dividido em ${numParcelas}x.\nTotal: R$ ${valorTotal.toFixed(2)}\nParcela: R$ ${valorMensal.toFixed(2)}\n\n${observacoes || ""}`,
        data: `${dataFormatada}T00:00:00`,
        horaInicio: "08:00", horaFim: "17:00", prioridade: "Média",
        concluida: i === 0, // 1ª paga, demais pendentes
        ativo: true, clienteId: clienteId || "", 
        clienteNome: clienteNome || "", 
        categoria: "",
        createdAt: "",
        updatedAt: "",
      });
    }
    
    // Cria o lembrete pro ANO QUE VEM
    await addTarefa({
      titulo: "RENOVAÇÃO ANUAL",
      descricao: observacoes || "",
      data: `${ano + 1}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}T00:00:00`,
      horaInicio: "08:00", horaFim: "17:00", 
      prioridade: "Média",
      concluida: false, ativo: true, 
      clienteId: clienteId || "", 
      clienteNome: clienteNome || "", 
      categoria: "",
      createdAt: "",
      updatedAt: "",
    });

  } else {
    // Se for Renovado, Pendente, etc. (Só cria a tarefa base se não tiver reaproveitado a do mês atual)
    if (!manteveTarefaDoMes) {
      await addTarefa({
        titulo: "RENOVAÇÃO ANUAL",
        descricao: observacoes || "",
        data: `${dataBase}T00:00:00`,
        horaInicio: "08:00", 
        horaFim: "17:00", 
        prioridade: "Média",
        concluida: status === "Renovado",
        ativo: true, 
        clienteId: clienteId || "", 
        clienteNome: clienteNome || "", 
        categoria: "",
        createdAt: "",
        updatedAt: "",
      });
    }

    // Se marcou como pago (Renovado), já agenda a do ano que vem
    if (status === "Renovado") {
      await addTarefa({
        titulo: "RENOVAÇÃO ANUAL",
        descricao: observacoes || "",
        data: `${ano + 1}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}T00:00:00`,
        horaInicio: "08:00", horaFim: "17:00", prioridade: "Média",
        concluida: false, ativo: true, 
        clienteId: clienteId || "", 
        clienteNome: clienteNome || "",       
        categoria: "",
        createdAt: "",
        updatedAt: "",
      });
    }
  }
};

const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cliente = clientes.find((c) => c.id === formData.clienteId);
    if (!cliente) return;

    let dataRenovacaoBanco = formData.dataRenovacao;
    const dataBaseOriginal = formData.dataRenovacao;

    if (editingItem && (formData.status === "Renovado" || formData.status === "Parcelado") && 
       (editingItem.status !== "Renovado" && editingItem.status !== "Parcelado")) {
      const [y, m, d] = formData.dataRenovacao.split("-").map(Number);
      dataRenovacaoBanco = `${y + 1}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }

    const valorRenovacaoNumber = parseFloat(formData.valorRenovacao);
    const numParcelas = formData.status === "Parcelado" && formData.parcela ? parseInt(String(formData.parcela).split(" ")[0]) : 1;
    const numParcelasAntigo = editingItem?.parcela ? parseInt(String(editingItem.parcela).split(" ")[0]) : 1;
    
    // Sempre recria se for parcelado ou se o status mudou
    const mudouEstrutura = editingItem 
      ? (formData.status !== editingItem.status || numParcelas !== numParcelasAntigo)
      : true;

    try {
      if (editingItem) {
        await updateRenovacao(editingItem.id, {
          ...formData,
          clienteNome: cliente.nome,
          clienteCNPJ: cliente.cnpj || "", 
          valorRenovacao: valorRenovacaoNumber,
          dataRenovacao: dataRenovacaoBanco,
          parcela: formData.status === "Parcelado" ? formData.parcela : null,
        });
      } else {
        await createRenovacao({
          ...formData,
          clienteNome: cliente.nome,
          clienteCNPJ: cliente.cnpj || "", 
          valorRenovacao: valorRenovacaoNumber,
          dataRenovacao: dataRenovacaoBanco,
          ativo: true
        });
      }

      await createRenovacaoTasks(numParcelas, valorRenovacaoNumber, dataBaseOriginal, formData.observacoes, cliente.id, cliente.nome, formData.status, mudouEstrutura);
      
      toast({ title: "Salvo com sucesso!" });
      resetForm();
      setIsDialogOpen(false);
    } catch (error) {
      toast({ title: "Erro ao salvar", variant: "destructive" });
    }
  };
  

  const handleEdit = (item: Renovacao) => {
    setEditingItem(item);
    setFormData({
      clienteId: item.clienteId,
      dataRenovacao: item.dataRenovacao,
      valorRenovacao: item.valorRenovacao.toString(),
      status: item.status,
      parcela: item.parcela || null,
      observacoes: item.observacoes,
    });
    setIsDialogOpen(true);
  };

  const handleDelete = async (id: string) => {
    showConfirmation(
      "Excluir Renovação",
      "Tem certeza que deseja excluir esta renovação? Esta ação não pode ser desfeita.",
      async () => {
        try {
          await deleteRenovacao(id);
          toast({ title: "Renovação excluída com sucesso!" });
        } catch (error) {
          toast({ title: "Erro ao excluir renovação", variant: "destructive" });
        }
      },
      {
        confirmText: "Excluir",
        cancelText: "Cancelar",
        variant: "destructive",
      }
    );
  };

  const alterarAno = (dataString: string, delta: number): string => {
  if (!dataString) return new Date().toISOString().split("T")[0];
  const [anoStr, mesStr, diaStr] = dataString.split("-");
  const ano = parseInt(anoStr, 10) + delta;
  return `${ano}-${mesStr}-${diaStr}`;
};

const adicionarAno = (data: string) => alterarAno(data, 1);
const removerAno = (data: string) => alterarAno(data, -1);

const handleToggleRenovacao = async (item: Renovacao, acao: "concluir" | "desfazer", novoStatus?: string) => {
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const hojeStr = hoje.toISOString().split("T")[0];
  const historico = item.historicoPagamentos || [];
  const updatedAtISO = new Date().toISOString(); // Garantir timestamp válido

  try {
    if (acao === "desfazer") {
      // Remove apenas o último pagamento adicionado
      const historicoAtualizado = historico.slice(0, -1);

      const novoVencimento = removerAno(item.dataRenovacao);
      
      await updateRenovacao(item.id, { 
        historicoPagamentos: historicoAtualizado, 
        status: novoStatus as StatusRenovacao || "Pendente", 
        dataRenovacao: novoVencimento,
        updatedAt: updatedAtISO // <- Regra satisfeita
      });
      
      toast({ title: "Renovação desfeita", description: "Vencimento retornou para o ciclo anterior." });
      return;
    }

    if (acao === "concluir") {
      const vencimentoOriginal = new Date(item.dataRenovacao + "T00:00:00");
      const emDia = hoje <= vencimentoOriginal;

      const novoRegistroHistorico = {
        id: `${item.id}-${item.dataRenovacao}-${Date.now()}`,
        dataVencimento: item.dataRenovacao,
        dataPagamento: hojeStr,
        emDia,
      };

      const novoVencimento = adicionarAno(item.dataRenovacao);

      await updateRenovacao(item.id, { 
        historicoPagamentos: [...historico, novoRegistroHistorico], 
        status: "Renovado", 
        dataRenovacao: novoVencimento,
        updatedAt: updatedAtISO // <- Regra satisfeita
      });

      await createRenovacaoTasks(1, item.valorRenovacao, novoVencimento, item.observacoes || "", item.clienteId, item.clienteNome, "Pendente", true);

      toast({ title: "Renovado com sucesso!", description: `Próximo vencimento: ${formatarDataBR(novoVencimento)}` });
    }
  } catch (error) {
    console.error("Erro no handleToggleRenovacao:", error);
    toast({ title: "Erro ao processar renovação", variant: "destructive" });
  }
};

const handleDeleteHistorico = async (renovacaoItem: Renovacao, historicoId: string) => {
  // O pagamento mais recente é o último adicionado ao histórico
  const historicoAtual = renovacaoItem.historicoPagamentos || [];
  const pagamentoMaisRecente = historicoAtual[historicoAtual.length - 1];

  if (historicoId !== pagamentoMaisRecente?.id) {
      toast({ title: "Não é possível apagar este pagamento", description: "Você deve apagar os pagamentos mais recentes primeiro.", variant: "destructive" });
      return;
  }

  const historicoAtualizado = (renovacaoItem.historicoPagamentos || []).filter(h => h.id !== historicoId);
  const pagamentoApagado = renovacaoItem.historicoPagamentos?.find(h => h.id === historicoId);
  const dataAnterior = pagamentoApagado?.dataVencimento || renovacaoItem.dataRenovacao;

  const statusAjustado = calcularStatusRenovacao({
        status: "Pendente", dataRenovacao: dataAnterior, historicoPagamentos: historicoAtualizado,
  });


  try {
    await updateRenovacao(renovacaoItem.id, { 
      historicoPagamentos: historicoAtualizado, 
      dataRenovacao: dataAnterior, 
      status: statusAjustado 
    });
    await refresh(); 
    setHistoricoDialogOpen(false); 
    setSelectedItemHistorico(null);
    toast({ title: "Registro removido do histórico." });
  } catch (error) {
    toast({ title: "Erro ao remover histórico", variant: "destructive" });
  }
};

const handleEditHistorico = async (renovacaoItem: Renovacao, historicoId: string, novaData: string) => {
  const historicoAtualizado = (renovacaoItem.historicoPagamentos || []).map(h => {
    if (h.id === historicoId) {
      const venc = new Date(h.dataVencimento + "T00:00:00");
      const pag = new Date(novaData + "T00:00:00");
      return { ...h, dataPagamento: novaData, emDia: pag <= venc };
    }
    return h;
  });

  try {
    await updateRenovacao(renovacaoItem.id, { historicoPagamentos: historicoAtualizado });
    refresh();
    toast({ title: "Histórico atualizado." });
  } catch (error) {
    toast({ title: "Erro ao editar histórico", variant: "destructive" });
  }
};

// 3. Inteligência de Status (Muda para Pendente na virada do ciclo)
  const renovacoesProcessadas = useMemo(() => {
    const anoAtual = new Date().getFullYear();
    
    return renovacoes.map((item) => {
      let statusCorrigido = item.status;
      
      // Só precisamos verificar se estiver como Renovado ou Parcelado
      if (statusCorrigido === "Renovado" || statusCorrigido?.includes("Parcelado")) {
        const dataVencimentoItem = new Date(item.dataRenovacao + "T00:00:00");
        const anoVencimentoItem = dataVencimentoItem.getFullYear();
        
        let ultimoAnoHistorico = -1;
        if (item.historicoPagamentos && item.historicoPagamentos.length > 0) {
           // Puxa o ano do pagamento mais recente lá do histórico
           const pagamentos = [...item.historicoPagamentos].sort((a,b) => new Date(b.dataVencimento).getTime() - new Date(a.dataVencimento).getTime());
           ultimoAnoHistorico = new Date(pagamentos[0].dataVencimento + "T00:00:00").getFullYear();
        }
        
        // REGRA DE OURO: Se o vencimento é deste ano (ou já passou) 
        // E o último histórico pago foi num ano ANTERIOR a este vencimento...
        if (anoVencimentoItem <= anoAtual && ultimoAnoHistorico < anoVencimentoItem) {
           statusCorrigido = "Pendente";
        }
      }
      
      return { ...item, status: statusCorrigido };
    });
  }, [renovacoes]);

  // 6. Constantes
  const STATUS_OPTIONS = [
    { value: "Pendente", label: "Pendente" },
    { value: "Avisado", label: "Avisado" },
    { value: "Em Negociação", label: "Em Negociação" },
    { value: "Parcelado (1 Vez)", label: "Parcelado (1 Vez)" },
    { value: "Parcelado (2 Vezes)", label: "Parcelado (2 Vezes)" },
    { value: "Parcelado (3 Vezes)", label: "Parcelado (3 Vezes)" },
    { value: "Renovado", label: "Renovado" },
    { value: "Cancelado", label: "Cancelado" },
  ];

  // 7. Troca de status — a mesma regra usada pelo seletor de status da lista,
  //    agora reaproveitada pelos botões do quadro.
  const atualizarStatusRenovacao = async (
    item: Renovacao,
    id: string,
    data: Partial<Renovacao | Certificado>,
  ) => {
    const novoStatus = data.status;
    const statusAnterior = item.status;

    const isConcluido = novoStatus === "Renovado" || novoStatus === "Parcelado";
    const wasConcluido = statusAnterior === "Renovado" || statusAnterior === "Parcelado";

    const parcelaString = novoStatus === "Parcelado" ? (data.parcela || "1 Vez") : "1 Vez";
    const numParcelas = parseInt(parcelaString.split(" ")[0]) || 1;

    if (isConcluido && !wasConcluido) {
      // 1. AÇÃO: CONCLUIR (Pendente para Parcelado/Renovado -> Cria histórico e avança o ano)
      const hoje = new Date();
      hoje.setHours(0, 0, 0, 0);
      const hojeStr = hoje.toISOString().split("T")[0];
      const vencimentoOriginal = new Date(item.dataRenovacao + "T00:00:00");
      const emDia = hoje <= vencimentoOriginal;

      const novoRegistroHistorico = {
        id: `${item.id}-${item.dataRenovacao}-${Date.now()}`,
        dataVencimento: item.dataRenovacao,
        dataPagamento: hojeStr,
        emDia,
      };

      const novoVencimento = adicionarAno(item.dataRenovacao);
      const historicoAtualizado = [...(item.historicoPagamentos || []), novoRegistroHistorico];

      const safeData = {
        ...data,
        clienteCNPJ: item.clienteCNPJ || "",
        observacoes: item.observacoes || "",
        historicoPagamentos: historicoAtualizado,
        dataRenovacao: novoVencimento,
        updatedAt: new Date().toISOString()
      };

      await updateRenovacao(id, safeData as any);

      await createRenovacaoTasks(
        numParcelas, item.valorRenovacao, item.dataRenovacao, 
        item.observacoes || "", item.clienteId, item.clienteNome, novoStatus, true
      );

      toast({ 
        title: "Renovação registrada no histórico!", 
        description: `Próximo vencimento geral: ${formatarDataBR(novoVencimento)}` 
      });
    } 
    else if (!isConcluido && wasConcluido) {
      // 2. AÇÃO: DESFAZER (Parcelado/Renovado para Pendente -> Remove do histórico e volta o ano)
      const historicoAtualizado = [...(item.historicoPagamentos || [])];
      if (historicoAtualizado.length > 0) {
        historicoAtualizado.sort((a, b) => new Date(b.dataVencimento).getTime() - new Date(a.dataVencimento).getTime());
        historicoAtualizado.shift(); 
      }

      const dataVencimentoAnterior = removerAno(item.dataRenovacao);

      const safeData = {
        ...data,
        clienteCNPJ: item.clienteCNPJ || "",
        observacoes: item.observacoes || "",
        historicoPagamentos: historicoAtualizado,
        dataRenovacao: dataVencimentoAnterior,
        updatedAt: new Date().toISOString()
      };

      await updateRenovacao(id, safeData as any);

      await createRenovacaoTasks(
        1, item.valorRenovacao, dataVencimentoAnterior,
        item.observacoes || "", item.clienteId, item.clienteNome, novoStatus, true
      );

      toast({ 
        title: "Renovação desfeita", 
        description: "O vencimento e o histórico retornaram para o ciclo anterior." 
      });
    } 
    else if (isConcluido && wasConcluido && novoStatus !== statusAnterior) {
      // 3. TRANSIÇÃO: PARCELADO <-> RENOVADO (Não muda o ano da tabela, só limpa as parcelas futuras)
      const safeData = { ...data, clienteCNPJ: item.clienteCNPJ || "", observacoes: item.observacoes || "" };
      await updateRenovacao(id, safeData as any);

      // Como o ano já havia sido avançado quando mudou para "Parcelado", usamos o ano original para as tarefas
      const dataBaseOriginal = removerAno(item.dataRenovacao);

      await createRenovacaoTasks(
        numParcelas, item.valorRenovacao, dataBaseOriginal,
        item.observacoes || "", item.clienteId, item.clienteNome, novoStatus, true
      );

      toast({ title: "Modo de renovação quitado/atualizado!" });
    }
    else {
      // 4. AÇÃO: APENAS ATUALIZAR STATUS COMUNS
      const safeData = { ...data, clienteCNPJ: item.clienteCNPJ || "", observacoes: item.observacoes || "" };
      await updateRenovacao(id, safeData as any);

      await createRenovacaoTasks(
        numParcelas, item.valorRenovacao, item.dataRenovacao,
        item.observacoes || "", item.clienteId, item.clienteNome, novoStatus, true
      );

      toast({ title: "Status atualizado!" });
    }
  };

  const [visao, setVisao] = useState<"quadro" | "lista">(() =>
    localStorage.getItem("renovacao-visao") === "lista" ? "lista" : "quadro",
  );
  const trocarVisao = (v: "quadro" | "lista") => {
    setVisao(v);
    localStorage.setItem("renovacao-visao", v);
  };

  const [movendoId, setMovendoId] = useState<string | null>(null);

  const moverPara = async (item: Renovacao, status: StatusRenovacao, parcela: Renovacao["parcela"] = null) => {
    if (item.status === status && (status !== "Parcelado" || item.parcela === parcela)) return;
    setMovendoId(item.id);
    try {
      await atualizarStatusRenovacao(item, item.id, { status, parcela: status === "Parcelado" ? parcela ?? "1 Vez" : null });
      await refresh();
    } catch (error) {
      console.error("Erro ao mover renovação:", error);
      toast({ title: "Erro ao atualizar status", variant: "destructive" });
    } finally {
      setMovendoId(null);
    }
  };

  useFiltroDaRota((filtro) => {
    if (filtro.busca !== undefined) {
      // Vinda da busca: limpa os outros filtros para o resultado não ficar escondido
      setSearchResponsavel("todos"); setFiltroDataInicio(""); setFiltroDataFim(""); setFiltroStatus("todos");
      setSearchTerm(filtro.busca);
    }
    if (filtro.responsavelFilter) setSearchResponsavel(filtro.responsavelFilter);
    if (filtro.statusFilter) setFiltroStatus(filtro.statusFilter as Renovacao["status"]);
  });

  const contatoPorCliente = useMemo(() => new Map(clientes.map((c) => [c.id, c.contato])), [clientes]);

  const colunasQuadro = useMemo(() => {
    const base = COLUNAS_QUADRO.map((col) => {
      const itens = itemsOrdenados.filter((r) => r.status === col.status);
      return { ...col, itens, soma: itens.reduce((acc, r) => acc + (r.valorRenovacao || 0), 0) };
    });
    const cancelados = itemsOrdenados.filter((r) => r.status === "Cancelado");
    if (cancelados.length > 0) {
      base.push({
        status: "Cancelado",
        titulo: "Cancelado",
        cor: "bg-muted-foreground/50",
        itens: cancelados,
        soma: cancelados.reduce((acc, r) => acc + (r.valorRenovacao || 0), 0),
      });
    }
    return base;
  }, [itemsOrdenados]);

  const nomeMes = new Date().toLocaleString("pt-BR", { month: "long" });

  // 8. Renderização
  return (
    <Layout>
      <PageContent>
        <PageHeader
          title="Renovação"
          subtitle="Renovações anuais dos clientes, do aviso ao pagamento"
          actions={
            <>
              <Button
                variant="outline"
                onClick={handleSincronizarTarefas}
                disabled={isSyncing || renovacoes.length === 0}
                title="Validar e gerar tarefas faltantes"
              >
                <RefreshCw className={isSyncing ? "animate-spin" : ""} />
                Sincronizar tarefas
              </Button>
              <ExportMenu onPdf={handleGeneratePDF} onExcel={handleGenerateExcel} disabled={filteredItems.length === 0} />
              <Button
                onClick={() => {
                  resetForm();
                  setIsDialogOpen(true);
                }}
              >
                <Plus />
                Nova renovação
              </Button>
            </>
          }
        />

        <StatStrip
          items={[
            { label: "Total no ciclo", value: formatarMoeda(totalGeral), sub: `${filteredItems.length} renovações` },
            {
              label: "Renovado",
              value: formatarMoeda(totaisPorStatus.renovado),
              tom: "positivo",
              onClick: () => setFiltroStatus("Renovado"),
            },
            {
              label: "Pendente",
              value: formatarMoeda(totaisPorStatus.pendente + totaisPorStatus.avisado),
              tom: "atencao",
              sub: totaisPorStatus.avisado > 0 ? `${formatarMoeda(totaisPorStatus.avisado)} já avisado` : "Inclui avisados",
              onClick: () => setFiltroStatus("Pendente"),
            },
            {
              label: "Em negociação",
              value: formatarMoeda(totaisPorStatus.negociacao),
              tom: "info",
              onClick: () => setFiltroStatus("Em Negociação"),
            },
            {
              label: "Parcelado",
              value: formatarMoeda(totaisPorStatus.parcelado),
              tom: "info",
              onClick: () => setFiltroStatus("Parcelado"),
            },
            {
              label: `Vencem em ${nomeMes}`,
              value: formatarMoeda(resumoMesAtual.pendentesValor),
              tom: resumoMesAtual.pendentesQtd > 0 ? "negativo" : "padrao",
              sub: `${resumoMesAtual.pendentesQtd} ${resumoMesAtual.pendentesQtd === 1 ? "pendente" : "pendentes"} · ${resumoMesAtual.pagasQtd} ${resumoMesAtual.pagasQtd === 1 ? "paga" : "pagas"}`,
              title: `Pagas no mês: ${formatarMoeda(resumoMesAtual.pagasValor)}`,
            },
          ]}
        />

        <FiltersBar
          tabs={[
            { value: "quadro", label: "Quadro" },
            { value: "lista", label: "Lista" },
          ]}
          tabsValue={visao}
          onTabsChange={(v) => trocarVisao(v as "quadro" | "lista")}
          searchTerm={searchTerm}
          onSearchTermChange={setSearchTerm}
          searchPlaceholder="Cliente ou CNPJ"
          responsavelOptions={responsaveisDisponiveis}
          responsavelValue={searchResponsavel}
          onResponsavelChange={setSearchResponsavel}
          dateLabel="Renovação"
          dateStartValue={filtroDataInicio}
          dateEndValue={filtroDataFim}
          onDateStartChange={setFiltroDataInicio}
          onDateEndChange={setFiltroDataFim}
          extraFilters={
            <FilterSelect
              label="Status"
              value={filtroStatus}
              onChange={(value) => setFiltroStatus(value as Renovacao["status"] | "todos")}
              options={[
                { value: "todos", label: "Todos" },
                { value: "Pendente", label: "Pendente" },
                { value: "Avisado", label: "Avisado" },
                { value: "Em Negociação", label: "Em negociação" },
                { value: "Parcelado", label: "Parcelado" },
                { value: "Renovado", label: "Renovado" },
                { value: "Cancelado", label: "Cancelado" },
              ]}
            />
          }
          orderValue={`${ordenacao.campo}-${ordenacao.direcao}`}
          orderOptions={[
            { value: "dataRenovacao-asc", label: "Renovação (mais próxima)" },
            { value: "dataRenovacao-desc", label: "Renovação (mais distante)" },
            { value: "clienteNome-asc", label: "Cliente (A–Z)" },
            { value: "clienteNome-desc", label: "Cliente (Z–A)" },
            { value: "valorRenovacao-desc", label: "Valor (maior)" },
            { value: "valorRenovacao-asc", label: "Valor (menor)" },
            { value: "status-asc", label: "Status (A–Z)" },
            { value: "status-desc", label: "Status (Z–A)" },
          ]}
          onOrderChange={(value) => {
            const [campo, direcao] = value.split("-") as [
              "clienteNome" | "dataRenovacao" | "valorRenovacao" | "status",
              "asc" | "desc",
            ];
            setOrdenacao({ campo, direcao });
          }}
          totalItems={totalItems}
          itemsPerPage={itemsPerPage}
          onItemsPerPageChange={(value) => setItemsPerPage(Number(value))}
          showItemsPerPage={visao === "lista"}
          showClear={
            !!(searchTerm || filtroDataInicio || filtroDataFim || filtroStatus !== "todos" || searchResponsavel !== "todos")
          }
          onClear={() => {
            setSearchTerm("");
            setFiltroDataInicio("");
            setFiltroDataFim("");
            setFiltroStatus("todos");
            setSearchResponsavel("todos");
          }}
        />

        {visao === "quadro" ? (
          <div className="overflow-x-auto pb-2">
            <div
              className="grid gap-3"
              style={{ gridTemplateColumns: `repeat(${colunasQuadro.length}, minmax(220px, 1fr))` }}
            >
              {colunasQuadro.map((col) => (
                <section
                  key={col.status}
                  aria-label={`${col.titulo}: ${col.itens.length}`}
                  className="flex min-h-[320px] flex-col rounded-lg bg-column p-2"
                >
                  <header className="px-1.5 pb-2 pt-1">
                    <div className="flex items-center gap-2">
                      <span aria-hidden="true" className={cn("h-2.5 w-2.5 shrink-0 rounded-full", col.cor)} />
                      <h2 className="whitespace-nowrap text-[13px] font-bold">{col.titulo}</h2>
                      <span className="rounded bg-card px-1.5 text-xs font-semibold tabular-nums text-muted-foreground">
                        {col.itens.length}
                      </span>
                    </div>
                    <div className="mt-0.5 pl-[18px] text-xs font-semibold tabular-nums text-muted-foreground">
                      {formatarMoeda(col.soma)}
                    </div>
                  </header>
                  <div className="flex flex-col gap-2">
                    {col.itens.map((item) => (
                      <CartaoRenovacao
                        key={item.id}
                        item={item}
                        contato={contatoPorCliente.get(item.clienteId)}
                        ocupado={movendoId === item.id}
                        onMover={(status, parcela) => moverPara(item, status, parcela)}
                        onHistorico={() => {
                          setSelectedItemHistorico(item);
                          setHistoricoDialogOpen(true);
                        }}
                        onEditar={() => handleEdit(item)}
                        onExcluir={() => handleDelete(item.id)}
                      />
                    ))}
                    {col.itens.length === 0 && (
                      <p className="rounded-md border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">
                        Nenhuma renovação
                      </p>
                    )}
                  </div>
                </section>
              ))}
            </div>
          </div>
        ) : (
          <ListCard>
            <ListScroll minWidth={960}>
              <thead>
                <tr>
                  <Th>Cliente</Th>
                  <Th>Renovação</Th>
                  <Th align="right">Valor</Th>
                  <Th>Status</Th>
                  <Th align="right"><span className="sr-only">Ações</span></Th>
                </tr>
              </thead>
              <tbody>
                {paginatedItems.map((item) => {
                  const proximo = PROXIMO_PASSO[item.status];
                  return (
                    <Tr key={item.id}>
                      <Td>
                        <ClienteCell nome={item.clienteNome} detalhe={item.clienteCNPJ} />
                      </Td>
                      <Td>
                        <DueDate data={item.dataRenovacao} resolvido={item.status === "Renovado"} textoResolvido="próxima renovação" />
                      </Td>
                      <Td align="right" className="font-semibold">{formatarMoeda(item.valorRenovacao)}</Td>
                      <Td>
                        <StatusSelect
                          item={item}
                          onUpdateStatus={(id, data) => atualizarStatusRenovacao(item, id, data)}
                          onStatusChange={refresh}
                          statusOptions={STATUS_OPTIONS}
                        />
                      </Td>
                      <Td>
                        <RowActions>
                          {proximo && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="mr-1.5"
                              disabled={movendoId === item.id}
                              onClick={() => moverPara(item, proximo.status)}
                            >
                              {proximo.rotulo}
                            </Button>
                          )}
                          <IconLink
                            icon={MessageCircle}
                            label={`WhatsApp de ${item.clienteNome}`}
                            href={linkWhatsApp(contatoPorCliente.get(item.clienteId), mensagemRenovacao(item))}
                          />
                          <IconAction
                            icon={History}
                            label="Ver histórico de renovações"
                            onClick={() => {
                              setSelectedItemHistorico(item);
                              setHistoricoDialogOpen(true);
                            }}
                          />
                          <IconAction icon={Pencil} label="Editar" onClick={() => handleEdit(item)} />
                          <IconAction icon={Trash2} label="Excluir" tom="perigo" onClick={() => handleDelete(item.id)} />
                        </RowActions>
                      </Td>
                    </Tr>
                  );
                })}
                {filteredItems.length === 0 && <EmptyRow colSpan={5}>Nenhuma renovação encontrada com esses filtros.</EmptyRow>}
              </tbody>
              {filteredItems.length > 0 && (
                <tfoot>
                  <tr className="border-t bg-subtle font-bold">
                    <Td colSpan={2}>Total ({filteredItems.length})</Td>
                    <Td align="right">{formatarMoeda(filteredItems.reduce((acc, r) => acc + (r.valorRenovacao || 0), 0))}</Td>
                    <Td colSpan={2} />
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
              itemLabel="renovações"
            />
          </ListCard>
        )}
      </PageContent>

      <Dialog
        open={isDialogOpen}
        onOpenChange={(open) => {
          setIsDialogOpen(open);
          if (!open) resetForm();
        }}
      >
        <DialogContent className="max-w-2xl" onCloseAutoFocus={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>{editingItem ? "Editar renovação" : "Nova renovação"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="clienteId">Cliente</Label>
              <SelectClienteComBusca
                clientes={(() => {
                  const clientesFiltrados = clientes.filter((c) => {
                    if (!editingItem) return !clientesComRenovacao.has(c.id);
                    return !clientesComRenovacao.has(c.id) || c.id === editingItem.clienteId;
                  });
                  return [...clientesFiltrados].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }));
                })()}
                value={formData.clienteId}
                onValueChange={(value) => setFormData({ ...formData, clienteId: value })}
                placeholder="Selecione um cliente"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="dataRenovacao">Data de renovação</Label>
                <Input
                  id="dataRenovacao"
                  type="date"
                  value={formData.dataRenovacao}
                  onChange={(e) => setFormData({ ...formData, dataRenovacao: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="valorRenovacao">Valor da renovação</Label>
                <Input
                  id="valorRenovacao"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  value={formData.valorRenovacao}
                  onChange={(e) => setFormData({ ...formData, valorRenovacao: e.target.value })}
                  required
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="status">Status</Label>
              <Select
                value={formData.status}
                onValueChange={(value: Renovacao["status"]) =>
                  setFormData({
                    ...formData,
                    status: value,
                    parcela: value === "Parcelado" ? formData.parcela : null,
                  })
                }
              >
                <SelectTrigger id="status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Pendente">Pendente</SelectItem>
                  <SelectItem value="Avisado">Avisado</SelectItem>
                  <SelectItem value="Em Negociação">Em Negociação</SelectItem>
                  <SelectItem value="Parcelado">Parcelado</SelectItem>
                  <SelectItem value="Renovado">Renovado</SelectItem>
                  <SelectItem value="Cancelado">Cancelado</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {formData.status === "Parcelado" && (
              <div className="space-y-2">
                <Label htmlFor="parcela">Parcela</Label>
                <Select
                  value={formData.parcela || ""}
                  onValueChange={(value: "1 Vez" | "2 Vezes" | "3 Vezes") => setFormData({ ...formData, parcela: value })}
                  required={formData.status === "Parcelado"}
                >
                  <SelectTrigger id="parcela">
                    <SelectValue placeholder="Selecione a parcela" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1 Vez">1 Vez</SelectItem>
                    <SelectItem value="2 Vezes">2 Vezes</SelectItem>
                    <SelectItem value="3 Vezes">3 Vezes</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="observacoes">Observações</Label>
              <Textarea
                id="observacoes"
                value={formData.observacoes}
                onChange={(e) => setFormData({ ...formData, observacoes: e.target.value })}
                rows={3}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">Salvar</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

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

const COLUNAS_QUADRO: { status: StatusRenovacao; titulo: string; cor: string }[] = [
  { status: "Pendente", titulo: "Pendente", cor: "bg-tone-amber" },
  { status: "Avisado", titulo: "Avisado", cor: "bg-tone-stone" },
  { status: "Em Negociação", titulo: "Em negociação", cor: "bg-tone-blue" },
  { status: "Parcelado", titulo: "Parcelado", cor: "bg-tone-sky" },
  { status: "Renovado", titulo: "Renovado", cor: "bg-tone-green" },
];

/** Botão de próximo passo de cada coluna do quadro. */
const PROXIMO_PASSO: Partial<Record<StatusRenovacao, { status: StatusRenovacao; rotulo: string }>> = {
  Pendente: { status: "Avisado", rotulo: "Marcar como avisado" },
  Avisado: { status: "Em Negociação", rotulo: "Registrar acordo" },
  "Em Negociação": { status: "Renovado", rotulo: "Marcar renovado" },
  Parcelado: { status: "Renovado", rotulo: "Quitar" },
};

const OPCOES_MOVER: { status: StatusRenovacao; parcela?: Renovacao["parcela"]; rotulo: string }[] = [
  { status: "Pendente", rotulo: "Pendente" },
  { status: "Avisado", rotulo: "Avisado" },
  { status: "Em Negociação", rotulo: "Em negociação" },
  { status: "Parcelado", parcela: "1 Vez", rotulo: "Parcelado (1 vez)" },
  { status: "Parcelado", parcela: "2 Vezes", rotulo: "Parcelado (2 vezes)" },
  { status: "Parcelado", parcela: "3 Vezes", rotulo: "Parcelado (3 vezes)" },
  { status: "Renovado", rotulo: "Renovado" },
  { status: "Cancelado", rotulo: "Cancelado" },
];

/** dd/mm no ano corrente; dd/mm/aa nos demais. */
function dataCurta(data: string) {
  const [ano, mes, dia] = (data || "").split("-");
  if (!ano || !mes || !dia) return formatarDataBR(data);
  return ano === String(new Date().getFullYear()) ? `${dia}/${mes}` : `${dia}/${mes}/${ano.slice(2)}`;
}

function mensagemRenovacao(item: Renovacao) {
  return `Olá, ${item.clienteNome}! Sua renovação anual vence em ${formatarDataBR(item.dataRenovacao)} (${formatarMoeda(item.valorRenovacao)}).`;
}

function CartaoRenovacao({
  item,
  contato,
  ocupado,
  onMover,
  onHistorico,
  onEditar,
  onExcluir,
}: {
  item: Renovacao;
  contato?: string;
  ocupado: boolean;
  onMover: (status: StatusRenovacao, parcela?: Renovacao["parcela"]) => void;
  onHistorico: () => void;
  onEditar: () => void;
  onExcluir: () => void;
}) {
  const dias = diasAte(item.dataRenovacao);
  const proximo = PROXIMO_PASSO[item.status];
  const resolvido = item.status === "Renovado" || item.status === "Cancelado";

  return (
    <article className={cn("rounded-md border bg-card p-3 text-[13px] shadow-[0_1px_0_rgba(0,0,0,0.03)]", ocupado && "opacity-60")}>
      <div className="flex items-start gap-1">
        <h3 className="min-w-0 flex-1 truncate font-semibold" title={item.clienteNome}>
          {item.clienteNome}
        </h3>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <IconAction icon={MoreHorizontal} label={`Mais ações de ${item.clienteNome}`} className="-mr-1.5 -mt-1.5 h-7 w-7" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>Mover para</DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                {OPCOES_MOVER.map((op) => {
                  const atual = item.status === op.status && (op.status !== "Parcelado" || (item.parcela || "1 Vez") === op.parcela);
                  return (
                    <DropdownMenuItem key={op.rotulo} disabled={atual} onSelect={() => onMover(op.status, op.parcela ?? null)}>
                      {op.rotulo}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onHistorico}>
              <History />
              Histórico
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onEditar}>
              <Pencil />
              Editar
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onExcluir} className="text-danger focus:text-danger">
              <Trash2 />
              Excluir
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {item.clienteCNPJ && <div className="text-xs tabular-nums text-muted-foreground">{item.clienteCNPJ}</div>}
      <div className="mt-2 flex items-baseline justify-between gap-2">
        <span className="text-[15px] font-bold tabular-nums">{formatarMoeda(item.valorRenovacao)}</span>
        {item.status === "Parcelado" && <StatusChip tom="blue">{item.parcela || "1 Vez"}</StatusChip>}
      </div>
      <div className="mt-1 text-xs tabular-nums">
        <span className="text-muted-foreground">Renova em {dataCurta(item.dataRenovacao)}</span>
        {dias !== null && !resolvido && (
          <>
            <span className="text-muted-foreground"> · </span>
            <span className={CLASSE_TOM_PRAZO[tomPrazo(dias)]}>{textoPrazo(dias)}</span>
          </>
        )}
      </div>
      {(proximo || contato) && (
        <div className="mt-3 flex items-center gap-1.5">
          {proximo && (
            <Button variant="outline" size="sm" className="h-7 flex-1 px-2 text-xs" disabled={ocupado} onClick={() => onMover(proximo.status)}>
              {proximo.rotulo}
            </Button>
          )}
          <IconLink icon={MessageCircle} label={`WhatsApp de ${item.clienteNome}`} href={linkWhatsApp(contato, mensagemRenovacao(item))} />
        </div>
      )}
    </article>
  );
}
