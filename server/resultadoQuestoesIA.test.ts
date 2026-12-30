import assert from "node:assert/strict";
import test from "node:test";

import type {
  Materia,
  QuestaoIA,
  ResultadoQuestoesIAPersistido,
} from "../src/types";
import {
  origemRevisaoDoCaderno,
  criarRegistrosQuestoesIA,
  inferirTipoSessaoQuestoesIA,
  mesclarResultadosQuestoesIANoHistorico,
  type RespostasQuestoesIA,
} from "../src/utils/resultadoQuestoesIA";

const materias: Materia[] = [
  {
    id: "constitucional",
    nome: "Constitucional",
    assuntos: [],
    modulos: [
      {
        id: "geral",
        nome: "Geral",
        ordem: 1,
        assuntos: [
          {
            id: "vida-igualdade",
            nome: "Direito à vida e igualdade",
            concluido: false,
            prioridade: "media",
          },
          {
            id: "liberdade",
            nome: "Direito à liberdade",
            concluido: false,
            prioridade: "media",
          },
        ],
      },
    ],
  },
];

function criarQuestao(indice: number, assunto = "Direito à vida e igualdade"): QuestaoIA {
  return {
    id: `q-${indice}`,
    materia: "Constitucional",
    materiaId: "constitucional",
    modulo: "Geral",
    moduloId: "geral",
    assunto,
    assuntoId: assunto === "Direito à liberdade" ? "liberdade" : "vida-igualdade",
    banca: "AOCP",
    dificuldade: "Média",
    enunciado: `Questão ${indice}`,
    alternativas: { A: "A", B: "B", C: "C", D: "D", E: "E" },
    respostaCorreta: "A",
    explicacao: "Explicação",
  };
}

function responder(questoes: QuestaoIA[], acertos: number): RespostasQuestoesIA {
  return Object.fromEntries(
    questoes.map((questao, indice) => [questao.id, indice < acertos ? "A" : "B"])
  ) as RespostasQuestoesIA;
}

test("infere questões para um assunto e simulado para assuntos variados", () => {
  assert.equal(
    inferirTipoSessaoQuestoesIA([criarQuestao(1), criarQuestao(2)]),
    "questoes"
  );
  assert.equal(
    inferirTipoSessaoQuestoesIA([
      criarQuestao(1),
      criarQuestao(2, "Direito à liberdade"),
    ]),
    "simulado"
  );
});

test("registra apenas questões efetivamente respondidas e mantém o ID da tentativa", () => {
  const questoes = Array.from({ length: 10 }, (_, indice) => criarQuestao(indice));
  const respostas = responder(questoes.slice(0, 8), 6);
  const registros = criarRegistrosQuestoesIA({
    tentativaId: "tentativa-1",
    tipo: "simulado",
    questoes,
    respostas,
    materias,
    data: "2026-08-22T18:00:00.000Z",
  });

  assert.equal(registros.length, 1);
  assert.equal(registros[0].certas, 6);
  assert.equal(registros[0].erradas, 2);
  assert.equal(registros[0].emBranco, 2);
  assert.equal(registros[0].certas + registros[0].erradas, 8);
  assert.equal(registros[0].tentativaId, "tentativa-1");
  assert.equal(registros[0].origem, "simulado-ia");
});

test("reconcilia tentativa persistida no histórico sem contabilizar duas vezes", () => {
  const questoes = Array.from({ length: 10 }, (_, indice) => criarQuestao(indice));
  const registros = criarRegistrosQuestoesIA({
    tentativaId: "tentativa-1",
    tipo: "questoes",
    questoes,
    respostas: responder(questoes, 9),
    materias,
    data: "2026-08-23T18:34:32.000Z",
  });
  const resultado: ResultadoQuestoesIAPersistido = {
    id: "tentativa-1",
    nome: "Questões por assunto geradas por IA",
    data: "2026-08-23T18:34:32.000Z",
    tipo: "questoes",
    total: 10,
    certas: 9,
    erradas: 1,
    emBranco: 0,
    percentual: 90,
    registros,
  };

  const primeiraMesclagem = mesclarResultadosQuestoesIANoHistorico({
    questoes: [],
    simulados: [],
    resultados: [resultado],
  });
  const segundaMesclagem = mesclarResultadosQuestoesIANoHistorico({
    questoes: primeiraMesclagem.questoes,
    simulados: primeiraMesclagem.simulados,
    resultados: [resultado],
  });

  assert.equal(primeiraMesclagem.questoes.length, 1);
  assert.equal(primeiraMesclagem.questoes[0].certas, 9);
  assert.equal(primeiraMesclagem.questoes[0].erradas, 1);
  assert.equal(segundaMesclagem.questoes.length, 1);
  assert.equal(segundaMesclagem.questoes, primeiraMesclagem.questoes);
});

