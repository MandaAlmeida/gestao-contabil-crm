import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { useClientes } from "@/hooks/useClientes";
import { useFinanceiro } from "@/hooks/useFinanceiro";
import { useServicos } from "@/hooks/useServicos";
import { useCertificados } from "@/hooks/useCertificados";
import { useSintegra } from "@/hooks/useSintegra";
import { useRenovacao } from "@/hooks/useRenovacao";
import { useTarefas } from "@/hooks/useTarefas";
import { cn, formatarMoeda } from "@/lib/utils";
import { normalizarFinanceiros } from "@/lib/financeiro";
import { Plus, CalendarDays } from "lucide-react";
import { PageContent, PageHeader } from "@/components/app/PageHeader";
import { StatStrip } from "@/components/app/StatStrip";
import { SegmentedTabs } from "@/components/app/SegmentedTabs";
import { FilterSelect } from "@/components/app/FilterField";
import { EmptyRow, ListScroll, Td, Th, Tr } from "@/components/app/ListTable";
import { CLASSE_TOM_PRAZO, diaMes, diaSemanaCurto, diasAte, hojeISO, textoFaltam, tomPrazo } from "@/lib/prazo";

type TipoVencimento = "mensalidade" | "servico" | "renovacao" | "certificado" | "sintegra";
type AbaVencimento = "todos" | "cobrancas" | "certificados" | "sintegra";

interface Vencimento {
  id: string;
  tipo: TipoVencimento;
  data: string;
  dias: number;
  cliente: string;
  valor: number | null;
}

const TIPOS: Record<TipoVencimento, { rotulo: string; cor: string; acao: string; rota: string }> = {
  mensalidade: { rotulo: "Mensalidade", cor: "bg-tone-amber", acao: "Dar baixa", rota: "/financeiro" },
  servico: { rotulo: "Serviço", cor: "bg-tone-violet", acao: "Abrir", rota: "/servicos" },
  renovacao: { rotulo: "Renovação", cor: "bg-tone-blue", acao: "Renovar", rota: "/renovacao" },
  certificado: { rotulo: "Certificado", cor: "bg-tone-red", acao: "Renovar", rota: "/certificados" },
  sintegra: { rotulo: "Sintegra", cor: "bg-tone-green", acao: "Concluir", rota: "/sintegra" },
};

const JANELA_DIAS = 30;

