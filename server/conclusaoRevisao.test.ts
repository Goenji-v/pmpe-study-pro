import assert from "node:assert/strict";
import test from "node:test";
import type { Revisao, SessaoEstudo } from "../src/types/index.ts";
import {
  avaliarRevisaoPorQuestoes,
  concluirRevisaoNaLista,
  criarPrimeiraRevisao,
  criarProximaRevisao,
  INTERVALOS_REVISAO_DIAS,
  preverDetalhesProximaRevisaoPorDesempenho,
  preverProximaRevisaoPorDesempenho,
  recuperarConclusoesRevisaoPorSessoesOrfas,
  resolverAvaliacaoRevisao,
  sessaoExigeResultadoQuestoes,
} from "../src/utils/revisoes.ts";
import { planejarRevisaoPendente } from "../src/utils/revisaoAdaptativa";
import { aplicarAlteracoesComVinculoSeguro } from "../src/utils/vinculoPlano.ts";

const agora = new Date(2026, 8, 2, 12);
const revisao: Revisao = {
  id: "revisao", materia: "Português", materiaId: "portugues",
  assunto: "Fonemas", assuntoId: "fonemas", moduloId: "geral",
  etapa: 2, concluida: false, dataCriacao: agora.toISOString(), dataPrevista: agora.toISOString(),
};
const sessao: SessaoEstudo = {
  id: "sessao", revisaoId: revisao.id, materia: revisao.materia, materiaId: revisao.materiaId,
  assunto: revisao.assunto, assuntoId: revisao.assuntoId, moduloId: revisao.moduloId,
  tipo: "revisao", formatoRevisao: "questoes", minutos: 17, data: agora.toISOString(),
  quantidadeQuestoes: 10, quantidadeAcertos: 8, quantidadeErros: 2,
};
const parametros = {
  revisaoId: revisao.id, desempenho: "facil" as const, limiteDiario: 2, agora, proximaId: "proxima", sessao,
};

test("avaliação usa acertos sobre o total sem arredondar os limites de 60% e 80%", () => {
  for (const [total, certas, esperado] of [
    [10, 8, "facil"], [10, 6, "media"], [10, 5, "dificil"], [10, 0, "dificil"],
    [1000, 599, "dificil"], [1000, 799, "media"], [10, 10, "facil"],
  ] as const) assert.equal(avaliarRevisaoPorQuestoes(total, certas), esperado);
  // Questões em branco pertencem ao total, nunca aumentam a taxa de acertos.
  assert.equal(avaliarRevisaoPorQuestoes(10, 4), "dificil");
});

test("avaliação recusa dados ausentes, fracionários, negativos ou inconsistentes", () => {
  for (const [total, certas] of [[10, undefined], [undefined, 1], [0, 0], [10, -1], [10, 11], [1.5, 1], [10, 1.5], [NaN, 1], [10, Infinity]]) {
    assert.equal(avaliarRevisaoPorQuestoes(total, certas), null);
  }
});

test("revisão teórica não exige resultado de questões; revisão por questões exige", () => {
  assert.equal(sessaoExigeResultadoQuestoes("revisao", "teoria"), false);
  assert.equal(sessaoExigeResultadoQuestoes("revisao", "questoes"), true);
  assert.equal(sessaoExigeResultadoQuestoes("questoes"), true);
  assert.equal(sessaoExigeResultadoQuestoes("simulado"), true);
  assert.equal(sessaoExigeResultadoQuestoes("aula"), false);
});

test("avaliação final da revisão por questões ignora o valor manual e usa o percentual", () => {
  assert.equal(
    resolverAvaliacaoRevisao({
      formato: "questoes",
      avaliacaoManual: "media",
      total: 10,
      acertos: 8,
    }),
    "facil"
  );
  assert.equal(
    resolverAvaliacaoRevisao({
      formato: "questoes",
      avaliacaoManual: "facil",
      total: 10,
      acertos: 5,
    }),
    "dificil"
  );
  assert.equal(
    resolverAvaliacaoRevisao({
      formato: "teoria",
      avaliacaoManual: "dificil",
      total: 10,
      acertos: 10,
    }),
    "dificil"
  );
});

