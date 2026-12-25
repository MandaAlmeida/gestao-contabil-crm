import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useFinanceiroMetricas } from "@/hooks/useFinanceiroDashboard";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { useFinanceiro } from "@/hooks/useFinanceiro";
import { useServicos } from "@/hooks/useServicos";
import { useDespesas } from "@/hooks/useDespesas";
import { useClientes } from "@/hooks/useClientes";
import {
  calcularTotalSaida,
  calcularPeriodo,
  gerarDadosGrafico,
  formatarDataGrafico,
  type PeriodoFiltro,
  type PeriodoCustomizado,
} from "@/lib/graficos";
import { ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { formatarMoeda } from "@/lib/utils";
import { PageContent, PageHeader } from "@/components/app/PageHeader";
import { StatStrip } from "@/components/app/StatStrip";
import { SegmentedTabs } from "@/components/app/SegmentedTabs";
import { FilterDateRange, FilterSelect } from "@/components/app/FilterField";
import { ListScroll, Td, Th, Tr } from "@/components/app/ListTable";

/* =========================
   UTIL — DATAS LOCAL
========================= */
function ajustarDataLocal(dataInput: string | Date | undefined): Date {
  if (!dataInput) return new Date();
  if (dataInput instanceof Date) return dataInput;
  if (dataInput.includes("T")) return new Date(dataInput);

  const [ano, mes, dia] = dataInput.split("-").map(Number);
  return new Date(ano, mes - 1, dia, 0, 0, 0);
}

type AbaPeriodo = "dia" | "semana" | "mes" | "mesPassado" | "ano" | "customizado";

const CORES = {
  entrada: "#25875A",
  entradaAtrasada: "#EDA90E",
  saida: "#C2432F",
};

const formatarEixo = (value: number) =>
  value >= 1000000 ? `R$ ${(value / 1000000).toFixed(1)}M` : value >= 1000 ? `R$ ${(value / 1000).toFixed(1)}k` : `R$ ${value}`;

export default function DashboardFinanceiro() {
  const navigate = useNavigate();
  const { financeiros: financeirosTodos } = useFinanceiro();
  const { servicos: servicosTodos } = useServicos();
  const { despesas } = useDespesas();
  const { clientes } = useClientes();

  const [periodoFiltro, setPeriodoFiltro] = useState<PeriodoFiltro>("mes");
  const [abaPeriodo, setAbaPeriodo] = useState<AbaPeriodo>("mes");

  const hoje = new Date();
  const [periodoCustomizado, setPeriodoCustomizado] = useState<PeriodoCustomizado>({
    inicio: new Date(hoje.getFullYear(), hoje.getMonth(), 1, 0, 0, 0),
    fim: new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate(), 23, 59, 59, 999),
  });

  const [recebedorFiltro, setRecebedorFiltro] = useState<string>("todos");
  const [responsavelFiltro, setResponsavelFiltro] = useState<string>("todos");

  const formatarDataInput = (data: Date) => {
    if (!data) return "";
    const ano = data.getFullYear();
    const mes = String(data.getMonth() + 1).padStart(2, "0");
    const dia = String(data.getDate()).padStart(2, "0");
    return `${ano}-${mes}-${dia}`;
  };

  /** "Mês passado" e "Ano" usam o período customizado já existente. */
  const trocarAba = (aba: AbaPeriodo) => {
    setAbaPeriodo(aba);
    const agora = new Date();
    if (aba === "mesPassado") {
      setPeriodoCustomizado({
        inicio: new Date(agora.getFullYear(), agora.getMonth() - 1, 1, 0, 0, 0),
        fim: new Date(agora.getFullYear(), agora.getMonth(), 0, 23, 59, 59, 999),
      });
      setPeriodoFiltro("customizado");
    } else if (aba === "ano") {
      setPeriodoCustomizado({
        inicio: new Date(agora.getFullYear(), 0, 1, 0, 0, 0),
        fim: new Date(agora.getFullYear(), 11, 31, 23, 59, 59, 999),
      });
      setPeriodoFiltro("customizado");
    } else {
      setPeriodoFiltro(aba);
    }
  };

  // Filtro por responsável: mensalidades pelo responsável do cliente, serviços pelo responsável do serviço
  const responsaveisDisponiveis = useMemo(
    () => Array.from(new Set(clientes.map((c) => c.responsavel).filter(Boolean))).sort(),
    [clientes],
  );

  const financeirosRaw = useMemo(() => {
    if (responsavelFiltro === "todos") return financeirosTodos;
    const ids = new Set(clientes.filter((c) => c.responsavel === responsavelFiltro).map((c) => c.id));
    return financeirosTodos.filter((f) => ids.has(f.clienteId));
  }, [financeirosTodos, clientes, responsavelFiltro]);

  const servicosRaw = useMemo(
    () => (responsavelFiltro === "todos" ? servicosTodos : servicosTodos.filter((s) => s.responsavel === responsavelFiltro)),
    [servicosTodos, responsavelFiltro],
  );

  const recebedoresDisponiveis = useMemo(
    () => Array.from(new Set(despesas.map((d) => d.recebedor).filter((r): r is string => !!r))).sort(),
    [despesas],
  );

  const metricas = useFinanceiroMetricas(
    financeirosRaw,
    periodoFiltro === "customizado" ? "customizado" : periodoFiltro,
    periodoFiltro === "customizado" ? periodoCustomizado : undefined,
  );

  const despesasFiltradas = useMemo(() => {
    let filtered = despesas;
    const { inicio, fim } = metricas.periodo;

    filtered = filtered.filter((despesa) => {
      const dataStr = despesa.pago && despesa.dataPagamento ? despesa.dataPagamento : despesa.data;
      const dataLocal = ajustarDataLocal(dataStr as string);
      dataLocal.setHours(0, 0, 0, 0);

      const inicioLimpo = new Date(inicio);
      inicioLimpo.setHours(0, 0, 0, 0);
      const fimLimpo = new Date(fim);
      fimLimpo.setHours(23, 59, 59, 999);

      return dataLocal >= inicioLimpo && dataLocal <= fimLimpo;
    });

    if (recebedorFiltro !== "todos") {
      filtered = filtered.filter((d) => d.recebedor === recebedorFiltro);
    }

    return filtered;
  }, [despesas, metricas.periodo, recebedorFiltro]);

  const totalSaida = useMemo(
    () => calcularTotalSaida(despesasFiltradas, periodoFiltro, periodoCustomizado),
    [despesasFiltradas, periodoFiltro, periodoCustomizado],
  );

  const dadosGrafico = useMemo(
    () => gerarDadosGrafico(financeirosRaw, despesasFiltradas, periodoFiltro, periodoCustomizado),
    [financeirosRaw, despesasFiltradas, periodoFiltro, periodoCustomizado],
  );

  const dadosGraficoFormatado = useMemo(
    () =>
      dadosGrafico.map((d) => ({
        ...d,
        dataFormatada: formatarDataGrafico(d.data, periodoFiltro),
      })),
    [dadosGrafico, periodoFiltro],
  );

  const saldo = metricas.totalEntrada - totalSaida;

  const percentualEntrada =
    metricas.totalEntrada > 0 ? ((metricas.totalEntrada / (metricas.totalEntrada + totalSaida)) * 100).toFixed(1) : "0";
  const percentualSaida = totalSaida > 0 ? ((totalSaida / (metricas.totalEntrada + totalSaida)) * 100).toFixed(1) : "0";

  const aReceberFinanceiro = useMemo(() => {
    const { inicio, fim } = calcularPeriodo(periodoFiltro, periodoCustomizado);
    return (financeirosRaw ?? [])
      .filter((f) => {
        if (f.status === "Pago") return false;
        const dataVencimento = ajustarDataLocal(f.dataVencimento);
        dataVencimento.setHours(0, 0, 0, 0);
        return dataVencimento >= inicio && dataVencimento <= fim;
      })
      .reduce((acc, f) => acc + (f.valorMensalidade ?? 0), 0);
  }, [financeirosRaw, periodoFiltro, periodoCustomizado]);

  const aReceberServicos = useMemo(() => {
    const { inicio, fim } = calcularPeriodo(periodoFiltro, periodoCustomizado);
    const financeiroPorServico = new Map((financeirosRaw ?? []).map((f) => [f.servicoId, f]));

    return (servicosRaw ?? [])
      .filter((s) => {
        const financeiroRelacionado = financeiroPorServico.get(s.id);
        if (financeiroRelacionado?.status === "Pago") return false;
        const dataVencimento = ajustarDataLocal(s.dataVencimento);
        dataVencimento.setHours(0, 0, 0, 0);
        return dataVencimento >= inicio && dataVencimento <= fim;
      })
      .reduce((acc, s) => acc + (s.valorMensalidade ?? 0), 0);
  }, [servicosRaw, financeirosRaw, periodoFiltro, periodoCustomizado]);

  // A pagar: despesas do período ainda não pagas
  const aPagar = useMemo(() => despesasFiltradas.filter((d) => !d.pago).reduce((acc, d) => acc + (d.valor || 0), 0), [despesasFiltradas]);
  const despesasEmAberto = despesasFiltradas.filter((d) => !d.pago).length;
  const aReceber = aReceberFinanceiro + aReceberServicos;
  const saldoPrevisto = aReceber - aPagar;

  const chartConfig = {
    entrada: { label: "Entrada (no prazo)", theme: { light: CORES.entrada, dark: CORES.entrada } },
    entradaAtrasada: { label: "Entrada (em atraso)", theme: { light: CORES.entradaAtrasada, dark: CORES.entradaAtrasada } },
    saida: { label: "Saída", theme: { light: CORES.saida, dark: CORES.saida } },
  };

  const graficoVazio = dadosGraficoFormatado.every(
    (d) => !Number(d.entrada) && !Number(d.entradaAtrasada) && !Number(d.saida),
  );

  const origens = [
    {
      nome: "Mensalidades",
      recebido: metricas.entradaFinanceiro,
      aReceber: aReceberFinanceiro,
      atraso: metricas.pagamentosAtrasadosFinanceiro,
      emAtraso: metricas.valoresVencidosFinanceiro || 0,
      link: { rotulo: "Ver cobranças", to: "/financeiro" },
    },
    {
      nome: "Serviços",
      recebido: metricas.entradaServicos,
      aReceber: aReceberServicos,
      atraso: metricas.pagamentosAtrasadosServicos,
      emAtraso: metricas.valoresVencidosServicos || 0,
      link: { rotulo: "Ver serviços", to: "/servicos" },
    },
  ];
  const totalOrigens = origens.reduce(
    (acc, o) => ({
      recebido: acc.recebido + o.recebido,
      aReceber: acc.aReceber + o.aReceber,
      atraso: acc.atraso + o.atraso,
      emAtraso: acc.emAtraso + o.emAtraso,
    }),
    { recebido: 0, aReceber: 0, atraso: 0, emAtraso: 0 },
  );

  const { inicio: inicioPeriodo, fim: fimPeriodo } = metricas.periodo;
  const textoPeriodo = `${inicioPeriodo.toLocaleDateString("pt-BR")} a ${fimPeriodo.toLocaleDateString("pt-BR")}`;

  const tooltipBarras = ({ active, payload }: { active?: boolean; payload?: { dataKey?: string | number; value?: unknown }[] }) => {
    if (!active || !payload?.length) return null;
    return (
      <div className="rounded-md border bg-card p-2 text-xs shadow-sm">
        <div className="grid gap-1.5">
          {payload.map((item, index) => (
            <div key={index} className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: CORES[item.dataKey as keyof typeof CORES] ?? CORES.saida }}
                />
                <span className="text-muted-foreground">
                  {item.dataKey === "entrada" ? "No prazo" : item.dataKey === "entradaAtrasada" ? "Em atraso" : "Saída"}
                </span>
              </div>
              <span className="whitespace-nowrap font-semibold tabular-nums">{formatarMoeda(Number(item.value))}</span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <Layout>
      <PageContent>
        <PageHeader
          title="Visão financeira"
          subtitle={`Entradas, saídas e saldo de ${textoPeriodo}`}
          actions={
            <FilterSelect
              label="Responsável"
              value={responsavelFiltro}
              onChange={setResponsavelFiltro}
              options={[{ value: "todos", label: "Todos" }, ...responsaveisDisponiveis.map((r) => ({ value: r, label: r }))]}
            />
          }
        />

        <div className="flex flex-wrap items-center gap-2">
          <SegmentedTabs
            ariaLabel="Período"
            options={[
              { value: "dia", label: "Hoje" },
              { value: "semana", label: "Esta semana" },
              { value: "mes", label: "Este mês" },
              { value: "mesPassado", label: "Mês passado" },
              { value: "ano", label: "Ano" },
              { value: "customizado", label: "Personalizado" },
            ]}
            value={abaPeriodo}
            onChange={(v) => trocarAba(v as AbaPeriodo)}
          />
          {abaPeriodo === "customizado" && (
            <FilterDateRange
              label="Período"
              start={formatarDataInput(periodoCustomizado.inicio)}
              end={formatarDataInput(periodoCustomizado.fim)}
              onStartChange={(valor) => {
                if (!valor) return;
                const [ano, mes, dia] = valor.split("-").map(Number);
                setPeriodoCustomizado((prev) => ({ ...prev, inicio: new Date(ano, mes - 1, dia, 0, 0, 0) }));
              }}
              onEndChange={(valor) => {
                if (!valor) return;
                const [ano, mes, dia] = valor.split("-").map(Number);
                setPeriodoCustomizado((prev) => ({ ...prev, fim: new Date(ano, mes - 1, dia, 23, 59, 59, 999) }));
              }}
            />
          )}
          <FilterSelect
            label="Recebedor"
            value={recebedorFiltro}
            onChange={setRecebedorFiltro}
            options={[{ value: "todos", label: "Todos" }, ...recebedoresDisponiveis.map((r) => ({ value: r, label: r }))]}
          />
        </div>

        <StatStrip
          items={[
            { label: "Entradas", value: formatarMoeda(metricas.totalEntrada), tom: metricas.totalEntrada > 0 ? "positivo" : "padrao", sub: `${percentualEntrada}% do movimento` },
            { label: "Saídas", value: formatarMoeda(totalSaida), tom: totalSaida > 0 ? "negativo" : "padrao", sub: `${percentualSaida}% do movimento`, to: "/despesas" },
            {
              label: "Saldo",
              value: formatarMoeda(saldo),
              tom: saldo > 0 ? "positivo" : saldo < 0 ? "negativo" : "padrao",
              sub: saldo >= 0 ? "Saldo positivo" : "Saldo negativo",
            },
            { label: "A receber", value: formatarMoeda(aReceber), tom: "atencao", sub: "Mensalidades e serviços", to: "/financeiro" },
            {
              label: "A pagar",
              value: formatarMoeda(aPagar),
              tom: aPagar > 0 ? "negativo" : "padrao",
              sub: `${despesasEmAberto} ${despesasEmAberto === 1 ? "despesa" : "despesas"} em aberto`,
              to: "/despesas",
            },
            {
              label: "Saldo previsto",
              value: formatarMoeda(saldoPrevisto),
              tom: saldoPrevisto >= 0 ? "positivo" : "negativo",
              sub: "A receber − a pagar",
            },
          ]}
        />

        {/* Detalhamento por origem */}
        <section aria-labelledby="titulo-origem" className="overflow-hidden rounded-lg border bg-card">
          <div className="px-5 pb-3 pt-4">
            <h2 id="titulo-origem" className="text-[15px] font-bold">
              Detalhamento por origem
            </h2>
            <p className="text-xs text-muted-foreground">Recebido no prazo, a receber e atrasos do período</p>
          </div>
          <ListScroll minWidth={760}>
            <thead>
              <tr>
                <Th className="pl-5">Origem</Th>
                <Th align="right">Recebido no prazo</Th>
                <Th align="right">A receber</Th>
                <Th align="right">Recebido c/ atraso</Th>
                <Th align="right">Em atraso</Th>
                <Th align="right" className="pr-5">
                  <span className="sr-only">Ação</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {origens.map((o) => (
                <Tr key={o.nome}>
                  <Td className="pl-5 font-semibold">{o.nome}</Td>
                  <Td align="right" className="text-chip-green-fg">{formatarMoeda(o.recebido)}</Td>
                  <Td align="right" className="text-chip-amber-fg">{formatarMoeda(o.aReceber)}</Td>
                  <Td align="right">{formatarMoeda(o.atraso)}</Td>
                  <Td align="right" className={o.emAtraso > 0 ? "font-semibold text-danger" : ""}>
                    {formatarMoeda(o.emAtraso)}
                  </Td>
                  <Td align="right" className="pr-5">
                    <Link to={o.link.to} className="whitespace-nowrap text-[13px] font-semibold text-link underline-offset-2 hover:underline">
                      {o.link.rotulo}
                    </Link>
                  </Td>
                </Tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t bg-subtle font-bold">
                <Td className="pl-5">Total</Td>
                <Td align="right">{formatarMoeda(totalOrigens.recebido)}</Td>
                <Td align="right">{formatarMoeda(totalOrigens.aReceber)}</Td>
                <Td align="right">{formatarMoeda(totalOrigens.atraso)}</Td>
                <Td align="right">{formatarMoeda(totalOrigens.emAtraso)}</Td>
                <Td className="pr-5" />
              </tr>
            </tfoot>
          </ListScroll>
        </section>

        {/* Entradas x saídas */}
        <section aria-labelledby="titulo-grafico" className="rounded-lg border bg-card">
          <div className="flex flex-wrap items-start justify-between gap-3 px-5 pb-2 pt-4">
            <div>
              <h2 id="titulo-grafico" className="text-[15px] font-bold">
                Entradas x saídas
              </h2>
              <p className="text-xs text-muted-foreground">Por dia, no período selecionado</p>
            </div>
            {!graficoVazio && (
              <ul className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: CORES.entrada }} />Entrada no prazo</li>
                <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: CORES.entradaAtrasada }} />Entrada em atraso</li>
                <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: CORES.saida }} />Saída</li>
              </ul>
            )}
          </div>
          {graficoVazio ? (
            <div className="flex flex-col items-center gap-3 px-5 pb-10 pt-8 text-center">
              <p className="text-sm font-semibold">Nenhuma entrada ou saída registrada neste período</p>
              <p className="max-w-md text-[13px] text-muted-foreground">
                O gráfico aparece quando houver cobranças com baixa ou despesas pagas.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="outline" onClick={() => navigate("/financeiro")}>
                  Dar baixa em cobranças
                </Button>
                <Button variant="outline" onClick={() => navigate("/despesas")}>
                  Pagar despesas
                </Button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto px-3 pb-4">
              <ChartContainer config={chartConfig} className="h-[260px] w-full md:h-[320px]">
                <BarChart data={dadosGraficoFormatado}>
                  <CartesianGrid vertical={false} stroke="hsl(var(--divider))" />
                  <XAxis dataKey="dataFormatada" tickLine={false} axisLine={false} tickMargin={8} tick={{ fontSize: 11 }} interval="preserveStartEnd" minTickGap={24} />
                  <YAxis tickLine={false} axisLine={false} tickMargin={8} width={64} tickFormatter={formatarEixo} tick={{ fontSize: 11 }} />
                  <ChartTooltip content={tooltipBarras} />
                  <Bar dataKey="entrada" stackId="a" fill={CORES.entrada} radius={[0, 0, 3, 3]} />
                  <Bar dataKey="entradaAtrasada" stackId="a" fill={CORES.entradaAtrasada} radius={[3, 3, 0, 0]} />
                  <Bar dataKey="saida" fill={CORES.saida} radius={3} />
                </BarChart>
              </ChartContainer>
            </div>
          )}
        </section>

        {/* Evolução de entrada e de saída */}
        {!graficoVazio && (
          <div className="grid gap-4 lg:grid-cols-2">
            <section aria-labelledby="titulo-evol-entrada" className="rounded-lg border bg-card">
              <div className="px-5 pb-1 pt-4">
                <h2 id="titulo-evol-entrada" className="text-[15px] font-bold">Evolução de entrada</h2>
                <p className="text-xs text-muted-foreground">Valores recebidos ao longo do período</p>
              </div>
              <div className="px-3 pb-3">
                <ChartContainer config={chartConfig} className="h-[180px] w-full md:h-[220px]">
                  <AreaChart data={dadosGraficoFormatado}>
                    <CartesianGrid vertical={false} stroke="hsl(var(--divider))" />
                    <XAxis dataKey="dataFormatada" hide />
                    <YAxis hide />
                    <ChartTooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const totalEntradaDia = payload.reduce((acc, p) => acc + Number(p.value), 0);
                        return (
                          <div className="rounded-md border bg-card p-2 text-xs font-semibold tabular-nums shadow-sm">
                            {formatarMoeda(totalEntradaDia)}
                          </div>
                        );
                      }}
                    />
                    <Area type="monotone" dataKey="entrada" stackId="1" stroke={CORES.entrada} fill={CORES.entrada} fillOpacity={0.25} />
                    <Area type="monotone" dataKey="entradaAtrasada" stackId="1" stroke={CORES.entradaAtrasada} fill={CORES.entradaAtrasada} fillOpacity={0.35} />
                  </AreaChart>
                </ChartContainer>
              </div>
            </section>

            <section aria-labelledby="titulo-evol-saida" className="rounded-lg border bg-card">
              <div className="px-5 pb-1 pt-4">
                <h2 id="titulo-evol-saida" className="text-[15px] font-bold">Evolução de saída</h2>
                <p className="text-xs text-muted-foreground">Valores pagos ao longo do período</p>
              </div>
              <div className="px-3 pb-3">
                <ChartContainer config={chartConfig} className="h-[180px] w-full md:h-[220px]">
                  <AreaChart data={dadosGraficoFormatado}>
                    <CartesianGrid vertical={false} stroke="hsl(var(--divider))" />
                    <XAxis dataKey="dataFormatada" hide />
                    <YAxis hide />
                    <ChartTooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        return (
                          <div className="rounded-md border bg-card p-2 text-xs font-semibold tabular-nums shadow-sm">
                            {formatarMoeda(Number(payload[0].value))}
                          </div>
                        );
                      }}
                    />
                    <Area type="monotone" dataKey="saida" stroke={CORES.saida} fill={CORES.saida} fillOpacity={0.15} />
                  </AreaChart>
                </ChartContainer>
              </div>
            </section>
          </div>
        )}
      </PageContent>
    </Layout>
  );
}
