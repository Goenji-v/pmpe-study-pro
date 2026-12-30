import type { Materia, ItemLixeira, Assunto, ProgressoAnterior } from "../types";
import { normalizarTexto } from "./materiaPessoal";

const prazo = 30 * 86400000;
export const restante = (item: ItemLixeira, agora = Date.now()) =>
  Math.max(0, Math.ceil((item.excluido + prazo - agora) / 86400000));
export function guardarItens(anteriores: ItemLixeira[] = [], novos: ItemLixeira[], agora = Date.now()) {
  return [...novos,...anteriores.filter(i => (i.tipo === "Material" || restante(i, agora) > 0) &&
    !novos.some(n => n.tipo === i.tipo && n.dado.id === i.dado.id))];
}
export function restaurarArvore(materias: Materia[], item: ItemLixeira): Materia[] {
  if (item.tipo === "Matéria") {
    if (materias.some(m => m.id === item.dado.id || normalizarTexto(m.nome) === normalizarTexto(item.dado.nome))) return materias;
    return [...materias,item.dado];
  }
  if (item.tipo==="Conclusão" || !("materia" in item)) return materias;
  const m = materias.find(m=>m.id === item.materia);
  if (!m) return materias;
  let modulos = m.modulos?.length ? m.modulos : [{id:"modulo-geral-"+m.id,nome:"Geral",ordem:0,assuntos:m.assuntos}];
  if (item.tipo === "Módulo") {
    if (modulos.some(mod=>mod.id===item.dado.id || normalizarTexto(mod.nome)===normalizarTexto(item.dado.nome))) return materias;
    modulos = [...modulos,item.dado].sort((a,b)=>a.ordem-b.ordem);
  } else if (item.tipo === "Assunto") {
    if (!modulos.some(mod=>mod.id===item.modulo) || modulos.some(mod=>mod.assuntos.some(a=>a.id===item.dado.id ||
      (mod.id===item.modulo && normalizarTexto(a.nome)===normalizarTexto(item.dado.nome))))) return materias;
    modulos = modulos.map(mod=>mod.id===item.modulo ? {...mod,assuntos:[...mod.assuntos,item.dado]} : mod);
  } else {
    const alvo = modulos.flatMap(mod=>mod.assuntos).find(a=>a.id===item.assunto);
    if (!alvo || alvo.materiais?.some(a=>a.id===item.dado.id || a.url===item.dado.url)) return materias;
    modulos = modulos.map(mod=>({...mod,assuntos:mod.assuntos.map(a=>a.id===alvo.id ?
      {...a,materiais:[...(a.materiais??[]),item.dado]} : a)}));
  }
  return materias.map(atual=>atual.id===m.id ? {...atual,modulos,assuntos:modulos.flatMap(mod=>mod.assuntos)} : atual);
}

export function progressoAnterior(materia:string,modulo:string,assunto:Assunto):ProgressoAnterior {
  const {id,nome,concluido,concluidoEm,conclusaoOrigem}=assunto;
  return {tipo:"Conclusão",materia,modulo,dado:{id,nome,concluido,concluidoEm,conclusaoOrigem,
    aulas:(assunto.aulas??[]).map(({id,concluida,concluidaEm})=>({id,concluida,concluidaEm}))}};
}
export function restaurarProgresso(atual:Assunto,antes:ProgressoAnterior["dado"]):Assunto{
  return {...atual,concluido:antes.concluido,concluidoEm:antes.concluidoEm,conclusaoOrigem:antes.conclusaoOrigem,
    aulas:atual.aulas?.map(a=>{
      const anterior=antes.aulas.find(l=>l.id===a.id);
      return anterior?{...a,concluida:anterior.concluida,concluidaEm:anterior.concluidaEm}:a;
    })};
}
