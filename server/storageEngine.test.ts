import test from "node:test";
import assert from "node:assert/strict";
import { avaliarCota, diagnosticarR2, prepararDiagnosticoR2, validarCicloR2, LIMITE_ALUNO_BYTES, LIMITE_R2_BYTES, LIMITE_ARQUIVO_BYTES } from "./storageEngine.ts";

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

test("piloto R2: envio condicional, recuperação idêntica e limpeza confirmada", async () => {
  let stored: Uint8Array | undefined;
  let objectUrl = "";
  const steps: string[] = [];
  const result = await validarCicloR2({...env, R2_SMOKE_TEST:"true"}, async (url, init) => {
    const method = init?.method ?? "";
    steps.push(method);
    assert.match(String(url), /\/estude-pro-staging\/__diagnostico\/[a-f0-9-]{36}$/);
    if (objectUrl) assert.equal(url, objectUrl);
    else objectUrl = String(url);
    assert.equal(init?.redirect,"error");
    const headers = new Headers(init?.headers);
    if (method === "PUT") {
      assert.equal(headers.get("if-none-match"),"*");
      assert.match(headers.get("Authorization") ?? "",/SignedHeaders=content-type;host;if-none-match;x-amz-content-sha256;x-amz-date/);
      stored = init?.body as Uint8Array;
      return new Response(null,{status:200});
    }
    if (method === "GET") return new Response(stored ? new Uint8Array(stored) : null,{status:200,headers:{"content-length":String(stored?.byteLength ?? 0)}});
    if (method === "DELETE") { stored=undefined; return new Response(null,{status:204}); }
    return new Response(null,{status:404});
  });
  assert.equal(result,"validado");
  assert.deepEqual(steps,["PUT","GET","DELETE","HEAD"]);
  assert.equal(stored,undefined);
});
test("piloto bloqueado fora do staging ou quando flag desativada", async () => {
  const never: typeof fetch = async () => assert.fail("não deve chamar rede");
  assert.equal(await validarCicloR2(env,never),"desativado");
  assert.equal(await validarCicloR2({...env,RENDER_GIT_BRANCH:"main",R2_SMOKE_TEST:"true"},never),"nao_configurado");
});
test("piloto não remove objeto em conflito e sinaliza falha ambígua", async () => {
  const enabled={...env,R2_SMOKE_TEST:"true"};
  assert.equal(await validarCicloR2(enabled,async (_url,init)=>{
    assert.equal(init?.method,"PUT"); return new Response(null,{status:412});
  }),"falha");
  assert.equal(await validarCicloR2(enabled,async ()=>{throw new Error("timeout");}),"limpeza_pendente");
});
test("piloto limpa objeto mesmo quando leitura falha", async () => {
  const steps: string[] = [];
  const result=await validarCicloR2({...env,R2_SMOKE_TEST:"true"},async (_url,init)=>{
    const method=init?.method ?? ""; steps.push(method);
    return new Response(null,{status:method==="GET"?503:method==="HEAD"?404:200});
  });
  assert.equal(result,"falha");
  assert.deepEqual(steps,["PUT","GET","DELETE","HEAD"]);
});

test("produção oficial exige identidade exata, bucket isolado e flag explícita",()=>{
  const official={...env,RENDER_SERVICE_ID:"srv-d9k7cpjm8hqs73brak60",RENDER_GIT_BRANCH:"main",R2_BUCKET:"estude-pro-oficial",SUPABASE_URL:"https://kibnmdwabpiwyprkrhvq.supabase.co",R2_OFFICIAL_ENABLED:"true"};
  assert.ok(prepararDiagnosticoR2(official));
  assert.equal(prepararDiagnosticoR2(official)?.url,official.R2_ENDPOINT+"/estude-pro-oficial");
  for(const patch of [{R2_OFFICIAL_ENABLED:"false"},{R2_BUCKET:"estude-pro-staging"},{RENDER_GIT_BRANCH:"preview/r2"},{SUPABASE_URL:"https://isjzyyoqvftrltkctanw.supabase.co"},{RENDER_SERVICE_ID:"outro"}]) assert.equal(prepararDiagnosticoR2({...official,...patch}),null);
});
