import assert from "node:assert/strict";
import test from "node:test";
import type { Materia, Revisao, SessaoEstudo } from "../src/types/index.ts";
import { concluirRevisaoNaLista, preverDetalhesProximaRevisaoPorDesempenho, redistribuirRevisoesPendentes } from "../src/utils/revisoes.ts";
import { auditarContinuidadeRevisoes, recuperarContinuidadeRevisoes, registrarRetornoDeRevisaoAvulsa } from "../src/utils/continuidadeRevisoes.ts";

const agora = new Date("2026-12-19T15:00:00Z");
const materia: Materia = { id: "leis", nome: "Legislação Extravagante", assuntos: [], modulos: [
  { id: "modulo", nome: "Leis", ordem: 1, assuntos: [
    { id: "maria", nome: "Lei Maria da Penha", concluido: true, prioridade: "alta" },
    { id: "drogas", nome: "Lei de Drogas", concluido: true, prioridade: "alta" },
  ] },
] };
const revisao: Revisao = { id: "anterior", materia: materia.nome, materiaId: materia.id,
  modulo: "Leis", moduloId: "modulo", assunto: "Lei de Drogas", assuntoId: "drogas", etapa: 5,
  dataCriacao: "2026-10-01T15:00:00Z", dataPrevista: "2026-10-28T15:00:00Z", concluida: false };
const sessao: SessaoEstudo = { id: "sessao", materia: materia.nome, materiaId: materia.id,
  modulo: "Leis", moduloId: "modulo", assunto: revisao.assunto, assuntoId: revisao.assuntoId,
  tipo: "revisao", minutos: 20, formatoRevisao: "teoria", avaliacaoRevisao: "media", data: agora.toISOString() };

test("etapa 5 mantém retornos em 15/10 dias mesmo com agenda cheia e em ciclos sucessivos", () => {
  for (const [desempenho, dias] of [["facil", 15], ["media", 10], ["dificil", 10]] as const) {
    const lotada: Revisao[] = Array.from({ length: 60 }, (_, i) => ({ ...revisao,
      id: "outra-" + i, assuntoId: "outro-" + i, assunto: "Outro " + i,
      dataPrevista: new Date(agora.getTime() + (Math.floor(i / 2) + 1) * 86400000).toISOString() }));
    const resultado = concluirRevisaoNaLista({ revisoes: [revisao, ...lotada], revisaoId: revisao.id,
      desempenho, limiteDiario: 2, agora, proximaId: "manutencao" });
    const proxima = resultado.find((r) => r.id === "manutencao")!;
    assert.ok(proxima); assert.equal(proxima.etapa, 5); assert.equal(proxima.manutencao, true);
    assert.equal(Math.round((Date.parse(proxima.dataPrevista) - agora.getTime()) / 86400000), dias);
    assert.equal(resultado.find((r) => r.id === revisao.id)?.concluida, true);
    assert.equal(concluirRevisaoNaLista({ revisoes: resultado, revisaoId: revisao.id,
      desempenho, limiteDiario: 2, agora, proximaId: "replay" }), resultado);
    const seguintes = concluirRevisaoNaLista({ revisoes: resultado, revisaoId: proxima.id,
      desempenho, limiteDiario: 2, agora: new Date(proxima.dataPrevista), proximaId: "seguinte" });
    assert.equal(seguintes.find((r) => r.id === "seguinte")?.etapa, 5);
    const previsao = preverDetalhesProximaRevisaoPorDesempenho({ revisao, desempenho, limiteDiario: 2,
      revisoesExistentes: [revisao, ...lotada], agora });
    assert.equal(previsao?.diasIdeais, dias); assert.equal(previsao?.adiadaPorCapacidade, false);
  }
});