export default function DashboardClientes() {
  const navigate = useNavigate();
  const { clientes } = useClientes();
  const { financeiros: financeirosRaw } = useFinanceiro();
  const { servicos: servicosRaw } = useServicos();
  const { certificados } = useCertificados();

  const financeiros = financeirosRaw;
  const { sintegras } = useSintegra();
  const { renovacoes } = useRenovacao();
  const { tarefas } = useTarefas();
  const [responsavelSelecionado, setResponsavelSelecionado] = useState<string>("todos");
  const [abaVencimentos, setAbaVencimentos] = useState<AbaVencimento>("todos");

  const financeirosNormalizados = useMemo(() => normalizarFinanceiros(financeirosRaw), [financeirosRaw]);

  const responsaveisDisponiveis = useMemo(
    () => Array.from(new Set(clientes.map((cliente) => cliente.responsavel))).sort(),
    [clientes],
  );

  const clientesFiltrados =
    responsavelSelecionado === "todos"
      ? clientes
      : clientes.filter((cliente) => cliente.responsavel === responsavelSelecionado);

  const totaisTipoCliente = useMemo(() => {
    return clientesFiltrados.reduce(
      (acc, cliente) => {
        if (cliente.isFiscal) acc.fiscal += 1;
        if (cliente.isGerencial) acc.gerencial += 1;
        return acc;
      },
      { fiscal: 0, gerencial: 0 },
    );
  }, [clientesFiltrados]);

  const clienteIdsFiltrados = new Set(clientesFiltrados.map((cliente) => cliente.id));

  const financeirosFiltrados = financeirosNormalizados.filter((financeiro) =>
    clienteIdsFiltrados.has(financeiro.clienteId),
  );

  const certificadosFiltrados = certificados.filter((certificado) => clienteIdsFiltrados.has(certificado.clienteId));

  const renovacoesFiltradas = renovacoes.filter((renovacao) => clienteIdsFiltrados.has(renovacao.clienteId));

  // Serviços filtrados da mesma forma que a página de Serviços: pelo responsável do serviço
  const servicosFiltrados = servicosRaw.filter((servico) => {
    return responsavelSelecionado === "todos" || servico.responsavel === responsavelSelecionado;
  });

  const totaisMensalidades = financeirosFiltrados.reduce(
    (acc, f) => {
      if (f.status === "Pago") acc.recebidas += f.valorMensalidade;
      else acc.aReceber += f.valorMensalidade;
      return acc;
    },
    { recebidas: 0, aReceber: 0 },
  );

  // Serviços não têm status de pagamento próprio: o pagamento fica no financeiro vinculado
  const servicoEstaPago = (servicoId: string) => financeiros.some((f) => f.servicoId === servicoId && f.status === "Pago");

  const totaisServicos = servicosFiltrados.reduce(
    (acc, s) => {
      if (servicoEstaPago(s.id)) acc.recebidas += s.valorMensalidade;
      else acc.aReceber += s.valorMensalidade;
      return acc;
    },
    { recebidas: 0, aReceber: 0 },
  );

  const servicosEmAberto = servicosFiltrados.filter((s) => !servicoEstaPago(s.id)).length;

  const certificadosVencendo = certificadosFiltrados.filter((cert) => {
    const dataVencimento = new Date(cert.dataVencimento);
    const hoje = new Date();
    hoje.setHours(hoje.getHours() - 3); // Horário brasileiro
    const diff = Math.ceil((dataVencimento.getTime() - hoje.getTime()) / (1000 * 60 * 60 * 24));
    return diff <= 30 && diff >= 0;
  }).length;

  const sintegrasPendentes = sintegras.filter((s) => s.status === "Pendente").length;

  const totaisRenovacoes = renovacoesFiltradas.reduce(
    (acc, r) => {
      if (r.status === "Renovado") {
        acc.recebidas += r.valorRenovacao;
      } else if (
        r.status === "Pendente" ||
        r.status === "Avisado" ||
        r.status === "Em Negociação" ||
        r.status === "Parcelado"
      ) {
        acc.aReceber += r.valorRenovacao;
        acc.emAberto += 1;
      }
      return acc;
    },
    { recebidas: 0, aReceber: 0, emAberto: 0 },
  );

  const financeirosEmAberto = financeirosNormalizados.filter((f) => f.status !== "Pago").length;

  const totalRecebidos = financeirosNormalizados.filter((f) => f.status === "Pago").length;
  const totalAVencer = financeirosNormalizados.filter((f) => f.status === "Pendente").length;
  const totalVencidos = financeirosNormalizados.filter((f) => f.status === "Vencido").length;

  // A receber no mês corrente: mensalidades e serviços em aberto com vencimento neste mês
  const mesAtual = hojeISO().slice(0, 7);
  const aReceberNoMes =
    financeirosFiltrados
      .filter((f) => f.status !== "Pago" && (f.dataVencimento || "").startsWith(mesAtual))
      .reduce((acc, f) => acc + (f.valorMensalidade || 0), 0) +
    servicosFiltrados
      .filter((s) => !servicoEstaPago(s.id) && (s.dataVencimento || "").startsWith(mesAtual))
      .reduce((acc, s) => acc + (s.valorMensalidade || 0), 0);

  // Próximos vencimentos (e atrasados) de todos os módulos, até 30 dias à frente
  const vencimentos = useMemo(() => {
    const lista: Vencimento[] = [];
    const incluir = (v: Omit<Vencimento, "dias">) => {
      const dias = diasAte(v.data);
      if (dias === null || dias > JANELA_DIAS) return;
      lista.push({ ...v, dias });
    };

    financeirosFiltrados
      .filter((f) => f.status !== "Pago")
      .forEach((f) =>
        incluir({ id: `f-${f.id}`, tipo: "mensalidade", data: f.dataVencimento, cliente: f.clienteNome, valor: f.valorMensalidade }),
      );
    servicosFiltrados
      .filter((s) => !servicoEstaPago(s.id))
      .forEach((s) =>
        incluir({ id: `s-${s.id}`, tipo: "servico", data: s.dataVencimento, cliente: s.clienteNome, valor: s.valorMensalidade }),
      );
    renovacoesFiltradas
      .filter((r) => r.status === "Pendente" || r.status === "Avisado" || r.status === "Em Negociação")
      .forEach((r) =>
        incluir({ id: `r-${r.id}`, tipo: "renovacao", data: r.dataRenovacao, cliente: r.clienteNome, valor: r.valorRenovacao }),
      );
    certificadosFiltrados
      .filter((c) => c.status !== "Renovado")
      .forEach((c) => incluir({ id: `c-${c.id}`, tipo: "certificado", data: c.dataVencimento, cliente: c.clienteNome, valor: null }));
    sintegras
      .filter((s) => s.status !== "Concluído" && (responsavelSelecionado === "todos" || clienteIdsFiltrados.has(s.clienteId)))
      .forEach((s) => incluir({ id: `g-${s.id}`, tipo: "sintegra", data: s.dataPrazo, cliente: s.clienteNome, valor: null }));

    return lista.sort((a, b) => a.dias - b.dias || a.cliente.localeCompare(b.cliente, "pt-BR"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [financeirosNormalizados, servicosRaw, renovacoes, certificados, sintegras, financeiros, clientes, responsavelSelecionado]);

  const grupoDaAba = (tipo: TipoVencimento): AbaVencimento =>
    tipo === "certificado" ? "certificados" : tipo === "sintegra" ? "sintegra" : "cobrancas";

  const contagemAbas = {
    todos: vencimentos.length,
    cobrancas: vencimentos.filter((v) => grupoDaAba(v.tipo) === "cobrancas").length,
    certificados: vencimentos.filter((v) => v.tipo === "certificado").length,
    sintegra: vencimentos.filter((v) => v.tipo === "sintegra").length,
  };

  const vencimentosDaAba =
    abaVencimentos === "todos" ? vencimentos : vencimentos.filter((v) => grupoDaAba(v.tipo) === abaVencimentos);

  // Tarefas de hoje (do calendário)
  const hoje = hojeISO();
  const tarefasDeHoje = tarefas
    .filter((t) => (t.data || "").slice(0, 10) === hoje)
    .sort((a, b) => (a.horaInicio || "").localeCompare(b.horaInicio || ""));

  const estadoResponsavel = responsavelSelecionado === "todos" ? undefined : { responsavelFilter: responsavelSelecionado };
  const nomeMes = new Date().toLocaleString("pt-BR", { month: "long" });
  const dataHoje = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });

  const totalPagamentos = totalRecebidos + totalAVencer + totalVencidos;
  const pagamentos = [
    { rotulo: "Pagos", valor: totalRecebidos, status: "Pago", cor: "bg-tone-green" },
    { rotulo: "Pendentes", valor: totalAVencer, status: "Pendente", cor: "bg-tone-amber" },
    { rotulo: "Vencidos", valor: totalVencidos, status: "Vencido", cor: "bg-tone-red" },
  ];

  return (
    <Layout>
      <PageContent>
        <PageHeader
          title="Visão de clientes"
          subtitle={`Hoje é ${dataHoje}`}
          actions={
            <>
              <FilterSelect
                label="Responsável"
                value={responsavelSelecionado}
                onChange={setResponsavelSelecionado}
                options={[
                  { value: "todos", label: "Todos" },
                  ...responsaveisDisponiveis.map((r) => ({ value: r, label: r })),
                ]}
              />
              <Button onClick={() => navigate("/clientes")}>
                <Plus />
                Novo cliente
              </Button>
            </>
          }
        />

        <StatStrip
          items={[
            {
              label: "A receber no mês",
              value: formatarMoeda(aReceberNoMes),
              tom: "atencao",
              sub: `Vence em ${nomeMes}`,
              title: "Mensalidades e serviços em aberto com vencimento neste mês",
              to: "/financeiro",
              state: estadoResponsavel,
            },
            {
              label: "Mensalidades",
              value: formatarMoeda(totaisMensalidades.recebidas + totaisMensalidades.aReceber),
              sub: `${financeirosEmAberto} em aberto`,
              title: `A receber: ${formatarMoeda(totaisMensalidades.aReceber)}`,
              to: "/financeiro",
              state: estadoResponsavel,
            },
            {
              label: "Serviços",
              value: formatarMoeda(totaisServicos.recebidas + totaisServicos.aReceber),
              sub: `${servicosEmAberto} em aberto`,
              title: `A receber: ${formatarMoeda(totaisServicos.aReceber)}`,
              to: "/servicos",
              state: estadoResponsavel,
            },
            {
              label: "Renovações",
              value: formatarMoeda(totaisRenovacoes.recebidas + totaisRenovacoes.aReceber),
              sub: `${totaisRenovacoes.emAberto} em aberto`,
              title: `A receber: ${formatarMoeda(totaisRenovacoes.aReceber)}`,
              to: "/renovacao",
              state: estadoResponsavel,
            },
            {
              label: "Clientes",
              value: clientesFiltrados.length,
              sub: `Fiscal ${totaisTipoCliente.fiscal} · Gerencial ${totaisTipoCliente.gerencial}`,
              to: "/clientes",
              state: estadoResponsavel,
            },
            {
              label: "Certificados a vencer",
              value: certificadosVencendo,
              tom: certificadosVencendo > 0 ? "negativo" : "padrao",
              sub: "Próximos 30 dias",
              to: "/certificados",
              state: estadoResponsavel,
            },
            {
              label: "Sintegra pendente",
              value: sintegrasPendentes,
              tom: sintegrasPendentes > 0 ? "atencao" : "padrao",
              sub: `${sintegras.length - sintegrasPendentes} de ${sintegras.length} concluídos`,
              to: "/sintegra",
              state: estadoResponsavel,
            },
          ]}
        />

        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
          {/* Próximos vencimentos */}
          <section aria-labelledby="titulo-vencimentos" className="overflow-hidden rounded-lg border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-3 pt-4">
              <div>
                <h2 id="titulo-vencimentos" className="text-[15px] font-bold">
                  Próximos vencimentos
                </h2>
                <p className="text-xs text-muted-foreground">Atrasados e próximos {JANELA_DIAS} dias, de todos os módulos</p>
              </div>
              <SegmentedTabs
                ariaLabel="Tipo de vencimento"
                options={[
                  { value: "todos", label: "Todos", count: contagemAbas.todos },
                  { value: "cobrancas", label: "Cobranças", count: contagemAbas.cobrancas },
                  { value: "certificados", label: "Certificados", count: contagemAbas.certificados },
                  { value: "sintegra", label: "Sintegra", count: contagemAbas.sintegra },
                ]}
                value={abaVencimentos}
                onChange={(v) => setAbaVencimentos(v as AbaVencimento)}
              />
            </div>
            <ListScroll minWidth={640}>
              <thead>
                <tr>
                  <Th className="pl-5">Data</Th>
                  <Th>Faltam</Th>
                  <Th>Tipo</Th>
                  <Th>Cliente</Th>
                  <Th align="right">Valor</Th>
                  <Th align="right" className="pr-5">
                    <span className="sr-only">Ação</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {vencimentosDaAba.map((v) => {
                  const tipo = TIPOS[v.tipo];
                  return (
                    <Tr key={v.id}>
                      <Td className="whitespace-nowrap pl-5 tabular-nums">
                        <span className="font-semibold">{diaMes(v.data)}</span>{" "}
                        <span className="text-xs text-muted-foreground">{diaSemanaCurto(v.data)}</span>
                      </Td>
                      <Td className={cn("whitespace-nowrap text-[13px] tabular-nums", CLASSE_TOM_PRAZO[tomPrazo(v.dias)])}>
                        {textoFaltam(v.dias)}
                      </Td>
                      <Td className="whitespace-nowrap">
                        <span className="inline-flex items-center gap-2 text-[13px]">
                          <span aria-hidden="true" className={cn("h-2.5 w-2.5 rounded-sm", tipo.cor)} />
                          {tipo.rotulo}
                        </span>
                      </Td>
                      <Td className="max-w-[260px] truncate font-semibold" title={v.cliente}>
                        {v.cliente}
                      </Td>
                      <Td align="right" className="whitespace-nowrap">
                        {v.valor === null ? <span className="text-muted-foreground">—</span> : formatarMoeda(v.valor)}
                      </Td>
                      <Td align="right" className="pr-5">
                        <Link
                          to={tipo.rota}
                          state={{ busca: v.cliente }}
                          className="whitespace-nowrap text-[13px] font-semibold text-link underline-offset-2 hover:underline"
                        >
                          {tipo.acao}
                        </Link>
                      </Td>
                    </Tr>
                  );
                })}
                {vencimentosDaAba.length === 0 && (
                  <EmptyRow colSpan={6}>Nada vencendo nos próximos {JANELA_DIAS} dias.</EmptyRow>
                )}
              </tbody>
            </ListScroll>
          </section>

          <div className="flex flex-col gap-4">
            {/* Hoje */}
            <section aria-labelledby="titulo-hoje" className="rounded-lg border bg-card">
              <div className="flex items-center justify-between px-5 pb-2 pt-4">
                <h2 id="titulo-hoje" className="text-[15px] font-bold">
                  Hoje
                </h2>
                <Link to="/calendario" className="inline-flex items-center gap-1 text-[13px] font-semibold text-link underline-offset-2 hover:underline">
                  <CalendarDays className="h-3.5 w-3.5" />
                  Calendário
                </Link>
              </div>
              {tarefasDeHoje.length === 0 ? (
                <p className="px-5 pb-3 text-[13px] text-muted-foreground">Nenhuma tarefa para hoje.</p>
              ) : (
                <ul className="divide-y divide-divider border-y border-divider">
                  {tarefasDeHoje.map((t) => (
                    <li key={t.id} className="flex items-start gap-3 px-5 py-2.5 text-[13px]">
                      <span className="w-11 shrink-0 tabular-nums text-muted-foreground">{t.horaInicio || "—"}</span>
                      <div className="min-w-0 flex-1">
                        <div className={cn("truncate font-semibold", t.concluida && "text-muted-foreground line-through")}>{t.titulo}</div>
                        {t.clienteNome && <div className="truncate text-xs text-muted-foreground">{t.clienteNome}</div>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <div className="px-5 py-3">
                <Button variant="outline" size="sm" className="w-full" onClick={() => navigate("/calendario", { state: { novaTarefa: true } })}>
                  <Plus />
                  Nova tarefa
                </Button>
              </div>
            </section>

            {/* Pagamentos */}
            <section aria-labelledby="titulo-pagamentos" className="rounded-lg border bg-card">
              <div className="px-5 pb-3 pt-4">
                <h2 id="titulo-pagamentos" className="text-[15px] font-bold">
                  Pagamentos das mensalidades
                </h2>
                <p className="text-xs text-muted-foreground">{totalPagamentos} cobranças no ciclo atual</p>
              </div>
              <div className="px-5">
                <div className="flex h-2.5 overflow-hidden rounded-full bg-segment" role="img" aria-label={pagamentos.map((p) => `${p.rotulo}: ${p.valor}`).join(", ")}>
                  {totalPagamentos > 0 &&
                    pagamentos.map((p) => (
                      <span key={p.status} className={p.cor} style={{ width: `${(p.valor / totalPagamentos) * 100}%` }} />
                    ))}
                </div>
              </div>
              <ul className="mt-3 border-t border-divider">
                {pagamentos.map((p) => (
                  <li key={p.status} className="border-b border-divider last:border-b-0">
                    <button
                      type="button"
                      onClick={() =>
                        navigate("/financeiro", { state: { statusFilter: p.status, responsavelFilter: responsavelSelecionado } })
                      }
                      className="flex w-full items-center gap-2.5 px-5 py-2.5 text-left text-[13px] transition-colors hover:bg-row-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    >
                      <span aria-hidden="true" className={cn("h-2.5 w-2.5 rounded-sm", p.cor)} />
                      <span className="flex-1">{p.rotulo}</span>
                      <span className="font-semibold tabular-nums">{p.valor}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </PageContent>
    </Layout>
  );
}
