import { useState, useEffect } from "react";
import { Layout } from "@/components/Layout";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Loader2, Mail, Lock, Save } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/contexts/AuthContext";
import { getUsuarioByEmail, updateUsuario } from "@/lib/firestore/usuarios";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";
import { PageContent, PageHeader } from "@/components/app/PageHeader";
import { SegmentedTabs } from "@/components/app/SegmentedTabs";

type AbaConfig = "perfil" | "preferencias" | "notificacoes" | "seguranca";

export default function Configuracoes() {
  const { user, updateUserProfile, updateUserEmail, updateUserPassword } =
    useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(true);

  // Estados do formulário de perfil
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [telefone, setTelefone] = useState("");
  const [dataNascimento, setDataNascimento] = useState("");

  // Estados do formulário de senha
  const [senhaAtual, setSenhaAtual] = useState("");
  const [senhaNova, setSenhaNova] = useState("");
  const [senhaConfirmar, setSenhaConfirmar] = useState("");
  const [showPasswordDialog, setShowPasswordDialog] = useState(false);

  // Estados do formulário de email
  const [novoEmail, setNovoEmail] = useState("");
  const [senhaParaEmail, setSenhaParaEmail] = useState("");
  const [showEmailDialog, setShowEmailDialog] = useState(false);

  // Estados das preferências de notificação
  const [notificacoesEmail, setNotificacoesEmail] = useState(false);
  const [notificacoesRenovacoes, setNotificacoesRenovacoes] = useState(true);
  const [notificacoesPagamentos, setNotificacoesPagamentos] = useState(true);
  const [notificacoesClientes, setNotificacoesClientes] = useState(false);
  const [usuarioId, setUsuarioId] = useState<string | null>(null);
  const [aba, setAba] = useState<AbaConfig>("perfil");
  const { resolvedTheme, setTheme } = useTheme();


  // Carregar dados do usuário
  useEffect(() => {
    const loadUserData = async () => {
      if (user?.email) {
        try {
          setLoadingProfile(true);
          const usuario = await getUsuarioByEmail(user.email);
          if (usuario) {
            setUsuarioId(usuario.id);
            setNome(usuario.nome);
            setEmail(usuario.email);
            setTelefone(usuario.telefone || "");
            // Carregar preferências de notificação
            setNotificacoesEmail(usuario.notificacoesEmail ?? false);
            setNotificacoesRenovacoes(usuario.notificacoesRenovacoes ?? true);
            setNotificacoesPagamentos(usuario.notificacoesPagamentos ?? true);
            setNotificacoesClientes(usuario.notificacoesClientes ?? false);
          } else {
            // Se não encontrou no Firestore, usar dados do Auth
            setNome(user.displayName || user.email.split("@")[0]);
            setEmail(user.email);
          }
        } catch (error) {
          console.error("Erro ao carregar dados do usuário:", error);
          toast({
            title: "Erro ao carregar dados",
            variant: "destructive",
          });
        } finally {
          setLoadingProfile(false);
        }
      }
    };

    loadUserData();
  }, [user, toast]);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    try {
      setLoading(true);
      await updateUserProfile(nome, telefone || undefined);
      toast({
        title: "Perfil atualizado com sucesso!",
        description: "Suas informações foram salvas.",
      });
    } catch (error: any) {
      console.error("Erro ao atualizar perfil:", error);
      toast({
        title: "Erro ao atualizar perfil",
        description:
          error.message || "Ocorreu um erro ao atualizar seu perfil.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    // Verificar se o email atual está verificado
    if (!user.emailVerified) {
      toast({
        title: "Email não verificado",
        description:
          "Por favor, verifique seu email atual antes de alterá-lo. Verifique sua caixa de entrada ou spam.",
        variant: "destructive",
      });
      return;
    }

    if (!novoEmail || !senhaParaEmail) {
      toast({
        title: "Campos obrigatórios",
        description: "Preencha o novo email e sua senha atual.",
        variant: "destructive",
      });
      return;
    }

    if (novoEmail === user.email) {
      toast({
        title: "Email igual",
        description: "O novo email deve ser diferente do atual.",
        variant: "destructive",
      });
      return;
    }

    try {
      setLoading(true);
      await updateUserEmail(novoEmail, senhaParaEmail);
      setEmail(novoEmail);
      setNovoEmail("");
      setSenhaParaEmail("");
      setShowEmailDialog(false);
      toast({
        title: "Email atualizado com sucesso!",
        description:
          "Seu email foi alterado. Você precisará fazer login novamente.",
      });
      // Recarregar a página após um breve delay para aplicar as mudanças
      setTimeout(() => {
        window.location.reload();
      }, 2000);
    } catch (error: any) {
      console.error("Erro ao atualizar email:", error);
      let errorMessage = "Ocorreu um erro ao atualizar seu email.";
      if (error.code === "auth/wrong-password") {
        errorMessage = "Senha incorreta. Tente novamente.";
      } else if (error.code === "auth/email-already-in-use") {
        errorMessage = "Este email já está em uso por outra conta.";
      } else if (error.code === "auth/operation-not-allowed") {
        errorMessage =
          "A alteração de email não está habilitada. Entre em contato com o administrador.";
      } else if (error.message) {
        errorMessage = error.message;
      }
      toast({
        title: "Erro ao atualizar email",
        description: errorMessage,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    if (!senhaAtual || !senhaNova || !senhaConfirmar) {
      toast({
        title: "Campos obrigatórios",
        description: "Preencha todos os campos de senha.",
        variant: "destructive",
      });
      return;
    }

    if (senhaNova !== senhaConfirmar) {
      toast({
        title: "Senhas não coincidem",
        description: "A nova senha e a confirmação devem ser iguais.",
        variant: "destructive",
      });
      return;
    }

    if (senhaNova.length < 6) {
      toast({
        title: "Senha muito curta",
        description: "A senha deve ter pelo menos 6 caracteres.",
        variant: "destructive",
      });
      return;
    }

    try {
      setLoading(true);
      await updateUserPassword(senhaAtual, senhaNova);
      setSenhaAtual("");
      setSenhaNova("");
      setSenhaConfirmar("");
      setShowPasswordDialog(false);
      toast({
        title: "Senha atualizada com sucesso!",
        description: "Sua senha foi alterada.",
      });
    } catch (error: any) {
      console.error("Erro ao atualizar senha:", error);
      let errorMessage = "Ocorreu um erro ao atualizar sua senha.";

      // Tratar mensagens de erro mais específicas
      if (error.message) {
        errorMessage = error.message;
      } else if (
        error.code === "auth/invalid-credential" ||
        error.code === "auth/wrong-password"
      ) {
        errorMessage =
          "Senha atual incorreta. Por favor, verifique e tente novamente.";
      } else if (error.code === "auth/weak-password") {
        errorMessage = "A nova senha é muito fraca. Use uma senha mais forte.";
      } else if (error.code === "auth/requires-recent-login") {
        errorMessage =
          "Por segurança, você precisa fazer login novamente antes de alterar a senha.";
      }

      toast({
        title: "Erro ao atualizar senha",
        description: errorMessage,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  if (loadingProfile) {
    return (
      <Layout>
        <div className="flex min-h-[400px] items-center justify-center p-6">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </Layout>
    );
  }

  // Função para obter iniciais do nome
  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  // Função para salvar preferências de notificação
const handleSaveNotificationPreferences = async (
  updates: Partial<{
    notificacoesEmail: boolean;
    notificacoesRenovacoes: boolean;
    notificacoesPagamentos: boolean;
    notificacoesClientes: boolean;
  }>
) => {
  if (!usuarioId) return;

  try {
    await updateUsuario(usuarioId, updates);
  } catch (error) {
    console.error("Erro ao salvar preferências:", error);

    toast({
      title: "Erro ao salvar",
      description: "Não foi possível salvar suas preferências.",
      variant: "destructive",
    });
  }
};



  // Função para lidar com mudança de outras notificações (salva automaticamente)
  const handleNotificationChange = async (
  type: "email" | "renovacoes" | "pagamentos" | "clientes",
  checked: boolean
) => {
  if (!usuarioId) return;

  const updates: Record<string, boolean> = {};

  try {
    switch (type) {
      case "email":
        setNotificacoesEmail(checked);
        updates.notificacoesEmail = checked;
        break;

      case "renovacoes":
        setNotificacoesRenovacoes(checked);
        updates.notificacoesRenovacoes = checked;
        break;

      case "pagamentos":
        setNotificacoesPagamentos(checked);
        updates.notificacoesPagamentos = checked;
        break;

      case "clientes":
        setNotificacoesClientes(checked);
        updates.notificacoesClientes = checked;
        break;
    }

    await handleSaveNotificationPreferences(updates);
  } catch (error: any) {
    toast({
      title: "Erro ao salvar",
      description:
        error?.message || "Não foi possível salvar suas preferências.",
      variant: "destructive",
    });
  }
};


  const abas: { valor: AbaConfig; rotulo: string }[] = [
    { valor: "perfil", rotulo: "Perfil" },
    { valor: "preferencias", rotulo: "Preferências" },
    { valor: "notificacoes", rotulo: "Notificações" },
    { valor: "seguranca", rotulo: "Segurança" },
  ];

  return (
    <Layout>
      <PageContent>
        <PageHeader title="Configurações" subtitle="Seu perfil, preferências do sistema e segurança da conta" />

        <div role="tablist" aria-label="Seções das configurações" className="flex gap-6 overflow-x-auto border-b">
          {abas.map((a) => {
            const ativa = aba === a.valor;
            return (
              <button
                key={a.valor}
                type="button"
                role="tab"
                id={`aba-${a.valor}`}
                aria-selected={ativa}
                aria-controls={`painel-${a.valor}`}
                onClick={() => setAba(a.valor)}
                className={cn(
                  "-mb-px whitespace-nowrap border-b-2 px-0.5 pb-2.5 pt-1 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  ativa ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {a.rotulo}
              </button>
            );
          })}
        </div>

        <div role="tabpanel" id={`painel-${aba}`} aria-labelledby={`aba-${aba}`} className="flex flex-col gap-8 pt-2">
          {aba === "perfil" && (
            <SecaoConfig titulo="Perfil" descricao="Seu nome e contato aparecem como responsável nos clientes e nas tarefas.">
              <div className="flex items-center gap-4 border-b px-5 py-4">
                <span
                  aria-hidden="true"
                  className="inline-flex h-14 w-14 items-center justify-center rounded-lg bg-primary text-lg font-bold text-primary-foreground"
                >
                  {nome ? getInitials(nome) : "U"}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-[15px] font-bold">{nome || "Usuário"}</div>
                  <div className="truncate text-[13px] text-muted-foreground">{email}</div>
                </div>
              </div>
              <form onSubmit={handleUpdateProfile} className="grid gap-4 px-5 py-5 sm:grid-cols-2">
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="nome">Nome completo *</Label>
                  <Input id="nome" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Seu nome completo" autoComplete="name" required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="telefone">Telefone</Label>
                  <Input
                    id="telefone"
                    type="tel"
                    value={telefone}
                    onChange={(e) => setTelefone(e.target.value)}
                    placeholder="(00) 00000-0000"
                    autoComplete="tel"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="data-nascimento">Data de nascimento</Label>
                  <Input id="data-nascimento" type="date" value={dataNascimento} onChange={(e) => setDataNascimento(e.target.value)} />
                </div>
                <div className="flex justify-end border-t pt-4 sm:col-span-2">
                  <Button type="submit" disabled={loading}>
                    {loading ? <Loader2 className="animate-spin" /> : <Save />}
                    {loading ? "Salvando…" : "Salvar perfil"}
                  </Button>
                </div>
              </form>
            </SecaoConfig>
          )}

          {aba === "preferencias" && (
            <>
              <SecaoConfig titulo="Aparência" descricao="Escolha entre o tema claro e o escuro. A escolha fica salva neste navegador.">
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <div>
                    <div className="text-[13px] font-semibold">Tema</div>
                    <p className="text-xs text-muted-foreground">Claro é o padrão do sistema</p>
                  </div>
                  <SegmentedTabs
                    ariaLabel="Tema"
                    options={[
                      { value: "light", label: "Claro" },
                      { value: "dark", label: "Escuro" },
                    ]}
                    value={resolvedTheme === "dark" ? "dark" : "light"}
                    onChange={(v) => setTheme(v)}
                  />
                </div>
              </SecaoConfig>
              <SecaoConfig titulo="E-mail" descricao="Avisos importantes também podem chegar na sua caixa de entrada.">
                <LinhaInterruptor
                  id="notificacoes-email"
                  titulo="Notificações por e-mail"
                  descricao="Receba notificações importantes por e-mail"
                  marcado={notificacoesEmail}
                  desativado={loading}
                  onChange={(checked) => handleNotificationChange("email", checked)}
                />
              </SecaoConfig>
            </>
          )}

          {aba === "notificacoes" && (
            <SecaoConfig titulo="Notificações" descricao="Escolha o que aparece no sino de notificações. As alterações são salvas na hora.">
              <LinhaInterruptor
                id="renovacoes"
                titulo="Renovações"
                descricao="Notificações sobre renovações de certificados"
                marcado={notificacoesRenovacoes}
                desativado={loading}
                onChange={(checked) => handleNotificationChange("renovacoes", checked)}
              />
              <LinhaInterruptor
                id="pagamentos"
                titulo="Pagamentos"
                descricao="Notificações sobre pagamentos e recebimentos"
                marcado={notificacoesPagamentos}
                desativado={loading}
                onChange={(checked) => handleNotificationChange("pagamentos", checked)}
              />
              <LinhaInterruptor
                id="clientes"
                titulo="Novos clientes"
                descricao="Notificações sobre novos clientes cadastrados"
                marcado={notificacoesClientes}
                desativado={loading}
                onChange={(checked) => handleNotificationChange("clientes", checked)}
              />
            </SecaoConfig>
          )}

          {aba === "seguranca" && (
            <SecaoConfig titulo="Segurança" descricao="Mantenha a senha e o e-mail de acesso atualizados.">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
                <div className="flex items-start gap-3">
                  <Lock className="mt-0.5 h-4 w-4 text-muted-foreground" />
                  <div>
                    <div className="text-[13px] font-semibold">Senha da conta</div>
                    <p className="text-xs text-muted-foreground">Altere sua senha periodicamente para manter sua conta segura</p>
                  </div>
                </div>
                <Button onClick={() => setShowPasswordDialog(true)} variant="outline" size="sm">
                  Alterar senha
                </Button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="flex items-start gap-3">
                  <Mail className="mt-0.5 h-4 w-4 text-muted-foreground" />
                  <div>
                    <div className="text-[13px] font-semibold">E-mail da conta</div>
                    <p className="text-xs text-muted-foreground">{email || "Atualize o e-mail associado à sua conta"}</p>
                  </div>
                </div>
                <Button
                  onClick={() => {
                    if (user && !user.emailVerified) {
                      toast({
                        title: "Email não verificado",
                        description: "Por favor, verifique seu email atual antes de alterá-lo.",
                        variant: "destructive",
                      });
                    } else {
                      setShowEmailDialog(true);
                    }
                  }}
                  variant="outline"
                  size="sm"
                >
                  Alterar e-mail
                </Button>
              </div>
            </SecaoConfig>
          )}
        </div>
      </PageContent>

      {/* Dialog para alterar senha */}
      <Dialog open={showPasswordDialog} onOpenChange={setShowPasswordDialog}>
        <DialogContent className="sm:max-w-[450px]" onCloseAutoFocus={e => e.preventDefault()}>
          <DialogHeader>
            <div className="flex items-center gap-2 mb-1">
              <div className="rounded-md bg-chip-neutral p-1.5">
                <Lock className="h-4 w-4 text-chip-neutral-fg" />
              </div>
              <DialogTitle className="text-lg">Alterar Senha</DialogTitle>
            </div>
            <DialogDescription className="text-sm">
              Digite sua senha atual e a nova senha desejada
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUpdatePassword} className="space-y-4 mt-4">
            <div className="space-y-1.5">
              <Label htmlFor="senha-atual" className="text-sm font-medium">
                Senha Atual
              </Label>
              <Input
                id="senha-atual"
                type="password"
                value={senhaAtual}
                onChange={(e) => setSenhaAtual(e.target.value)}
                required
                placeholder="Digite sua senha atual"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="senha-nova" className="text-sm font-medium">
                Nova Senha
              </Label>
              <Input
                id="senha-nova"
                type="password"
                value={senhaNova}
                onChange={(e) => setSenhaNova(e.target.value)}
                required
                minLength={6}
                placeholder="Mínimo de 6 caracteres"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="senha-confirmar" className="text-sm font-medium">
                Confirmar Nova Senha
              </Label>
              <Input
                id="senha-confirmar"
                type="password"
                value={senhaConfirmar}
                onChange={(e) => setSenhaConfirmar(e.target.value)}
                required
                minLength={6}
                placeholder="Confirme sua nova senha"
              />
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setShowPasswordDialog(false);
                  setSenhaAtual("");
                  setSenhaNova("");
                  setSenhaConfirmar("");
                }}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={loading} size="sm">
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                    Alterando...
                  </>
                ) : (
                  <>
                    <Lock className="mr-2 h-3.5 w-3.5" />
                    Alterar Senha
                  </>
                )}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog para alterar email */}
      <Dialog open={showEmailDialog} onOpenChange={setShowEmailDialog}>
        <DialogContent className="sm:max-w-[450px]" onCloseAutoFocus={e => e.preventDefault()}>
          <DialogHeader>
            <div className="flex items-center gap-2 mb-1">
              <div className="rounded-md bg-chip-neutral p-1.5">
                <Mail className="h-4 w-4 text-chip-neutral-fg" />
              </div>
              <DialogTitle className="text-lg">Alterar E-mail</DialogTitle>
            </div>
            <DialogDescription className="text-sm">
              Digite seu novo email e sua senha atual para confirmar
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUpdateEmail} className="space-y-4 mt-4">
            <div className="space-y-1.5">
              <Label htmlFor="novo-email" className="text-sm font-medium">
                Novo E-mail
              </Label>
              <Input
                id="novo-email"
                type="email"
                value={novoEmail}
                onChange={(e) => setNovoEmail(e.target.value)}
                placeholder="novo@email.com"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="senha-email" className="text-sm font-medium">
                Senha Atual
              </Label>
              <Input
                id="senha-email"
                type="password"
                value={senhaParaEmail}
                onChange={(e) => setSenhaParaEmail(e.target.value)}
                required
                placeholder="Digite sua senha para confirmar"
              />
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setShowEmailDialog(false);
                  setNovoEmail("");
                  setSenhaParaEmail("");
                }}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={loading} size="sm">
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                    Alterando...
                  </>
                ) : (
                  <>
                    <Mail className="mr-2 h-3.5 w-3.5" />
                    Alterar E-mail
                  </>
                )}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </Layout>
  );
}


function SecaoConfig({ titulo, descricao, children }: { titulo: string; descricao: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 md:grid-cols-[240px_minmax(0,1fr)] md:gap-8">
      <div>
        <h2 className="text-[15px] font-bold">{titulo}</h2>
        <p className="mt-1 text-[13px] text-muted-foreground">{descricao}</p>
      </div>
      <div className="max-w-2xl overflow-hidden rounded-lg border bg-card">{children}</div>
    </section>
  );
}

function LinhaInterruptor({
  id,
  titulo,
  descricao,
  marcado,
  desativado,
  onChange,
}: {
  id: string;
  titulo: string;
  descricao: string;
  marcado: boolean;
  desativado?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b px-5 py-4 last:border-b-0">
      <div className="min-w-0">
        <Label htmlFor={id} className="cursor-pointer">
          {titulo}
        </Label>
        <p className="text-xs text-muted-foreground">{descricao}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2.5">
        <span className={cn("text-xs font-semibold", marcado ? "text-chip-green-fg" : "text-muted-foreground")}>
          {marcado ? "Ativado" : "Desativado"}
        </span>
        <Switch id={id} checked={marcado} onCheckedChange={onChange} disabled={desativado} />
      </div>
    </div>
  );
}
