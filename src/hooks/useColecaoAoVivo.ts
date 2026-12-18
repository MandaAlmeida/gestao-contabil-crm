import { useEffect, useState } from "react";
import { collection, onSnapshot } from "@/lib/localDb";
import { db } from "@/lib/firebase";

/**
 * Lê uma coleção do banco local e acompanha alterações em tempo real.
 * Só leitura: usada pelo menu (contadores) e pela busca global.
 */
export function useColecaoAoVivo<T extends { id: string }>(nome: string, ativo = true): T[] {
  const [itens, setItens] = useState<T[]>([]);

  useEffect(() => {
    if (!ativo) return;
    const parar = onSnapshot(collection(db, nome), (snapshot: { docs: { id: string; data: () => Record<string, unknown> }[] }) => {
      setItens(
        snapshot.docs
          .map((d) => ({ id: d.id, ...d.data() }) as unknown as T)
          .filter((item) => (item as { ativo?: boolean }).ativo !== false),
      );
    });
    return parar;
  }, [nome, ativo]);

  return itens;
}
