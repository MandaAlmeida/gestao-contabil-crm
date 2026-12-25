import { useMemo, useState } from "react";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useClientes } from "@/hooks/useClientes";
import { useSintegra } from "@/hooks/useSintegra";
import { useServicos } from "@/hooks/useServicos";
import { useConfirmationDialog } from "@/components/ConfirmationDialog";
import { Sintegra } from "@/types/crm";
import {
  Plus,
  Pencil,
  Trash2,
  History,
  Copy,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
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
import { Checkbox } from "@/components/ui/checkbox";
import { PageContent, PageHeader } from "@/components/app/PageHeader";
import { StatStrip } from "@/components/app/StatStrip";
import { StatusChip } from "@/components/app/StatusChip";
import { DueDate } from "@/components/app/DueDate";
import { BatchBar, ClienteCell, EmptyRow, ListCard, ListScroll, Td, Th, Tr } from "@/components/app/ListTable";
import { IconAction, RowActions } from "@/components/app/RowActions";
import { useSelecao } from "@/hooks/useSelecao";
import { useFiltroDaRota } from "@/hooks/useFiltroDaRota";
import { diasAte } from "@/lib/prazo";
import { usePagination } from "@/hooks/usePagination";
import { PaginationControls } from "@/components/PaginationControls";
import { formatarDataBR, matchesClienteSearch } from "@/lib/utils";
import { FiltersBar } from "@/components/FiltersBar";
import { HistoricoAtividadesDialog } from "@/components/HistoricoAtividadesDialog";
import { calcularStatusSintegra } from "@/lib/sintegra";
import { excluirNotificacoesItem } from "@/utils/notificacoes";
import { SelectClienteComBusca } from "@/components/SelectClienteComBusca";

const adicionarMes = (data: string) => {
  const baseDate = data ? new Date(data) : new Date();
  if (Number.isNaN(baseDate.getTime())) {
    return new Date();
  }
  const novaData = new Date(baseDate);
  novaData.setMonth(novaData.getMonth() + 1);
  return novaData;
};

const removerMes = (data: string) => {
  const baseDate = data ? new Date(data) : new Date();
  if (Number.isNaN(baseDate.getTime())) {
    return new Date();
  }
  const novaData = new Date(baseDate);
  novaData.setMonth(novaData.getMonth() - 1);
  return novaData;
};

const formatarISO = (date: Date) => date.toISOString().split("T")[0];

export default function SintegraPage() {
  const { clientes } = useClientes();
  const { servicos, updateServico } = useServicos();
  const {
    sintegras,
    sintegrasRaw,
    createSintegra,
    updateSintegra,
    deleteSintegra,
    refreshSintegras,
  } = useSintegra();
  const { showConfirmation, ConfirmationDialogComponent } =
    useConfirmationDialog();
  const [searchTerm, setSearchTerm] = useState("");
  const [searchResponsavel, setSearchResponsavel] = useState("todos");
  const [filtroDataInicio, setFiltroDataInicio] = useState("");
  const [filtroDataFim, setFiltroDataFim] = useState("");
  const [filtroStatus, setFiltroStatus] = useState<
    Sintegra["status"] | "todos"
  >("todos");
  const [ordenacao, setOrdenacao] = useState<{
    campo: "clienteNome" | "dataPrazo" | "status";
    direcao: "asc" | "desc";
  }>({ campo: "dataPrazo", direcao: "asc" });
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Sintegra | null>(null);
  const [historicoDialogOpen, setHistoricoDialogOpen] = useState(false);
  const [selectedItemHistorico, setSelectedItemHistorico] =
    useState<Sintegra | null>(null);
  const { toast } = useToast();

  // Lista de IDs de clientes que já têm Sintegra cadastrado
  const clientesComSintegra = useMemo(
    () => new Set(sintegras.map((s) => s.clienteId)),
    [sintegras],
  );

  const responsaveisDisponiveis = useMemo(
    () =>
      Array.from(
        new Set(
          clientes
            .map((cliente) => cliente.responsavel)
            .filter((responsavel) => responsavel && responsavel.trim() !== ""),
        ),
      ).sort(),
    [clientes],
  );

  const [formData, setFormData] = useState({
    clienteId: "",
    dataPrazo: "",
    acesso: "",
    status: "Pendente" as Sintegra["status"],
    observacoes: "",
  });

  const parseDataLocal = (data?: string) => {
    if (!data) return null;
    const [ano, mes, dia] = data.split("-").map(Number);
    if (!ano || !mes || !dia) return null;
    return new Date(ano, mes - 1, dia, 0, 0, 0, 0);
  };

  const indiceMes = (data: Date) => data.getFullYear() * 12 + data.getMonth();

  // Não limpa quando o início do período cadastrado é de um mês futuro
  // em relação ao prazo do Sintegra concluído (nota ainda não é devida).
  const periodoEhMesFuturo = (datas?: string, dataReferencia?: string) => {
    const ref = parseDataLocal(dataReferencia);
    if (!datas || !ref) return false;

    const [inicioStr] = datas.split("|");
    const inicio = parseDataLocal(inicioStr);
    if (!inicio) return false;

    return indiceMes(inicio) > indiceMes(ref);
  };

  const limparNotasFiscaisDoMesNoServico = async (item: Sintegra) => {
    const servicoCliente = servicos.find((s) => s.clienteId === item.clienteId);
    if (!servicoCliente) return false;

    const limparNfe =
      !!servicoCliente.nfe &&
      !periodoEhMesFuturo(servicoCliente.nfeDatas, item.dataPrazo);
    const limparNfce =
      !!servicoCliente.nfce &&
      !periodoEhMesFuturo(servicoCliente.nfceDatas, item.dataPrazo);

    if (!limparNfe && !limparNfce) return false;

    await updateServico(servicoCliente.id, {
      ...(limparNfe ? { nfe: false, nfeDatas: "" } : {}),
      ...(limparNfce ? { nfce: false, nfceDatas: "" } : {}),
    });

    return true;
  };

  const resetForm = () => {
    setFormData({
      clienteId: "",
      dataPrazo: "",
      acesso: "",
      status: "Pendente",
      observacoes: "",
    });
    setEditingItem(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const cliente = clientes.find((c) => c.id === formData.clienteId);
    if (!cliente) {
      toast({ title: "Cliente não encontrado!", variant: "destructive" });
      return;
    }

    const dataPrazo = formData.dataPrazo;

    try {
      if (editingItem) {
        await updateSintegra(editingItem.id, {
          clienteId: formData.clienteId,
          clienteNome: cliente.nome,
          dataPrazo,
          acesso: formData.acesso,
          status: formData.status,
          observacoes: formData.observacoes,
        });
        toast({ title: "Sintegra atualizado com sucesso!" });
      } else {
        await createSintegra({
          clienteId: formData.clienteId,
          clienteNome: cliente.nome,
          dataPrazo,
          acesso: formData.acesso,
          status: formData.status,
          observacoes: formData.observacoes,
          ativo: true,
        });
        toast({ title: "Sintegra adicionado com sucesso!" });
      }

      resetForm();
      setIsDialogOpen(false);
    } catch (error) {
      toast({ title: "Erro ao salvar sintegra", variant: "destructive" });
    }
  };

  const handleEdit = (item: Sintegra) => {
    setEditingItem(item);
    setFormData({
      clienteId: item.clienteId,
      dataPrazo: item.dataPrazo,
      acesso: item.acesso,
      status: item.status,
      observacoes: item.observacoes,
    });
    setIsDialogOpen(true);
  };

  const handleDelete = async (id: string) => {
    showConfirmation(
      "Excluir Sintegra",
      "Tem certeza que deseja excluir este Sintegra? Esta ação não pode ser desfeita.",
      async () => {
        try {
          await deleteSintegra(id);
          toast({ title: "Sintegra excluído com sucesso!" });
        } catch (error) {
          toast({ title: "Erro ao excluir sintegra", variant: "destructive" });
        }
      },
      {
        confirmText: "Excluir",
        cancelText: "Cancelar",
        variant: "destructive",
      },
    );
  };

  const handleToggleAtividade = async (item: Sintegra) => {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const hojeStr = hoje.toISOString().split("T")[0];

    const historico = item.historicoAtividades || [];

    try {
      // ==========================
      // DESFAZER CONCLUSÃO
      // ==========================
      if (item.status === "Concluído") {
        if (!historico.length) return;

        // pega o último registro
        const ultimaAtividade = historico[historico.length - 1];

        const atividadeFoiHoje = ultimaAtividade.dataConclusao === hojeStr;

        // remove apenas o último
        const historicoAtualizado = historico.slice(0, -1);

        let novoPrazo = formatarISO(removerMes(item.dataPrazo));

        const statusAjustado = calcularStatusSintegra({
          status: "Pendente",
          dataPagamento: null,
          dataPrazo: novoPrazo,
          historicoAtividades: historicoAtualizado,
        });

        await updateSintegra(item.id, {
          historicoAtividades: historicoAtualizado,
          dataPrazo: novoPrazo,
          status: statusAjustado,
        });

        toast({
          title: "Atividade desfeita.",
          description: `${item.clienteNome} voltou para ${statusAjustado}.`,
        });

        return;
      }

      // ==========================
      // REGISTRAR CONCLUSÃO
      // ==========================

      const prazoDate = new Date(item.dataPrazo + "T00:00:00");
      const conclusaoDate = new Date(hojeStr + "T00:00:00");

      const noPrazo = conclusaoDate <= prazoDate;

      const novaAtividade = {
        id: `${item.id}-${item.dataPrazo}-${Date.now()}`,
        dataPrazo: item.dataPrazo,
        dataConclusao: hojeStr,
        noPrazo,
      };

      const historicoAtualizado = [...historico, novaAtividade];

      const novoPrazo = formatarISO(adicionarMes(item.dataPrazo));

      await updateSintegra(item.id, {
        historicoAtividades: historicoAtualizado,
        dataPrazo: novoPrazo,
        status: "Concluído",
      });

      const notasLimpas = await limparNotasFiscaisDoMesNoServico(item);

      await excluirNotificacoesItem(item.id, "sintegra");

      toast({
        title: noPrazo
          ? "Atividade concluída no prazo!"
          : "Atividade concluída com atraso!",
        description: notasLimpas
          ? `${item.clienteNome} foi marcado como concluído e as notas fiscais do mês foram limpas no serviço.`
          : `${item.clienteNome} foi marcado como concluído.`,
      });
    } catch (error) {
      toast({
        title: "Erro ao atualizar atividade",
        variant: "destructive",
      });
    }
  };

  const handleDeleteHistorico = async (
    sintegraItem: Sintegra,
    historicoId: string,
  ) => {
    // Encontra a atividade mais recente
    const atividadeMaisRecente = (
      sintegraItem.historicoAtividades || []
    ).reduce((ultima, atual) => {
      const dataUltima = new Date(ultima.dataPrazo + "T00:00:00");
      const dataAtual = new Date(atual.dataPrazo + "T00:00:00");
      return dataAtual > dataUltima ? atual : ultima;
    });

    // Só permite deletar a atividade mais recente
    if (historicoId !== atividadeMaisRecente.id) {
      toast({
        title: "Não é possível apagar esta atividade",
        description: "Você deve apagar as atividades mais recentes primeiro.",
        variant: "destructive",
      });
      return;
    }

    try {
      const historicoAtualizado = (
        sintegraItem.historicoAtividades || []
      ).filter((h) => h.id !== historicoId);

      // Pega a data de prazo da atividade que está sendo apagada
      const atividadeApagada = sintegraItem.historicoAtividades?.find(
        (h) => h.id === historicoId,
      );
      const dataPrazoAnterior =
        atividadeApagada?.dataPrazo || sintegraItem.dataPrazo;

      const statusAjustado = calcularStatusSintegra({
        status: "Pendente",
        dataPagamento: null,
        dataPrazo: dataPrazoAnterior,
        historicoAtividades: historicoAtualizado,
      });

      await updateSintegra(sintegraItem.id, {
        historicoAtividades: historicoAtualizado,
        dataPrazo: dataPrazoAnterior,
        status: statusAjustado,
      });

      await refreshSintegras();

      toast({
        title: "Atividade removida do histórico.",
        description: `Data de prazo voltou para ${formatarDataBR(dataPrazoAnterior)}.`,
      });

      // Fechar o dialog após deletar
      setHistoricoDialogOpen(false);
      setSelectedItemHistorico(null);
    } catch (error) {
      toast({ title: "Erro ao remover do histórico", variant: "destructive" });
    }
  };

  const handleEditHistorico = async (
    sintegraItem: Sintegra,
    historicoId: string,
    novaData: string,
  ) => {
    const historicoAtualizado = (sintegraItem.historicoAtividades || []).map(
      (h) => {
        if (h.id === historicoId) {
          const prazo = new Date(h.dataPrazo + "T00:00:00");
          const dataConclusao = new Date(novaData + "T00:00:00");
          prazo.setHours(0, 0, 0, 0);
          dataConclusao.setHours(0, 0, 0, 0);
          const noPrazo = dataConclusao <= prazo;

          return {
            ...h,
            dataConclusao: novaData,
            noPrazo,
          };
        }
        return h;
      },
    );

    try {
      await updateSintegra(sintegraItem.id, {
        historicoAtividades: historicoAtualizado,
      });

      await refreshSintegras();

      toast({
        title: "Histórico atualizado.",
      });

      // Atualizar o item selecionado
      const sintegraAtualizado = sintegrasRaw.find(
        (s) => s.id === sintegraItem.id,
      );
      if (sintegraAtualizado) {
        setSelectedItemHistorico(sintegraAtualizado);
      }
    } catch (error) {
      toast({ title: "Erro ao atualizar histórico", variant: "destructive" });
    }
  };

  const getToggleTitle = (status: Sintegra["status"]) => {
    switch (status) {
      case "Pendente":
      case "Vencido":
        return "Marcar como concluído";
      case "Concluído":
        return "Desfazer conclusão";
      default:
        return "Atualizar status";
    }
  };

  const itensSemStatus = useMemo(() => {
    return sintegras.filter((item) => {
      const cliente = clientes.find((c) => c.id === item.clienteId);

      // 🔎 Busca por nome ou CNPJ
      const matchesSearch = matchesClienteSearch(
        item.clienteNome,
        cliente?.cnpj,
        searchTerm
      );

      // 👤 Responsável
      const matchesResponsavel =
        searchResponsavel === "todos" ||
        (cliente && cliente.responsavel === searchResponsavel);

      // 📅 Filtro de data
      let matchesData = true;

      if (filtroDataInicio && filtroDataFim) {
        const inicio = new Date(filtroDataInicio + "T00:00:00");
        const fim = new Date(filtroDataFim + "T00:00:00");

        const itemData = new Date(item.dataPrazo + "T00:00:00");

        matchesData = itemData >= inicio && itemData <= fim;
      }

      return matchesSearch && matchesResponsavel && matchesData;
    });
  }, [
    sintegras,
    clientes,
    searchTerm,
    searchResponsavel,
    filtroDataInicio,
    filtroDataFim,
  ]);

  // 📊 Status
  const filteredItems = useMemo(
    () => itensSemStatus.filter((item) => filtroStatus === "todos" || item.status === filtroStatus),
    [itensSemStatus, filtroStatus],
  );

  // Aplicar ordenação
  const itemsOrdenados = useMemo(() => {
    const items = [...filteredItems];
    items.sort((a, b) => {
      let comparacao = 0;

      switch (ordenacao.campo) {
        case "clienteNome":
          comparacao = a.clienteNome.localeCompare(b.clienteNome, "pt-BR", {
            sensitivity: "base",
          });
          break;
        case "dataPrazo":
          comparacao =
            new Date(a.dataPrazo).getTime() - new Date(b.dataPrazo).getTime();
          break;
        case "status":
          comparacao = a.status.localeCompare(b.status, "pt-BR", {
            sensitivity: "base",
          });
          break;
      }

      return ordenacao.direcao === "asc" ? comparacao : -comparacao;
    });
    return items;
  }, [filteredItems, ordenacao]);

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

  useFiltroDaRota((filtro) => {
    if (filtro.busca !== undefined) {
      // Vinda da busca: limpa os outros filtros para o resultado não ficar escondido
      setSearchResponsavel("todos"); setFiltroDataInicio(""); setFiltroDataFim(""); setFiltroStatus("todos");
      setSearchTerm(filtro.busca);
    }
    if (filtro.responsavelFilter) setSearchResponsavel(filtro.responsavelFilter);
  });

  const cnpjPorCliente = useMemo(() => new Map(clientes.map((c) => [c.id, c.cnpj])), [clientes]);

  const contagemStatus = useMemo(() => {
    const contagem = { todos: itensSemStatus.length, Pendente: 0, Vencido: 0, Concluído: 0 };
    itensSemStatus.forEach((s) => {
      contagem[s.status] += 1;
    });
    return contagem;
  }, [itensSemStatus]);

  const resumo = useMemo(() => {
    const pendentes = sintegras.filter((s) => s.status !== "Concluído");
    const em7 = pendentes.filter((s) => {
      const dias = diasAte(s.dataPrazo);
      return dias !== null && dias <= 7;
    });
    return {
      pendentes: pendentes.length,
      em7,
      concluidos: sintegras.filter((s) => s.status === "Concluído").length,
    };
  }, [sintegras]);

  const selecao = useSelecao(paginatedItems.map((s) => s.id));
  const [concluindoLote, setConcluindoLote] = useState(false);

  const handleConcluirEmLote = async () => {
    const itens = paginatedItems.filter((s) => selecao.estaSelecionado(s.id) && s.status !== "Concluído");
    if (itens.length === 0) {
      toast({ title: "Nenhum Sintegra pendente selecionado." });
      return;
    }
    setConcluindoLote(true);
    try {
      for (const item of itens) {
        await handleToggleAtividade(item);
      }
      selecao.limpar();
    } finally {
      setConcluindoLote(false);
    }
  };

  const mesAtual = new Date().toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

  return (
    <Layout>
      <PageContent>
        <PageHeader
          title="Sintegra"
          subtitle={`Obrigações SINTEGRA de ${mesAtual}`}
          actions={
              <Dialog
                open={isDialogOpen}
                onOpenChange={(open) => {
                  setIsDialogOpen(open);
                  if (!open) resetForm();
                }}
              >
                <DialogTrigger asChild>
                  <Button>
                    <Plus />
                    Novo Sintegra
                  </Button>
                </DialogTrigger>
                <DialogContent
                  className="max-w-2xl"
                  onCloseAutoFocus={(e) => e.preventDefault()}
                >
                  <DialogHeader>
                    <DialogTitle>
                      {editingItem ? "Editar Sintegra" : "Novo Sintegra"}
                    </DialogTitle>
                  </DialogHeader>
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="clienteId">Cliente</Label>
                      <SelectClienteComBusca
                        clientes={(() => {
                          const clientesFiltrados = clientes.filter((c) => {
                            if (!editingItem) {
                              // Novo registro: não exibir clientes que já possuem Sintegra
                              return !clientesComSintegra.has(c.id);
                            }
                            // Edição: permitir o cliente atual mesmo que já tenha Sintegra
                            return (
                              !clientesComSintegra.has(c.id) ||
                              c.id === editingItem.clienteId
                            );
                          });

                          return [...clientesFiltrados].sort((a, b) =>
                            a.nome.localeCompare(b.nome, "pt-BR", {
                              sensitivity: "base",
                            }),
                          );
                        })()}
                        value={formData.clienteId}
                        onValueChange={(value) =>
                          setFormData({ ...formData, clienteId: value })
                        }
                        placeholder="Selecione um cliente"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="dataPrazo">Data do Prazo</Label>
                        <Input
                          id="dataPrazo"
                          type="date"
                          value={formData.dataPrazo}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              dataPrazo: e.target.value,
                            })
                          }
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="status">Status</Label>
                        <Select
                          value={formData.status}
                          onValueChange={(value: Sintegra["status"]) =>
                            setFormData({ ...formData, status: value })
                          }
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Pendente">Pendente</SelectItem>
                            <SelectItem value="Concluído">Concluído</SelectItem>
                            <SelectItem value="Atrasado">Atrasado</SelectItem>
                            <SelectItem value="Vencido">Vencido</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="acesso">
                        Acesso (TeamViewer, AnyDesk, etc.)
                      </Label>
                      <Input
                        id="acesso"
                        value={formData.acesso}
                        onChange={(e) =>
                          setFormData({ ...formData, acesso: e.target.value })
                        }
                        placeholder="Ex: TeamViewer ID: 123456789"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="observacoes">Observações</Label>
                      <Textarea
                        id="observacoes"
                        value={formData.observacoes}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            observacoes: e.target.value,
                          })
                        }
                        rows={3}
                        placeholder="Ex: Instalado no meu computador (PATRICK)"
                      />
                      <p className="text-xs text-muted-foreground">
                        Exemplo: Instalado no meu computador (PATRICK)
                      </p>
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setIsDialogOpen(false)}
                      >
                        Cancelar
                      </Button>
                      <Button type="submit">Salvar</Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
          }
        />

        <StatStrip
          items={[
            {
              label: "Pendentes",
              value: resumo.pendentes,
              tom: resumo.pendentes > 0 ? "atencao" : "padrao",
              onClick: () => setFiltroStatus("Pendente"),
              title: "Mostrar pendentes",
            },
            {
              label: "Prazo em até 7 dias",
              value: resumo.em7.length,
              tom: resumo.em7.length > 0 ? "negativo" : "padrao",
              sub: resumo.em7.length
                ? resumo.em7
                    .slice(0, 2)
                    .map((s) => s.clienteNome)
                    .join(", ") + (resumo.em7.length > 2 ? ` e mais ${resumo.em7.length - 2}` : "")
                : undefined,
            },
            {
              label: "Concluídos",
              value: resumo.concluidos,
              tom: resumo.concluidos > 0 ? "positivo" : "padrao",
              sub: "no mês",
              onClick: () => setFiltroStatus("Concluído"),
              title: "Mostrar concluídos",
            },
          ]}
        />

        <FiltersBar
          tabs={[
            { value: "todos", label: "Todos", count: contagemStatus.todos },
            { value: "Pendente", label: "Pendentes", count: contagemStatus.Pendente },
            { value: "Vencido", label: "Vencidos", count: contagemStatus.Vencido },
            { value: "Concluído", label: "Concluídos", count: contagemStatus["Concluído"] },
          ]}
          tabsValue={filtroStatus}
          onTabsChange={(value) => setFiltroStatus(value as Sintegra["status"] | "todos")}
          searchTerm={searchTerm}
          onSearchTermChange={setSearchTerm}
          searchPlaceholder="Cliente ou CNPJ"
          responsavelOptions={responsaveisDisponiveis}
          responsavelValue={searchResponsavel}
          onResponsavelChange={setSearchResponsavel}
          dateLabel="Prazo"
          dateStartValue={filtroDataInicio}
          dateEndValue={filtroDataFim}
          onDateStartChange={setFiltroDataInicio}
          onDateEndChange={setFiltroDataFim}
          orderValue={`${ordenacao.campo}-${ordenacao.direcao}`}
          orderOptions={[
            { value: "dataPrazo-asc", label: "Prazo (mais próximo)" },
            { value: "dataPrazo-desc", label: "Prazo (mais distante)" },
            { value: "clienteNome-asc", label: "Cliente (A–Z)" },
            { value: "clienteNome-desc", label: "Cliente (Z–A)" },
            { value: "status-asc", label: "Status (A–Z)" },
            { value: "status-desc", label: "Status (Z–A)" },
          ]}
          onOrderChange={(value) => {
            const [campo, direcao] = value.split("-") as [
              "clienteNome" | "dataPrazo" | "status",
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
              searchResponsavel !== "todos"
            )
          }
          onClear={() => {
            setSearchTerm("");
            setFiltroDataInicio("");
            setFiltroDataFim("");
            setFiltroStatus("todos");
            setSearchResponsavel("todos");
          }}
        />

        <ListCard>
          <BatchBar
            total={paginatedItems.length}
            selecionados={selecao.quantidade}
            onToggleAll={selecao.alternarTodos}
            dica="Copie o ID de acesso e conecte direto no cliente"
          >
            <Button size="sm" onClick={handleConcluirEmLote} disabled={concluindoLote}>
              {concluindoLote ? "Concluindo…" : "Marcar selecionados como concluídos"}
            </Button>
          </BatchBar>
          <ListScroll>
            <thead>
              <tr>
                <Th className="w-10 pl-4"><span className="sr-only">Selecionar</span></Th>
                <Th>Cliente</Th>
                <Th>Prazo</Th>
                <Th>Acesso remoto</Th>
                <Th>Status</Th>
                <Th align="right"><span className="sr-only">Ações</span></Th>
              </tr>
            </thead>
            <tbody>
              {paginatedItems.map((item) => {
                const concluido = item.status === "Concluído";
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
                      <ClienteCell nome={item.clienteNome} detalhe={cnpjPorCliente.get(item.clienteId)} />
                    </Td>
                    <Td>
                      <DueDate data={item.dataPrazo} resolvido={concluido} textoResolvido="próximo prazo" />
                    </Td>
                    <Td>
                      <AcessoRemoto acesso={item.acesso} />
                    </Td>
                    <Td>
                      <StatusChip>{item.status}</StatusChip>
                    </Td>
                    <Td>
                      <RowActions>
                        <Button
                          variant="outline"
                          size="sm"
                          className="mr-1.5 min-w-[126px]"
                          onClick={() => handleToggleAtividade(item)}
                          title={getToggleTitle(item.status)}
                        >
                          {concluido ? "Desfazer conclusão" : "Marcar concluído"}
                        </Button>
                        <IconAction
                          icon={History}
                          label="Ver histórico de atividades"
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
              {filteredItems.length === 0 && <EmptyRow colSpan={6}>Nenhuma obrigação encontrada com esses filtros.</EmptyRow>}
            </tbody>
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
            itemLabel="obrigações"
          />
        </ListCard>
      </PageContent>

      <HistoricoAtividadesDialog
        isOpen={historicoDialogOpen}
        onOpenChange={(open) => {
          setHistoricoDialogOpen(open);
          if (!open) setSelectedItemHistorico(null);
        }}
        item={selectedItemHistorico}
        onDeleteHistorico={handleDeleteHistorico}
        onEditHistorico={handleEditHistorico}
      />
      {ConfirmationDialogComponent}
    </Layout>
  );
}

/** Separa "AnyDesk 123 456 789" em programa + ID, com botão de copiar. */
function AcessoRemoto({ acesso }: { acesso: string }) {
  const { toast } = useToast();
  const texto = (acesso || "").trim();
  if (!texto) return <span className="text-muted-foreground">—</span>;

  const achado = texto.match(/\d[\d\s.-]{4,}\d/);
  const id = achado ? achado[0].trim() : "";
  const programa = achado
    ? texto.slice(0, achado.index).replace(/\bID\b\s*:?/i, "").replace(/[:\-–]+\s*$/, "").trim()
    : texto;

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(id.replace(/\D/g, ""));
      toast({ title: "ID copiado", description: `${programa ? programa + " " : ""}${id}` });
    } catch {
      toast({ title: "Não foi possível copiar o ID", variant: "destructive" });
    }
  };

  if (!id) return <span className="text-[13px]">{texto}</span>;

  return (
    <div className="flex items-center gap-2 text-[13px]">
      {programa && <span className="min-w-[72px] text-muted-foreground">{programa}</span>}
      <span className="rounded bg-chip-neutral px-1.5 py-0.5 font-mono text-[13px] tabular-nums">{id}</span>
      <IconAction icon={Copy} label="Copiar ID de acesso" onClick={copiar} className="h-7 w-7" />
    </div>
  );
}
