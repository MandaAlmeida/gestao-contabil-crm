import { useState, useMemo, useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { Layout } from "@/components/Layout";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { useTarefas } from "@/hooks/useTarefas";
import { useClientes } from "@/hooks/useClientes";
import { Tarefa } from "@/types/tarefas";
import { Plus, Trash2, Pencil, ChevronLeft, ChevronRight } from "lucide-react";
import { pt } from "date-fns/locale";
import {
  format,
  addDays,
  addMonths,
  addWeeks,
  endOfMonth,
  endOfWeek,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { SelectClienteComBusca } from "@/components/SelectClienteComBusca";
import { useRenovacao } from "@/hooks/useRenovacao";
import { toast } from "@/hooks/use-toast";
import { addYears, subYears, parseISO } from "date-fns";
import { Timestamp } from "@/lib/localDb";
import { cn, formatarMoeda } from "@/lib/utils";
import { PageContent, PageHeader } from "@/components/app/PageHeader";
import { SegmentedTabs } from "@/components/app/SegmentedTabs";
import { IconAction } from "@/components/app/RowActions";
import { useColecaoAoVivo } from "@/hooks/useColecaoAoVivo";
import type { Certificado, Financeiro, Servico, Sintegra } from "@/types/crm";
import type { Despesa } from "@/types/despesas";

type TipoEvento = "tarefa" | "cobranca" | "certificado" | "sintegra" | "despesa";
type Visao = "mes" | "semana" | "lista";

interface Evento {
  id: string;
  tipo: TipoEvento;
  dia: string; // yyyy-MM-dd
  titulo: string;
  /** Texto curto para o chip da grade (o tipo já aparece pela cor). */
  curto: string;
  detalhe?: string;
  concluida?: boolean;
  atrasada?: boolean;
  tarefa?: Tarefa;
  rota?: string;
  busca?: string;
}

const TIPOS_EVENTO: { tipo: TipoEvento; rotulo: string; quadrado: string; chip: string }[] = [
  { tipo: "tarefa", rotulo: "Tarefas", quadrado: "bg-tone-blue", chip: "bg-chip-blue text-chip-blue-fg" },
  { tipo: "cobranca", rotulo: "Cobranças", quadrado: "bg-tone-amber", chip: "bg-chip-amber text-chip-amber-fg" },
  { tipo: "certificado", rotulo: "Certificados", quadrado: "bg-tone-red", chip: "bg-chip-red text-chip-red-fg" },
  { tipo: "sintegra", rotulo: "Sintegra", quadrado: "bg-tone-green", chip: "bg-chip-green text-chip-green-fg" },
  { tipo: "despesa", rotulo: "Despesas", quadrado: "bg-tone-stone", chip: "bg-chip-neutral text-chip-neutral-fg" },
];
const ESTILO_TIPO = Object.fromEntries(TIPOS_EVENTO.map((t) => [t.tipo, t])) as Record<TipoEvento, (typeof TIPOS_EVENTO)[number]>;

const DIAS_SEMANA = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

const primeiraMaiuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

const diaISO = (d: Date) => format(d, "yyyy-MM-dd");
const dataDoDia = (dia: string) => {
  const [a, m, d] = dia.split("-").map(Number);
  return new Date(a, m - 1, d);
};

export default function Calendario() {
// Dentro da função Calendario, logo após useClientes:
  const { renovacoes, updateRenovacao } = useRenovacao();
  
  const { tarefas, addTarefa, updateTarefa, deleteTarefa, toggleConcluida } = useTarefas();
  const { clientes } = useClientes();
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTarefa, setEditingTarefa] = useState<Tarefa | null>(null);
  const [alertOpen, setAlertOpen] = useState(false);
  const [tarefaParaExcluir, setTarefaParaExcluir] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    titulo: "",
    descricao: "",
    horaInicio: "",
    horaFim: "",
    prioridade: "Média" as "Baixa" | "Média" | "Alta",
    categoria: "",
    clienteId: "",
    tipoCertificado: "", // novo campo
  });
  const [impedirHoraFimRepetidaPF, setImpedirHoraFimRepetidaPF] = useState(false);
  const [impedirHoraFimRepetidaPJ, setImpedirHoraFimRepetidaPJ] = useState(false);

  const [erroValidacao, setErroValidacao] = useState<string | null>(null);

  const tarefasDoDia = useMemo(() => {
    const dateStr = format(selectedDate, "yyyy-MM-dd");
    return tarefas.filter((t) => {
      // Extrai apenas o dia da tarefa, ignorando hora
      const tarefaDia = t.data.slice(0, 10);
      return tarefaDia === dateStr;
    });
  }, [tarefas, selectedDate]);

  const diasComTarefas = useMemo(() => {
    const dias = new Set<string>();
    tarefas.forEach((t) => {
      const date = new Date(t.data);
      dias.add(format(date, "yyyy-MM-dd"));
    });
    return dias;
  }, [tarefas]);

  const handleOpenDialog = (tarefa?: Tarefa) => {
    if (tarefa) {
      setEditingTarefa(tarefa);
      setFormData({
        titulo: tarefa.titulo,
        descricao: tarefa.descricao,
        horaInicio: tarefa.horaInicio || "",
        horaFim: tarefa.horaFim || "",
        prioridade: tarefa.prioridade,
        categoria: tarefa.categoria || "",
        clienteId: tarefa.clienteId || "",
        tipoCertificado: tarefa.tipoCertificado || "",
      });
    } else {
      setEditingTarefa(null);
      setFormData({
        titulo: "",
        descricao: "",
        horaInicio: "",
        horaFim: "",
        prioridade: "Média",
        categoria: "",
        clienteId: "",
        tipoCertificado: "",
      });
    }
    setDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setDialogOpen(false);
    setEditingTarefa(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErroValidacao(null);

    // Validação: impedir hora final repetida se checkbox marcada
    if ((impedirHoraFimRepetidaPF || impedirHoraFimRepetidaPJ) && formData.horaFim) {
      const existeHoraFim = tarefasDoDia.some(
        (t) => t.horaFim === formData.horaFim && (!editingTarefa || t.id !== editingTarefa.id)
      );
      if (existeHoraFim) {
        setErroValidacao("Já existe uma tarefa com essa hora final!");
        return;
      }
    }

    // Validação: hora final não pode ser menor que hora inicial
    if (formData.horaInicio && formData.horaFim && formData.horaFim <= formData.horaInicio) {
      setErroValidacao("A hora final deve ser maior que a hora inicial.");
      return;
    }

    try {
      const clienteSelecionado = clientes.find((c) => c.id === formData.clienteId);
      // Monta o objeto sem campos undefined ou vazios
      const tarefaData: any = {
        titulo: formData.titulo,
        descricao: formData.descricao,
        data: format(selectedDate, "yyyy-MM-dd'T00:00:00"),
        prioridade: formData.prioridade,
        concluida: editingTarefa?.concluida || false,
        ativo: true,
        tipoCertificado: formData.tipoCertificado,
      };
      if (formData.horaInicio) tarefaData.horaInicio = formData.horaInicio;
      if (formData.horaFim) tarefaData.horaFim = formData.horaFim;
      if (formData.categoria) tarefaData.categoria = formData.categoria;
      if (formData.clienteId) tarefaData.clienteId = formData.clienteId;
      if (clienteSelecionado?.nome) tarefaData.clienteNome = clienteSelecionado.nome;

      if (editingTarefa) {
        await updateTarefa(editingTarefa.id, tarefaData);
      } else {
        await addTarefa(tarefaData);
      }

      handleCloseDialog();
    } catch (error) {
      console.error("Erro ao salvar tarefa:", error);
    }
  };

  const handleDelete = (id: string) => {
    setTarefaParaExcluir(id);
    setAlertOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (tarefaParaExcluir) {
      try {
        await deleteTarefa(tarefaParaExcluir);
      } catch (error) {
        console.error("Erro ao excluir tarefa:", error);
      }
      setTarefaParaExcluir(null);
      setAlertOpen(false);
    }
  };

  const getPrioridadeColor = (prioridade: string) => {
    switch (prioridade) {
      case "Alta":
        return "bg-red-500";
      case "Média":
        return "bg-yellow-500";
      case "Baixa":
        return "bg-green-500";
      default:
        return "bg-gray-500";
    }
  };

const handleToggleTarefa = async (tarefa: Tarefa) => {
  const novoEstadoConcluido = !tarefa.concluida;

  try {
    // 1. Atualiza o estado da tarefa atual no banco
    await toggleConcluida(tarefa.id, novoEstadoConcluido);

    const tituloNormalizado = tarefa.titulo?.trim().toUpperCase() || "";
    const ehRenovacao = tituloNormalizado.startsWith("RENOVAÇÃO ANUAL");

    if (ehRenovacao && tarefa.clienteId) {
      const renovacaoVinculada = renovacoes.find((r) => r.clienteId === tarefa.clienteId);

      if (renovacaoVinculada) {
        // CORREÇÃO AQUI: A data base passa a ser o vencimento real da renovação no sistema, 
        // e não a data em que a tarefa foi agendada ou fechada.
        const dataBaseVencimento = parseISO(renovacaoVinculada.dataRenovacao);

        if (novoEstadoConcluido) {
          // --- LÓGICA AO CONCLUIR (MARCAR) ---
          // Joga 1 ano pra frente com base na data de vencimento da renovação
          const dataProximoAno = addYears(dataBaseVencimento, 1);
          const dataFormatadaProximoAno = format(dataProximoAno, "yyyy-MM-dd'T'00:00:00"); 
          const dataNovaRenovacaoStr = format(dataProximoAno, "yyyy-MM-dd");

          // Atualiza Renovação: Status para "Renovado" e Data para o ANO QUE VEM
          await updateRenovacao(renovacaoVinculada.id, {
            status: "Renovado",
            dataRenovacao: dataNovaRenovacaoStr 
          });
          const now = Timestamp.now().toDate().toISOString();


          // Cria a tarefa pendente para o ano seguinte cravada na data de vencimento
          await addTarefa({
            titulo: tarefa.titulo || "",
            descricao: tarefa.descricao || "",
            data: dataFormatadaProximoAno,
            prioridade: tarefa.prioridade || "Média",
            concluida: false,
            ativo: true,
            clienteId: tarefa.clienteId,
            clienteNome: tarefa.clienteNome || "",
            categoria: tarefa.categoria || "",
            horaInicio: tarefa.horaInicio || "08:00",
            horaFim: tarefa.horaFim || "17:00",
            tipoCertificado: tarefa.tipoCertificado || "",
            createdAt: tarefa.createdAt || now,
            updatedAt: tarefa.updatedAt || now
          });

          toast({ title: "Renovação concluída e agendada para o próximo ciclo." });

        } else {
          // --- LÓGICA AO DESMARCAR (VOLTAR ATRÁS) ---
          
          // Se estamos revertendo, a data deve voltar 1 ano em relação ao que está salvo na renovação
          const dataVencimentoAnterior = subYears(dataBaseVencimento, 1);
          const dataParaRetornar = format(dataVencimentoAnterior, "yyyy-MM-dd");

          // 1. Volta o status para "Pendente" e restaura a data correta
          await updateRenovacao(renovacaoVinculada.id, {
            status: "Pendente",
            dataRenovacao: dataParaRetornar
          });

          // 2. Localiza e APAGA a tarefa futura
          // Como a renovação já estava projetada pra frente, procuramos pela dataBaseVencimento
          const dataFuturaBusca = format(dataBaseVencimento, "yyyy-MM-dd");
          const tarefaFutura = tarefas.find(t => 
            t.clienteId === tarefa.clienteId && 
            t.data.startsWith(dataFuturaBusca) &&
            t.titulo === tarefa.titulo &&
            !t.concluida // Garante que estamos apagando a futura pendente
          );

          if (tarefaFutura) {
            await deleteTarefa(tarefaFutura.id);
          }

          toast({ title: "Renovação revertida para pendente." });
        }
      }
    }
  } catch (error) {
    console.error("Erro na sincronização:", error);
    toast({
      title: "Erro na operação",
      description: "Verifique os logs do console.",
      variant: "destructive",
    });
  }
};

  // ===== Visualização (só apresentação) =====
  const [visao, setVisao] = useState<Visao>("mes");
  const [referencia, setReferencia] = useState<Date>(new Date());
  const [tiposVisiveis, setTiposVisiveis] = useState<Record<TipoEvento, boolean>>({
    tarefa: true,
    cobranca: true,
    certificado: true,
    sintegra: true,
    despesa: true,
  });

  // Abrir "Nova tarefa" quando vier do painel
  const location = useLocation();
  const ultimaChave = useRef<string | null>(null);
  useEffect(() => {
    const estado = location.state as { novaTarefa?: boolean } | null;
    if (estado?.novaTarefa && ultimaChave.current !== location.key) {
      ultimaChave.current = location.key;
      setSelectedDate(new Date());
      handleOpenDialog();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);

  // Vencimentos dos outros módulos (somente leitura)
  const financeiros = useColecaoAoVivo<Financeiro>("financeiro");
  const servicos = useColecaoAoVivo<Servico>("servicos");
  const certificados = useColecaoAoVivo<Certificado>("certificados");
  const sintegras = useColecaoAoVivo<Sintegra>("sintegra");
  const despesas = useColecaoAoVivo<Despesa>("despesas");

  const hojeStr = diaISO(new Date());

  const eventos = useMemo(() => {
    const lista: Evento[] = [];
    tarefas.forEach((t) => {
      const dia = (t.data || "").slice(0, 10);
      if (!dia) return;
      lista.push({
        id: `t-${t.id}`,
        tipo: "tarefa",
        dia,
        titulo: t.titulo,
        curto: t.titulo,
        detalhe: t.clienteNome,
        concluida: t.concluida,
        atrasada: !t.concluida && dia < hojeStr,
        tarefa: t,
      });
    });
    financeiros
      .filter((f) => f.status !== "Pago" && f.dataVencimento)
      .forEach((f) =>
        lista.push({
          id: `f-${f.id}`,
          tipo: "cobranca",
          dia: f.dataVencimento.slice(0, 10),
          titulo: `Mensalidade · ${f.clienteNome}`,
          curto: f.clienteNome,
          detalhe: formatarMoeda(Number(f.valorMensalidade) || 0),
          rota: "/financeiro",
          busca: f.clienteNome,
        }),
      );
    servicos
      .filter((s) => s.dataVencimento && !financeiros.some((f) => f.servicoId === s.id && f.status === "Pago"))
      .forEach((s) =>
        lista.push({
          id: `s-${s.id}`,
          tipo: "cobranca",
          dia: s.dataVencimento.slice(0, 10),
          titulo: `Serviço · ${s.clienteNome}`,
          curto: s.clienteNome,
          detalhe: formatarMoeda(Number(s.valorMensalidade) || 0),
          rota: "/servicos",
          busca: s.clienteNome,
        }),
      );
    renovacoes
      .filter((r) => (r.status === "Pendente" || r.status === "Avisado" || r.status === "Em Negociação") && r.dataRenovacao)
      .forEach((r) =>
        lista.push({
          id: `r-${r.id}`,
          tipo: "cobranca",
          dia: r.dataRenovacao.slice(0, 10),
          titulo: `Renovação · ${r.clienteNome}`,
          curto: r.clienteNome,
          detalhe: formatarMoeda(r.valorRenovacao),
          rota: "/renovacao",
          busca: r.clienteNome,
        }),
      );
    certificados
      .filter((c) => c.status !== "Renovado" && c.dataVencimento)
      .forEach((c) =>
        lista.push({
          id: `c-${c.id}`,
          tipo: "certificado",
          dia: c.dataVencimento.slice(0, 10),
          titulo: `Certificado ${c.tipoCertificado ?? ""} · ${c.clienteNome}`.replace("  ", " "),
          curto: c.clienteNome,
          rota: "/certificados",
          busca: c.clienteNome,
        }),
      );
    sintegras
      .filter((s) => s.status !== "Concluído" && s.dataPrazo)
      .forEach((s) =>
        lista.push({
          id: `g-${s.id}`,
          tipo: "sintegra",
          dia: s.dataPrazo.slice(0, 10),
          titulo: `Sintegra · ${s.clienteNome}`,
          curto: s.clienteNome,
          rota: "/sintegra",
          busca: s.clienteNome,
        }),
      );
    despesas
      .filter((d) => !d.pago && d.data)
      .forEach((d) =>
        lista.push({
          id: `d-${d.id}`,
          tipo: "despesa",
          dia: d.data.slice(0, 10),
          titulo: d.descricao,
          curto: d.descricao,
          detalhe: formatarMoeda(d.valor),
          rota: "/despesas",
          busca: d.descricao,
        }),
      );
    return lista.sort((a, b) =>
      a.dia === b.dia
        ? (a.tarefa?.horaInicio || "99").localeCompare(b.tarefa?.horaInicio || "99")
        : a.dia.localeCompare(b.dia),
    );
  }, [tarefas, financeiros, servicos, renovacoes, certificados, sintegras, despesas, hojeStr]);

  const eventosVisiveis = useMemo(() => eventos.filter((e) => tiposVisiveis[e.tipo]), [eventos, tiposVisiveis]);

  const eventosPorDia = useMemo(() => {
    const mapa = new Map<string, Evento[]>();
    eventosVisiveis.forEach((e) => {
      const lista = mapa.get(e.dia) ?? [];
      lista.push(e);
      mapa.set(e.dia, lista);
    });
    return mapa;
  }, [eventosVisiveis]);

  // Intervalo exibido
  const diasExibidos = useMemo(() => {
    const inicio =
      visao === "semana" ? startOfWeek(referencia, { weekStartsOn: 1 }) : startOfWeek(startOfMonth(referencia), { weekStartsOn: 1 });
    const fim =
      visao === "semana" ? endOfWeek(referencia, { weekStartsOn: 1 }) : endOfWeek(endOfMonth(referencia), { weekStartsOn: 1 });
    const dias: Date[] = [];
    for (let d = inicio; d <= fim; d = addDays(d, 1)) dias.push(d);
    return dias;
  }, [referencia, visao]);

  const tituloPeriodo =
    visao === "semana"
      ? `${format(diasExibidos[0], "d MMM", { locale: pt })} – ${format(diasExibidos[6], "d MMM yyyy", { locale: pt })}`
      : format(referencia, "MMMM yyyy", { locale: pt });

  const navegar = (delta: number) => {
    setReferencia((r) => (visao === "semana" ? addWeeks(r, delta) : addMonths(r, delta)));
  };

  const irParaHoje = () => {
    const agora = new Date();
    setReferencia(agora);
    setSelectedDate(agora);
  };

  const selecionarDia = (d: Date) => {
    setSelectedDate(d);
    if (visao !== "semana" && !isSameMonth(d, referencia)) setReferencia(d);
  };

  const selecionadoStr = diaISO(selectedDate);
  const eventosDoSelecionado = eventosPorDia.get(selecionadoStr) ?? [];
  const tarefasDoSelecionado = eventosDoSelecionado.filter((e) => e.tipo === "tarefa");
  const vencimentosDoSelecionado = eventosDoSelecionado.filter((e) => e.tipo !== "tarefa");

  const proximos7 = useMemo(() => {
    const limite = diaISO(addDays(new Date(), 7));
    return eventosVisiveis.filter((e) => e.dia > hojeStr && e.dia <= limite && !e.concluida);
  }, [eventosVisiveis, hojeStr]);

  const eventosDoMesLista = useMemo(() => {
    const mes = format(referencia, "yyyy-MM");
    return eventosVisiveis.filter((e) => e.dia.startsWith(mes));
  }, [eventosVisiveis, referencia]);

  const editarTarefa = (t: Tarefa) => {
    setSelectedDate(dataDoDia(t.data.slice(0, 10)));
    handleOpenDialog(t);
  };

  const novaTarefaNoDia = () => handleOpenDialog();

  const chipDoEvento = (e: Evento) =>
    cn(
      ESTILO_TIPO[e.tipo].chip,
      e.tipo === "tarefa" && e.atrasada && "bg-chip-red text-chip-red-fg",
      e.concluida && "bg-transparent text-muted-foreground line-through",
    );

  return (
    <Layout>
      <PageContent>
        <PageHeader
          title="Calendário"
          subtitle="Tarefas do escritório e vencimentos de todos os módulos"
          actions={
            <Button onClick={novaTarefaNoDia}>
              <Plus />
              Nova tarefa
            </Button>
          }
        />

        {/* Barra de navegação */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <div className="flex items-center gap-1">
            <IconAction icon={ChevronLeft} label={visao === "semana" ? "Semana anterior" : "Mês anterior"} onClick={() => navegar(-1)} className="border bg-card" />
            <IconAction icon={ChevronRight} label={visao === "semana" ? "Próxima semana" : "Próximo mês"} onClick={() => navegar(1)} className="border bg-card" />
            <h2 className="ml-2 min-w-[150px] text-[17px] font-bold capitalize" aria-live="polite">
              {tituloPeriodo}
            </h2>
            <Button variant="outline" size="sm" onClick={irParaHoje}>
              Hoje
            </Button>
          </div>
          <SegmentedTabs
            ariaLabel="Visualização"
            options={[
              { value: "mes", label: "Mês" },
              { value: "semana", label: "Semana" },
              { value: "lista", label: "Lista" },
            ]}
            value={visao}
            onChange={(v) => {
              setVisao(v as Visao);
              setReferencia(selectedDate);
            }}
          />
          <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] lg:ml-auto">
            <legend className="sr-only">Mostrar no calendário</legend>
            {TIPOS_EVENTO.map((t) => (
              <label key={t.tipo} className="flex cursor-pointer items-center gap-1.5">
                <Checkbox
                  checked={tiposVisiveis[t.tipo]}
                  onCheckedChange={(v) => setTiposVisiveis((prev) => ({ ...prev, [t.tipo]: v === true }))}
                />
                <span aria-hidden="true" className={cn("h-2.5 w-2.5 rounded-sm", t.quadrado)} />
                {t.rotulo}
              </label>
            ))}
          </fieldset>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
          {/* Área principal */}
          {visao === "lista" ? (
            <section aria-label="Lista do mês" className="overflow-hidden rounded-lg border bg-card">
              {eventosDoMesLista.length === 0 ? (
                <p className="px-5 py-10 text-center text-muted-foreground">Nada neste mês com os filtros escolhidos.</p>
              ) : (
                <ol className="divide-y divide-divider">
                  {Array.from(new Set(eventosDoMesLista.map((e) => e.dia))).map((dia) => (
                    <li key={dia} className="grid gap-3 px-5 py-3 sm:grid-cols-[120px_1fr]">
                      <button
                        type="button"
                        onClick={() => setSelectedDate(dataDoDia(dia))}
                        className={cn("text-left text-[13px]", dia === hojeStr && "font-bold text-primary-border")}
                      >
                        <span className="font-semibold">{primeiraMaiuscula(format(dataDoDia(dia), "EEE, d MMM", { locale: pt }))}</span>
                      </button>
                      <ul className="flex flex-col gap-1.5">
                        {eventosDoMesLista
                          .filter((e) => e.dia === dia)
                          .map((e) => (
                            <li key={e.id} className="flex items-center gap-2 text-[13px]">
                              <span aria-hidden="true" className={cn("h-2.5 w-2.5 shrink-0 rounded-sm", ESTILO_TIPO[e.tipo].quadrado)} />
                              {e.tarefa?.horaInicio && <span className="w-11 shrink-0 tabular-nums text-muted-foreground">{e.tarefa.horaInicio}</span>}
                              <span className={cn("min-w-0 flex-1 truncate", e.concluida && "text-muted-foreground line-through")}>{e.titulo}</span>
                              {e.detalhe && <span className="shrink-0 tabular-nums text-muted-foreground">{e.detalhe}</span>}
                            </li>
                          ))}
                      </ul>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          ) : (
            <section aria-label={visao === "mes" ? "Mês" : "Semana"} className="overflow-hidden rounded-lg border bg-card">
              <div className="grid grid-cols-[repeat(7,minmax(0,1fr))] border-b bg-subtle">
                {DIAS_SEMANA.map((d) => (
                  <div key={d} className="px-2 py-2 text-xs font-semibold text-muted-foreground">
                    {d}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-[repeat(7,minmax(0,1fr))]">
                {diasExibidos.map((d, i) => {
                  const dia = diaISO(d);
                  const doDia = eventosPorDia.get(dia) ?? [];
                  const ehHoje = dia === hojeStr;
                  const selecionado = dia === selecionadoStr;
                  const foraDoMes = visao === "mes" && !isSameMonth(d, referencia);
                  const limite = visao === "mes" ? 3 : 50;
                  return (
                    <button
                      key={dia}
                      type="button"
                      onClick={() => selecionarDia(d)}
                      aria-label={`${format(d, "EEEE, d 'de' MMMM", { locale: pt })}: ${doDia.length} ${doDia.length === 1 ? "item" : "itens"}`}
                      aria-pressed={selecionado}
                      className={cn(
                        "flex flex-col items-stretch gap-1 border-divider p-1.5 text-left align-top transition-colors hover:bg-row-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                        visao === "mes" ? "min-h-[112px]" : "min-h-[360px]",
                        i % 7 !== 6 && "border-r",
                        i < diasExibidos.length - 7 && "border-b",
                        foraDoMes && "bg-subtle/60",
                        selecionado && "bg-row-hover ring-2 ring-inset ring-foreground/15",
                      )}
                    >
                      <span
                        className={cn(
                          "inline-flex h-6 w-6 items-center justify-center self-start rounded-full text-xs font-semibold tabular-nums",
                          foraDoMes && "text-muted-foreground/60",
                          ehHoje && "bg-primary text-primary-foreground",
                        )}
                      >
                        {format(d, "d")}
                      </span>
                      {doDia.slice(0, limite).map((e) => (
                        <span
                          key={e.id}
                          title={`${ESTILO_TIPO[e.tipo].rotulo}: ${e.titulo}${e.detalhe ? ` — ${e.detalhe}` : ""}`}
                          className={cn("block truncate rounded px-1.5 py-0.5 text-[11px] font-medium leading-4", chipDoEvento(e))}
                        >
                          {e.tarefa?.horaInicio && <span className="tabular-nums">{e.tarefa.horaInicio} </span>}
                          {e.curto}
                        </span>
                      ))}
                      {doDia.length > limite && (
                        <span className="px-1.5 text-[11px] font-semibold text-muted-foreground">+{doDia.length - limite} mais</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Lateral */}
          <div className="flex flex-col gap-4">
            <section aria-labelledby="titulo-dia" className="rounded-lg border bg-card">
              <div className="px-5 pb-2 pt-4">
                <h2 id="titulo-dia" className="text-[15px] font-bold">
                  {primeiraMaiuscula(format(selectedDate, "EEEE, d 'de' MMMM", { locale: pt }))}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {tarefasDoSelecionado.length} {tarefasDoSelecionado.length === 1 ? "tarefa" : "tarefas"}
                  {vencimentosDoSelecionado.length > 0 &&
                    ` · ${vencimentosDoSelecionado.length} ${vencimentosDoSelecionado.length === 1 ? "vencimento" : "vencimentos"}`}
                </p>
              </div>

              {tarefasDoSelecionado.length === 0 ? (
                <p className="px-5 pb-3 text-[13px] text-muted-foreground">
                  {tiposVisiveis.tarefa ? "Nenhuma tarefa neste dia." : "Tarefas ocultas pelo filtro."}
                </p>
              ) : (
                <ul className="divide-y divide-divider border-y border-divider">
                  {tarefasDoSelecionado.map((e) => {
                    const t = e.tarefa as Tarefa;
                    return (
                      <li key={e.id} className="flex items-start gap-3 px-5 py-2.5 text-[13px]">
                        <Checkbox
                          className="mt-0.5"
                          checked={t.concluida}
                          onCheckedChange={() => handleToggleTarefa(t)}
                          aria-label={t.concluida ? `Reabrir ${t.titulo}` : `Concluir ${t.titulo}`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className={cn("font-semibold", t.concluida && "text-muted-foreground line-through")}>{t.titulo}</div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                            {(t.horaInicio || t.horaFim) && (
                              <span className="tabular-nums">
                                {t.horaInicio || "00:00"}–{t.horaFim || "23:59"}
                              </span>
                            )}
                            {t.categoria && <span className="rounded bg-chip-neutral px-1.5 py-px font-semibold text-chip-neutral-fg">{t.categoria}</span>}
                            <span
                              className={cn(
                                "rounded px-1.5 py-px font-semibold",
                                t.prioridade === "Alta" ? "bg-chip-red text-chip-red-fg" : t.prioridade === "Baixa" ? "bg-chip-green text-chip-green-fg" : "bg-chip-amber text-chip-amber-fg",
                              )}
                            >
                              {t.prioridade}
                            </span>
                            {t.clienteNome && <span className="truncate">{t.clienteNome}</span>}
                          </div>
                          {t.descricao && <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">{t.descricao}</p>}
                        </div>
                        <div className="-mr-2 flex shrink-0">
                          <IconAction icon={Pencil} label={`Editar ${t.titulo}`} onClick={() => editarTarefa(t)} />
                          <IconAction icon={Trash2} label={`Excluir ${t.titulo}`} tom="perigo" onClick={() => handleDelete(t.id)} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {vencimentosDoSelecionado.length > 0 && (
                <ul className="border-b border-divider px-5 py-2">
                  {vencimentosDoSelecionado.map((e) => (
                    <li key={e.id} className="flex items-center gap-2 py-1.5 text-[13px]">
                      <span aria-hidden="true" className={cn("h-2.5 w-2.5 shrink-0 rounded-sm", ESTILO_TIPO[e.tipo].quadrado)} />
                      <span className="min-w-0 flex-1 truncate">{e.titulo}</span>
                      {e.rota && (
                        <Link to={e.rota} state={{ busca: e.busca }} className="shrink-0 font-semibold text-link underline-offset-2 hover:underline">
                          Abrir
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              <div className="px-5 py-3">
                <Button className="w-full" onClick={novaTarefaNoDia}>
                  <Plus />
                  Nova tarefa
                </Button>
              </div>
            </section>

            <section aria-labelledby="titulo-proximos" className="rounded-lg border bg-card">
              <div className="px-5 pb-2 pt-4">
                <h2 id="titulo-proximos" className="text-[15px] font-bold">
                  Próximos 7 dias
                </h2>
              </div>
              {proximos7.length === 0 ? (
                <p className="px-5 pb-4 text-[13px] text-muted-foreground">Nada programado.</p>
              ) : (
                <ul className="divide-y divide-divider border-t border-divider">
                  {proximos7.map((e) => (
                    <li key={e.id}>
                      <button
                        type="button"
                        onClick={() => selecionarDia(dataDoDia(e.dia))}
                        className="flex w-full items-center gap-2.5 px-5 py-2 text-left text-[13px] transition-colors hover:bg-row-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                      >
                        <span className="w-[72px] shrink-0 whitespace-nowrap tabular-nums">
                          <span className="font-semibold">{format(dataDoDia(e.dia), "dd/MM")}</span>{" "}
                          <span className="text-xs text-muted-foreground">{format(dataDoDia(e.dia), "EEEEEE", { locale: pt })}</span>
                        </span>
                        <span aria-hidden="true" className={cn("h-2.5 w-2.5 shrink-0 rounded-sm", ESTILO_TIPO[e.tipo].quadrado)} />
                        <span className="min-w-0 flex-1 truncate">{e.titulo}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      </PageContent>

      {/* Confirmação de exclusão */}
      <AlertDialog
        open={alertOpen}
        onOpenChange={(open) => {
          setAlertOpen(open);
          if (!open) setTarefaParaExcluir(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir tarefa</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir esta tarefa? Esta ação não poderá ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="border-transparent bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                handleConfirmDelete();
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Dialog para adicionar/editar tarefa */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-[520px]" onCloseAutoFocus={(e) => e.preventDefault()}>
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>{editingTarefa ? "Editar tarefa" : "Nova tarefa"}</DialogTitle>
              <DialogDescription>
                {primeiraMaiuscula(format(selectedDate, "EEEE, dd/MM/yyyy", { locale: pt }))}
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="titulo">Título *</Label>
                <Input
                  id="titulo"
                  value={formData.titulo}
                  onChange={(e) => setFormData({ ...formData, titulo: e.target.value })}
                  required
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="descricao">Descrição</Label>
                <Textarea
                  id="descricao"
                  value={formData.descricao}
                  onChange={(e) => setFormData({ ...formData, descricao: e.target.value })}
                  rows={3}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="horaInicio">Hora início</Label>
                  <Input
                    id="horaInicio"
                    type="time"
                    value={formData.horaInicio}
                    onChange={(e) => setFormData({ ...formData, horaInicio: e.target.value })}
                  />
                </div>

                <div className="grid gap-2">
                  <Label htmlFor="horaFim">Hora fim</Label>
                  <Input
                    id="horaFim"
                    type="time"
                    value={formData.horaFim}
                    onChange={(e) => setFormData({ ...formData, horaFim: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="prioridade">Prioridade</Label>
                <Select
                  value={formData.prioridade}
                  onValueChange={(value: "Baixa" | "Média" | "Alta") => setFormData({ ...formData, prioridade: value })}
                >
                  <SelectTrigger id="prioridade">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Baixa">Baixa</SelectItem>
                    <SelectItem value="Média">Média</SelectItem>
                    <SelectItem value="Alta">Alta</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Checkbox para impedir hora final repetida */}
              <fieldset className="rounded-md border bg-subtle px-3 py-2.5">
                <legend className="sr-only">Impedir hora final repetida</legend>
                <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="impedirHoraFimRepetidaPF"
                      checked={impedirHoraFimRepetidaPF}
                      onCheckedChange={(checked) => setImpedirHoraFimRepetidaPF(!!checked)}
                    />
                    <Label htmlFor="impedirHoraFimRepetidaPF">Certificado PF A1</Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="impedirHoraFimRepetidaPJ"
                      checked={impedirHoraFimRepetidaPJ}
                      onCheckedChange={(checked) => setImpedirHoraFimRepetidaPJ(!!checked)}
                    />
                    <Label htmlFor="impedirHoraFimRepetidaPJ">Certificado PJ A1</Label>
                  </div>
                </div>
              </fieldset>
              {erroValidacao && (
                <p role="alert" className="text-sm font-semibold text-danger">
                  {erroValidacao}
                </p>
              )}

              <div className="grid gap-2">
                <Label htmlFor="categoria">Categoria</Label>
                <Input
                  id="categoria"
                  value={formData.categoria}
                  onChange={(e) => setFormData({ ...formData, categoria: e.target.value })}
                  placeholder="Ex: Reunião, Entrega, Análise…"
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="cliente">Cliente</Label>
                <SelectClienteComBusca
                  clientes={clientes.filter((c) => c.ativo)}
                  value={formData.clienteId}
                  onValueChange={(value) => setFormData({ ...formData, clienteId: value })}
                  placeholder="Selecione um cliente (opcional)"
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={handleCloseDialog}>
                Cancelar
              </Button>
              <Button type="submit">{editingTarefa ? "Salvar" : "Adicionar"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Layout>
  );
}
