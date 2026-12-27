import assert from "node:assert/strict";
import test from "node:test";
import { criarMateriaPessoal, novoAssuntoManual } from "../src/utils/materiaPessoal.ts";
import { acrescentarAssuntos, buscarReferencias } from "../src/utils/distribuirMateriais.ts";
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
