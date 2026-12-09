import assert from "node:assert/strict";
import test from "node:test";
import type { EstadoAppNuvem } from "../src/services/sincronizacaoService.ts";
import { executarReconciliacaoProtegida, reconciliarProgressoSeguro } from "../src/utils/reconciliacaoSegura.ts";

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


function cenario() {
  const base = estado();
  const local = { ...base, sessoes: [sessao("celular")] };
  const nuvem = { ...base, syncRevision: 11, sessoes: [sessao("pc")] };
  return { base, local, nuvem, revisaoBase: 10 };
}

test("fluxo integrado confirma backup antes da gravação CAS e preserva ambos os aparelhos", async () => {
  const ordem: string[] = [];
  const dados = cenario();
  const salvo = await executarReconciliacaoProtegida({
    ...dados,
    continuaAtual: () => true,
    preservar: async (local, nuvem) => {
      assert.equal(local.sessoes[0].id, "celular");
      assert.equal(nuvem.sessoes[0].id, "pc");
      ordem.push("backup");
    },
    gravar: async (combinado, esperada) => {
      assert.equal(esperada, 11);
      assert.deepEqual(ordem, ["backup"]);
      ordem.push("cas");
      return { ...combinado, syncRevision: 12 };
    },
  });
  assert.deepEqual(ordem, ["backup", "cas"]);
  assert.equal(salvo?.syncRevision, 12);
  assert.deepEqual(salvo?.sessoes.map(s => s.id), ["pc", "celular"]);
});

test("rede cai antes de confirmar backup: não grava nem substitui o progresso", async () => {
  let gravou = false;
  await assert.rejects(executarReconciliacaoProtegida({
    ...cenario(),
    continuaAtual: () => true,
    preservar: async () => { throw new Error("offline"); },
    gravar: async (e) => { gravou = true; return e; },
  }), /offline/);
  assert.equal(gravou, false);
});

test("mudança durante backup conserva fila mais recente e não grava estado antigo", async () => {
  let atual = true;
  let gravou = false;
  const salvo = await executarReconciliacaoProtegida({
    ...cenario(),
    continuaAtual: () => atual,
    preservar: async () => { atual = false; },
    gravar: async (e) => { gravou = true; return e; },
  });
  assert.equal(salvo, null);
  assert.equal(gravou, false);
});

test("mudança durante CAS não autoriza aplicar versão antiga nem limpar fila", async () => {
  let atual = true;
  const salvo = await executarReconciliacaoProtegida({
    ...cenario(),
    continuaAtual: () => atual,
    preservar: async () => {},
    gravar: async (e) => { atual = false; return { ...e, syncRevision: 12 }; },
  });
  assert.equal(salvo, null);
});

test("terceiro aparelho avança revisão: CAS falha e nenhuma versão é aplicada", async () => {
  await assert.rejects(executarReconciliacaoProtegida({
    ...cenario(),
    continuaAtual: () => true,
    preservar: async () => {},
    gravar: async () => { throw new Error("conflito CAS"); },
  }), /conflito CAS/);
});

test("sem base confirmada não tenta gravar nem criar backup de combinação automática", async () => {
  let chamadas = 0;
  const salvo = await executarReconciliacaoProtegida({
    ...cenario(),
    base: null,
    continuaAtual: () => true,
    preservar: async () => { chamadas++; },
    gravar: async (e) => { chamadas++; return e; },
  });
  assert.equal(salvo, null);
  assert.equal(chamadas, 0);
});