test("reorganização preserva datas de manutenção e prioridades recuperadas", () => {
  const manutencao = { ...revisao, id: "fixa", manutencao: true };
  const prioridade = { ...revisao, id: "hoje", assuntoId: "maria", assunto: "Lei Maria da Penha",
    dataPrevista: agora.toISOString(), retomada: { motivo: "historico_sem_retorno" as const,
      recuperadaEm: agora.toISOString(), prioridadeHoje: true } };
  const saida = redistribuirRevisoesPendentes([manutencao, prioridade], 1);
  assert.equal(saida.find((r) => r.id === "fixa")?.dataPrevista, manutencao.dataPrevista);
  assert.equal(saida.find((r) => r.id === "hoje")?.dataPrevista, prioridade.dataPrevista);
});

test("recuperação acrescenta retornos vencidos e mantém o histórico, resultados e progresso", () => {
  const concluida = { ...revisao, etapa: 4 as const, concluida: true, certas: 9, erradas: 2,
    dataConclusao: "2026-09-11T15:00:00Z" };
  const entrada = { materias: [materia], sessoes: [sessao], revisoes: [concluida], questoes: [],
    agora, limiteDiario: 2, priorizarHoje: () => true };
  const copiada = JSON.stringify(entrada);
  const resultado = recuperarContinuidadeRevisoes(entrada);
  assert.equal(resultado.criadas.length, 2);
  const nova = resultado.criadas.find((r) => r.assuntoId === "drogas")!;
  assert.equal(nova.etapa, 5); assert.equal(nova.concluida, false);
  assert.equal(nova.certas, undefined); assert.equal(nova.retomada?.revisaoAnteriorId, concluida.id);
  assert.equal(nova.dataPrevista, agora.toISOString());
  assert.deepEqual(resultado.revisoes[0], concluida);
  assert.equal(JSON.stringify(entrada), copiada);
  assert.equal(recuperarContinuidadeRevisoes({ ...entrada, revisoes: resultado.revisoes }).criadas.length, 0);
  assert.equal(auditarContinuidadeRevisoes({ ...entrada, revisoes: resultado.revisoes }).lacunas.length, 0);
});

test("uma pendência equivalente por catálogo impede duplicidade e disciplinas permanecem separadas", () => {
  const alias = { ...revisao,
    assuntoId: "curso-visao-assunto:curso%3Ardc-pmpe-g4uvgyi%3Amodulo%3Ardc-pmpe-g4uvgyi-modulo-9::curso%3Ardc-pmpe-g4uvgyi%3Aaula%3Ardc-pmpe-g4uvgyi-aula-106",
    assunto: "Lei de Drogas (Lei nº 11.343/26)" };
  const outraMateria: Materia = { id: "outra", nome: "Direito Constitucional", assuntos: [
    { id: "drogas-constitucional", nome: "Lei de Drogas", concluido: true, prioridade: "media" },
  ] };
  const resultado = recuperarContinuidadeRevisoes({ materias: [materia, outraMateria], revisoes: [alias],
    sessoes: [], agora, limiteDiario: 2 });
  assert.equal(resultado.criadas.filter((r) => r.materiaId === "leis" && r.assuntoId === "drogas").length, 0);
  assert.equal(resultado.criadas.filter((r) => r.materiaId === "outra").length, 1);
});

test("aula parcial concluída gera retorno apenas da parte vista sem concluir a matéria", () => {
  const parcial: Materia = { id: "rlm", nome: "Raciocínio Lógico e Matemática", assuntos: [
    { id: "prob", nome: "Probabilidade", concluido: false, prioridade: "alta", aulas: [
      { id: "simples", nome: "Probabilidade simples", ordem: 1, concluida: true },
      { id: "condicional", nome: "Probabilidade condicional", ordem: 2, concluida: false },
    ] },
  ] };
  const resultado = recuperarContinuidadeRevisoes({ materias: [parcial], revisoes: [], sessoes: [], agora, limiteDiario: 2 });
  assert.equal(resultado.criadas.length, 1);
  assert.equal(resultado.criadas[0].assuntoId, "simples");
  assert.equal(parcial.assuntos[0].concluido, false);
});