test("simulado persistido soma as questões e apenas um simulado", () => {
  const questoes = [
    ...Array.from({ length: 5 }, (_, indice) => criarQuestao(indice)),
    ...Array.from({ length: 5 }, (_, indice) =>
      criarQuestao(indice + 5, "Direito à liberdade")
    ),
  ];
  const respostas = responder(questoes, 8);
  const registros = criarRegistrosQuestoesIA({
    tentativaId: "simulado-1",
    tipo: "simulado",
    questoes,
    respostas,
    materias,
    data: "2026-08-23T19:00:00.000Z",
  });
  const resultado: ResultadoQuestoesIAPersistido = {
    id: "simulado-1",
    nome: "Simulado gerado por IA",
    data: "2026-08-23T19:00:00.000Z",
    tipo: "simulado",
    total: 10,
    certas: 8,
    erradas: 2,
    emBranco: 0,
    percentual: 80,
    registros,
    simulado: {
      id: "simulado-1",
      tentativaId: "simulado-1",
      nome: "Simulado gerado por IA",
      banca: "AOCP",
      certas: 8,
      erradas: 2,
      emBranco: 0,
      anuladas: 0,
      minutos: 0,
      data: "2026-08-23T19:00:00.000Z",
      totalQuestoes: 10,
      origem: "ia",
    },
  };

  const mesclado = mesclarResultadosQuestoesIANoHistorico({
    questoes: [],
    simulados: [],
    resultados: [resultado],
  });

  assert.equal(
    mesclado.questoes.reduce(
      (total, registro) => total + registro.certas + registro.erradas,
      0
    ),
    10
  );
  assert.equal(mesclado.simulados.length, 1);
  assert.equal(mesclado.simulados[0].certas, 8);
  assert.equal(mesclado.simulados[0].erradas, 2);
});

test("treino avulso salva a nota do assunto sem vínculo, mesmo após a aula", () => {
  const questoes = Array.from({ length: 15 }, (_, i) => criarQuestao(i));
  for (const concluido of [false, true]) {
    const grade = structuredClone(materias);
    grade[0].modulos![0].assuntos[0].concluido = concluido;
    for (const certas of [0, 3, 5, 8, 12, 15]) {
      const registros = criarRegistrosQuestoesIA({ tentativaId: "treino", tipo: "questoes", questoes,
        respostas: responder(questoes, certas), materias: grade, data: "2026-12-26T12:00:00Z" });
      assert.equal(registros.length, 1);
      assert.equal(registros[0].assuntoId, "vida-igualdade");
      assert.equal(registros[0].certas, certas);
      assert.equal(registros[0].erradas, 15 - certas);
      assert.equal(origemRevisaoDoCaderno(null, "c1", "questoes", questoes), null);
    }
  }
});

test("apenas o caderno de questões da revisão escolhida pode avaliar a pendência", () => {
  const questoes = [criarQuestao(1), criarQuestao(2)];
  const agora = Date.now();
  const origem = { ...questoes[0], revisaoId: "r1", cadernoId: "c1", criadoEm: new Date(agora).toISOString() };
  const salvo = JSON.stringify(origem);
  assert.equal(origemRevisaoDoCaderno(salvo, "c1", "questoes", questoes, agora)?.revisaoId, "r1");
  assert.equal(origemRevisaoDoCaderno(salvo, "c2", "questoes", questoes, agora), null);
  assert.equal(origemRevisaoDoCaderno(salvo, null, "questoes", questoes, agora), null);
  assert.equal(origemRevisaoDoCaderno(salvo, "c1", "simulado", questoes, agora), null);
  assert.equal(origemRevisaoDoCaderno(salvo, "c1", "questoes", questoes, agora + 7 * 3600000), null);
  assert.equal(origemRevisaoDoCaderno(salvo, "c1", "questoes", [...questoes, criarQuestao(3, "Direito à liberdade")], agora), null);
});

test("auditoria substitui a nota antiga sem duplicar nem apagar registros manuais", async () => {
  const { aplicarAuditoriasResultadosLocais } = await import("../src/utils/resultadoQuestoesIA");
  const questoes = [criarQuestao(1), criarQuestao(2)];
  const registros = criarRegistrosQuestoesIA({ tentativaId: "revisada", tipo: "questoes", questoes,
    respostas: responder(questoes, 1), materias, data: "2026-09-01T12:00:00Z" });
  const resultado: ResultadoQuestoesIAPersistido = { id: "revisada", nome: "Teste", data: "2026-09-01T12:00:00Z",
    tipo: "questoes", total: 2, certas: 1, erradas: 1, emBranco: 0, percentual: 50, registros,
    auditoria: { revisadaEm: "2026-09-01T13:00:00Z", totalAplicadas: 3,
      excluidas: [{ id: "ambigua", numero: 3, motivo: "Duas respostas" }], questoesValidas: questoes, respostas: responder(questoes, 1) } };
  const antigo = { ...registros[0], certas: 1, erradas: 2 };
  const manual = { ...registros[0], id: "manual", tentativaId: undefined, origem: "manual" as const };
  const primeira = mesclarResultadosQuestoesIANoHistorico({ questoes: [antigo, manual], simulados: [], resultados: [resultado] });
  assert.equal(primeira.questoes.length, 2);
  assert.equal(primeira.questoes[0].erradas, 1);
  assert.equal(primeira.questoes[1], manual);
  const segunda = mesclarResultadosQuestoesIANoHistorico({ ...primeira, resultados: [resultado] });
  assert.equal(segunda.questoes, primeira.questoes);
  const cache = aplicarAuditoriasResultadosLocais([{ id: "revisada", total: 3, respostas: { ambigua: "D" } }, { id: "outro" }], [resultado]);
  assert.equal(cache[0].total, 2);
  assert.equal(cache[0].percentual, 50);
  assert.deepEqual(cache[1], { id: "outro" });
  assert.equal(aplicarAuditoriasResultadosLocais(cache, [resultado]), cache);
});
