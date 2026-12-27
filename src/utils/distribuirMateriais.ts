import { novoAssuntoManual } from "./materiaPessoal";
import type { Assunto, ConfiguracoesApp, Materia, MaterialAssunto } from "../types";
import { listarAssuntosUnificadosComModulo, listarModulosDaMateria } from "../services/conteudos/navegarConteudos";
import { listarMateriaisDaEstrutura } from "./materiaisDoConteudo";

export function recursosDoAssunto(a:Assunto): MaterialAssunto[] {
  const links=[...(a.aulas??[]),{nome:"Aula",id:"principal",url:a.aula},{nome:"Questões",id:"questoes",url:a.questoes}];
  const materiais=[...(a.materiais??[]),...links.map(l=>({
    id:"atalho-"+l.id,nome:l.nome,url:l.url??"",tipo:"link" as const,criadoEm:""
  }))];
  return listarMateriaisDaEstrutura({materiais,pdf:a.pdf}).map(r=>({...r,criadoEm:""}));
}

// Guardamos só os IDs. Uma edição ou remoção do recurso original se reflete nos destinos.
export function buscarReferencias(materias:Materia[], escolhas:ConfiguracoesApp["associacoesConteudo"],
  materiaId?:string, assuntoId?:string, legados:readonly string[] = []) {
  const nuvem=new Set<string>();
  const links:MaterialAssunto[]=[];
  if (materiaId && assuntoId) {
    for (const escolha of Object.values(escolhas??{})) {
      if(escolha.materiaId!==materiaId || !escolha.distribuicao) continue;
      const ids=new Set(escolha.distribuicao.filter(d=>d.id===assuntoId || legados.includes(d.id)).flatMap(d=>d.recursos));
      if (!ids.size) continue;
      const materia=materias.find(m=>m.id===materiaId);
      const origem=materia && listarAssuntosUnificadosComModulo(materia).find(({assunto:a})=>
        a.id===escolha.origemId || a.idsLegados?.includes(escolha.origemId!))?.assunto;
      if(!origem) continue;
      for(const id of ids) if(id.startsWith("nuvem:")) nuvem.add(id.slice(6));
      for(const r of recursosDoAssunto(origem)) if(ids.has("link:"+r.id)) {
        links.push({...r,id:origem.id+":"+r.id});
      }
    }
  }
  return {nuvem,links};
}

// Os destinos explícitos da divisão mantêm a identidade mesmo quando o edital usa um nome coletivo.
export function criarDestino(materia:string, nome:string) {
  const assunto=novoAssuntoManual(materia,"Meus assuntos",nome,"media");
  return {...assunto,id:"individual:"+assunto.id};
}

export function acrescentarAssuntos(m:Materia, novos:Assunto[]) {
  const modulos=m.modulos?.length ? m.modulos : listarModulosDaMateria(m);
  const id="modulo-pessoal-"+m.id;
  const atual=modulos.find(mod=>mod.id===id);
  const final=atual ? modulos.map(mod=>mod.id===id ? {...mod,assuntos:[...mod.assuntos,...novos]} : mod) :
    [...modulos,{id,nome:"Meus assuntos",ordem:modulos.length,assuntos:novos}];
  return {...m,modulos:final,assuntos:final.flatMap(mod=>mod.assuntos)};
}
