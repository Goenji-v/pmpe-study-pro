import assert from "node:assert/strict";
import test from "node:test";
import type { Materia, ConfiguracoesApp } from "../src/types";
import { disciplinaDoMaterial, apoioDoGrupo } from "../src/utils/bibliotecaHistorica";
import { materialCorrespondeAoAssunto } from "../src/utils/correspondenciaMateriais";
import { materiasVisiveisNosEstudos } from "../src/utils/destinoMissaoVisivel";
import { materiasDaFonte } from "../src/utils/fonteEstudo";
import { criarMateriaPessoal } from "../src/utils/materiaPessoal";

test("biblioteca resolve identificador antigo único e prioriza matéria exata", () => {
  const atual:Materia = {id:"curso-materia-historia",nome:"História",idsLegados:["historia-pe"],assuntos:[]};
  const material = {materia:"História",materiaId:"historia"};
  assert.equal(disciplinaDoMaterial(material,[atual]),atual);
  assert.equal(disciplinaDoMaterial({...material,materiaId:"outro"},[atual]),undefined);
  const outra = {...atual,id:"outra"};
  assert.equal(disciplinaDoMaterial(material,[atual,outra]),undefined);
  const antiga = {...atual,id:"historia"};
  assert.equal(disciplinaDoMaterial(material,[atual,antiga]),antiga);
});
test("títulos do plano antigo apontam para Word e Equivalências, sem unir assuntos criados à parte", () => {
  for(const [materia,assunto,nome,id] of [
    ["Informática","Word - aulas 1 e 2","Microsoft Word","informatica/inf.word"],
    ["RLM","Equivalências","Equivalências lógicas","rlm/rlm.equivalencia"]]){
    const origem = {materia,assunto,assuntoId:"antigo"};
    const atual = {materia, assunto:nome, assuntoId:"atual",identidadeConteudoId:id};
    assert.ok(materialCorrespondeAoAssunto(origem,atual));
    assert.ok(!materialCorrespondeAoAssunto(origem,{...atual,assuntoId:"individual:separado"}));
    assert.ok(!materialCorrespondeAoAssunto({...origem,materia:"História"},atual));
  }
});
test("material coletivo pode ser consultado sem fundir notas, atalhos ou outras disciplinas", () => {
  const material = {materia:"História",assunto:"Guerra dos Mascates e Revolução Pernambucana"};
  const alvo = {materia:"História", assunto:"Guerra dos Mascates",identidadeConteudoId:"historia-pe/hist.mascates"};
  assert.ok(apoioDoGrupo(material,alvo));
  assert.ok(apoioDoGrupo(material,{...alvo,assunto:"Revolução Pernambucana"}));
  assert.ok(!materialCorrespondeAoAssunto(material,alvo));
  assert.ok(!apoioDoGrupo(material,{...alvo,assunto:"Revolução Praieira"}));
  assert.ok(!apoioDoGrupo(material,{...alvo,assuntoId:"individual:outra"}));
  assert.ok(!apoioDoGrupo({...material,materia:"Geografia"},alvo));
});
test("a matéria do curso conserva Sílaba em Meus assuntos sem duplicar ou alterar o plano", () => {
  const {materia,modulo} = criarMateriaPessoal("Português","Sílaba","media");
  const importado = {id:"curso:a:modulo:1",nome:"Português",ordem:1,assuntos:[{...modulo.assuntos[0],id:"outra",nome:"Verbos"}]};
  materia.modulos = [importado,modulo];
  materia.assuntos = materia.modulos.flatMap(m=>m.assuntos);
  const config = {fonteEstudo:{tipo:"curso",cursoId:"a"}, cursos:[{id:"a"}], cursosAtivosIds:["a"]} as unknown as ConfiguracoesApp;
  const antes = structuredClone(materia);
  assert.deepEqual(materiasVisiveisNosEstudos([materia],config)[0].assuntos.map(a=>a.nome),["Verbos","Sílaba"]);
  assert.deepEqual(materiasDaFonte([materia],config)[0].assuntos.map(a=>a.nome),["Verbos"]);
  assert.deepEqual(materia,antes);
});
