import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Plus, Trash2, Bold, Italic, Underline, List, ListChecks, Palette, Search } from "lucide-react";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useConfirmationDialog } from "@/components/ConfirmationDialog";
import { useToast } from "@/hooks/use-toast";
import { PageContent, PageHeader } from "@/components/app/PageHeader";
import { IconAction } from "@/components/app/RowActions";
import { cn } from "@/lib/utils";
import {
  criarAnotacao,
  listarAnotacoes,
  atualizarAnotacao,
  deletarAnotacao,
} from "@/lib/firestore/anotacoes";

interface Nota {
  id: string;
  titulo: string;
  conteudo: string;
  cor: string;
  corTexto: string;
  tamanhoTexto: number;
}

const cores = [
  "#18181b", // dark
  "#27272a", // dark
  "#3b3b3b", // dark
  "#1e293b", // dark blue
  "#334155", // dark blue
  "#64748b", // gray blue
  "#F9F871", // light yellow
  "#A7F3D0", // light green
  "#FCA5A5", // light red
  "#BFDBFE", // light blue
  "#FCD34D", // light gold
  "#E9D5FF", // light purple
];

const PREFIXO_RASCUNHO = "rascunho-";
type EstadoSalvamento = "salvo" | "pendente" | "salvando" | "erro";

// Função para verificar se cor é clara
function isCorClara(hex: string) {
  hex = hex.replace("#", "");
  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);
  const luminancia = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminancia > 0.7;
}

