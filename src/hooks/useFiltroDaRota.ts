import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

/** Estado que outras telas (painel, busca global) enviam ao navegar para uma lista. */
export interface FiltroDaRota {
  busca?: string;
  statusFilter?: string;
  responsavelFilter?: string;
  abrirId?: string;
}

/** Aplica o filtro recebido pela navegação uma vez por navegação. */
export function useFiltroDaRota(aplicar: (filtro: FiltroDaRota) => void) {
  const location = useLocation();
  const ultimaChave = useRef<string | null>(null);
  const aplicarRef = useRef(aplicar);
  aplicarRef.current = aplicar;

  useEffect(() => {
    const estado = location.state as FiltroDaRota | null;
    if (!estado || ultimaChave.current === location.key) return;
    ultimaChave.current = location.key;
    aplicarRef.current(estado);
  }, [location.key, location.state]);
}
