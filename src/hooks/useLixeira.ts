import { useApp } from "../context/AppContext";
import { guardarItens } from "../utils/lixeira";
import type { ConteudoExcluido } from "../types";

export function useLixeira() {
  const {setConfiguracoes} = useApp();
  return (...dados: ConteudoExcluido[]) => {
    if (!dados.length) return;
    const novos = dados.map(item=>({...item,chave:crypto.randomUUID(),excluido:Date.now(),
      nome:"nome" in item.dado ? item.dado.nome : item.dado.materia+" · "+item.dado.assunto}));
    setConfiguracoes(c=>({...c,lixeira:guardarItens(c.lixeira,novos)}));
  };
}