function textoPuro(html: string) {
  return (html || "")
    .replace(/<(br|\/p|\/div|\/li)[^>]*>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

const paraNota = (n: { id?: string; titulo: string; conteudo: string; cor: string; corTexto: string; tamanhoTexto: number }): Nota => ({
  id: n.id!,
  titulo: n.titulo,
  conteudo: n.conteudo,
  cor: n.cor,
  corTexto: n.corTexto,
  tamanhoTexto: n.tamanhoTexto,
});

export default function Anotacoes() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { showConfirmation, ConfirmationDialogComponent } = useConfirmationDialog();
  const [notas, setNotas] = useState<Nota[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [selecionadaId, setSelecionadaId] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [estado, setEstado] = useState<EstadoSalvamento>("salvo");

  // Tudo indexado pela chave estável da nota (o id do rascunho, ou o id real se nunca foi rascunho)
  const temporizadores = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const pendentes = useRef(new Map<string, Nota>());
  const excluidas = useRef(new Set<string>());
  // Criações em andamento, por id de rascunho
  const criando = useRef(new Map<string, Promise<string>>());
  const idsReais = useRef(new Map<string, string>());
  const notasRef = useRef(notas);
  notasRef.current = notas;

  useEffect(() => {
    async function fetchNotas() {
      if (!user) {
        setNotas([]);
        setCarregando(false);
        return;
      }
      const notasDb = await listarAnotacoes(user.uid);
      const lista = notasDb.filter((n) => !!n.id).map(paraNota);
      setNotas(lista);
      setSelecionadaId((atual) => atual ?? lista[0]?.id ?? null);
      setCarregando(false);
    }
    fetchNotas();
  }, [user]);

  // Ao sair da página ou fechar a aba, grava na hora o que ainda estiver aguardando
  const persistirRef = useRef<(nota: Nota) => Promise<void>>();
  useEffect(() => {
    const salvarPendentes = () => {
      for (const t of temporizadores.current.values()) clearTimeout(t);
      temporizadores.current.clear();
      const lista = [...pendentes.current.values()];
      lista.forEach((nota) => persistirRef.current?.(nota));
    };
    window.addEventListener("pagehide", salvarPendentes);
    return () => {
      window.removeEventListener("pagehide", salvarPendentes);
      salvarPendentes();
    };
  }, []);

  /** Chave estável do editor: não muda quando o rascunho ganha o id definitivo. */
  const chaveEditor = (id: string) => {
    for (const [rascunho, real] of idsReais.current) if (real === id) return rascunho;
    return id;
  };

  const notaSelecionada = notas.find((n) => n.id === selecionadaId) ?? null;

  const notasFiltradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return notas;
    return notas.filter((n) => n.titulo.toLowerCase().includes(termo) || textoPuro(n.conteudo).toLowerCase().includes(termo));
  }, [notas, busca]);

  /** Grava a nota: cria no banco na primeira vez que tiver título ou texto; depois só atualiza. */
  const persistir = async (nota: Nota) => {
    if (!user) return;
    const chave = chaveEditor(nota.id);
    if (excluidas.current.has(chave)) return;
    if (pendentes.current.get(chave) === nota) pendentes.current.delete(chave);
    try {
      setEstado("salvando");
      const dados = {
        titulo: nota.titulo,
        conteudo: nota.conteudo,
        cor: nota.cor,
        corTexto: nota.corTexto,
        tamanhoTexto: nota.tamanhoTexto,
      };
      if (nota.id.startsWith(PREFIXO_RASCUNHO)) {
        const jaCriado = idsReais.current.get(nota.id);
        if (jaCriado) {
          await atualizarAnotacao(jaCriado, dados);
        } else {
          if (!nota.titulo && !nota.conteudo) {
            setEstado("salvo");
            return;
          }
          const emAndamento = criando.current.get(nota.id);
          if (emAndamento) {
            // Outra gravação já está criando esta nota: espera e grava a versão mais nova por cima
            const novoId = await emAndamento;
            if (excluidas.current.has(chave)) return;
            await atualizarAnotacao(novoId, dados);
          } else {
            const promessa = criarAnotacao(dados, user.uid);
            criando.current.set(nota.id, promessa);
            let novoId: string;
            try {
              novoId = await promessa;
            } finally {
              criando.current.delete(nota.id);
            }
            idsReais.current.set(nota.id, novoId);
            if (excluidas.current.has(chave)) {
              // Foi excluída enquanto era criada
              await deletarAnotacao(novoId);
              return;
            }
            setNotas((prev) => prev.map((n) => (n.id === nota.id ? { ...n, id: novoId } : n)));
            setSelecionadaId((atual) => (atual === nota.id ? novoId : atual));
          }
        }
      } else {
        await atualizarAnotacao(nota.id, dados);
      }
      setEstado("salvo");
    } catch (error) {
      if (excluidas.current.has(chave)) return;
      console.error("Erro ao salvar anotação:", error);
      setEstado("erro");
    }
  };

  persistirRef.current = persistir;

  const alterarNota = (mudancas: Partial<Nota>) => {
    if (!notaSelecionada) return;
    const atualizada = { ...notaSelecionada, ...mudancas };
    setNotas((prev) => prev.map((n) => (n.id === atualizada.id ? atualizada : n)));
    setEstado("pendente");
    const chave = chaveEditor(atualizada.id);
    pendentes.current.set(chave, atualizada);
    const anterior = temporizadores.current.get(chave);
    if (anterior) clearTimeout(anterior);
    temporizadores.current.set(
      chave,
      setTimeout(() => {
        temporizadores.current.delete(chave);
        persistir(atualizada);
      }, 700),
    );
  };

  const novaNota = () => {
    const nota: Nota = {
      id: `${PREFIXO_RASCUNHO}${Date.now()}`,
      titulo: "",
      conteudo: "",
      cor: cores[0],
      corTexto: "#ffffff",
      tamanhoTexto: 18,
    };
    setNotas((prev) => [nota, ...prev]);
    setSelecionadaId(nota.id);
    setBusca("");
    setEstado("salvo");
  };

  const excluirNota = () => {
    if (!notaSelecionada) return;
    const alvo = notaSelecionada;
    showConfirmation(
      "Excluir anotação",
      `Tem certeza que deseja excluir "${alvo.titulo || "Sem título"}"? Esta ação não pode ser desfeita.`,
      async () => {
        const chave = chaveEditor(alvo.id);
        excluidas.current.add(chave);
        const temporizador = temporizadores.current.get(chave);
        if (temporizador) clearTimeout(temporizador);
        temporizadores.current.delete(chave);
        pendentes.current.delete(chave);
        try {
          const ehRascunho = chave.startsWith(PREFIXO_RASCUNHO);
          // Se a criação ainda estiver em andamento, quem cria apaga ao terminar (ver persistir)
          const idReal = ehRascunho ? idsReais.current.get(chave) : chave;
          if (idReal) await deletarAnotacao(idReal);
          const restantes = notasRef.current.filter((n) => chaveEditor(n.id) !== chave);
          setNotas((prev) => prev.filter((n) => chaveEditor(n.id) !== chave));
          setSelecionadaId(restantes[0]?.id ?? null);
          setEstado("salvo");
          toast({ title: "Anotação excluída" });
        } catch (error) {
          excluidas.current.delete(chave);
          console.error("Erro ao excluir anotação:", error);
          toast({ title: "Erro ao excluir anotação", variant: "destructive" });
        }
      },
      { confirmText: "Excluir", cancelText: "Cancelar", variant: "destructive" },
    );
  };

  const textoEstado =
    estado === "salvando" ? "Salvando…" : estado === "pendente" ? "Alterações não salvas" : estado === "erro" ? "Erro ao salvar" : "Salvo automaticamente";

  return (
    <Layout>
      <PageContent>
        <PageHeader
          title="Anotações"
          subtitle={`${notas.filter((n) => !n.id.startsWith(PREFIXO_RASCUNHO) || n.titulo || n.conteudo).length} anotações`}
          actions={
            <Button onClick={novaNota}>
              <Plus />
              Nova anotação
            </Button>
          }
        />

        <div className="grid min-h-[560px] overflow-hidden rounded-lg border bg-card md:grid-cols-[300px_minmax(0,1fr)]">
          {/* Lista */}
          <aside aria-label="Lista de anotações" className="flex min-h-0 flex-col border-b md:border-b-0 md:border-r">
            <div className="border-b p-3">
              <label className="relative block">
                <span className="sr-only">Buscar anotações</span>
                <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="search"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Buscar anotações"
                  className="h-9 w-full rounded-md border bg-card pl-8 pr-3 text-[13px] outline-none focus:border-primary-border focus:ring-1 focus:ring-primary-border"
                />
              </label>
            </div>
            <ul className="max-h-[260px] flex-1 overflow-y-auto md:max-h-none">
              {carregando && <li className="px-4 py-6 text-center text-[13px] text-muted-foreground">Carregando…</li>}
              {!carregando && notasFiltradas.length === 0 && (
                <li className="px-4 py-6 text-center text-[13px] text-muted-foreground">
                  {busca ? "Nenhuma anotação encontrada." : "Nenhuma anotação ainda."}
                </li>
              )}
              {notasFiltradas.map((nota) => {
                const ativa = nota.id === selecionadaId;
                const resumo = textoPuro(nota.conteudo);
                return (
                  <li key={nota.id}>
                    <button
                      type="button"
                      onClick={() => setSelecionadaId(nota.id)}
                      aria-current={ativa ? "true" : undefined}
                      className={cn(
                        "flex w-full items-start gap-2.5 border-b border-l-[3px] border-b-divider border-l-transparent px-3 py-2.5 text-left transition-colors hover:bg-row-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                        ativa && "border-l-primary-border bg-accent hover:bg-accent dark:bg-chip-amber/20 dark:hover:bg-chip-amber/20",
                      )}
                    >
                      <span aria-hidden="true" className="mt-1 h-3 w-3 shrink-0 rounded-sm border border-black/10" style={{ background: nota.cor }} />
                      <span className="min-w-0 flex-1">
                        <span className={cn("block truncate text-[13px] font-semibold", !nota.titulo && "text-muted-foreground")}>
                          {nota.titulo || "Sem título"}
                        </span>
                        <span className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{resumo || "Sem conteúdo"}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>

          {/* Editor */}
          {notaSelecionada ? (
            <section aria-label="Editor da anotação" className="flex min-w-0 flex-col">
              <Editor
                key={chaveEditor(notaSelecionada.id)}
                nota={notaSelecionada}
                onChange={alterarNota}
                textoEstado={textoEstado}
                estado={estado}
                onExcluir={excluirNota}
              />
            </section>
          ) : (
            <div className="flex flex-col items-center justify-center gap-3 p-10 text-center">
              <p className="text-sm font-semibold">Nenhuma anotação selecionada</p>
              <p className="text-[13px] text-muted-foreground">Escolha uma anotação na lista ou crie uma nova.</p>
              <Button variant="outline" onClick={novaNota}>
                <Plus />
                Nova anotação
              </Button>
            </div>
          )}
        </div>
      </PageContent>
      {ConfirmationDialogComponent}
    </Layout>
  );
}

function BotaoFerramenta({
  rotulo,
  onClick,
  children,
}: {
  rotulo: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={rotulo}
      aria-label={rotulo}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {children}
    </button>
  );
}

function Editor({
  nota,
  onChange,
  textoEstado,
  estado,
  onExcluir,
}: {
  nota: Nota;
  onChange: (mudancas: Partial<Nota>) => void;
  textoEstado: string;
  estado: EstadoSalvamento;
  onExcluir: () => void;
}) {
  const editorRef = useRef<HTMLDivElement>(null);

  // Conteúdo inicial: o editor é recriado ao trocar de anotação
  useEffect(() => {
    if (editorRef.current) editorRef.current.innerHTML = nota.conteudo || "";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function exec(command: string, value?: string) {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    if (editorRef.current) onChange({ conteudo: editorRef.current.innerHTML });
  }

  const corPersonalizada = !cores.includes(nota.cor);

  return (
    <>
      {/* Barra de ferramentas */}
      <div className="flex flex-wrap items-center gap-1 border-b px-3 py-2">
        <BotaoFerramenta rotulo="Negrito" onClick={() => exec("bold")}>
          <Bold className="h-4 w-4" />
        </BotaoFerramenta>
        <BotaoFerramenta rotulo="Itálico" onClick={() => exec("italic")}>
          <Italic className="h-4 w-4" />
        </BotaoFerramenta>
        <BotaoFerramenta rotulo="Sublinhado" onClick={() => exec("underline")}>
          <Underline className="h-4 w-4" />
        </BotaoFerramenta>
        <BotaoFerramenta rotulo="Lista" onClick={() => exec("insertUnorderedList")}>
          <List className="h-4 w-4" />
        </BotaoFerramenta>
        <BotaoFerramenta rotulo="Checklist" onClick={() => exec("insertText", "☐ ")}>
          <ListChecks className="h-4 w-4" />
        </BotaoFerramenta>

        <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />

        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-[13px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Palette className="h-4 w-4" />
              Cor
              <span aria-hidden="true" className="h-3.5 w-3.5 rounded-sm border border-black/10" style={{ background: nota.cor }} />
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-auto bg-card p-3">
            <p className="mb-2 text-xs font-semibold text-muted-foreground">Cor de fundo</p>
            <div className="grid grid-cols-7 gap-2">
              {cores.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Fundo ${c}`}
                  aria-pressed={nota.cor === c}
                  style={{ background: c }}
                  className={cn(
                    "h-7 w-7 rounded-full border-2 transition-all",
                    nota.cor === c ? "border-primary-border ring-2 ring-primary/40" : "border-black/10",
                  )}
                  onClick={() => onChange({ cor: c, corTexto: isCorClara(c) ? "#222" : "#fff" })}
                />
              ))}
              <label
                title="Escolher cor personalizada"
                className={cn("relative h-7 w-7 cursor-pointer overflow-hidden rounded-full border-2", corPersonalizada ? "border-primary-border" : "border-black/10")}
                style={{ background: "conic-gradient(red, orange, yellow, green, cyan, blue, violet, red)" }}
              >
                <span className="sr-only">Cor personalizada</span>
                <input
                  type="color"
                  value={nota.cor}
                  onChange={(e) => onChange({ cor: e.target.value, corTexto: isCorClara(e.target.value) ? "#222" : "#fff" })}
                  className="absolute inset-0 cursor-pointer opacity-0"
                />
              </label>
            </div>
          </PopoverContent>
        </Popover>

        <label className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-[13px] text-muted-foreground hover:bg-accent" title="Cor da letra">
          Texto
          <input
            type="color"
            value={nota.corTexto.length === 4 ? `#${nota.corTexto.slice(1).split("").map((c) => c + c).join("")}` : nota.corTexto}
            onChange={(e) => onChange({ corTexto: e.target.value })}
            className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
            aria-label="Cor da letra"
          />
        </label>

        <label className="inline-flex h-8 items-center gap-1.5 px-2 text-[13px] text-muted-foreground">
          Tamanho
          <input
            type="number"
            min={12}
            max={40}
            value={nota.tamanhoTexto}
            onChange={(e) => onChange({ tamanhoTexto: Number(e.target.value) })}
            className="h-7 w-14 rounded-md border bg-card px-1.5 text-[13px] tabular-nums text-foreground outline-none focus:border-primary-border focus:ring-1 focus:ring-primary-border"
          />
        </label>

        <div className="ml-auto flex items-center gap-2">
          <span
            aria-live="polite"
            className={cn("text-xs", estado === "erro" ? "font-semibold text-danger" : "text-muted-foreground")}
          >
            {textoEstado}
          </span>
          <IconAction icon={Trash2} label="Excluir anotação" tom="perigo" onClick={onExcluir} />
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-5">
        <input
          value={nota.titulo}
          onChange={(e) => onChange({ titulo: e.target.value })}
          placeholder="Título da anotação"
          aria-label="Título"
          className="w-full bg-transparent text-2xl font-bold tracking-tight outline-none placeholder:text-muted-foreground/60"
        />
        <div
          ref={editorRef}
          role="textbox"
          aria-multiline="true"
          aria-label="Conteúdo da anotação"
          className="prose prose-zinc min-h-[360px] [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6 max-w-none flex-1 overflow-y-auto rounded-lg p-5 outline-none focus:ring-2 focus:ring-primary-border/60"
          contentEditable
          suppressContentEditableWarning
          dir="ltr"
          onInput={(e) => onChange({ conteudo: (e.target as HTMLDivElement).innerHTML })}
          style={{ fontFamily: "inherit", fontSize: nota.tamanhoTexto, background: nota.cor, color: nota.corTexto, direction: "ltr" }}
        />
      </div>
    </>
  );
}
