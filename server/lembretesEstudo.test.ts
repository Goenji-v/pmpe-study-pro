import assert from "node:assert/strict";
import test from "node:test";
import { chaveAlertaCronometro, lembretesDoDia } from "../src/utils/lembretesEstudo";
import type { Revisao, SessaoEstudo } from "../src/types";

const agora = new Date(2026, 10, 29, 19, 0);
const revisao: Revisao = {
  id: "r", materia: "RLM", materiaId: "m", assunto: "Lógica argumentativa", assuntoId: "a",
  etapa: 3, dataCriacao: agora.toISOString(), dataPrevista: agora.toISOString(), concluida: false
};
test("lembretes contam apenas revisões únicas vencidas ou de hoje, sem Redação", () => {
  const lista = [revisao, {...revisao, id: "r2", assunto: "Exercícios - Lógica argumentativa"},
    {...revisao, id: "r3", materia: "Redação", materiaId: "redacao", assunto: "Tese"},
    {...revisao, id: "r4", assunto: "Outra", dataPrevista: new Date(2026,10,30,12).toISOString()}];
  assert.equal(lembretesDoDia(lista, [], agora, false).revisoes, 1);
});
test("lembrete diário só após 19h, sem sessão concluída hoje ou em curso", () => {
  assert.equal(lembretesDoDia([], [], agora, false).lembrarEstudo, true);
  assert.equal(lembretesDoDia([], [], agora, true).lembrarEstudo, false);
  assert.equal(lembretesDoDia([], [], new Date(2026,10,29,18,59), false).lembrarEstudo, false);
  const sessao: SessaoEstudo = {id:"s", materia:"RLM", assunto:"Lógica", tipo:"aula", minutos:20, data:agora.toISOString()};
  assert.equal(lembretesDoDia([], [sessao], agora, false).lembrarEstudo, false);
});
test("alerta do cronômetro usa identificador estável e somente tempo efetivo rodando", () => {
  const sessao = {sessaoId:"sessao", iniciadoEm:agora.toISOString(), status:"rodando"};
  assert.equal(chaveAlertaCronometro(sessao, 3599), null);
  assert.equal(chaveAlertaCronometro(sessao, 3600), "sessao");
  assert.equal(chaveAlertaCronometro(sessao, 7200), "sessao");
  assert.equal(chaveAlertaCronometro({...sessao,status:"pausado"}, 3600), null);
  assert.equal(chaveAlertaCronometro({...sessao,status:"parado"}, 3600), null);
});
