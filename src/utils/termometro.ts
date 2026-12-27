import type { Materia, RegistroQuestao, Revisao } from "../types";
import { listarAssuntosUnificadosComModulo, conteudoConcluido } from "../services/conteudos/navegarConteudos";
import { chaveDaMateria, MINIMO_QUESTOES_DIAGNOSTICO } from "./desempenhoMaterias";
import { correspondeAoAssunto } from "./metricasAssunto";

const taxa=(a:number,b:number)=>b?Math.round(100*a/b):null;
function resultado(qs:RegistroQuestao[]){
  const certas=qs.reduce((s,q)=>s+q.certas,0);
  const erros=qs.reduce((s,q)=>s+q.erradas,0);
  const total=certas+erros;
  return {certas,erros,total,taxa:taxa(certas,total)};
}
function dataLocal(valor:string) {
  return new Date(valor.length===10?valor+"T00:00:00":valor).getTime();
}
export function termometro(materia:Materia,questoes:RegistroQuestao[],revisoes:Revisao[],hoje=new Date()){
  const inicio=(dias:number)=>new Date(hoje.getFullYear(),hoje.getMonth(),hoje.getDate()-dias).getTime();
  const [amanha,semana,anterior]=[inicio(-1),inicio(6),inicio(13)];
  const pertence=(v:{materiaId?:string;materia:string})=>v.materiaId===materia.id ||
    (!!v.materiaId && materia.idsLegados?.includes(v.materiaId)) || chaveDaMateria(v.materia)===chaveDaMateria(materia.nome);
  const qs=questoes.filter(pertence);
  const geral=resultado(qs);
  const atual=resultado(qs.filter(q=>dataLocal(q.data)>=semana&&dataLocal(q.data)<amanha));
  const passada=resultado(qs.filter(q=>dataLocal(q.data)>=anterior&&dataLocal(q.data)<semana));
  const evolucao=atual.taxa!==null&&passada.taxa!==null?atual.taxa-passada.taxa:null;
  const assuntos=listarAssuntosUnificadosComModulo(materia);
  const edital=assuntos.filter(({assunto:a})=>!a.foraDoEditalAtual && !a.complementarAoEdital &&
    (a.origemEditalId || a.origemConteudo==="edital" || a.origemConteudo==="mesclado"));
  const base=edital.length?edital:assuntos.filter(({assunto:a})=>!a.foraDoEditalAtual);
  const concluidos=base.filter(({assunto})=>conteudoConcluido(assunto)).length;
  const rs=revisoes.filter(r=>pertence(r)&&!r.integradaEmId&&(r.concluida||dataLocal(r.dataPrevista)<amanha));
  const feitas=rs.filter(r=>r.concluida).length;
  const indicadores=[
    {nome:"Acertos",peso:50,valor:geral.taxa,parte:geral.certas,total:geral.total},
    {nome:edital.length?"Edital":"Conteúdos",peso:30,valor:taxa(concluidos,base.length),parte:concluidos,total:base.length},
    {nome:"Revisões",peso:20,valor:taxa(feitas,rs.length),parte:feitas,total:rs.length}
  ];
  const pesos=indicadores.reduce((s,i)=>s+(i.valor!==null?i.peso:0),0);
  const indice=pesos && (geral.total||concluidos||rs.length) ?
    Math.round(indicadores.reduce((s,i)=>s+i.peso*(i.valor??0),0)/pesos):null;
  const pontos=assuntos.map(({assunto,modulo})=>({
    id:assunto.id,nome:assunto.nome,...resultado(qs.filter(q=>correspondeAoAssunto(q,materia,modulo,assunto)))
  })).filter(p=>p.erros).sort((a,b)=>b.erros-a.erros);
  const pontoFraco=pontos.filter(p=>p.total>=MINIMO_QUESTOES_DIAGNOSTICO && p.taxa!==null && p.taxa<70)
    .sort((a,b)=>(a.taxa??0)-(b.taxa??0))[0];
  return {id:materia.id,nome:materia.nome,indicadores,indice,geral,evolucao,atual,passada,pontos,pontoFraco};
}
