import assert from "node:assert/strict";
import test from "node:test";
import { volumeTrilha } from "../src/utils/volumeTrilha";

const login = { login: true, autenticado: false, rotaPublica: false, areaPronta: false, carregando: false, jaBaixou: false, silenciado: false, estudoIniciado: false };
const entrada = { ...login, login: false, autenticado: true, carregando: true };
test("login e carregamento mantêm a mesma trilha a 55%", () => {
  assert.equal(volumeTrilha(login), .55);
  assert.equal(volumeTrilha(entrada), .55);
  assert.equal(volumeTrilha({ ...entrada, areaPronta: true }), .55);
});
test("quando a área termina de carregar, baixa para 15% e não sobe em outras rotas", () => {
  assert.equal(volumeTrilha({ ...entrada, areaPronta: true, carregando: false }), .15);
  assert.equal(volumeTrilha({ ...entrada, jaBaixou: true }), .15);
});
test("estudo iniciado é silêncio inclusive depois de pausar ou finalizar", () => {
  assert.equal(volumeTrilha({ ...entrada, estudoIniciado: true }), 0);
  assert.equal(volumeTrilha({ ...entrada, estudoIniciado: true, jaBaixou: true, carregando: false }), 0);
});
test("silenciamento, rota pública e área não autenticada respeitam silêncio", () => {
  assert.equal(volumeTrilha({ ...login, silenciado: true }), 0);
  assert.equal(volumeTrilha({ ...entrada, rotaPublica: true }), 0);
  assert.equal(volumeTrilha({ ...entrada, autenticado: false }), 0);
});
