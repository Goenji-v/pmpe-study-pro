import test from "node:test";
import assert from "node:assert/strict";
import { erroSenhaNova } from "../src/utils/senhaNova.ts";

test("senhas novas recusam padrões comuns e o e-mail inteiro sem restringir frases", () => {
  for (const senha of ["curta", "a".repeat(22), "1234567890123456", "Study Pro 12345678",
    "teste-longo@exemplo.invalid", "SenhaSenhaSenhaSenha", "   ".repeat(12)]) {
    assert.ok(erroSenhaNova(senha, "teste-longo@exemplo.invalid"));
  }
  assert.equal(erroSenhaNova("No fim do dia estudo português"), null);
  assert.equal(erroSenhaNova("frase de estudo com 123456789"), null);
});
