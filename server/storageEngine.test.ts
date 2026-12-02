import test from "node:test";
import assert from "node:assert/strict";
import { avaliarCota, diagnosticarR2, prepararDiagnosticoR2, LIMITE_ALUNO_BYTES, LIMITE_R2_BYTES, LIMITE_ARQUIVO_BYTES } from "./storageEngine.ts";

const env = {
  RENDER_SERVICE_ID: "srv-damnctou01pc7389opcg",
  RENDER_GIT_BRANCH: "preview/fsrs-revisoes-20261123",
  R2_ENDPOINT: "https://" + "a".repeat(32) + ".r2.cloudflarestorage.com",
  R2_ACCESS_KEY_ID: "b".repeat(32),
  R2_SECRET_ACCESS_KEY: "c".repeat(64),
  R2_BUCKET: "estude-pro-staging",
};
test("cotas: limites exatos, excesso, tamanho inválido", () => {
  assert.equal(avaliarCota(LIMITE_ALUNO_BYTES - 1, LIMITE_R2_BYTES - 1, 1), "permitido");
  assert.equal(avaliarCota(LIMITE_ALUNO_BYTES, 0, 1), "cota_aluno");
  assert.equal(avaliarCota(0, LIMITE_R2_BYTES, 1), "cota_global");
  for (const n of [0, -1, NaN, Infinity, 0.5, LIMITE_ARQUIVO_BYTES + 1]) assert.equal(avaliarCota(0, 0, n), "arquivo_invalido");
});
test("isolamento: produção, endpoint externo, bucket diferente e chave ausente", () => {
  for (const alteracao of [{ RENDER_SERVICE_ID: "producao" }, { RENDER_GIT_BRANCH: "main" }, { R2_ENDPOINT: "https://example.com" }, { R2_BUCKET: "producao" }, { R2_SECRET_ACCESS_KEY: "" }]) assert.equal(prepararDiagnosticoR2({ ...env, ...alteracao }), null);
});
test("diagnóstico usa HEAD, assinatura e bloqueia redirects; não grava objetos", async () => {
  const status = await diagnosticarR2(env, async (url, init) => {
    assert.equal(url, env.R2_ENDPOINT + "/estude-pro-staging");
    assert.equal(init?.method, "HEAD");
    assert.equal(init?.redirect, "error");
    assert.match(new Headers(init?.headers).get("Authorization") ?? "", /^AWS4-HMAC-SHA256 Credential=.*\/auto\/s3\/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=[a-f0-9]{64}$/);
    return new Response(null, { status: 200 });
  });
  assert.equal(status, "conectado");
  assert.equal(await diagnosticarR2(env, async () => new Response(null, { status: 403 })), "indisponivel");
  assert.equal(await diagnosticarR2(env, async () => { throw new Error("rede"); }), "indisponivel");
  assert.equal(await diagnosticarR2({}, async () => { assert.fail("não deve chamar rede"); }), "nao_configurado");
});