test("concluir a sessão guarda seu vínculo e resultado e agenda a próxima etapa uma única vez", () => {
  const lista = [revisao];
  const resultado = concluirRevisaoNaLista({ ...parametros, revisoes: lista });
  const concluida = resultado.find((item) => item.id === revisao.id)!;
  assert.equal(concluida.concluida, true);
  assert.equal(concluida.sessaoId, sessao.id);
  assert.equal(concluida.desempenho, "facil");
  assert.equal(concluida.certas, 8);
  assert.equal(concluida.erradas, 2);
  assert.equal(resultado[0].etapa, 3);
  assert.equal(new Date(resultado[0].dataPrevista).getDate(), 9);
  assert.equal(resultado[0].certas, 8);
  assert.equal(resultado[0].erradas, 2);
  assert.equal(lista[0].concluida, false);
  assert.equal(concluirRevisaoNaLista({ ...parametros, revisoes: resultado }), resultado);
  // Replay do updater do React também produz exatamente os mesmos IDs e datas.
  assert.deepEqual(concluirRevisaoNaLista({ ...parametros, revisoes: lista }), resultado);
});

test("nota baixa conclui etapa e cria apenas próxima etapa futura", () => {
  for (const [acertos, esperado] of [[0, "dificil"], [1, "dificil"], [6, "media"]] as const) {
    const desempenho = avaliarRevisaoPorQuestoes(10, acertos);
    assert.equal(desempenho, esperado);
    const resultado = concluirRevisaoNaLista({
      ...parametros,
      desempenho: desempenho!,
      revisoes: [revisao],
      sessao: { ...sessao, quantidadeQuestoes: 10, quantidadeAcertos: acertos, quantidadeErros: 10 - acertos },
    });
    const concluida = resultado.find((item) => item.id === revisao.id)!;
    assert.equal(concluida.concluida, true);
    assert.equal(concluida.certas, acertos);
    assert.equal(resultado.length, 2);
    assert.equal(resultado[0].etapa, 3);
    assert.notEqual(resultado[0].id, revisao.id);
    assert.ok(new Date(resultado[0].dataPrevista).getTime() > agora.getTime());
    assert.equal(concluirRevisaoNaLista({ ...parametros, revisoes: resultado }), resultado);
  }
  for (const desempenho of ["facil", "media", "dificil"] as const) {
    const resultado = concluirRevisaoNaLista({ ...parametros, desempenho, revisoes: [{ ...revisao, etapa: 5 }] });
    assert.equal(resultado.length, 2);
    assert.equal(resultado.find((item) => item.id === revisao.id)?.concluida, true);
    assert.equal(resultado[0].etapa, 5);
    assert.equal(resultado[0].manutencao, true);
  }
});

test("revisão de teoria finalizada sem questões é recuperada pelo ID", () => {
  const teorica = { ...sessao, id: "teoria-1", formatoRevisao: "teoria" as const,
    quantidadeQuestoes: undefined, quantidadeAcertos: undefined, quantidadeErros: undefined,
    avaliacaoRevisao: "media" as const, finalizadaEm: agora.toISOString() };
  const recuperacao = recuperarConclusoesRevisaoPorSessoesOrfas({
    revisoes: [revisao], sessoes: [teorica], limiteDiario: 2, agora,
  });
  assert.equal(recuperacao.recuperadas.length, 1);
  assert.equal(recuperacao.revisoes.find((item) => item.id === revisao.id)?.concluida, true);
  assert.equal(recuperacao.revisoes.find((item) => item.id === revisao.id)?.certas, undefined);
  assert.equal(recuperacao.revisoes.find((item) => item.id === revisao.id)?.sessaoId, "teoria-1");
  // Atualizar outra vez não cria uma segunda revisão futura.
  const segunda = recuperarConclusoesRevisaoPorSessoesOrfas({
    revisoes: recuperacao.revisoes, sessoes: [teorica], limiteDiario: 2, agora,
  });
  assert.equal(segunda.recuperadas.length, 0);
  assert.equal(segunda.revisoes, recuperacao.revisoes);
});

test("ciclo normal usa 1, 5, 7, 14 e 30 dias", () => {
  assert.deepEqual(INTERVALOS_REVISAO_DIAS, {
    1: 1,
    2: 5,
    3: 7,
    4: 14,
    5: 30,
  });

  const primeira = criarPrimeiraRevisao({
    materiaId: "portugues",
    moduloId: "geral",
    assuntoId: "fonemas",
    materia: "Português",
    modulo: "Geral",
    assunto: "Fonemas",
  });

  const diasPrimeira =
    Math.round(
      (new Date(primeira.dataPrevista).getTime() -
        new Date(primeira.dataCriacao).getTime()) /
        86_400_000
    );
  assert.equal(diasPrimeira, 1);

  const base: Revisao = {
    ...revisao,
    etapa: 4,
    desempenho: "facil",
  };
  const quinta = criarProximaRevisao(
    base,
    [base],
    0,
    agora,
    "quinta"
  );

  assert.equal(quinta?.etapa, 5);
  assert.equal(
    new Date(quinta!.dataPrevista).getDate(),
    2
  );
  assert.equal(
    new Date(quinta!.dataPrevista).getMonth(),
    9
  );
});

