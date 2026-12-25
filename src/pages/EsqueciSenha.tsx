import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft } from "lucide-react";
import { CustomAlert } from "@/components/CustomAlert";
import { AuthLayout } from "@/components/app/AuthLayout";

export default function EsqueciSenha() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const { resetPassword } = useAuth();
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess(false);
    setLoading(true);

    try {
      await resetPassword(email);
      setSuccess(true);
      toast({
        title: "Email enviado!",
        description: "Verifique sua caixa de entrada para redefinir a senha.",
      });
    } catch (err: any) {
      let errorMessage = "Erro ao enviar email. Tente novamente.";
      
      switch (err.code) {
        case "auth/user-not-found":
          errorMessage = "Usuário não encontrado.";
          break;
        case "auth/invalid-email":
          errorMessage = "Email inválido.";
          break;
        case "auth/network-request-failed":
          errorMessage = "Erro de conexão. Verifique sua internet.";
          break;
      }
      
      setError(errorMessage);
      toast({
        title: "Erro ao enviar email",
        description: errorMessage,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout titulo="Recuperar senha" descricao="Digite seu e-mail para receber as instruções de recuperação.">
      {success ? (
        <div className="space-y-4">
          <CustomAlert variant="success" title="E-mail enviado">
            <p>
              Um e-mail foi enviado para <strong>{email}</strong>. Verifique sua caixa de entrada e siga as instruções para
              redefinir sua senha.
            </p>
          </CustomAlert>
          <Button asChild variant="outline" className="w-full">
            <Link to="/login">
              <ArrowLeft />
              Voltar para o login
            </Link>
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <CustomAlert variant="destructive" title="Erro">
              {error}
            </CustomAlert>
          )}

          <div className="space-y-2">
            <Label htmlFor="email">E-mail</Label>
            <Input
              id="email"
              type="email"
              placeholder="seu@email.com"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={loading}
            />
          </div>

          <Button type="submit" className="h-10 w-full" disabled={loading}>
            {loading ? "Enviando…" : "Enviar e-mail de recuperação"}
          </Button>

          <div className="text-center">
            <Link to="/login" className="inline-flex items-center gap-1 text-[13px] font-semibold text-link underline-offset-2 hover:underline">
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar para o login
            </Link>
          </div>
        </form>
      )}
    </AuthLayout>
  );
}
