import { criarPrimeiraRevisao } from "../src/utils/revisoes.ts";
import { existeHistoricoDoAssunto } from "../src/utils/historicoAssuntoEquivalente.ts";
import { pertenceAoMesmoHistorico } from "../src/utils/historicoRevisoesIntegrado.ts";
import { indexarIdentidadesConteudo, chaveAssociacaoConteudo } from "../src/utils/identidadeConteudo.ts";
import { listarAssuntosUnificadosComModulo } from "../src/services/conteudos/navegarConteudos.ts";
import { correspondeAoAssunto } from "../src/utils/metricasAssunto.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { criarMateriaPessoal, novoAssuntoManual } from "../src/utils/materiaPessoal.ts";
import { acrescentarAssuntos, buscarReferencias, criarDestino } from "../src/utils/distribuirMateriais.ts";
const {materia}=criarMateriaPessoal("Raciocínio Lógico","Analogias e equivalências","media");
const origem=materia.assuntos[0];
origem.pdf="https://exemplo.invalid/resumo.pdf";
origem.concluido=true;
const novos=["Analogias","Equivalências"].map(n=>novoAssuntoManual(materia.nome,"Meus assuntos",n,"media"));
const final=acrescentarAssuntos(materia,novos);
const escolhas={teste:{origemId:origem.id,materiaId:materia.id,decididoEm:"",destinoNome:origem.nome,destinoId:"proprio",
  distribuicao:novos.map((a,i)=>({id:a.id,nome:a.nome,recursos:i?["nuvem:abc"]:["nuvem:abc","link:pdf-do-assunto"]}))}};
test("um PDF, dois destinos, históricos separados e links seletivos",()=>{
  assert.equal(final.assuntos.length,3);
  assert.equal(final.assuntos[0].concluido,true);
  for (const [i,a] of novos.entries()){
    const refs=buscarReferencias([final],escolhas,final.id,a.id);
    assert.deepEqual([...refs.nuvem],["abc"]);
    assert.equal(refs.links.length,i?0:1);
    assert.equal(a.concluido,false);
    assert.deepEqual(a.materiais,[]);
  }
});
test("desfazer, remover origem ou trocar matéria nunca cruza vínculos",()=>{
  assert.equal(buscarReferencias([final],{},final.id,novos[0].id).nuvem.size,0);
  assert.equal(buscarReferencias([],escolhas,final.id,novos[0].id).nuvem.size,0);
  assert.equal(buscarReferencias([final],escolhas,"outra",novos[0].id).nuvem.size,0);
});

test("RLM permite separar inferências e deduções mesmo se o edital as reunir",()=>{
  const {materia:m}=criarMateriaPessoal("Raciocínio Lógico","Analogias, inferências, deduções, equivalências e argumentação","media");
  const original=m.assuntos[0];
  original.id="curso:bloco";
  original.concluido=true;
  original.pdf="https://example.invalid/aula.pdf";
  const destinos=["ANALOGIAS","INFERÊNCIAS","DEDUÇÕES","EQUIVALÊNCIAS"].map(n=>criarDestino(m.nome,n));
  const chave=chaveAssociacaoConteudo(m.nome,original.nome);
  const vinculos={[chave]:{decididoEm:"",origemId:original.id,materiaId:m.id,destinoId:"proprio",destinoNome:original.nome,
    distribuicao:destinos.map(a=>({id:a.id,nome:a.nome,recursos:["link:pdf-do-assunto"]}))}};
  const [organizada]=indexarIdentidadesConteudo([acrescentarAssuntos(m,destinos)],vinculos);
  const lista=listarAssuntosUnificadosComModulo(organizada);
  assert.equal(lista.length,5);
  for (const alvo of destinos){
    assert.equal(buscarReferencias([organizada],vinculos,m.id,alvo.id).links.length,1);
    const registros=lista.filter(({modulo,assunto})=>correspondeAoAssunto({
      materia:m.nome,materiaId:m.id,assunto:alvo.nome,assuntoId:alvo.id
    },organizada,modulo,assunto));
    assert.deepEqual(registros.map(r=>r.assunto.id),[alvo.id]);
    assert.equal(registros[0].assunto.concluido,false);
  }
  const [semVinculo]=indexarIdentidadesConteudo([organizada],{});
  assert.equal(listarAssuntosUnificadosComModulo(semVinculo).length,5);
});

test("revisões dos destinos explícitos não entram no ciclo de revisão do bloco",()=>{
  const base={materia:"Raciocínio Lógico",materiaId:"rlm"};
  const bloco=criarPrimeiraRevisao({...base,assunto:"Lógica proposicional",assuntoId:"bloco"});
  const separado=criarPrimeiraRevisao({...base,assunto:"Equivalências",assuntoId:"individual:equivalencias"});
  assert.equal(separado.revisaoIndividualDoAssunto,true);
  assert.equal(pertenceAoMesmoHistorico(bloco,separado),false);
  assert.equal(existeHistoricoDoAssunto([bloco],separado,true),false);
  assert.equal(existeHistoricoDoAssunto([separado],separado,true),true);
});
