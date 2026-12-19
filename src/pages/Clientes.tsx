import { useMemo, useState, useEffect } from "react";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useClientes } from "@/hooks/useClientes";
import { deleteClienteWithRelations } from "@/lib/firestore/deleteClienteWithRelations";
import { useContabilidades } from "@/hooks/useContabilidades";
import { useConfirmationDialog } from "@/components/ConfirmationDialog";
import { useUsuarios } from "@/hooks/useUsuarios";
import { useAuth } from "@/contexts/AuthContext";
import { createUsuarioIfNotExists } from "@/lib/firestore/usuarios";
import { Cliente, Contabilidade } from "@/types/crm";
import { Plus, Pencil, Trash2, Building2, ChevronDown, MessageCircle, FolderOpen } from "lucide-react";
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
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Link } from "react-router-dom";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox"; // <-- NOVO: Import do Checkbox
import { useToast } from "@/hooks/use-toast";
import { formatarTelefone, linkWhatsApp, matchesClienteSearch } from "@/lib/utils";
import { usePagination } from "@/hooks/usePagination";
import { PaginationControls } from "@/components/PaginationControls";
import { FiltersBar } from "@/components/FiltersBar";
import { PageContent, PageHeader } from "@/components/app/PageHeader";
import { StatusChip } from "@/components/app/StatusChip";
import { BatchBar, ClienteCell, EmptyRow, ListCard, ListScroll, Td, Th, Tr } from "@/components/app/ListTable";
import { IconAction, IconLink, RowActions } from "@/components/app/RowActions";
import { useSelecao } from "@/hooks/useSelecao";
import { useFiltroDaRota } from "@/hooks/useFiltroDaRota";
import { useColecaoAoVivo } from "@/hooks/useColecaoAoVivo";
import { diasAte } from "@/lib/prazo";
import type { Certificado, Financeiro, Sintegra } from "@/types/crm";

type AbaCliente = "todos" | "fiscal" | "gerencial";

interface PendenciaCliente {
  texto: string;
  urgente: boolean;
  rota: string;
}

/** Pendências de um cliente montadas com os dados já cadastrados. */
function montarPendencias(
  clienteId: string,
  certificados: Certificado[],
  sintegras: Sintegra[],
  financeiros: Financeiro[],
): PendenciaCliente[] {
  const lista: PendenciaCliente[] = [];

  const diasCert = certificados
    .filter((c) => c.clienteId === clienteId && c.status !== "Renovado")
    .map((c) => diasAte(c.dataVencimento))
    .filter((d): d is number => d !== null && d <= 30);
  if (diasCert.length) {
    const d = Math.min(...diasCert);
    lista.push({
      texto: d < 0 ? "Cert. vencido" : d === 0 ? "Cert. vence hoje" : `Cert. em ${d}d`,
      urgente: d <= 7,
      rota: "/certificados",
    });
  }

  const diasSintegra = sintegras
    .filter((s) => s.clienteId === clienteId && s.status !== "Concluído")
    .map((s) => diasAte(s.dataPrazo))
    .filter((d): d is number => d !== null && d <= 30);
  if (diasSintegra.length) {
    const d = Math.min(...diasSintegra);
    lista.push({
      texto: d < 0 ? "Sintegra atrasado" : d === 0 ? "Sintegra hoje" : `Sintegra em ${d}d`,
      urgente: d <= 7,
      rota: "/sintegra",
    });
  }

  const abertas = financeiros.filter((f) => f.clienteId === clienteId && f.status !== "Pago");
  if (abertas.length) {
    const vencidas = abertas.filter((f) => f.status === "Vencido").length;
    lista.push({
      texto: vencidas
        ? `${vencidas} ${vencidas === 1 ? "mensalidade vencida" : "mensalidades vencidas"}`
        : `${abertas.length} ${abertas.length === 1 ? "mensalidade" : "mensalidades"}`,
      urgente: vencidas > 0,
      rota: "/financeiro",
    });
  }

  return lista;
}

