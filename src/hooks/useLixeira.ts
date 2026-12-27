import { useToast } from "../context/ToastContext";
import { atualizarAssuntoNaArvore } from "../services/conteudos/migrarEstruturaConteudos";
import { encontrarAssunto } from "../services/conteudos/navegarConteudos";
import { restaurarProgresso, restante } from "../utils/lixeira";
import type { ItemLixeira } from "../types";
import { useApp } from "../context/AppContext";
import { guardarItens } from "../utils/lixeira";
import type { ConteudoExcluido } from "../types";

export function useLixeira() {
  const {setConfiguracoes} = useApp();
  return (...dados: ConteudoExcluido[]):ItemLixeira|undefined => {
    if (!dados.length) return;
    const novos = dados.map(item=>({...item,chave:crypto.randomUUID(),excluido:Date.now(),
      nome:"nome" in item.dado ? item.dado.nome : item.dado.materia+" · "+item.dado.assunto}));
    setConfiguracoes(c=>({...c,lixeira:guardarItens(c.lixeira,novos)}));
    return novos[0];
  };
}

export function useDesfazerConclusao(){
  const {materias,setMaterias,setConfiguracoes,definirConclusaoAssunto}=useApp();
  const {showToast}=useToast();
  return (item:ItemLixeira)=>{
    if(item.tipo!=="Conclusão"||!restante(item))return;
    const m=materias.find(m=>m.id===item.materia);
    const atual=m && encontrarAssunto(m,item.dado.id,item.modulo)?.assunto;
    if(!atual || atual.id!==item.dado.id || atual.aulas?.some(a=>a.concluidaEm && Date.parse(a.concluidaEm)>item.excluido+1000)
      || (atual.concluidoEm && Date.parse(atual.concluidoEm)>item.excluido+1000)){
      showToast("Não foi possível desfazer. Confira se o assunto existe ou se há progresso mais recente.","error");
      return;
    }
    definirConclusaoAssunto(item.materia,item.dado.id,item.dado.concluido,item.modulo,"ja-estudado",true);
    setMaterias(ms=>ms.map(m=>m.id===item.materia?
      atualizarAssuntoNaArvore(m,item.dado.id,a=>restaurarProgresso(a,item.dado),item.modulo):m));
    setConfiguracoes(c=>({...c,lixeira:c.lixeira?.filter(i=>i.chave!==item.chave)}));
    showToast("Progresso anterior restaurado. Revisões preservadas.","success");
  };
}
