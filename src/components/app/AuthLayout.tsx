import { Check, FlaskConical } from "lucide-react";
import { isAmbienteTeste } from "@/components/AmbienteTesteBanner";

const DESTAQUES = [
  "Mensalidades, serviços e renovações com baixa em um clique",
  "Certificados e Sintegra com aviso antes do prazo",
  "Calendário com as tarefas e os vencimentos de cada cliente",
];

/** Tela dividida das páginas de acesso: painel escuro à esquerda, cartão à direita. */
export function AuthLayout({
  titulo,
  descricao,
  children,
}: {
  titulo: string;
  descricao: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-2">
      <aside className="relative hidden flex-col justify-between bg-sidebar px-12 py-10 text-sidebar-foreground lg:flex">
        <img src="/logo.png" alt="Gold Tech Sistemas" className="h-auto w-[168px]" />
        <div className="max-w-md">
          <h1 className="text-[28px] font-bold leading-tight tracking-tight text-white">
            Clientes, cobranças e prazos fiscais do escritório num só lugar.
          </h1>
          <ul className="mt-8 space-y-3.5">
            {DESTAQUES.map((d) => (
              <li key={d} className="flex items-start gap-3 text-sm text-sidebar-foreground/85">
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-sidebar-active text-sidebar-active-foreground">
                  <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                </span>
                {d}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-sidebar-muted">Gold Tech Sistemas · Suporte seg a sex, 8h às 18h</p>
      </aside>

      <main className="flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-[400px]">
          <img src="/logo.png" alt="Gold Tech Sistemas" className="mx-auto mb-8 h-auto w-[148px] rounded-md bg-sidebar p-2 lg:hidden" />
          {isAmbienteTeste && (
            <p className="mb-4 flex items-start gap-2 rounded-md bg-chip-amber px-3 py-2 text-xs font-medium text-chip-amber-fg">
              <FlaskConical className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Ambiente de teste: sem banco de dados, tudo fica salvo apenas neste navegador.
            </p>
          )}
          <div className="rounded-lg border bg-card p-7">
            <h2 className="text-xl font-bold tracking-tight">{titulo}</h2>
            <p className="mb-6 mt-1 text-[13px] text-muted-foreground">{descricao}</p>
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
