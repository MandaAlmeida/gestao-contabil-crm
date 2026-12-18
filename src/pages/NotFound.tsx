import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-md rounded-lg border bg-card p-8 text-center">
        <p className="text-sm font-semibold tabular-nums text-muted-foreground">Erro 404</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">Página não encontrada</h1>
        <p className="mt-2 text-[13px] text-muted-foreground">
          O endereço <span className="font-mono text-foreground">{location.pathname}</span> não existe ou foi movido.
        </p>
        <Button asChild className="mt-6">
          <Link to="/">Voltar para a Visão de clientes</Link>
        </Button>
      </div>
    </div>
  );
};

export default NotFound;
