import assert from "node:assert/strict";
import test from "node:test";
import { criarConsultaUpload } from "../src/services/disponibilidadeUpload";

test("a seleção do arquivo e o envio compartilham a consulta até expirar", async () => {
  let chamadas = 0;
  let agora = 0;
  const pendente = Promise.withResolvers<boolean>();
  const consultar = criarConsultaUpload(async () => {
    chamadas++;
    return pendente.promise;
  }, () => agora);
  const inicio = consultar("aluno");
  const noClique = consultar("aluno");
  assert.equal(inicio, noClique);
  pendente.resolve(true);
  assert.equal(await noClique, true);
  agora = 44_999;
  assert.equal(await consultar("aluno"), true);
  assert.equal(chamadas, 1);
  agora = 45_000;
  await consultar("aluno");
  assert.equal(chamadas, 2);
});

test("o resultado de uma conta não afeta a outra, mesmo com resposta atrasada", async () => {
  const primeira = Promise.withResolvers<boolean>();
  const consultar = criarConsultaUpload(async id => id === "a" ? primeira.promise : false);
  const inicial = consultar("a");
  assert.equal(await consultar("b"), false);
  primeira.resolve(true);
  assert.equal(await inicial, true);
  assert.equal(await consultar("b"), false);
});

test("uma falha antes do envio não fica em cache", async () => {
  let chamadas = 0;
  const consultar = criarConsultaUpload(async () => {
    if (++chamadas === 1) throw new Error("Sem rede");
    return true;
  });
  assert.equal(await consultar("a"), false);
  assert.equal(await consultar("a"), true);
});
