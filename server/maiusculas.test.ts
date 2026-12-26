import assert from "node:assert/strict";
import test from "node:test";
import { maiusculasDoTrecho } from "../src/utils/maiusculas";

test("maiúsculas mantêm acentuação, quebras de linha, ordinais e pontuação", () => {
  const entrada = "questões de português\nrevisão do art. 1º • 53%";
  assert.equal(maiusculasDoTrecho(entrada, 0, entrada.length), "QUESTÕES DE PORTUGUÊS\nREVISÃO DO ART. 1º • 53%");
});

test("somente a inserção muda e endereços preservam a capitalização", () => {
  const entrada = "anotação https://Exemplo.com.br/Aula-x?a=B&b=c\nfalar com Aluno@Exemplo.com";
  assert.equal(maiusculasDoTrecho(entrada, 0, entrada.length),
    "ANOTAÇÃO https://Exemplo.com.br/Aula-x?a=B&b=c\nFALAR COM Aluno@Exemplo.com");
  assert.equal(maiusculasDoTrecho("aula nova aqui", 5, 9), "NOVA");
  assert.equal(maiusculasDoTrecho("HTTPS://site.com/aB", 17, 19), "aB");
});