test("agenda respeita capacidade de assunto independente e integra ciclos do mesmo tema", () => {
  const ocupada = { ...revisao, id: "outra", assunto: "Crase", assuntoId: "crase", dataPrevista: new Date(2026, 8, 3, 12).toISOString() };
  const resultado = concluirRevisaoNaLista({ ...parametros, desempenho: "dificil", limiteDiario: 1, revisoes: [revisao, ocupada] });
  assert.equal(new Date(resultado[0].dataPrevista).getDate(), 4);
  assert.equal(resultado.find((item) => item.id === "outra"), ocupada);
  const jaAgendada = { ...revisao, id: "agendada", etapa: 3 as const };
  const unificadas = concluirRevisaoNaLista({ ...parametros, revisoes: [revisao, jaAgendada] });
  assert.equal(unificadas.length, 3);
  assert.equal(unificadas.find((item) => item.id === "agendada")?.concluida, false);
  assert.equal(unificadas.find((item) => item.id === "agendada")?.integradaEmId, revisao.id);
  assert.equal(unificadas.find((item) => item.id === "proxima")?.etapa, 3);
  assert.equal(unificadas.filter((item) => !item.concluida && !item.integradaEmId).length, 1);
  assert.deepEqual(concluirRevisaoNaLista({ ...parametros, revisoes: unificadas }), unificadas);
});

test("sessão sem vínculo ou de outro conteúdo nunca conclui uma revisão", () => {
  const revisoes = [revisao];
  for (const alteracoes of [
    { revisaoId: undefined }, { revisaoId: "outra" }, { materiaId: "historia" },
    { assuntoId: "silabas" }, { moduloId: "outro" }, { tipo: "questoes" as const },
  ]) {
    assert.equal(concluirRevisaoNaLista({ ...parametros, revisoes, sessao: { ...sessao, ...alteracoes } }), revisoes);
  }
});

test("trocar formato preserva revisão, trocar assunto ou tipo desfaz o vínculo", () => {
  assert.equal(aplicarAlteracoesComVinculoSeguro(sessao, { formatoRevisao: "teoria" }).revisaoId, revisao.id);
  assert.equal(aplicarAlteracoesComVinculoSeguro(sessao, { objetivo: "Ler novamente" }).revisaoId, revisao.id);
  assert.equal(aplicarAlteracoesComVinculoSeguro(sessao, { assuntoId: "silabas" }).revisaoId, undefined);
  assert.equal(aplicarAlteracoesComVinculoSeguro(sessao, { tipo: "aula" }).revisaoId, undefined);
});

test("conclusão teórica usa avaliação manual sem inventar acertos", () => {
  const teorica: SessaoEstudo = { ...sessao, formatoRevisao: "teoria", quantidadeAcertos: undefined, quantidadeErros: undefined };
  const resultado = concluirRevisaoNaLista({ ...parametros, desempenho: "media", sessao: teorica, revisoes: [revisao] });
  assert.equal(resultado[1].certas, undefined);
  assert.equal(resultado[1].desempenho, "media");
  assert.equal(new Date(resultado[0].dataPrevista).getDate(), 5);
});


test("prévia adaptativa mostra a data exata para difícil, médio e fácil", () => {
  const dificil = preverProximaRevisaoPorDesempenho({
    revisao,
    desempenho: "dificil",
    agora,
  });
  const media = preverProximaRevisaoPorDesempenho({
    revisao,
    desempenho: "media",
    agora,
  });
  const facil = preverProximaRevisaoPorDesempenho({
    revisao,
    desempenho: "facil",
    agora,
  });

  assert.ok(dificil);
  assert.ok(media);
  assert.ok(facil);
  assert.equal(dificil.etapa, 3);
  assert.equal(media.etapa, 3);
  assert.equal(facil.etapa, 3);
  assert.equal(new Date(dificil.dataPrevista).getDate(), 3);
  assert.equal(new Date(media.dataPrevista).getDate(), 5);
  assert.equal(new Date(facil.dataPrevista).getDate(), 9);

  assert.equal(
    preverProximaRevisaoPorDesempenho({
      revisao: { ...revisao, etapa: 5 },
      desempenho: "facil",
      agora,
    })?.manutencao,
    true
  );
});