export default function Clientes() {
  const {
    clientes,
    createCliente,
    updateCliente,
    deleteCliente,
    loading: clientesLoading,
    refresh: refreshClientes,
  } = useClientes();
  const {
    contabilidades,
    createContabilidade,
    updateContabilidade,
    deleteContabilidade,
    loading: contabilidadesLoading,
  } = useContabilidades();
  const {
    usuarios,
    loading: usuariosLoading,
    refresh: refreshUsuarios,
  } = useUsuarios();
  const { user } = useAuth();
  const { showConfirmation, ConfirmationDialogComponent } = useConfirmationDialog();
  
  const [searchTerm, setSearchTerm] = useState("");
  const [searchResponsavel, setSearchResponsavel] = useState("todos");
  const [filtroDataInicio, setFiltroDataInicio] = useState("");
  const [filtroDataFim, setFiltroDataFim] = useState("");
  const [ordenacao, setOrdenacao] = useState<{
    campo: "nome" | "cnpj" | "cidade" | "responsavel";
    direcao: "asc" | "desc";
  }>({ campo: "nome", direcao: "asc" });
  
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isContabilidadeDialogOpen, setIsContabilidadeDialogOpen] = useState(false);
  const [isGerenciarContabilidadesOpen, setIsGerenciarContabilidadesOpen] = useState(false);
  const [editingContabilidade, setEditingContabilidade] = useState<Contabilidade | null>(null);
  const [editingCliente, setEditingCliente] = useState<Cliente | null>(null);
  const { toast } = useToast();
  const [isMigrating, setIsMigrating] = useState(false);

  const getErrorMessage = (error: unknown): string =>
    error instanceof Error ? error.message : "Erro desconhecido ao salvar cliente.";

  const handleMigrarParaFiscal = async () => {
    showConfirmation(
      "Migração em Lote",
      "Tem certeza que deseja marcar TODOS os clientes existentes como 'Fiscal'? Esta ação atualizará o banco de dados.",
      async () => {
        setIsMigrating(true);
        try {
          let atualizados = 0;
          
          // Cria um array de promessas para atualizar os clientes simultaneamente
          const promises = clientes.map(cliente => {
            // Só atualiza os que ainda não estão marcados (economiza leituras/gravações no Firebase)
            if (!cliente.isFiscal) {
              atualizados++;
              return updateCliente(cliente.id, { isFiscal: true });
            }
            return Promise.resolve();
          });

          await Promise.all(promises);
          
          toast({ 
            title: "Migração concluída!", 
            description: `${atualizados} clientes foram marcados como Fiscal.` 
          });
          await refreshClientes();
        } catch (error) {
          console.error("Erro na migração:", error);
          toast({ 
            title: "Erro ao migrar clientes", 
            variant: "destructive" 
          });
        } finally {
          setIsMigrating(false);
        }
      }
    );
  };

  useEffect(() => {
    if (user && user.email && !usuariosLoading && usuarios.length === 0) {
      const syncUser = async () => {
        try {
          const nome = user.displayName || user.email?.split("@")[0] || "Usuário";
          await createUsuarioIfNotExists(user.email!, nome);
          await refreshUsuarios();
        } catch (error: any) {
          console.error("Erro ao sincronizar usuário:", error);
          if (error.code === "permission-denied") {
            console.warn(
              "Permissão negada para criar usuário. O usuário pode não ter permissão ou o email não corresponde ao usuário autenticado."
            );
          }
        }
      };
      syncUser();
    }
  }, [user, usuarios.length, usuariosLoading, refreshUsuarios]);

  const responsaveisDisponiveis = useMemo(
    () =>
      usuarios
        .filter((usuario) => usuario.type !== "dev")
        .map((usuario) => usuario.nome)
        .sort(),
    [usuarios]
  );

  // <-- NOVO: isFiscal e isGerencial adicionados ao state inicial
  const [formData, setFormData] = useState({
    nome: "",
    cnpj: "",
    cidade: "",
    contato: "",
    contabilidade: "",
    responsavel: "",
    observacoes: "",
    isFiscal: false,
    isGerencial: false,
  });

  const [contabilidadeFormData, setContabilidadeFormData] = useState({
    nome: "",
    cnpj: "",
    email: "",
  });

  const resetForm = () => {
    setFormData({
      nome: "",
      cnpj: "",
      cidade: "",
      contato: "",
      contabilidade: "",
      responsavel: "",
      observacoes: "",
      isFiscal: false, // <-- NOVO: resetando
      isGerencial: false, // <-- NOVO: resetando
    });
    setEditingCliente(null);
  };

  const resetContabilidadeForm = () => {
    setContabilidadeFormData({
      nome: "",
      cnpj: "",
      email: "",
    });
    setEditingContabilidade(null);
  };

  const handleContabilidadeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingContabilidade) {
        await updateContabilidade(editingContabilidade.id, {
          ...contabilidadeFormData,
        });
        toast({ title: "Contabilidade atualizada com sucesso!" });
      } else {
        await createContabilidade({
          ...contabilidadeFormData,
          ativo: true,
        });
        toast({ title: "Contabilidade adicionada com sucesso!" });
      }
      resetContabilidadeForm();
      setIsContabilidadeDialogOpen(false);
    } catch (error) {
      toast({
        title: editingContabilidade
          ? "Erro ao atualizar contabilidade"
          : "Erro ao adicionar contabilidade",
        variant: "destructive",
      });
    }
  };

  const handleEditContabilidade = (contabilidade: Contabilidade) => {
    setEditingContabilidade(contabilidade);
    setContabilidadeFormData({
      nome: contabilidade.nome,
      cnpj: contabilidade.cnpj || "",
      email: contabilidade.email,
    });
    setIsContabilidadeDialogOpen(true);
  };

  const handleDeleteContabilidade = async (id: string) => {
    showConfirmation(
      "Excluir Contabilidade",
      "Tem certeza que deseja excluir esta contabilidade? Esta ação não pode ser desfeita.",
      async () => {
        try {
          await deleteContabilidade(id);
          toast({ title: "Contabilidade excluída com sucesso!" });
        } catch (error) {
          toast({
            title: "Erro ao excluir contabilidade",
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const nome = formData.nome.trim();
    const cnpj = formData.cnpj.trim();
    const cidade = formData.cidade.trim();
    const contato = formData.contato.trim();
    const responsavel = formData.responsavel.trim();
    const contabilidade = formData.contabilidade.trim();
    const observacoes = formData.observacoes.trim();

    if (!nome || !responsavel) {
      toast({
        title: "Campos obrigatórios não preenchidos",
        description: "Preencha Nome e Responsável.",
        variant: "destructive",
      });
      return;
    }

    const payload = {
      nome,
      cnpj,
      cidade,
      contato,
      contabilidade,
      responsavel,
      observacoes,
      isFiscal: formData.isFiscal,
      isGerencial: formData.isGerencial,
      ativo: true,
    };

    try {
      if (editingCliente) {
        await updateCliente(editingCliente.id, payload);
        toast({ title: "Cliente atualizado com sucesso!" });
      } else {
        await createCliente(payload);
        toast({ title: "Cliente adicionado com sucesso!" });
      }
      resetForm();
      setIsDialogOpen(false);
    } catch (error) {
      console.error("Erro ao salvar cliente:", error);
      toast({
        title: "Erro ao salvar cliente",
        description: getErrorMessage(error),
        variant: "destructive",
      });
    }
  };

  const handleEdit = (cliente: Cliente) => {
    setEditingCliente(cliente);
    setFormData({
      nome: cliente.nome,
      cnpj: cliente.cnpj,
      cidade: cliente.cidade,
      contato: cliente.contato,
      contabilidade: cliente.contabilidade,
      responsavel: cliente.responsavel,
      observacoes: cliente.observacoes,
      isFiscal: cliente.isFiscal || false, // <-- NOVO: Puxando dados existentes
      isGerencial: cliente.isGerencial || false, // <-- NOVO: Puxando dados existentes
    });
    setIsDialogOpen(true);
  };

const handleDelete = async (id: string) => {
    showConfirmation(
      "Excluir Cliente",
      "Tem certeza que deseja excluir este cliente? Esta ação não pode ser desfeita.",
      async () => {
        try {
          await deleteClienteWithRelations(id);
          await refreshClientes(); 
          toast({ title: "Cliente excluído com sucesso! (Registros relacionados desativados, certificados mantidos)" });
        } catch (error) {
          // ===> ADICIONE ESTA LINHA AQUI <===
          console.error("ERRO AO EXCLUIR CLIENTE:", error); 
          
          toast({
            title: "Erro ao excluir cliente",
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

  const filteredClientes = useMemo(() => {
    return clientes.filter((cliente) => {
      const matchesSearch = matchesClienteSearch(cliente.nome, cliente.cnpj, searchTerm);

      const matchesResponsavel =
        searchResponsavel === "todos" ||
        cliente.responsavel === searchResponsavel;

      const clienteData = new Date(cliente.createdAt);

      const matchesDataInicio =
        !filtroDataInicio || clienteData >= new Date(filtroDataInicio);

      const matchesDataFim =
        !filtroDataFim || clienteData <= new Date(filtroDataFim);

      return (
        matchesSearch &&
        matchesResponsavel &&
        matchesDataInicio &&
        matchesDataFim
      );
    });
  }, [
    clientes,
    searchTerm,
    searchResponsavel,
    filtroDataInicio,
    filtroDataFim,
  ]);

  const [aba, setAba] = useState<AbaCliente>("todos");

  const contagemAbas = useMemo(
    () => ({
      todos: filteredClientes.length,
      fiscal: filteredClientes.filter((c) => c.isFiscal).length,
      gerencial: filteredClientes.filter((c) => c.isGerencial).length,
    }),
    [filteredClientes],
  );

  const clientesDaAba = useMemo(() => {
    if (aba === "fiscal") return filteredClientes.filter((c) => c.isFiscal);
    if (aba === "gerencial") return filteredClientes.filter((c) => c.isGerencial);
    return filteredClientes;
  }, [filteredClientes, aba]);

  const clientesOrdenados = useMemo(() => {
    const items = [...clientesDaAba];
    items.sort((a, b) => {
      let comparacao = 0;
      switch (ordenacao.campo) {
        case "nome":
          comparacao = a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" });
          break;
        case "cnpj":
          comparacao = a.cnpj.localeCompare(b.cnpj, "pt-BR", { sensitivity: "base" });
          break;
        case "cidade":
          comparacao = a.cidade.localeCompare(b.cidade, "pt-BR", { sensitivity: "base" });
          break;
        case "responsavel":
          comparacao = a.responsavel.localeCompare(b.responsavel, "pt-BR", { sensitivity: "base" });
          break;
      }
      return ordenacao.direcao === "asc" ? comparacao : -comparacao;
    });
    return items;
  }, [clientesDaAba, ordenacao]);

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
  } = usePagination(clientesOrdenados, 10);

  useFiltroDaRota((filtro) => {
    if (filtro.busca !== undefined) {
      // Vinda da busca: limpa os outros filtros para o resultado não ficar escondido
      setSearchResponsavel("todos"); setFiltroDataInicio(""); setFiltroDataFim(""); setAba("todos");
      setSearchTerm(filtro.busca);
    }
    if (filtro.responsavelFilter) setSearchResponsavel(filtro.responsavelFilter);
  });

  const certificadosAoVivo = useColecaoAoVivo<Certificado>("certificados");
  const sintegrasAoVivo = useColecaoAoVivo<Sintegra>("sintegra");
  const financeirosAoVivo = useColecaoAoVivo<Financeiro>("financeiro");

  const pendenciasPorCliente = useMemo(() => {
    const mapa = new Map<string, PendenciaCliente[]>();
    for (const c of clientes) {
      mapa.set(c.id, montarPendencias(c.id, certificadosAoVivo, sintegrasAoVivo, financeirosAoVivo));
    }
    return mapa;
  }, [clientes, certificadosAoVivo, sintegrasAoVivo, financeirosAoVivo]);

  const selecao = useSelecao(paginatedItems.map((c) => c.id));
  const [atualizandoLote, setAtualizandoLote] = useState(false);
  const [clienteAberto, setClienteAberto] = useState<Cliente | null>(null);

  const selecionadosDaPagina = () => paginatedItems.filter((c) => selecao.estaSelecionado(c.id));

  const handleMarcarFiscalEmLote = async () => {
    const itens = selecionadosDaPagina().filter((c) => !c.isFiscal);
    if (itens.length === 0) {
      toast({ title: "Os clientes selecionados já são Fiscal." });
      return;
    }
    setAtualizandoLote(true);
    try {
      for (const c of itens) await updateCliente(c.id, { isFiscal: true });
      toast({ title: `${itens.length} ${itens.length === 1 ? "cliente marcado" : "clientes marcados"} como Fiscal.` });
      selecao.limpar();
    } catch (error) {
      toast({ title: "Erro ao atualizar clientes", description: getErrorMessage(error), variant: "destructive" });
    } finally {
      setAtualizandoLote(false);
    }
  };

  const handleTrocarResponsavelEmLote = async (responsavel: string) => {
    const itens = selecionadosDaPagina();
    if (itens.length === 0) return;
    setAtualizandoLote(true);
    try {
      for (const c of itens) await updateCliente(c.id, { responsavel });
      toast({ title: `Responsável alterado para ${responsavel}.` });
      selecao.limpar();
    } catch (error) {
      toast({ title: "Erro ao atualizar clientes", description: getErrorMessage(error), variant: "destructive" });
    } finally {
      setAtualizandoLote(false);
    }
  };

  const abrirNovoCliente = () => {
    resetForm();
    setIsDialogOpen(true);
  };

  const abrirNovaContabilidade = () => {
    resetContabilidadeForm();
    setIsContabilidadeDialogOpen(true);
  };

  const totalClientes = clientes.length;
  const subtitulo = clientesLoading
    ? "Carregando clientes…"
    : `${totalClientes} ${totalClientes === 1 ? "cliente cadastrado" : "clientes cadastrados"}`;

  return (
    <Layout>
      <PageContent>
        <PageHeader
          title="Clientes"
          subtitle={subtitulo}
          actions={
            <>
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline">
                    Mais ações
                    <ChevronDown className="opacity-60" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60">
                  <DropdownMenuItem
                    disabled={isMigrating || clientesLoading}
                    onSelect={() => handleMigrarParaFiscal()}
                  >
                    {isMigrating ? "Atualizando…" : "Marcar todos como Fiscal"}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => abrirNovaContabilidade()}>
                    Adicionar contabilidade
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Button variant="outline" onClick={() => setIsGerenciarContabilidadesOpen(true)}>
                <Building2 />
                Contabilidades
              </Button>
              <Button onClick={abrirNovoCliente}>
                <Plus />
                Novo cliente
              </Button>
            </>
          }
        />

        <FiltersBar
          tabs={[
            { value: "todos", label: "Todos", count: contagemAbas.todos },
            { value: "fiscal", label: "Fiscal", count: contagemAbas.fiscal },
            { value: "gerencial", label: "Gerencial", count: contagemAbas.gerencial },
          ]}
          tabsValue={aba}
          onTabsChange={(value) => setAba(value as AbaCliente)}
          searchTerm={searchTerm}
          onSearchTermChange={setSearchTerm}
          searchPlaceholder="Nome ou CNPJ"
          responsavelOptions={responsaveisDisponiveis}
          responsavelValue={searchResponsavel}
          onResponsavelChange={setSearchResponsavel}
          dateLabel="Cadastro"
          dateStartValue={filtroDataInicio}
          dateEndValue={filtroDataFim}
          onDateStartChange={setFiltroDataInicio}
          onDateEndChange={setFiltroDataFim}
          orderValue={`${ordenacao.campo}-${ordenacao.direcao}`}
          orderOptions={[
            { value: "nome-asc", label: "Nome (A–Z)" },
            { value: "nome-desc", label: "Nome (Z–A)" },
            { value: "cnpj-asc", label: "CNPJ (crescente)" },
            { value: "cnpj-desc", label: "CNPJ (decrescente)" },
            { value: "cidade-asc", label: "Cidade (A–Z)" },
            { value: "cidade-desc", label: "Cidade (Z–A)" },
            { value: "responsavel-asc", label: "Responsável (A–Z)" },
            { value: "responsavel-desc", label: "Responsável (Z–A)" },
          ]}
          onOrderChange={(value) => {
            const [campo, direcao] = value.split("-") as [
              "nome" | "cnpj" | "cidade" | "responsavel",
              "asc" | "desc",
            ];
            setOrdenacao({ campo, direcao });
          }}
          totalItems={totalItems}
          itemsPerPage={itemsPerPage}
          onItemsPerPageChange={(value) => setItemsPerPage(Number(value))}
          showClear={!!(searchTerm || filtroDataInicio || filtroDataFim || searchResponsavel !== "todos" || aba !== "todos")}
          onClear={() => {
            setSearchTerm("");
            setFiltroDataInicio("");
            setFiltroDataFim("");
            setSearchResponsavel("todos");
            setAba("todos");
          }}
        />

        <ListCard>
          <BatchBar
            total={paginatedItems.length}
            selecionados={selecao.quantidade}
            onToggleAll={selecao.alternarTodos}
            dica="Selecione clientes para marcar como Fiscal ou trocar o responsável"
          >
            <Button size="sm" onClick={handleMarcarFiscalEmLote} disabled={atualizandoLote}>
              Marcar como Fiscal
            </Button>
            <Select onValueChange={handleTrocarResponsavelEmLote} disabled={atualizandoLote}>
              <SelectTrigger className="h-[30px] w-auto gap-2 text-[13px] font-semibold" aria-label="Trocar responsável">
                <SelectValue placeholder="Trocar responsável" />
              </SelectTrigger>
              <SelectContent>
                {responsaveisDisponiveis.map((nome) => (
                  <SelectItem key={nome} value={nome}>
                    {nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </BatchBar>
          <ListScroll minWidth={1100}>
            <thead>
              <tr>
                <Th className="w-10 pl-4"><span className="sr-only">Selecionar</span></Th>
                <Th>Cliente</Th>
                <Th>Tipo</Th>
                <Th>Cidade</Th>
                <Th>Contato</Th>
                <Th>Responsável</Th>
                <Th>Pendências</Th>
                <Th align="right"><span className="sr-only">Ações</span></Th>
              </tr>
            </thead>
            <tbody>
              {paginatedItems.map((cliente) => {
                const pendencias = pendenciasPorCliente.get(cliente.id) ?? [];
                const whatsapp = linkWhatsApp(cliente.contato, `Olá, ${cliente.nome}!`);
                return (
                  <Tr key={cliente.id} selected={selecao.estaSelecionado(cliente.id)}>
                    <Td className="w-10 pl-4">
                      <Checkbox
                        checked={selecao.estaSelecionado(cliente.id)}
                        onCheckedChange={(v) => selecao.alternar(cliente.id, v === true)}
                        aria-label={`Selecionar ${cliente.nome}`}
                      />
                    </Td>
                    <Td className="whitespace-nowrap">
                      <ClienteCell nome={cliente.nome} detalhe={cliente.cnpj || "Sem CNPJ"} />
                    </Td>
                    <Td>
                      <TiposCliente cliente={cliente} />
                    </Td>
                    <Td className="whitespace-nowrap">{cliente.cidade || <span className="text-muted-foreground">—</span>}</Td>
                    <Td>
                      <div className="flex items-center gap-1 whitespace-nowrap">
                        <span className="tabular-nums">{cliente.contato || <span className="text-muted-foreground">—</span>}</span>
                        {cliente.contato && <IconLink icon={MessageCircle} label={`WhatsApp de ${cliente.nome}`} href={whatsapp} />}
                      </div>
                    </Td>
                    <Td className="whitespace-nowrap">{cliente.responsavel}</Td>
                    <Td>
                      <ListaPendencias pendencias={pendencias} />
                    </Td>
                    <Td>
                      <RowActions>
                        <Button variant="outline" size="sm" className="mr-1.5" onClick={() => setClienteAberto(cliente)}>
                          Abrir
                        </Button>
                        <IconAction icon={Pencil} label="Editar" onClick={() => handleEdit(cliente)} />
                        <IconAction icon={Trash2} label="Excluir" tom="perigo" onClick={() => handleDelete(cliente.id)} />
                      </RowActions>
                    </Td>
                  </Tr>
                );
              })}
              {!clientesLoading && clientesDaAba.length === 0 && (
                <EmptyRow colSpan={8}>Nenhum cliente encontrado com esses filtros.</EmptyRow>
              )}
              {clientesLoading && <EmptyRow colSpan={8}>Carregando clientes…</EmptyRow>}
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
            itemLabel="clientes"
          />
        </ListCard>
      </PageContent>

      {/* Ficha do cliente */}
      <Sheet open={!!clienteAberto} onOpenChange={(open) => !open && setClienteAberto(null)}>
        <SheetContent className="w-full overflow-y-auto bg-card sm:max-w-md">
          {clienteAberto && (
            <FichaCliente
              cliente={clienteAberto}
              pendencias={pendenciasPorCliente.get(clienteAberto.id) ?? []}
              onEditar={() => {
                const c = clienteAberto;
                setClienteAberto(null);
                handleEdit(c);
              }}
            />
          )}
        </SheetContent>
      </Sheet>

      {/* Nova / editar contabilidade */}
      <Dialog
        open={isContabilidadeDialogOpen}
        onOpenChange={(open) => {
          setIsContabilidadeDialogOpen(open);
          if (!open) resetContabilidadeForm();
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingContabilidade ? "Editar contabilidade" : "Nova contabilidade"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleContabilidadeSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="contabilidade-nome">Nome da contabilidade</Label>
              <Input
                id="contabilidade-nome"
                value={contabilidadeFormData.nome}
                onChange={(e) => setContabilidadeFormData({ ...contabilidadeFormData, nome: e.target.value })}
                required
                placeholder="Ex: Contábil Plus"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="contabilidade-cnpj">CNPJ</Label>
              <Input
                id="contabilidade-cnpj"
                value={contabilidadeFormData.cnpj}
                onChange={(e) => setContabilidadeFormData({ ...contabilidadeFormData, cnpj: e.target.value })}
                placeholder="00.000.000/0000-00"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="contabilidade-email">E-mail</Label>
              <Input
                id="contabilidade-email"
                type="email"
                value={contabilidadeFormData.email}
                onChange={(e) => setContabilidadeFormData({ ...contabilidadeFormData, email: e.target.value })}
                required
                placeholder="Ex: contato@contabil.com.br"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setIsContabilidadeDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">{editingContabilidade ? "Atualizar" : "Salvar"}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Contabilidades cadastradas */}
      <Dialog open={isGerenciarContabilidadesOpen} onOpenChange={setIsGerenciarContabilidadesOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Contabilidades cadastradas</DialogTitle>
          </DialogHeader>
          <div className="flex justify-end">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setIsGerenciarContabilidadesOpen(false);
                abrirNovaContabilidade();
              }}
            >
              <Plus />
              Adicionar contabilidade
            </Button>
          </div>
          <div className="overflow-hidden rounded-lg border">
            <ListScroll minWidth={560}>
              <thead>
                <tr>
                  <Th>Nome</Th>
                  <Th>CNPJ</Th>
                  <Th>E-mail</Th>
                  <Th align="right"><span className="sr-only">Ações</span></Th>
                </tr>
              </thead>
              <tbody>
                {contabilidadesLoading ? (
                  <EmptyRow colSpan={4}>Carregando…</EmptyRow>
                ) : contabilidades.length === 0 ? (
                  <EmptyRow colSpan={4}>Nenhuma contabilidade cadastrada.</EmptyRow>
                ) : (
                  contabilidades.map((contabilidade) => (
                    <Tr key={contabilidade.id}>
                      <Td className="font-semibold">{contabilidade.nome}</Td>
                      <Td className="tabular-nums text-muted-foreground">{contabilidade.cnpj || "—"}</Td>
                      <Td>{contabilidade.email}</Td>
                      <Td>
                        <RowActions>
                          <IconAction
                            icon={Pencil}
                            label="Editar contabilidade"
                            onClick={() => {
                              handleEditContabilidade(contabilidade);
                              setIsGerenciarContabilidadesOpen(false);
                            }}
                          />
                          <IconAction
                            icon={Trash2}
                            label="Excluir contabilidade"
                            tom="perigo"
                            onClick={() => handleDeleteContabilidade(contabilidade.id)}
                          />
                        </RowActions>
                      </Td>
                    </Tr>
                  ))
                )}
              </tbody>
            </ListScroll>
          </div>
        </DialogContent>
      </Dialog>

      {/* Novo / editar cliente */}
      <Dialog
        open={isDialogOpen}
        onOpenChange={(open) => {
          setIsDialogOpen(open);
          if (!open) resetForm();
        }}
      >
        <DialogContent className="max-w-2xl" onCloseAutoFocus={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>{editingCliente ? "Editar cliente" : "Novo cliente"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="nome">Nome do cliente</Label>
                <Input
                  id="nome"
                  value={formData.nome}
                  onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="cnpj">CNPJ</Label>
                <Input
                  id="cnpj"
                  value={formData.cnpj}
                  onChange={(e) => setFormData({ ...formData, cnpj: e.target.value })}
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="cidade">Cidade</Label>
                <Input
                  id="cidade"
                  value={formData.cidade}
                  onChange={(e) => setFormData({ ...formData, cidade: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="contato">Contato</Label>
                <Input
                  id="contato"
                  type="tel"
                  value={formData.contato}
                  onChange={(e) => setFormData({ ...formData, contato: e.target.value })}
                  onBlur={(e) => {
                    const formatado = formatarTelefone(e.target.value);
                    setFormData({ ...formData, contato: formatado });
                  }}
                  placeholder="(31) 9 9789-1102"
                />
              </div>
            </div>

            <fieldset className="rounded-md border bg-subtle px-3 py-2.5">
              <legend className="sr-only">Tipo do cliente</legend>
              <div className="flex flex-wrap gap-6">
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="isFiscal"
                    checked={formData.isFiscal}
                    onCheckedChange={(checked) => setFormData({ ...formData, isFiscal: !!checked })}
                  />
                  <Label htmlFor="isFiscal" className="cursor-pointer">Fiscal</Label>
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="isGerencial"
                    checked={formData.isGerencial}
                    onCheckedChange={(checked) => setFormData({ ...formData, isGerencial: !!checked })}
                  />
                  <Label htmlFor="isGerencial" className="cursor-pointer">Gerencial</Label>
                </div>
              </div>
            </fieldset>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="contabilidade">Contabilidade</Label>
                <Select
                  value={formData.contabilidade}
                  onValueChange={(value) => {
                    if (value === "_remover") {
                      setFormData((prev) => ({
                        ...prev,
                        contabilidade: "",
                        observacoes: prev.observacoes,
                      }));
                      return;
                    }
                    const contabilidadeSelecionada = contabilidades.find((c) => c.nome === value);
                    const emailContabilidade = contabilidadeSelecionada?.email || "";
                    let observacoesAtualizadas = formData.observacoes || "";

                    if (emailContabilidade && emailContabilidade.trim() !== "") {
                      const emailJaExiste = observacoesAtualizadas.includes(emailContabilidade);
                      if (!emailJaExiste) {
                        if (observacoesAtualizadas.trim()) {
                          observacoesAtualizadas = `${emailContabilidade}\n${observacoesAtualizadas}`;
                        } else {
                          observacoesAtualizadas = emailContabilidade;
                        }
                      }
                    }
                    setFormData((prev) => ({
                      ...prev,
                      contabilidade: value,
                      observacoes: observacoesAtualizadas,
                    }));
                  }}
                >
                  <SelectTrigger id="contabilidade">
                    <SelectValue placeholder="Selecione a contabilidade">
                      {formData.contabilidade || "Selecione a contabilidade"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {formData.contabilidade && <SelectItem value="_remover">Remover contabilidade</SelectItem>}
                    {contabilidadesLoading ? (
                      <SelectItem value="_loading" disabled>Carregando...</SelectItem>
                    ) : contabilidades.length === 0 ? (
                      <SelectItem value="_empty" disabled>Nenhuma contabilidade cadastrada</SelectItem>
                    ) : (
                      <>
                        {formData.contabilidade && !contabilidades.some((c) => c.nome === formData.contabilidade) && (
                          <SelectItem key="current-contabilidade" value={formData.contabilidade}>
                            {formData.contabilidade}
                          </SelectItem>
                        )}
                        {contabilidades.map((contabilidade) => (
                          <SelectItem key={contabilidade.id} value={contabilidade.nome}>
                            {contabilidade.nome}
                          </SelectItem>
                        ))}
                      </>
                    )}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="responsavel">Responsável</Label>
                <Select
                  value={formData.responsavel}
                  onValueChange={(value) => setFormData({ ...formData, responsavel: value })}
                  required
                >
                  <SelectTrigger id="responsavel">
                    <SelectValue placeholder="Selecione o responsável" />
                  </SelectTrigger>
                  <SelectContent>
                    {usuariosLoading ? (
                      <SelectItem value="_loading" disabled>Carregando...</SelectItem>
                    ) : usuarios.length === 0 ? (
                      <SelectItem value="_empty" disabled>Nenhum responsável cadastrado</SelectItem>
                    ) : (
                      usuarios
                        .filter((usuario) => usuario.type !== "dev")
                        .map((usuario) => (
                          <SelectItem key={usuario.id} value={usuario.nome}>
                            {usuario.nome}
                          </SelectItem>
                        ))
                    )}
                  </SelectContent>
                </Select>
              </div>
            </div>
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
    </Layout>
  );
}

function TiposCliente({ cliente }: { cliente: Cliente }) {
  if (!cliente.isFiscal && !cliente.isGerencial) return <span className="text-muted-foreground">—</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {cliente.isFiscal && <StatusChip tom="blue">Fiscal</StatusChip>}
      {cliente.isGerencial && <StatusChip tom="gold">Gerencial</StatusChip>}
    </div>
  );
}

function ListaPendencias({ pendencias }: { pendencias: PendenciaCliente[] }) {
  if (pendencias.length === 0) return <span className="text-[13px] text-muted-foreground">Em dia</span>;
  return (
    <div className="flex max-w-[300px] flex-wrap gap-1">
      {pendencias.map((p) => (
        <StatusChip key={p.texto} tom={p.urgente ? "red" : "neutral"} className="font-medium">
          {p.texto}
        </StatusChip>
      ))}
    </div>
  );
}

function FichaCliente({
  cliente,
  pendencias,
  onEditar,
}: {
  cliente: Cliente;
  pendencias: PendenciaCliente[];
  onEditar: () => void;
}) {
  const whatsapp = linkWhatsApp(cliente.contato, `Olá, ${cliente.nome}!`);
  const campos: { rotulo: string; valor: React.ReactNode }[] = [
    { rotulo: "CNPJ", valor: cliente.cnpj || "—" },
    { rotulo: "Cidade", valor: cliente.cidade || "—" },
    {
      rotulo: "Contato",
      valor: cliente.contato ? (
        <span className="inline-flex items-center gap-1">
          {cliente.contato}
          <IconLink icon={MessageCircle} label={`WhatsApp de ${cliente.nome}`} href={whatsapp} />
        </span>
      ) : (
        "—"
      ),
    },
    { rotulo: "Contabilidade", valor: cliente.contabilidade || "—" },
    { rotulo: "Responsável", valor: cliente.responsavel || "—" },
    { rotulo: "Tipo", valor: <TiposCliente cliente={cliente} /> },
  ];

  return (
    <div className="flex flex-col gap-5">
      <SheetHeader className="space-y-1 pr-6 text-left">
        <SheetTitle className="text-lg font-bold">{cliente.nome}</SheetTitle>
        <SheetDescription>Ficha do cliente</SheetDescription>
      </SheetHeader>

      <dl className="divide-y divide-divider rounded-lg border">
        {campos.map((c) => (
          <div key={c.rotulo} className="grid grid-cols-[120px_1fr] items-center gap-3 px-3 py-2.5 text-[13px]">
            <dt className="text-muted-foreground">{c.rotulo}</dt>
            <dd className="min-w-0 break-words font-medium tabular-nums">{c.valor}</dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="ficha-pendencias" className="space-y-2">
        <h3 id="ficha-pendencias" className="text-[13px] font-bold">Pendências</h3>
        {pendencias.length === 0 ? (
          <p className="text-[13px] text-muted-foreground">Nenhuma pendência nos próximos 30 dias.</p>
        ) : (
          <ul className="divide-y divide-divider rounded-lg border">
            {pendencias.map((p) => (
              <li key={p.texto} className="flex items-center justify-between gap-3 px-3 py-2.5 text-[13px]">
                {p.urgente ? <StatusChip tom="red">{p.texto}</StatusChip> : <span>{p.texto}</span>}
                <Link
                  to={p.rota}
                  state={{ busca: cliente.nome }}
                  className="inline-flex items-center gap-1 font-semibold text-link underline-offset-2 hover:underline"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  Ver
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {cliente.observacoes && (
        <section aria-labelledby="ficha-obs" className="space-y-2">
          <h3 id="ficha-obs" className="text-[13px] font-bold">Observações</h3>
          <p className="whitespace-pre-wrap rounded-lg border bg-subtle px-3 py-2.5 text-[13px]">{cliente.observacoes}</p>
        </section>
      )}

      <div className="flex justify-end">
        <Button onClick={onEditar}>
          <Pencil />
          Editar cliente
        </Button>
      </div>
    </div>
  );
}
