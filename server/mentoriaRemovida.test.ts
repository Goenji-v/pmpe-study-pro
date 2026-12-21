import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const ler = (path: string) => readFileSync(path, "utf8");

test("mentoria removida: rotas antigas não montam telas e cursos individuais continuam disponíveis", () => {
  const app = ler("src/PrivateApp.tsx");
  const sidebar = ler("src/components/Sidebar/Sidebar.tsx");
  assert.doesNotMatch(app, /import[^\n]*(?:CursoMentoria|MentoriaCronometroBridge|MentoriaProgressoBridge)/);
  assert.doesNotMatch(app, /<(?:CursoMentoria|MentoriaCronometroBridge|MentoriaProgressoBridge)\b/);
  assert.match(app, /path="\/curso-mentoria" element=\{<Navigate to="\/cursos" replace \/>\}/);
  assert.match(app, /path="\/cursos" element=\{<Cursos \/>\}/);
  assert.match(app, /path="\/cronograma-ia" element=\{<CronogramaGateway \/>\}/);
  assert.match(app, /<QuestaoIACronometroBridge \/>/);
  assert.match(app, /<CentralRedacaoBridge \/>/);
  assert.doesNotMatch(sidebar, /to="\/curso-mentoria"/);
  assert.match(sidebar, /to="\/cursos" texto="Meus Cursos"/);
  assert.match(sidebar, /to="\/meu-acesso"/);
  for (const path of [
  "src/components/MentoriaCronometroBridge/MentoriaCronometroBridge.tsx",
  "src/components/MentoriaProgressoBridge/MentoriaProgressoBridge.tsx",
  "src/pages/CronogramaIA/CronogramaMentoria.tsx",
  "src/pages/CronogramaIA/CronogramaMentoria.css",
  "src/pages/CursoMentoria/CursoMentoria.tsx",
  "src/pages/CursoMentoria/CursoMentoria.css",
  "src/pages/ParceiroMentoria/AcompanhamentoAlunoParceiro.css",
  "src/pages/ParceiroMentoria/ParceiroMentoria.css",
  "src/pages/ParceiroMentoria/ProgressoCursosAluno.css",
  "src/pages/ParceiroMentoria/ProgressoMentoriaTurma.css",
  "src/pages/ParceiroMentoria/ProgressoMentoriaTurma.tsx",
  "src/services/aulaMentoriaAtiva.ts",
  "src/services/mentoriaCronogramaService.ts",
  "src/services/mentoriaService.ts",
  "src/services/tarefaMentoriaAtiva.ts"
]) assert.equal(existsSync(path), false, path);
});

test("cronograma individual usa dados do aluno sem interferência de trilha da mentoria", () => {
  const service = ler("src/services/cronogramaIAService.ts");
  assert.doesNotMatch(service, /mentoria/i);
  assert.match(service, /body: JSON\.stringify\(dados\)/);
  assert.match(service, /validarCronogramaGerado\(corpo\.cronograma, dados\)/);
  assert.match(service, /salvarCronograma\(cronogramaValidado, dados\.tempoDisponivelMinutos\)/);
  const parceiro = ler("src/services/cursoParceiroService.ts");
  assert.match(parceiro, /export async function carregarPainelCursosParceiro\(/);
  assert.doesNotMatch(parceiro, /carregarMeusCursosMentoria|marcarAulaMentoria/);
});
