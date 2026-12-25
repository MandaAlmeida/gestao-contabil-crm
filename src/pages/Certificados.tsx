import { useMemo, useState } from "react";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useClientes } from "@/hooks/useClientes";
import { useCertificados } from "@/hooks/useCertificados";
import { useConfirmationDialog } from "@/components/ConfirmationDialog";
import { Certificado } from "@/types/crm";
import {
  Plus,
  Pencil,
  Trash2,
  UserPlus,
  Users,
  History,
  MessageCircle,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { PageContent, PageHeader } from "@/components/app/PageHeader";
import { StatStrip } from "@/components/app/StatStrip";
import { StatusChip } from "@/components/app/StatusChip";
import { FilterSelect } from "@/components/app/FilterField";
import { BatchBar, ClienteCell, EmptyRow, ListCard, ListScroll, Td, Th, Tr } from "@/components/app/ListTable";
import { IconAction, IconLink, RowActions } from "@/components/app/RowActions";
import { useSelecao } from "@/hooks/useSelecao";
import { useFiltroDaRota } from "@/hooks/useFiltroDaRota";
import { CLASSE_TOM_PRAZO, diasAte, textoPrazo, tomPrazo } from "@/lib/prazo";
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
import { normalizarCertificados } from "@/lib/certificados";
import { formatarDataBR, linkWhatsApp, matchesClienteSearch } from "@/lib/utils";
import { usePagination } from "@/hooks/usePagination";
import { PaginationControls } from "@/components/PaginationControls";
import { StatusSelect } from "@/components/StatusSelect";
import { FiltersBar } from "@/components/FiltersBar";
import { SelectClienteComBusca } from "@/components/SelectClienteComBusca";
import { HistoricoRenovacoesDialog } from "@/components/HistoricoRenovacoesDialog";

export default function Certificados() {
  const { clientes } = useClientes();
  const {
    certificados: certificadosRaw,
    createCertificado,
    updateCertificado,
    deleteCertificado,
    refresh,
  } = useCertificados();
  const { showConfirmation, ConfirmationDialogComponent } =
    useConfirmationDialog();

  const [searchTerm, setSearchTerm] = useState("");
  const [searchResponsavel, setSearchResponsavel] = useState("todos");
  const [filtroDataInicio, setFiltroDataInicio] = useState("");
  const [filtroDataFim, setFiltroDataFim] = useState("");
  const [filtroStatus, setFiltroStatus] = useState<
    Certificado["status"] | "todos"
  >("todos");
  const [ordenacao, setOrdenacao] = useState<{
    campo: "clienteNome" | "dataVencimento" | "tipoCertificado" | "status";
    direcao: "asc" | "desc";
  }>({ campo: "dataVencimento", direcao: "asc" });

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Certificado | null>(null);
  const [modoCliente, setModoCliente] = useState<"existente" | "novo">(
    "existente",
  );
  const [filtroTipo, setFiltroTipo] = useState("todos");
  const [filtroAba, setFiltroAba] = useState<"todos" | "vencendo" | "vencidos" | "renovados">("todos");

  // States para o Histórico de Renovações
  const [historicoDialogOpen, setHistoricoDialogOpen] = useState(false);
  const [selectedItemHistorico, setSelectedItemHistorico] =
    useState<Certificado | null>(null);

  const { toast } = useToast();

  const responsaveisDisponiveis = useMemo(
    () => Array.from(new Set(clientes.map((c) => c.responsavel))).sort(),
    [clientes],
  );
  const certificadosNormalizados = useMemo(
    () => normalizarCertificados(certificadosRaw),
    [certificadosRaw],
  );
  const clientesComCertificado = useMemo(
    () => new Set(certificadosNormalizados.map((c) => c.clienteId)),
    [certificadosNormalizados],
  );

  const [formData, setFormData] = useState({
    clienteId: "",
    tipoCertificado: "A1" as Certificado["tipoCertificado"],
    dataVencimento: "",
    status: "Pendente" as Certificado["status"],
    observacoes: "",
  });

  const [novoClienteData, setNovoClienteData] = useState({
    nome: "",
    cnpj: "",
  });

  const resetForm = () => {
    setFormData({
      clienteId: "",
      tipoCertificado: "A1",
      dataVencimento: "",
      status: "Pendente",
      observacoes: "",
    });
    setNovoClienteData({ nome: "", cnpj: "" });
    setModoCliente("existente");
    setEditingItem(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    let clienteNome = "";
    let clienteCNPJ = "";
    let clienteId = "";

    if (modoCliente === "novo") {
      if (!novoClienteData.nome || !novoClienteData.cnpj) {
        toast({
          title: "Campos obrigatórios",
          description: "Preencha pelo menos o nome e CNPJ/CPF.",
          variant: "destructive",
        });
        return;
      }
      clienteNome = novoClienteData.nome;
      clienteCNPJ = novoClienteData.cnpj;
      clienteId = `manual-${Date.now()}`;
    } else {
      const cliente = clientes.find((c) => c.id === formData.clienteId);
      if (!cliente) {
        toast({ title: "Cliente não encontrado!", variant: "destructive" });
        return;
      }
      clienteNome = cliente.nome;
      clienteCNPJ = cliente.cnpj;
      clienteId = cliente.id;
    }

    let dataVencimento = formData.dataVencimento;
    let historicoAtual = editingItem?.historicoRenovacoes || [];

    // REGRA DE RENOVAÇÃO NO FORMULÁRIO
    if (
      editingItem &&
      formData.status === "Renovado" &&
      editingItem.status !== "Renovado"
    ) {
      const currentDate = new Date(formData.dataVencimento);
      currentDate.setFullYear(currentDate.getFullYear() + 1);
      dataVencimento = currentDate.toISOString().split("T")[0];

      const novaRenovacao = {
        id: `renov-${Date.now()}`,
        dataRenovacao: new Date().toISOString().split("T")[0],
        vencimentoAnterior: formData.dataVencimento,
        novoVencimento: dataVencimento,
      };
      historicoAtual = [...historicoAtual, novaRenovacao];
    }

    try {
      if (editingItem) {
        await updateCertificado(editingItem.id, {
          clienteId,
          clienteNome,
          clienteCNPJ,
          tipoCertificado: formData.tipoCertificado,
          dataVencimento,
          status: formData.status,
          observacoes: formData.observacoes,
          historicoRenovacoes: historicoAtual,
        });
        toast({ title: "Certificado atualizado com sucesso!" });
      } else {
        await createCertificado({
          clienteId,
          clienteNome,
          clienteCNPJ,
          tipoCertificado: formData.tipoCertificado,
          dataVencimento,
          status: formData.status,
          observacoes: formData.observacoes,
          ativo: true,
        });
        toast({ title: "Certificado adicionado com sucesso!" });
      }

      resetForm();
      setIsDialogOpen(false);
      refresh();
    } catch (error) {
      toast({ title: "Erro ao salvar certificado", variant: "destructive" });
    }
  };

  // REGRA DE RENOVAÇÃO DIRETO PELA TABELA (StatusSelect)
  const handleUpdateStatusTable = async (
    id: string,
    updates: Partial<Certificado>,
  ) => {
    const item = certificadosRaw.find((c) => c.id === id);
    if (!item) return;

    let payload = { ...updates };

    if (updates.status === "Renovado" && item.status !== "Renovado") {
      const baseDate = new Date(item.dataVencimento);
      baseDate.setFullYear(baseDate.getFullYear() + 1);
      const novaData = baseDate.toISOString().split("T")[0];

      payload.dataVencimento = novaData;
      payload.historicoRenovacoes = [
        ...(item.historicoRenovacoes || []),
        {
          id: `renov-${Date.now()}`,
          dataRenovacao: new Date().toISOString().split("T")[0],
          vencimentoAnterior: item.dataVencimento,
          novoVencimento: novaData,
        },
      ];
      toast({ title: "Certificado renovado! 1 ano adicionado." });
    }

    await updateCertificado(id, payload);
    refresh();
  };

  // Funções para manipular histórico dentro do Dialog
  const handleDeleteHistorico = async (
    item: Certificado,
    historicoId: string,
  ) => {
    const historico = item.historicoRenovacoes || [];
    const renovacaoApagada = historico.find((h) => h.id === historicoId);
    const historicoAtualizado = historico.filter((h) => h.id !== historicoId);

    // Volta a data para antes da renovação
    const dataVencimentoRevertida = renovacaoApagada
      ? renovacaoApagada.vencimentoAnterior
      : item.dataVencimento;

    await updateCertificado(item.id, {
      historicoRenovacoes: historicoAtualizado,
      dataVencimento: dataVencimentoRevertida,
      status: "Pendente", // Volta pra pendente para indicar que precisa renovar
    });

    toast({ title: "Renovação desfeita com sucesso!" });
    refresh();
    setHistoricoDialogOpen(false);
  };

  const handleEditHistorico = async (
    item: Certificado,
    historicoId: string,
    novaDataRenovacao: string,
  ) => {
    const historico = item.historicoRenovacoes || [];
    const historicoAtualizado = historico.map((h) =>
      h.id === historicoId ? { ...h, dataRenovacao: novaDataRenovacao } : h,
    );
    await updateCertificado(item.id, {
      historicoRenovacoes: historicoAtualizado,
    });
    refresh();
  };

  const handleEdit = (item: Certificado) => {
    setEditingItem(item);
    setFormData({
      clienteId: item.clienteId,
      tipoCertificado: item.tipoCertificado,
      dataVencimento: item.dataVencimento,
      status: item.status,
      observacoes: item.observacoes || "",
    });
    setIsDialogOpen(true);
  };

  const handleDelete = async (id: string) => {
    showConfirmation(
      "Excluir Certificado",
      "Tem certeza que deseja excluir este certificado? Esta ação não pode ser desfeita.",
      async () => {
        try {
          await deleteCertificado(id);
          toast({ title: "Certificado excluído com sucesso!" });
          refresh();
        } catch (error) {
          toast({
            title: "Erro ao excluir certificado",
            variant: "destructive",
          });
        }
      },
      {
        confirmText: "Excluir",
        cancelText: "Cancelar",
        variant: "destructive",
      },
    );
  };

  const certificadosFiltradosBase = useMemo(() => {
    const parseDate = (dateStr?: string) => {
      if (!dateStr) return null;
      const [y, m, d] = dateStr.split("-");
      return new Date(Number(y), Number(m) - 1, Number(d));
    };

    const clientesMap = new Map(clientes.map((c) => [c.id, c]));

    return certificadosNormalizados.filter((item) => {
      const cliente = clientesMap.get(item.clienteId);
      const matchesSearch = matchesClienteSearch(item.clienteNome, item.clienteCNPJ, searchTerm);
      const matchesResponsavel =
        searchResponsavel === "todos" ||
        (cliente && cliente.responsavel === searchResponsavel);

      const itemData = parseDate(item.dataVencimento);
      const dataInicio = parseDate(filtroDataInicio);
      const dataFim = parseDate(filtroDataFim);
      const matchesDataInicio =
        !dataInicio || (itemData && itemData >= dataInicio);
      const matchesDataFim = !dataFim || (itemData && itemData <= dataFim);

      const matchesStatus =
        filtroStatus === "todos" || item.status === filtroStatus;
      const matchesTipo = filtroTipo === "todos" || item.tipoCertificado === filtroTipo;

      return (
        matchesSearch &&
        matchesResponsavel &&
        matchesDataInicio &&
        matchesDataFim &&
        matchesStatus &&
        matchesTipo
      );
    });
  }, [
    certificadosNormalizados,
    clientes,
    searchTerm,
    searchResponsavel,
    filtroDataInicio,
    filtroDataFim,
    filtroStatus,
    filtroTipo,
  ]);

  const abaDoCertificado = (c: Certificado): "vencendo" | "vencidos" | "renovados" | null => {
    if (c.status === "Renovado") return "renovados";
    const dias = diasAte(c.dataVencimento);
    if (dias === null) return null;
    if (dias < 0) return "vencidos";
    if (dias <= 30) return "vencendo";
    return null;
  };

  const contagemAbas = useMemo(() => {
    const contagem = { todos: certificadosFiltradosBase.length, vencendo: 0, vencidos: 0, renovados: 0 };
    certificadosFiltradosBase.forEach((c) => {
      const aba = abaDoCertificado(c);
      if (aba) contagem[aba] += 1;
    });
    return contagem;
  }, [certificadosFiltradosBase]);

  const filteredItems = useMemo(
    () =>
      filtroAba === "todos"
        ? certificadosFiltradosBase
        : certificadosFiltradosBase.filter((c) => abaDoCertificado(c) === filtroAba),
    [certificadosFiltradosBase, filtroAba],
  );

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
        case "dataVencimento":
          comparacao =
            new Date(a.dataVencimento).getTime() -
            new Date(b.dataVencimento).getTime();
          break;
        case "tipoCertificado":
          comparacao = a.tipoCertificado.localeCompare(
            b.tipoCertificado,
            "pt-BR",
            { sensitivity: "base" },
          );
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

  const STATUS_OPTIONS = [
    { value: "Pendente", label: "Pendente" },
    { value: "Avisado", label: "Avisado" },
    { value: "Renovado", label: "Renovado" },
  ];

  useFiltroDaRota((filtro) => {
    if (filtro.busca !== undefined) {
      // Vinda da busca: limpa os outros filtros para o resultado não ficar escondido
      setSearchResponsavel("todos"); setFiltroDataInicio(""); setFiltroDataFim(""); setFiltroStatus("todos"); setFiltroTipo("todos"); setFiltroAba("todos");
      setSearchTerm(filtro.busca);
    }
    if (filtro.responsavelFilter) setSearchResponsavel(filtro.responsavelFilter);
  });

  const contatoPorCliente = useMemo(
    () => new Map(clientes.map((c) => [c.id, c.contato])),
    [clientes],
  );

  const resumo = useMemo(() => {
    let vencidos = 0;
    const em7: string[] = [];
    let em30 = 0;
    let a1 = 0;
    let a3 = 0;
    certificadosNormalizados.forEach((c) => {
      if (c.tipoCertificado === "A1") a1 += 1;
      else if (c.tipoCertificado === "A3") a3 += 1;
      if (c.status === "Renovado") return;
      const dias = diasAte(c.dataVencimento);
      if (dias === null) return;
      if (dias < 0) vencidos += 1;
      else {
        if (dias <= 7) em7.push(c.clienteNome);
        if (dias <= 30) em30 += 1;
      }
    });
    return { vencidos, em7, em30, a1, a3, total: certificadosNormalizados.length };
  }, [certificadosNormalizados]);

  const selecao = useSelecao(paginatedItems.map((c) => c.id));

  const handleAvisarEmLote = async () => {
    const itens = paginatedItems.filter((c) => selecao.estaSelecionado(c.id) && c.status === "Pendente");
    if (itens.length === 0) {
      toast({ title: "Nenhum certificado pendente selecionado." });
      return;
    }
    for (const item of itens) {
      await handleUpdateStatusTable(item.id, { status: "Avisado" });
    }
    toast({ title: `${itens.length} certificado(s) marcados como avisados.` });
    selecao.limpar();
  };

  const mensagemAviso = (item: Certificado) =>
    `Olá! O certificado digital ${item.tipoCertificado} de ${item.clienteNome} vence em ${formatarDataBR(item.dataVencimento)}. Vamos agendar a renovação?`;

  const resumirNomes = (nomes: string[]) => {
    if (nomes.length === 0) return undefined;
    const curtos = nomes.map((n) => n.replace(/\s+(LTDA|ME|EIRELI|EPP|S\/A|SA)\.?$/i, ""));
    return curtos.length <= 2 ? curtos.join(", ") : `${curtos.slice(0, 2).join(", ")} e mais ${curtos.length - 2}`;
  };

  return (
    <Layout>
      <PageContent>
        <PageHeader
          title="Certificados digitais"
          subtitle="Controle de validade dos certificados A1 e A3"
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
                    Novo certificado
                  </Button>
                </DialogTrigger>
                <DialogContent
                  className="max-w-2xl"
                  onCloseAutoFocus={(e) => e.preventDefault()}
                >
                  <DialogHeader>
                    <DialogTitle>
                      {editingItem ? "Editar certificado" : "Novo certificado"}
                    </DialogTitle>
                  </DialogHeader>
                  <form onSubmit={handleSubmit} className="space-y-4">
                    {/* ... (O Modal de Formulário continua o mesmo) ... */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="clienteId">Cliente</Label>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setModoCliente(
                              modoCliente === "existente" ? "novo" : "existente",
                            )
                          }
                          className="h-8"
                        >
                          {modoCliente === "existente" ? (
                            <>
                              <UserPlus className="mr-2 h-4 w-4" />
                              Novo Cliente
                            </>
                          ) : (
                            <>
                              <Users className="mr-2 h-4 w-4" />
                              Cliente Existente
                            </>
                          )}
                        </Button>
                      </div>

                      {modoCliente === "existente" ? (
                        <SelectClienteComBusca
                          clientes={(() => {
                            const clientesFiltrados = clientes.filter((c) => {
                              if (!editingItem) {
                                return !clientesComCertificado.has(c.id);
                              }
                              return (
                                !clientesComCertificado.has(c.id) ||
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
                      ) : (
                        <div className="space-y-3 rounded-md border bg-subtle p-4">
                          <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-2">
                              <Label htmlFor="novo-cliente-nome">Nome *</Label>
                              <Input
                                id="novo-cliente-nome"
                                value={novoClienteData.nome}
                                onChange={(e) =>
                                  setNovoClienteData({
                                    ...novoClienteData,
                                    nome: e.target.value,
                                  })
                                }
                                required
                                placeholder="Nome do cliente/pessoa"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label htmlFor="novo-cliente-cnpj">
                                CNPJ/CPF *
                              </Label>
                              <Input
                                id="novo-cliente-cnpj"
                                value={novoClienteData.cnpj}
                                onChange={(e) =>
                                  setNovoClienteData({
                                    ...novoClienteData,
                                    cnpj: e.target.value,
                                  })
                                }
                                required
                                placeholder="00.000.000/0000-00 ou 000.000.000-00"
                              />
                            </div>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            * Apenas os campos Nome e CNPJ/CPF são obrigatórios.
                            Os demais campos são opcionais e não serão salvos como
                            cliente.
                          </p>
                        </div>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="tipoCertificado">
                          Tipo de Certificado
                        </Label>
                        <Select
                          value={formData.tipoCertificado}
                          onValueChange={(
                            value: Certificado["tipoCertificado"],
                          ) =>
                            setFormData({ ...formData, tipoCertificado: value })
                          }
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="A1">A1</SelectItem>
                            <SelectItem value="A3">A3</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="dataVencimento">Data de Vencimento</Label>
                        <Input
                          id="dataVencimento"
                          type="date"
                          value={formData.dataVencimento}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              dataVencimento: e.target.value,
                            })
                          }
                          required
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="status">Status</Label>
                      <Select
                        value={formData.status}
                        onValueChange={(value: Certificado["status"]) =>
                          setFormData({ ...formData, status: value })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Pendente">Pendente</SelectItem>
                          <SelectItem value="Avisado">Avisado</SelectItem>
                          <SelectItem value="Renovado">Renovado</SelectItem>
                        </SelectContent>
                      </Select>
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
                      />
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
              label: "Vencidos",
              value: resumo.vencidos,
              tom: resumo.vencidos > 0 ? "negativo" : "padrao",
              onClick: () => setFiltroAba("vencidos"),
              title: "Mostrar vencidos",
            },
            {
              label: "Vencem em 7 dias",
              value: resumo.em7.length,
              tom: resumo.em7.length > 0 ? "negativo" : "padrao",
              sub: resumirNomes(resumo.em7),
              onClick: () => setFiltroAba("vencendo"),
              title: "Mostrar os que vencem em breve",
            },
            {
              label: "Vencem em 30 dias",
              value: resumo.em30,
              tom: resumo.em30 > 0 ? "atencao" : "padrao",
              onClick: () => setFiltroAba("vencendo"),
              title: "Mostrar os que vencem em breve",
            },
            {
              label: "Total cadastrado",
              value: resumo.total,
              sub: `${resumo.a1} A1 · ${resumo.a3} A3`,
            },
          ]}
        />

        <FiltersBar
          tabs={[
            { value: "todos", label: "Todos", count: contagemAbas.todos },
            { value: "vencendo", label: "Vencendo", count: contagemAbas.vencendo },
            { value: "vencidos", label: "Vencidos", count: contagemAbas.vencidos },
            { value: "renovados", label: "Renovados", count: contagemAbas.renovados },
          ]}
          tabsValue={filtroAba}
          onTabsChange={(v) => setFiltroAba(v as typeof filtroAba)}
          searchTerm={searchTerm}
          onSearchTermChange={setSearchTerm}
          searchPlaceholder="Cliente ou CNPJ"
          responsavelOptions={responsaveisDisponiveis}
          responsavelValue={searchResponsavel}
          onResponsavelChange={setSearchResponsavel}
          extraFilters={
            <>
              <FilterSelect
                label="Tipo"
                value={filtroTipo}
                onChange={setFiltroTipo}
                options={[
                  { value: "todos", label: "Todos" },
                  { value: "A1", label: "A1" },
                  { value: "A3", label: "A3" },
                ]}
              />
              <FilterSelect
                label="Status"
                value={filtroStatus}
                onChange={(value) => setFiltroStatus(value as Certificado["status"] | "todos")}
                options={[
                  { value: "todos", label: "Todos" },
                  { value: "Pendente", label: "Pendente" },
                  { value: "Avisado", label: "Avisado" },
                  { value: "Renovado", label: "Renovado" },
                ]}
              />
            </>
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
            { value: "tipoCertificado-asc", label: "Tipo (A–Z)" },
            { value: "tipoCertificado-desc", label: "Tipo (Z–A)" },
            { value: "status-asc", label: "Status (A–Z)" },
            { value: "status-desc", label: "Status (Z–A)" },
          ]}
          onOrderChange={(value) => {
            const [campo, direcao] = value.split("-") as [
              "clienteNome" | "dataVencimento" | "tipoCertificado" | "status",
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
              filtroTipo !== "todos" ||
              filtroAba !== "todos"
            )
          }
          onClear={() => {
            setSearchTerm("");
            setFiltroDataInicio("");
            setFiltroDataFim("");
            setFiltroStatus("todos");
            setSearchResponsavel("todos");
            setFiltroTipo("todos");
            setFiltroAba("todos");
          }}
        />

        <ListCard>
          <BatchBar
            total={paginatedItems.length}
            selecionados={selecao.quantidade}
            onToggleAll={selecao.alternarTodos}
            dica="O ícone do WhatsApp envia o aviso de vencimento para o contato do cliente"
          >
            <Button size="sm" variant="outline" onClick={handleAvisarEmLote}>
              Marcar como avisados
            </Button>
          </BatchBar>
          <ListScroll>
            <thead>
              <tr>
                <Th className="w-10 pl-4"><span className="sr-only">Selecionar</span></Th>
                <Th>Cliente</Th>
                <Th>Tipo</Th>
                <Th>Vencimento</Th>
                <Th>Prazo</Th>
                <Th>Status</Th>
                <Th align="right"><span className="sr-only">Ações</span></Th>
              </tr>
            </thead>
            <tbody>
              {paginatedItems.map((item) => {
                const renovado = item.status === "Renovado";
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
                      <StatusChip>{item.tipoCertificado}</StatusChip>
                    </Td>
                    <Td className="font-medium tabular-nums">{formatarDataBR(item.dataVencimento)}</Td>
                    <Td>
                      <PrazoBar data={item.dataVencimento} resolvido={renovado} />
                    </Td>
                    <Td>
                      <StatusSelect
                        item={item}
                        onUpdateStatus={handleUpdateStatusTable}
                        onStatusChange={refresh}
                        statusOptions={STATUS_OPTIONS}
                      />
                    </Td>
                    <Td>
                      <RowActions>
                        <Button
                          variant="outline"
                          size="sm"
                          className="mr-1.5 min-w-[72px]"
                          disabled={renovado}
                          title={renovado ? "Certificado já renovado" : "Renovar por mais 1 ano"}
                          onClick={() => handleUpdateStatusTable(item.id, { status: "Renovado" })}
                        >
                          {renovado ? "Renovado" : "Renovar"}
                        </Button>
                        <IconLink
                          icon={MessageCircle}
                          label="Enviar aviso de vencimento pelo WhatsApp"
                          href={linkWhatsApp(contatoPorCliente.get(item.clienteId), mensagemAviso(item))}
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
              {filteredItems.length === 0 && <EmptyRow colSpan={7}>Nenhum certificado encontrado com esses filtros.</EmptyRow>}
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
            itemLabel="certificados"
          />
        </ListCard>
      </PageContent>

      <HistoricoRenovacoesDialog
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

/** Barra de 30 dias + "X dias" colorido. */
function PrazoBar({ data, resolvido }: { data: string; resolvido?: boolean }) {
  const dias = diasAte(data);
  if (dias === null) return <span className="text-muted-foreground">—</span>;
  if (resolvido) return <span className="text-xs text-muted-foreground">renovado</span>;
  const tom = tomPrazo(dias);
  const fracao = Math.max(0, Math.min(1, dias / 30));
  const cor =
    tom === "vencido" || tom === "urgente" ? "bg-destructive" : dias <= 30 ? "bg-primary" : "bg-chip-green-fg";
  return (
    <div className="flex items-center gap-2.5">
      <div className="h-1.5 w-[90px] overflow-hidden rounded-full bg-segment" aria-hidden="true">
        <div className={`h-full rounded-full ${cor}`} style={{ width: `${Math.max(fracao * 100, dias < 0 ? 0 : 4)}%` }} />
      </div>
      <span className={`whitespace-nowrap text-xs ${CLASSE_TOM_PRAZO[tom]}`}>
        {dias < 0 ? textoPrazo(dias) : `${dias} ${dias === 1 ? "dia" : "dias"}`}
      </span>
    </div>
  );
}
