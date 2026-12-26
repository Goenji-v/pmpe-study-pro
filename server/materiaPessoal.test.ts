import assert from "node:assert/strict";
import test from "node:test";
import { criarMateriaPessoal, moduloPessoal } from "../src/utils/materiaPessoal";
import { materiasVisiveisNosEstudos } from "../src/utils/destinoMissaoVisivel";
import { modulosCadastro } from "../src/utils/modulosCadastro";
import { materiasDaFonte } from "../src/utils/fonteEstudo";
import type { ConfiguracoesApp } from "../src/types";

test("a criação preserva o primeiro assunto e o vínculo ao seu próprio módulo nas duas fontes", () => {
  const {materia,modulo} = criarMateriaPessoal(" História local ", " Revoluções ", "alta");
  assert.equal(materia.nome, "História local");
  assert.equal(moduloPessoal(materia), modulo);
  assert.equal(materia.assuntos[0].prioridade,"alta");
  assert.equal(materia.assuntos[0].nome,"Revoluções");
  for (const curso of [false,true]) {
    const [cadastro] = modulosCadastro([materia],{curso,edital:!curso});
    assert.equal(cadastro.modulos?.[0]?.assuntos[0].id,materia.assuntos[0].id);
  }
});

test("matérias pessoais, mesmo vazias, aparecem em Conteúdos sem modificar o filtro do plano ou expor outras fontes", () => {
  const config = {fonteEstudo:{tipo:"curso",cursoId:"a"}, cursos:[{id:"a"}], cursosAtivosIds:["a"]} as unknown as ConfiguracoesApp;
  const lista = [criarMateriaPessoal("História local","","alta").materia,
    criarMateriaPessoal("Agroecologia","Clima","media").materia,
    {id:"oculta",nome:"Outra fonte",assuntos:[]}];
  const antes = structuredClone(lista);
  assert.deepEqual(materiasDaFonte(lista,config),[]);
  const visiveis = materiasVisiveisNosEstudos(lista,config);
  assert.deepEqual(visiveis.map(m=>m.nome),["História local","Agroecologia"]);
  assert.equal(visiveis[1].assuntos[0].nome,"Clima");
  assert.deepEqual(lista,antes);
});
