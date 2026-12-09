import assert from "node:assert/strict";
import test from "node:test";
import type { EstadoAppNuvem } from "../src/services/sincronizacaoService.ts";
import { reconciliarProgressoSeguro } from "../src/utils/reconciliacaoSegura.ts";

function estado(): EstadoAppNuvem {
  return {
    schemaVersion: 18,
    versao: 18,
    materias: [],
    questoes: [],
    sessoes: [],
    revisoes: [],
    simulados: [],
    bancoQuestoes: [],
    simuladosGerados: [],
    configuracoes: {
      nomeUsuario: "Teste",
      concurso: "PMPE",
      bancaPadrao: "AOCP",
      metaQuestoesDiaria: 20,
      metaMinutosDiaria: 120,
      metaRevisoesDiaria: 1,
      tema: "escuro",
    } as EstadoAppNuvem["configuracoes"],
    missoesConcluidas: ["s1-d1-m1"],
    salvoEm: "2026-09-23T08:00:00.000Z",
    atualizadoEm: "2026-09-23T08:00:00.000Z",
    syncRevision: 10,
  };
}


function sessao(id: string): EstadoAppNuvem["sessoes"][number] {
  return { id, data: "2026-09-23T09:20:00.000Z", tipo: "aula", materia: "Português", assunto: "Crase", minutos: 45 };
}

test("combina sessões e missões independentes sem duplicar registros", () => {
  const base = estado();
  const local = { ...base, sessoes: [sessao("celular")], missoesConcluidas: [...base.missoesConcluidas, "local"] };
  const nuvem = { ...base, syncRevision: 11, sessoes: [sessao("pc")], missoesConcluidas: [...base.missoesConcluidas, "pc"] };
  const r = reconciliarProgressoSeguro(base, local, nuvem, 10);
  assert.ok(r.ok);
  assert.deepEqual(r.estado.sessoes.map(s => s.id), ["pc", "celular"]);
  assert.deepEqual(r.estado.missoesConcluidas, ["s1-d1-m1", "pc", "local"]);
});

test("não inventa base para conflitos antigos nem aceita revisão errada", () => {
  const b = estado();
  assert.equal(reconciliarProgressoSeguro(null, b, b, 10).ok, false);
  assert.equal(reconciliarProgressoSeguro(b, b, b, 9).ok, false);
});

test("bloqueia exclusão intencional em vez de ressuscitar progresso", () => {
  const b = estado();
  assert.equal(reconciliarProgressoSeguro(b, { ...b, missoesConcluidas: [] }, { ...b, syncRevision: 11 }, 10).ok, false);
});

test("bloqueia edição divergente do mesmo registro", () => {
  const b = { ...estado(), sessoes: [sessao("mesmo")] };
  const l = { ...b, sessoes: [{ ...sessao("mesmo"), minutos: 30 }] };
  const n = { ...b, syncRevision: 11, sessoes: [{ ...sessao("mesmo"), minutos: 60 }] };
  assert.equal(reconciliarProgressoSeguro(b, l, n, 10).ok, false);
});

test("preserva alteração unilateral de sessão e a inclusão em outro aparelho", () => {
  const b = { ...estado(), sessoes: [sessao("antiga")] };
  const l = { ...b, sessoes: [{ ...sessao("antiga"), minutos: 60 }] };
  const n = { ...b, syncRevision: 11, sessoes: [...b.sessoes, sessao("nova")] };
  const r = reconciliarProgressoSeguro(b, l, n, 10);
  assert.ok(r.ok);
  assert.equal(r.estado.sessoes[0].minutos, 60);
  assert.equal(r.estado.sessoes.length, 2);
});

test("bloqueia mudanças estruturais e identificadores repetidos", () => {
  const b = estado();
  assert.equal(reconciliarProgressoSeguro(b, { ...b, configuracoes: { ...b.configuracoes, metaQuestoesDiaria: 99 } }, b, 10).ok, false);
  assert.equal(reconciliarProgressoSeguro(b, { ...b, sessoes: [sessao("dup"), sessao("dup")] }, b, 10).ok, false);
});