test("revisão avulsa após etapa 5 registra sua conclusão e retorna em manutenção", () => {
  const anterior = { ...revisao, concluida: true, dataConclusao: "2026-11-06T15:00:00Z" };
  const resultado = registrarRetornoDeRevisaoAvulsa({ materias: [materia], revisoes: [anterior],
    sessao, desempenho: "media", limiteDiario: 2 });
  assert.equal(resultado.revisoes.length, 3); assert.equal(resultado.proxima?.etapa, 5);
  assert.equal(Math.round((Date.parse(resultado.proxima!.dataPrevista) - agora.getTime()) / 86400000), 10);
  assert.equal(resultado.revisoes.find((r) => r.sessaoId === sessao.id)?.concluida, true);
  assert.deepEqual(registrarRetornoDeRevisaoAvulsa({ materias: [materia], revisoes: resultado.revisoes,
    sessao, desempenho: "media", limiteDiario: 2 }).revisoes, resultado.revisoes);
});

test("sessão avulsa não conclui nem duplica uma pendência que não foi escolhida", () => {
  const resultado = registrarRetornoDeRevisaoAvulsa({ materias: [materia], revisoes: [revisao],
    sessao, desempenho: "facil", limiteDiario: 2 });
  assert.equal(resultado.revisoes.length, 1); assert.equal(resultado.proxima, revisao);
  assert.equal(resultado.revisoes[0].concluida, false);
});

test("nomes genéricos ficam em aviso e redação continua com prática manual", () => {
  const resultado = recuperarContinuidadeRevisoes({ materias: [materia], revisoes: [], agora, limiteDiario: 2,
    sessoes: [{ ...sessao, assunto: "Revisão geral" }, { ...sessao, id: "redacao", materia: "Redação" }] });
  assert.equal(resultado.semIdentificacao.length, 1);
  assert.ok(resultado.criadas.every((r) => r.materia !== "Redação" && r.assunto !== "Revisão geral"));
});

test("importar progresso preserva a pendência existente e recupera apenas o assunto sem retorno", () => {
  const importada = { ...materia, modulos: materia.modulos!.map((m) => ({ ...m,
    assuntos: m.assuntos.map((a) => ({ ...a, conclusaoOrigem: "importado" as const })) })) };
  const snapshot = JSON.stringify(revisao);
  const resultado = recuperarContinuidadeRevisoes({ materias: [importada], revisoes: [revisao],
    sessoes: [], agora, limiteDiario: 2 });
  assert.equal(resultado.revisoes[0], revisao);
  assert.equal(JSON.stringify(resultado.revisoes[0]), snapshot);
  assert.equal(resultado.criadas.length, 1);
  assert.equal(resultado.criadas[0].assuntoId, "maria");
});

test("questões avulsas não são evidência para criar, fechar ou remarcar um retorno", () => {
  const atividade = { ...sessao, tipo: "questoes" as const, quantidadeQuestoes: 15,
    quantidadeAcertos: 8, quantidadeErros: 7, revisaoId: undefined };
  const dados = { materias: [{ id: materia.id, nome: materia.nome, assuntos: [] }], agora, limiteDiario: 2,
    sessoes: [atividade], questoes: [{ ...atividade, certas: 8, erradas: 7, banca: "AOCP" }] };
  assert.deepEqual(recuperarContinuidadeRevisoes({ ...dados, revisoes: [] }).criadas, []);
  const pendente = { ...revisao, certas: 14, erradas: 1 };
  const agenda = [pendente];
  assert.equal(recuperarContinuidadeRevisoes({ ...dados, revisoes: agenda }).revisoes, agenda);
  const anterior = { ...revisao, concluida: true, dataConclusao: "2026-11-15T12:00:00Z" };
  const antes = recuperarContinuidadeRevisoes({ ...dados, revisoes: [anterior], sessoes: [], questoes: [] });
  assert.deepEqual(recuperarContinuidadeRevisoes({ ...dados, revisoes: [anterior] }), antes);
});
