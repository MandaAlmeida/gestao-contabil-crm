import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Command as CommandPrimitive } from "cmdk";
import { Search } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { Certificado, Cliente, Financeiro, Renovacao, Servico, Sintegra } from "@/types/crm";
import type { Despesa } from "@/types/despesas";
import { useColecaoAoVivo } from "@/hooks/useColecaoAoVivo";
import { cn, formatarDataBR, formatarMoeda, matchesClienteSearch } from "@/lib/utils";

interface Resultado {
  id: string;
  grupo: string;
  titulo: string;
  detalhe: string;
  rota: string;
  busca: string;
}

const LIMITE_POR_GRUPO = 5;

/** Botão da barra superior (aparência de campo) + paleta de busca (Ctrl K). */
export function GlobalSearch() {
  const [aberto, setAberto] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setAberto((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="flex h-9 w-9 items-center gap-2 rounded-md border border-input bg-subtle px-2.5 text-[13px] text-muted-foreground transition-colors hover:border-muted-foreground/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:w-[300px]"
        aria-label="Buscar cliente, CNPJ, cobrança (Ctrl K)"
      >
        <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="hidden flex-1 truncate text-left md:inline">Buscar cliente, CNPJ, cobrança…</span>
        <kbd className="hidden rounded border bg-card px-1.5 py-px font-sans text-[11px] md:inline">Ctrl K</kbd>
      </button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="top-[12vh] max-w-xl translate-y-0 gap-0 overflow-hidden p-0 data-[state=closed]:slide-out-to-top-[2%] data-[state=open]:slide-in-from-top-[2%]">
          <DialogTitle className="sr-only">Busca global</DialogTitle>
          {aberto && <PaletaBusca onFechar={() => setAberto(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

function PaletaBusca({ onFechar }: { onFechar: () => void }) {
  const navigate = useNavigate();
  const [termo, setTermo] = useState("");
  const clientes = useColecaoAoVivo<Cliente>("clientes");
  const financeiros = useColecaoAoVivo<Financeiro>("financeiro");
  const servicos = useColecaoAoVivo<Servico>("servicos");
  const renovacoes = useColecaoAoVivo<Renovacao>("renovacao");
  const certificados = useColecaoAoVivo<Certificado>("certificados");
  const sintegras = useColecaoAoVivo<Sintegra>("sintegra");
  const despesas = useColecaoAoVivo<Despesa>("despesas");

  const grupos = useMemo(() => {
    const t = termo.trim();
    if (!t) return [];
    const cnpjDoCliente = new Map(clientes.map((c) => [c.id, c.cnpj]));
    const lista: Resultado[] = [];
    const add = (r: Resultado) => lista.push(r);

    clientes
      .filter((c) => matchesClienteSearch(c.nome, c.cnpj, t) || (c.cidade ?? "").toLowerCase().includes(t.toLowerCase()))
      .forEach((c) =>
        add({ id: `cli-${c.id}`, grupo: "Clientes", titulo: c.nome, detalhe: [c.cnpj, c.cidade].filter(Boolean).join(" · "), rota: "/clientes", busca: c.nome }),
      );
    financeiros
      .filter((f) => matchesClienteSearch(f.clienteNome, f.clienteCNPJ, t))
      .forEach((f) =>
        add({ id: `fin-${f.id}`, grupo: "Mensalidades", titulo: f.clienteNome, detalhe: `${formatarMoeda(f.valorMensalidade)} · vence ${formatarDataBR(f.dataVencimento)}`, rota: "/financeiro", busca: f.clienteNome }),
      );
    servicos
      .filter((s) => matchesClienteSearch(s.clienteNome, s.clienteCNPJ, t) || (s.descricao ?? "").toLowerCase().includes(t.toLowerCase()))
      .forEach((s) =>
        add({ id: `ser-${s.id}`, grupo: "Serviços", titulo: s.clienteNome, detalhe: [s.descricao, formatarMoeda(s.valorMensalidade)].filter(Boolean).join(" · "), rota: "/servicos", busca: s.clienteNome }),
      );
    renovacoes
      .filter((r) => matchesClienteSearch(r.clienteNome, r.clienteCNPJ, t))
      .forEach((r) =>
        add({ id: `ren-${r.id}`, grupo: "Renovações", titulo: r.clienteNome, detalhe: `${formatarMoeda(r.valorRenovacao)} · renova ${formatarDataBR(r.dataRenovacao)}`, rota: "/renovacao", busca: r.clienteNome }),
      );
    certificados
      .filter((c) => matchesClienteSearch(c.clienteNome, c.clienteCNPJ, t))
      .forEach((c) =>
        add({ id: `cer-${c.id}`, grupo: "Certificados", titulo: c.clienteNome, detalhe: `${c.tipoCertificado} · vence ${formatarDataBR(c.dataVencimento)}`, rota: "/certificados", busca: c.clienteNome }),
      );
    sintegras
      .filter((s) => matchesClienteSearch(s.clienteNome, cnpjDoCliente.get(s.clienteId), t))
      .forEach((s) =>
        add({ id: `sin-${s.id}`, grupo: "Sintegra", titulo: s.clienteNome, detalhe: `prazo ${formatarDataBR(s.dataPrazo)}`, rota: "/sintegra", busca: s.clienteNome }),
      );
    despesas
      .filter((d) => `${d.descricao} ${d.recebedor ?? ""}`.toLowerCase().includes(t.toLowerCase()))
      .forEach((d) =>
        add({ id: `des-${d.id}`, grupo: "Despesas", titulo: d.descricao, detalhe: [d.recebedor, formatarMoeda(d.valor)].filter(Boolean).join(" · "), rota: "/despesas", busca: d.descricao }),
      );

    const porGrupo = new Map<string, Resultado[]>();
    lista.forEach((r) => {
      const itens = porGrupo.get(r.grupo) ?? [];
      if (itens.length < LIMITE_POR_GRUPO) itens.push(r);
      porGrupo.set(r.grupo, itens);
    });
    return [...porGrupo.entries()];
  }, [termo, clientes, financeiros, servicos, renovacoes, certificados, sintegras, despesas]);

  const abrir = (r: Resultado) => {
    onFechar();
    navigate(r.rota, { state: { busca: r.busca } });
  };

  return (
    <CommandPrimitive shouldFilter={false} label="Busca global" className="flex flex-col">
      <div className="flex items-center gap-2 border-b px-4">
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <CommandPrimitive.Input
          autoFocus
          value={termo}
          onValueChange={setTermo}
          placeholder="Buscar cliente, CNPJ, cobrança…"
          className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
      </div>
      <CommandPrimitive.List className="max-h-[60vh] overflow-y-auto p-2">
        {termo.trim() === "" ? (
          <p className="px-3 py-6 text-center text-[13px] text-muted-foreground">
            Digite o nome, CNPJ ou cidade do cliente, ou a descrição de uma despesa.
          </p>
        ) : (
          <CommandPrimitive.Empty className="px-3 py-6 text-center text-[13px] text-muted-foreground">
            Nada encontrado para "{termo}".
          </CommandPrimitive.Empty>
        )}
        {grupos.map(([grupo, itens]) => (
          <CommandPrimitive.Group
            key={grupo}
            heading={grupo}
            className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-muted-foreground"
          >
            {itens.map((r) => (
              <CommandPrimitive.Item
                key={r.id}
                value={r.id}
                onSelect={() => abrir(r)}
                className={cn(
                  "flex cursor-pointer flex-col rounded-md px-2 py-2 text-[13px] data-[selected=true]:bg-accent",
                )}
              >
                <span className="font-semibold">{r.titulo}</span>
                {r.detalhe && <span className="text-xs text-muted-foreground">{r.detalhe}</span>}
              </CommandPrimitive.Item>
            ))}
          </CommandPrimitive.Group>
        ))}
      </CommandPrimitive.List>
    </CommandPrimitive>
  );
}
