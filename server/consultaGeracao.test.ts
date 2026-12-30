import test from "node:test";
import assert from "node:assert/strict";
import { acompanharGeracao, esperaServidorMs, LimiteConsulta } from "../src/utils/consultaGeracao";

test("consulta respeita a pausa do servidor, não sobrepõe chamadas e encerra ao concluir", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const retorno = Promise.withResolvers<{status:string}[]>();
  let chamadas = 0;
  let visivel = false;
  let recebidas = 0;
  const parar = acompanharGeracao(async () => {
    if (++chamadas === 1) throw new LimiteConsulta(45000);
    return retorno.promise;
  }, () => { recebidas++; }, () => visivel);
  assert.equal(chamadas,0);
  visivel = true;
  t.mock.timers.tick(1800);
  await Promise.resolve();
  t.mock.timers.tick(44999);
  assert.equal(chamadas,1);
  t.mock.timers.tick(1);
  t.mock.timers.tick(90000);
  assert.equal(chamadas,2);
  retorno.resolve([{status:"concluida"}]);
  await new Promise(resolve => setImmediate(resolve));
  t.mock.timers.tick(60000);
  assert.equal(chamadas,2);
  assert.equal(recebidas,1);
  parar();
});

test("não publica resposta atrasada após sair da conta", async () => {
  let exibiu = false;
  const parar = acompanharGeracao(async () => [{status:"fila"}], () => { exibiu = true; }, () => true);
  parar();
  await Promise.resolve();
  assert.equal(exibiu,false);
});

test("lê os dois formatos de Retry-After", () => {
  assert.equal(esperaServidorMs("60"),60000);
  assert.equal(esperaServidorMs("Mon, 21 Dec 2026 12:01:00 GMT",Date.parse("2026-12-21T12:00:00Z")),60000);
  assert.equal(esperaServidorMs("inválido"),0);
});
