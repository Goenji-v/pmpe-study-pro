import assert from "node:assert/strict";
import test from "node:test";
import { criarMateriaPessoal, moduloPessoal } from "../src/utils/materiaPessoal";
import { materiasVisiveisNosEstudos } from "../src/utils/destinoMissaoVisivel";
import { modulosCadastro } from "../src/utils/modulosCadastro";
import { materiasDaFonte } from "../src/utils/fonteEstudo";
import { listarAssuntosUnificadosComModulo } from "../src/services/conteudos/navegarConteudos";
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

test("nome digitado em maiúsculas preserva a identificação e o título ampliado do assunto", () => {
  const { materia, modulo } = criarMateriaPessoal("DIREITO CONSTITUCIONAL", "NACIONALIDADE", "media");
  const [{ assunto }] = listarAssuntosUnificadosComModulo(materia);
  assert.equal(assunto.nome, "DIREITO DE NACIONALIDADE");
  assert.equal(assunto.id, modulo.assuntos[0].id);
  assert.equal(modulo.assuntos[0].nome, "NACIONALIDADE");
  const antigo = criarMateriaPessoal("Direito Constitucional", "Nacionalidade", "media");
  const [anterior] = listarAssuntosUnificadosComModulo(antigo.materia);
  assert.equal(anterior.assunto.nome, "Direito de nacionalidade");
  assert.equal(anterior.assunto.identidadeConteudo?.id, assunto.identidadeConteudo?.id);
});
