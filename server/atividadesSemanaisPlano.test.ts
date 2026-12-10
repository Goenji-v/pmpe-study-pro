import assert from "node:assert/strict";
import test from "node:test";

import { criarPlanoCalendario } from "../src/utils/planoCalendario";
import { aplicarDiasAtividadesSemanais } from "../src/utils/atividadesSemanaisPlano";
import { projetarPlanoCompactado } from "../src/utils/projecaoCronogramaIndividual";
import { getMissaoDoDiaOuProxima } from "../src/utils/planoUtils";
import type { SemanaPlano } from "../src/data/planoPMPE";

test("redação e simulado permanecem no domingo por padrão", () => {
  const plano = aplicarDiasAtividadesSemanais(criarPlanoCalendario(1, true));
  const primeira = plano[0];
  const domingo = primeira?.dias.find((dia) => dia.numero === 7);

  assert.ok(domingo?.missoes.some((missao) => missao.tipo === "redacao"));
  assert.ok(domingo?.missoes.some((missao) => missao.tipo === "simulado"));
});

test("usuário pode mover redação e simulado sem alterar as missões normais", () => {
  const original = criarPlanoCalendario(1, true);
  const conteudoAntes = original[0]?.dias
    .flatMap((dia) => dia.missoes)
    .filter((missao) => missao.tipo === "conteudo").length;

  const plano = aplicarDiasAtividadesSemanais(original, {
    diaRedacaoSemanal: "sab",
    diaSimuladoSemanal: "qua",
  });

  const semana = plano[0];
  const quarta = semana?.dias.find((dia) => dia.numero === 3);
  const sabado = semana?.dias.find((dia) => dia.numero === 6);
  const domingo = semana?.dias.find((dia) => dia.numero === 7);
  const conteudoDepois = semana?.dias
    .flatMap((dia) => dia.missoes)
    .filter((missao) => missao.tipo === "conteudo").length;

  assert.ok(quarta?.missoes.some((missao) => missao.tipo === "simulado"));
  assert.ok(sabado?.missoes.some((missao) => missao.tipo === "redacao"));
  assert.equal(domingo?.missoes.some((missao) => missao.tipo === "redacao"), false);
  assert.equal(domingo?.missoes.some((missao) => missao.tipo === "simulado"), false);
  assert.equal(conteudoDepois, conteudoAntes);
});

test("redação independente reserva a semana para as demais matérias e mantém o simulado", () => {
  const original = criarPlanoCalendario(1, true);
  const plano = aplicarDiasAtividadesSemanais(original, { redacaoIndependente: true });
  for (const semana of plano) {
    const missoes = semana.dias.flatMap(dia => dia.missoes);
    assert.equal(missoes.some(m => m.tipo === "redacao" || m.materia === "Redação"), false);
    assert.equal(missoes.filter(m => m.tipo === "simulado").length, 1);
  }
});


test("aulas de redação seguem o dia escolhido, inclusive em semanas incompletas", () => {
  const original = [{
    numero: 1, nome: "Semana 01", dias: [
      { numero: 4, missoes: [{ id: "tese", numero: 1, materia: "Redação", assunto: "Tema, tese e planejamento", tipo: "conteudo" as const }] },
      { numero: 7, missoes: [] },
    ],
  }];
  for (const [dia, numero] of [["seg", 1], ["ter", 2], ["qua", 3], ["qui", 4], ["sex", 5], ["sab", 6], ["dom", 7]] as const) {
    const plano = aplicarDiasAtividadesSemanais(original, { diaRedacaoSemanal: dia, diaSimuladoSemanal: dia });
    assert.equal(plano[0].dias.find(d => d.missoes.some(m => m.id === "tese"))?.numero, numero);
    assert.equal(plano[0].dias.find(d => d.missoes.some(m => m.tipo === "simulado"))?.numero, numero);
    assert.equal(plano[0].dias.filter(d => d.missoes.some(m => m.materia === "Redação")).length, 1);
  }
  const independente = aplicarDiasAtividadesSemanais(original, { redacaoIndependente: true });
  assert.ok(independente[0].dias.every(d => d.missoes.every(m => m.materia !== "Redação")));
  assert.equal(original[0].dias[0].missoes[0].id, "tese");
});

test("compactação e busca de pendências não deslocam atividades de dia fixo", () => {
  const original: SemanaPlano[] = [{ numero: 1, nome: "Semana 01", dias: [
    { numero: 1, missoes: [{ id: "portugues", numero: 1, materia: "Português", assunto: "Verbos", tipo: "conteudo" }] },
    { numero: 2, missoes: [{ id: "tese", numero: 1, materia: "Redação", assunto: "Tese", tipo: "conteudo" }] },
    { numero: 3, missoes: [{ id: "historia", numero: 1, materia: "História", assunto: "Colonização", tipo: "conteudo" }] },
  ] }];
  const plano = aplicarDiasAtividadesSemanais(original, { diaRedacaoSemanal: "ter", diaSimuladoSemanal: "sex" });
  const compactado = projetarPlanoCompactado(plano, ["historia", "tese"]);
  assert.equal(compactado[0].dias.find(d => d.missoes.some(m => m.id === "tese"))?.numero, 2);
  assert.equal(getMissaoDoDiaOuProxima(["portugues", "historia"], compactado, 1, 4), null);
});


test("calendário usa os dias e a quantidade escolhidos pelo aluno", () => {
  const plano = aplicarDiasAtividadesSemanais(
    criarPlanoCalendario(1, true, { seg: 2, ter: 3 }, undefined, ["seg", "ter"]),
    { diaRedacaoSemanal: "sab", diaSimuladoSemanal: "dom" }
  );
  for (const semana of plano) {
    for (const dia of semana.dias) {
      if (![1, 2].includes(dia.numero)) {
        assert.ok(dia.missoes.every(m => m.tipo === "redacao" || m.tipo === "simulado" || m.materia === "Redação"));
      }
    }
  }
  assert.ok(plano[0].dias.find(d => d.numero === 1)?.missoes.length);
  assert.ok(plano[0].dias.find(d => d.numero === 2)?.missoes.length);
});
