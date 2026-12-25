import {
  CalendarDays,
  DollarSign,
  FileText,
  LayoutGrid,
  ShieldCheck,
  SlidersHorizontal,
  SquarePen,
  TrendingUp,
  Users,
  Wallet,
  Wrench,
  RefreshCw,
  type LucideIcon,
} from "lucide-react";

export type ChaveContador = "mensalidades" | "servicos" | "certificados" | "sintegra" | "calendario";

export interface ItemMenu {
  to: string;
  label: string;
  icon: LucideIcon;
  contador?: ChaveContador;
}

export interface GrupoMenu {
  label: string;
  itens: ItemMenu[];
}

export const MENU: GrupoMenu[] = [
  {
    label: "Painel",
    itens: [
      { to: "/", label: "Visão de clientes", icon: LayoutGrid },
      { to: "/dashboard-financeiro", label: "Visão financeira", icon: TrendingUp },
    ],
  },
  { label: "Cadastro", itens: [{ to: "/clientes", label: "Clientes", icon: Users }] },
  {
    label: "Cobranças",
    itens: [
      { to: "/financeiro", label: "Mensalidades", icon: DollarSign, contador: "mensalidades" },
      { to: "/servicos", label: "Serviços", icon: Wrench, contador: "servicos" },
      { to: "/renovacao", label: "Renovação", icon: RefreshCw },
    ],
  },
  {
    label: "Obrigações",
    itens: [
      { to: "/certificados", label: "Certificados", icon: ShieldCheck, contador: "certificados" },
      { to: "/sintegra", label: "Sintegra", icon: FileText, contador: "sintegra" },
    ],
  },
  {
    label: "Escritório",
    itens: [
      { to: "/despesas", label: "Despesas", icon: Wallet },
      { to: "/calendario", label: "Calendário", icon: CalendarDays, contador: "calendario" },
      { to: "/anotacoes", label: "Anotações", icon: SquarePen },
      { to: "/configuracoes", label: "Configurações", icon: SlidersHorizontal },
    ],
  },
];

/** Grupo e título da tela atual, para o breadcrumb. */
export function localizarRota(pathname: string): { grupo: string; titulo: string } | null {
  for (const grupo of MENU) {
    const item = grupo.itens.find((i) => i.to === pathname);
    if (item) return { grupo: grupo.label, titulo: item.label };
  }
  return null;
}
