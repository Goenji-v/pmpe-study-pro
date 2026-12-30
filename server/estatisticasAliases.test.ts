import assert from "node:assert/strict";
import test from "node:test";
import type { RegistroQuestao, Revisao, SessaoEstudo } from "../src/types/index.ts";
import { consolidarPorAssunto } from "../src/utils/estatisticasConsolidadas.ts";
import { calcularCentralInteligencia } from "../src/services/inteligencia/calcularCentralInteligencia.ts";

const data = "2026-12-10T12:00:00Z";
const registro = (id: string, materia: string, modulo: string, assunto: string, certas: number, erradas: number): RegistroQuestao =>
  ({ id, materia, modulo, assunto, certas, erradas, banca: "AOCP", minutos: 0, data });

const central = (questoes: RegistroQuestao[]) => calcularCentralInteligencia({
  questoes, sessoes: [], revisoes: [], simulados: [],
  metaMinutos: 60, metaQuestoes: 10, metaRevisoes: 3,
});

test("estatísticas e inteligência somam aliases exatos de Crase, Conectivos e Lei de Tortura", () => {
  const questoes = [
    registro("1", "Português", "Geral", "Crase", 0, 5),
    registro("2", "Língua Portuguesa", "Aulas RDC", "Uso do sinal grave indicativo de Crase", 3, 7),
    registro("3", "RLM", "Geral", "Conectivos lógicos", 1, 4),
    registro("4", "Raciocínio Lógico e Matemática", "Aulas RDC", "Conectivos lógicos", 2, 3),
    registro("5", "Legislação Extravagante", "Geral", "Lei de Tortura", 1, 4),
    registro("6", "Legislação Extravagante", "Aulas RDC", "Lei de Tortura (Lei 9.455/97)", 2, 3),
  ];
  const sessoes: SessaoEstudo[] = [
    { id: "s1", materia: "Português", modulo: "Aulas RDC", assunto: "Uso do sinal grave indicativo de Crase", tipo: "aula", minutos: 25, data },
  ];
  const revisoes: Revisao[] = [
    { id: "r1", materiaId: "pt", assuntoId: "crase", materia: "Português", modulo: "Geral", assunto: "Crase", etapa: 1, dataCriacao: data, dataPrevista: data, dataConclusao: data, concluida: true },
  ];
  const antes = JSON.stringify({ questoes, sessoes, revisoes });
  const linhas = consolidarPorAssunto({ questoes, sessoes, revisoes });
  assert.equal(linhas.length, 3);
  const esperados = [["Crase", 3, 12, 15, 20], ["Conectivos lógicos", 3, 7, 10, 30], ["Lei de Tortura", 3, 7, 10, 30]] as const;
  const diagnostico = central(questoes);
  assert.equal(diagnostico.assuntosCriticos.length, 3);
  for (const [nome, certas, erradas, total, percentual] of esperados) {
    const linha = linhas.find((item) => item.assunto === nome);
    assert.ok(linha);
    assert.deepEqual([linha.certas, linha.erradas, linha.questoes, linha.aproveitamento], [certas, erradas, total, percentual]);
    assert.equal(linha.modulo, "Múltiplos módulos");
    const critica = diagnostico.assuntosCriticos.find((item) => item.assunto === nome);
    assert.ok(critica);
    assert.deepEqual([critica.certas, critica.erradas, critica.total, critica.percentual], [certas, erradas, total, percentual]);
  }
  assert.equal(linhas.find((item) => item.assunto === "Crase")?.minutos, 25);
  assert.equal(linhas.find((item) => item.assunto === "Crase")?.revisoes, 1);
  assert.equal(JSON.stringify({ questoes, sessoes, revisoes }), antes);
});

test("nomes sem alias, outras matérias, famílias e subassuntos distintos não são fundidos", () => {
  const questoes = [
    registro("1", "RLM", "Geral", "Conectivos", 1, 4),
    registro("2", "RLM", "Geral", "Tabela verdade", 5, 0),
    registro("3", "RLM", "Geral", "Lógica proposicional", 5, 0),
    registro("4", "RLM", "Geral", "Conectivos e tabela verdade", 5, 0),
    registro("5", "RLM", "Geral", "Conectivos avançados", 5, 0),
    registro("6", "RLM", "Aulas RDC", "Conectivos avançados", 5, 0),
    registro("7", "Português", "Geral", "Conectivos", 1, 4),
  ];
  const linhas = consolidarPorAssunto({ questoes, sessoes: [], revisoes: [] });
  assert.equal(linhas.length, 7);
  assert.equal(linhas.filter((item) => item.assunto === "Conectivos avançados").length, 2);
  assert.equal(linhas.find((item) => item.assunto === "Conectivos lógicos")?.questoes, 5);
  const dados = central(questoes);
  const nomes = [...dados.assuntosCriticos, ...dados.assuntosDominados].map((item) => item.assunto);
  assert.deepEqual(nomes.sort(), ["Conectivos lógicos", "Conectivos", "Tabelas-verdade", "Lógica proposicional", "Conectivos e tabela verdade", "Conectivos avançados"].sort());
  assert.equal(dados.assuntosDominados.find((item) => item.assunto === "Conectivos avançados")?.total, 10);
});
