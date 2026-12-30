import assert from "node:assert/strict";
import test from "node:test";
import { verificarSaude } from "../scripts/verificar-saude-api.mjs";

function simular(...respostas: Response[]) {
  const pausas: number[] = [];
  let tempo = Date.parse("2026-12-20T22:00:00Z");
  let chamadas = 0;
  const resultado = verificarSaude({
    requisitar: async () => { chamadas++; return respostas.shift()!; },
    aguardar: async (ms: number) => { pausas.push(ms); tempo += ms; },
    agora: () => tempo, avisar: () => undefined,
  });
  return { pausas, resultado, chamadas: () => chamadas };
}

test("monitor respeita Retry-After em segundos e data antes de confirmar recuperação", async () => {
  const caso = simular(
    new Response(null, {status: 429, headers: {"Retry-After":"21"}}),
    new Response(null, {status: 503, headers: {"Retry-After":"Sun, 20 Dec 2026 22:00:50 GMT"}}),
    Response.json({ok:true}),
  );
  assert.equal(await caso.resultado, 3);
  assert.deepEqual(caso.pausas, [21000, 29000]);
});
test("página de inicialização não conta como API disponível e falha persistente mantém o alerta", async () => {
  const caso = simular(new Response("<html>Iniciando</html>"), Response.json({ok:false}),
    new Response(null,{status:502}), new Response(null,{status:429}));
  await assert.rejects(caso.resultado,/HTTP 429/);
  assert.deepEqual(caso.pausas,[10000,20000,40000]);
});
test("monitor não insiste em erro permanente nem antecipa janela do servidor", async () => {
  for (const status of [403,429]) {
    const caso = simular(new Response(null,{ status, headers: status===429 ? {"Retry-After":"600"} : {} }));
    await assert.rejects(caso.resultado, new RegExp("HTTP "+status));
    assert.equal(caso.chamadas(),1);
  }
});
