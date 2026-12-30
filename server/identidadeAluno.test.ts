import assert from "node:assert/strict";
import test from "node:test";
import { matriculaAluno, patenteAluno } from "../src/utils/identidadeAluno";

test("matrícula de exibição tem tamanho fixo e se mantém entre sessões", async () => {
  const id = "00000000-0000-4000-8000-000000000001";
  const codigo = await matriculaAluno(id);
  assert.match(codigo, /^SP-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
  assert.equal(codigo, await matriculaAluno(id));
  assert.notEqual(codigo, await matriculaAluno("00000000-0000-4000-8000-000000000002"));
});

test("patentes acompanham as faixas de nível e a última não promete outra promoção", () => {
  for (const nivel of [3, 7, 12, 20]) {
    assert.deepEqual(patenteAluno(nivel - 1).proxima, patenteAluno(nivel).atual);
  }
  assert.equal(patenteAluno(1).atual.nome, "Soldado");
  assert.equal(patenteAluno(40).proxima, undefined);
});
