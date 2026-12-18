import { useCallback, useEffect, useMemo, useState } from "react";

/** Seleção de linhas para ações em lote. Descarta ids que saíram da lista. */
export function useSelecao(idsVisiveis: string[]) {
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const chave = idsVisiveis.join("|");

  useEffect(() => {
    setSelecionados((atual) => {
      const visiveis = new Set(chave ? chave.split("|") : []);
      const filtrado = new Set([...atual].filter((id) => visiveis.has(id)));
      return filtrado.size === atual.size ? atual : filtrado;
    });
  }, [chave]);

  const alternar = useCallback((id: string, marcar?: boolean) => {
    setSelecionados((atual) => {
      const novo = new Set(atual);
      const deveMarcar = marcar ?? !novo.has(id);
      if (deveMarcar) novo.add(id);
      else novo.delete(id);
      return novo;
    });
  }, []);

  const alternarTodos = useCallback(
    (marcar: boolean) => setSelecionados(marcar ? new Set(chave ? chave.split("|") : []) : new Set()),
    [chave],
  );

  const limpar = useCallback(() => setSelecionados(new Set()), []);

  return useMemo(
    () => ({
      selecionados,
      quantidade: selecionados.size,
      estaSelecionado: (id: string) => selecionados.has(id),
      alternar,
      alternarTodos,
      limpar,
    }),
    [selecionados, alternar, alternarTodos, limpar],
  );
}
