import { useDesfazerConclusao } from "../hooks/useLixeira";
import { useState } from "react";
import { RotateCcw, Trash2 } from "lucide-react";
import { useApp } from "../context/AppContext";
import { useToast } from "../context/ToastContext";
import type { ItemLixeira } from "../types";
import { restante, restaurarArvore } from "../utils/lixeira";
import "./Lixeira.css";

export default function Lixeira({ pagina = false }: { pagina?: boolean }) {
  const {configuracoes,setConfiguracoes,materias,setMaterias,sessoes,setSessoes,questoes,setQuestoes} = useApp();
  const desfazer=useDesfazerConclusao();
  const {showToast}=useToast();
  const [erro,setErro]=useState("");
  const itens=(configuracoes.lixeira??[]).filter(i=>restante(i)>0);
  function restaurar(item:ItemLixeira) {
    setErro("");
    if (!restante(item)) return setErro("O prazo para este item acabou.");
    const conflito="Já existe um registro com esse nome ou código. Nenhum dado foi substituído.";
    if (item.tipo==="Conclusão") return desfazer(item);
    if (item.tipo==="Sessão") {
      if(sessoes.some(s=>s.id===item.dado.id)) return setErro(conflito);
      setSessoes(atuais=>[...atuais,item.dado].sort((a,b)=>Date.parse(b.data)-Date.parse(a.data)));
    } else if (item.tipo==="Questões") {
      if(questoes.some(q=>q.id===item.dado.id)) return setErro(conflito);
      setQuestoes(atuais=>[...atuais,item.dado].sort((a,b)=>Date.parse(b.data)-Date.parse(a.data)));
    } else if(item.tipo!=="Material"){
      if (restaurarArvore(materias,item)===materias) return setErro("Confira se já existe um item igual ou se é preciso restaurar primeiro a matéria, o módulo ou o assunto.");
      setMaterias(atuais=>restaurarArvore(atuais,item));
    }
    setConfiguracoes(c=>({...c,lixeira:c.lixeira?.filter(i=>i.chave!==item.chave)}));
    showToast("Restaurado · "+item.nome,"success");
  }
  const lista = <>
    <p>Restaure em até 30 dias. Arquivos continuam ocupando espaço na nuvem. O histórico e as revisões têm registros próprios.</p>
    {erro && <p role="alert">{erro}</p>}
    {!itens.length && <p>Nenhum item para restaurar.</p>}
    {itens.map(i=><div key={i.chave}><div><strong>{i.nome}</strong>
      <small>{i.tipo} · {new Date(i.excluido).toLocaleDateString("pt-BR")} · {restante(i)} d restantes</small></div>
      <button type="button" onClick={()=>restaurar(i)}><RotateCcw size={15}/> {i.tipo==="Conclusão"?"Desfazer conclusão":"Restaurar"}</button></div>)}
  </>;
  if (pagina) return <div className="sp-lixeira">
    <strong>{itens.length} {itens.length === 1 ? "item disponível" : "itens disponíveis"}</strong>
    {lista}
  </div>;
  return <details className="sp-lixeira" onToggle={() => setErro("")}>
    <summary><Trash2 size={16}/> Lixeira <span>{itens.length}</span></summary>
    {lista}
  </details>;
}