test("conclusão manual não reaproveita nota antiga na próxima revisão", () => {
  const comNotaAntiga: Revisao = {
    ...revisao,
    certas: 2,
    erradas: 8,
  };

  const resultado = concluirRevisaoNaLista({
    ...parametros,
    sessao: undefined,
    desempenho: "dificil",
    revisoes: [comNotaAntiga],
  });

  const proxima = resultado.find((item) => !item.concluida)!;
  const concluida = resultado.find((item) => item.id === revisao.id)!;

  assert.equal(proxima.certas, undefined);
  assert.equal(proxima.erradas, undefined);
  assert.equal(concluida.certas, undefined);
  assert.equal(concluida.erradas, undefined);
});


test("resultado medido fora do cronômetro é preservado na próxima revisão", () => {
  const resultado = concluirRevisaoNaLista({
    ...parametros,
    sessao: undefined,
    desempenho: "media",
    resultadoMedido: {
      certas: 6,
      erradas: 4,
    },
    revisoes: [revisao],
  });

  const proxima = resultado.find((item) => !item.concluida)!;
  const concluida = resultado.find((item) => item.id === revisao.id)!;

  assert.equal(concluida.certas, 6);
  assert.equal(concluida.erradas, 4);
  assert.equal(proxima.certas, 6);
  assert.equal(proxima.erradas, 4);
  assert.equal(proxima.etapa, 3);
  assert.equal(new Date(proxima.dataPrevista).getDate(), 5);
});

test("texto de revisão em treino avulso não pode fechar uma pendência ao sincronizar", () => {
  const sessaoOrfa: SessaoEstudo = {
    id: "sessao-orfa",
    tipo: "questoes",
    materia: revisao.materia,
    materiaId: revisao.materiaId,
    moduloId: revisao.moduloId,
    assunto: revisao.assunto,
    assuntoId: revisao.assuntoId,
    objetivo: "Revisar Fonemas",
    observacao: "Revisão etapa 2 · Teoria + 10 questões",
    minutos: 18,
    quantidadeQuestoes: 10,
    quantidadeAcertos: 7,
    quantidadeErros: 3,
    data: new Date(2026, 8, 2, 12, 30).toISOString(),
    finalizadaEm: new Date(2026, 8, 2, 12, 30).toISOString(),
  };

  const resultado = recuperarConclusoesRevisaoPorSessoesOrfas({
    revisoes: [revisao],
    sessoes: [sessaoOrfa],
    limiteDiario: 2,
    agora: new Date(2026, 8, 2, 13),
  });

  assert.deepEqual(resultado.recuperadas, []);
  assert.deepEqual(resultado.revisoes, [revisao]);

  const vinculada = { ...sessaoOrfa, tipo: "revisao" as const, revisaoId: revisao.id,
    formatoRevisao: "questoes" as const, quantidadeQuestoes: 15, quantidadeAcertos: 5, quantidadeErros: 10 };
  const legitima = recuperarConclusoesRevisaoPorSessoesOrfas({
    revisoes: [revisao], sessoes: [vinculada], limiteDiario: 2, agora: new Date(2026, 8, 2, 13),
  });
  assert.equal(legitima.recuperadas.length, 1);
  const concluida = legitima.revisoes.find((item) => item.id === revisao.id)!;
  assert.equal(concluida.concluida, true);
  assert.equal(concluida.sessaoId, vinculada.id);
  assert.equal(concluida.desempenho, "dificil");
  assert.equal(concluida.certas, 5);
  assert.equal(concluida.erradas, 10);
  assert.equal(legitima.revisoes.filter((item) => !item.concluida).length, 1);
});

test("não recupera sessão comum de questões sem marcador exato da revisão", () => {
  const sessaoComum: SessaoEstudo = {
    id: "sessao-comum",
    tipo: "questoes",
    materia: revisao.materia,
    materiaId: revisao.materiaId,
    moduloId: revisao.moduloId,
    assunto: revisao.assunto,
    assuntoId: revisao.assuntoId,
    objetivo: "Treinar Fonemas",
    observacao: "Questões extras",
    minutos: 18,
    quantidadeQuestoes: 10,
    quantidadeAcertos: 7,
    quantidadeErros: 3,
    data: new Date(2026, 8, 2, 12, 30).toISOString(),
    finalizadaEm: new Date(2026, 8, 2, 12, 30).toISOString(),
  };

  const resultado = recuperarConclusoesRevisaoPorSessoesOrfas({
    revisoes: [revisao],
    sessoes: [sessaoComum],
    limiteDiario: 2,
    agora: new Date(2026, 8, 2, 13),
  });

  assert.equal(resultado.recuperadas.length, 0);
  assert.equal(resultado.revisoes[0], revisao);
  assert.equal(resultado.revisoes[0].concluida, false);
});



test("prévia explica data ideal diferente da data real quando a agenda está lotada", () => {
  const hoje = new Date(2026, 10, 11, 12);
  const base: Revisao = {
    ...revisao,
    etapa: 2,
    dataPrevista: hoje.toISOString(),
  };

  const ocupadas: Revisao[] = Array.from({ length: 15 }, (_, indice) => ({
    ...revisao,
    id: `ocupada-${indice}`,
    materiaId: `outra-${indice}`,
    assuntoId: `outro-${indice}`,
    materia: "Outra",
    assunto: `Outro ${indice}`,
    dataPrevista: new Date(2026, 10, 12 + indice, 12).toISOString(),
  }));

  const dificil = preverDetalhesProximaRevisaoPorDesempenho({
    revisao: base,
    desempenho: "dificil",
    revisoesExistentes: [base, ...ocupadas],
    limiteDiario: 1,
    agora: hoje,
  });
  const media = preverDetalhesProximaRevisaoPorDesempenho({
    revisao: base,
    desempenho: "media",
    revisoesExistentes: [base, ...ocupadas],
    limiteDiario: 1,
    agora: hoje,
  });
  const facil = preverDetalhesProximaRevisaoPorDesempenho({
    revisao: base,
    desempenho: "facil",
    revisoesExistentes: [base, ...ocupadas],
    limiteDiario: 1,
    agora: hoje,
  });

  assert.ok(dificil && media && facil);

  assert.equal(new Date(dificil.dataIdeal).getDate(), 12);
  assert.equal(new Date(media.dataIdeal).getDate(), 14);
  assert.equal(new Date(facil.dataIdeal).getDate(), 18);

  assert.equal(new Date(dificil.dataAgendada).getDate(), 27);
  assert.equal(new Date(media.dataAgendada).getDate(), 27);
  assert.equal(new Date(facil.dataAgendada).getDate(), 27);

  assert.equal(dificil.adiadaPorCapacidade, true);
  assert.equal(media.adiadaPorCapacidade, true);
  assert.equal(facil.adiadaPorCapacidade, true);

  assert.equal(dificil.proxima.etapa, 3);
  assert.equal(media.proxima.etapa, 3);
  assert.equal(facil.proxima.etapa, 3);
});

test("dois resultados medidos seguidos abaixo de 60% recomendam teoria no próximo retorno, sem reiniciar etapa", () => {
  const anterior: Revisao = {...revisao, id: "anterior", etapa: 2, concluida: true, certas: 11, erradas: 9, dataConclusao: "2026-08-25T15:00:00.000Z"};
  const atual: Revisao = {...revisao, etapa: 3};
  const baixa = {...sessao, quantidadeQuestoes: 20, quantidadeAcertos: 11, quantidadeErros: 9};
  const uma = concluirRevisaoNaLista({...parametros, revisoes: [atual], desempenho: "dificil", sessao: baixa});
  assert.equal(planejarRevisaoPendente(uma[0]).formatoInicial, "questoes");
  const duas = concluirRevisaoNaLista({...parametros, revisoes: [atual, anterior], desempenho: "dificil", sessao: baixa});
  assert.equal(duas[0].etapa, 4);
  assert.equal(duas[0].reforcoTeoriaRecomendado, true);
  assert.equal(planejarRevisaoPendente(duas[0]).formatoInicial, "teoria");
  assert.deepEqual(duas.find(r => r.id === anterior.id), anterior);
  const recuperou = concluirRevisaoNaLista({...parametros, revisoes: [atual, anterior], sessao});
  assert.equal(planejarRevisaoPendente(recuperou[0]).formatoInicial, "questoes");
});
