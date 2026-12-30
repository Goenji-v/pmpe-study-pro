import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { EstadoAppNuvem } from "../src/services/sincronizacaoService";
import { idBackupConflito, gravarBackupConfirmado } from "../src/utils/backupConflitoSeguro";

function estado(campos: Record<string, unknown> = {}): EstadoAppNuvem {
  return { syncRevision: 1, salvoEm: "a", atualizadoEm: "a", ...campos } as unknown as EstadoAppNuvem;
}

test("tentativas do mesmo conflito reutilizam ID apesar dos horários e ordem das chaves", async () => {
  const a = estado({ questoes: [{ id: "q1", acertos: 2 }] });
  const b = estado({ questoes: [{ acertos: 2, id: "q1" }], salvoEm: "b", atualizadoEm: "b" });
  const nuvem = estado({ syncRevision: 2 });
  const id = await idBackupConflito("conta-a", a, nuvem);
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(id, await idBackupConflito("conta-a", b, nuvem));
  assert.notEqual(id, await idBackupConflito("conta-b", a, nuvem));
  assert.notEqual(id, await idBackupConflito("conta-a", estado({ questoes: [{ id: "q1", acertos: 3 }] }), nuvem));
  assert.notEqual(id, await idBackupConflito("conta-a", a, estado({ syncRevision: 3 })));
});

test("timeout apos gravacao e recuperado por consulta", async () => {
  let salvo = false;
  await gravarBackupConfirmado({
    gravar: async () => { salvo = true; throw new Error("timeout"); },
    confirmar: async () => salvo,
  });
});

test("sem confirmacao nunca autoriza substituicao", async () => {
  await assert.rejects(gravarBackupConfirmado({
    gravar: async () => {},
    confirmar: async () => false,
  }), /Nenhuma versão foi substituída/);
  await assert.rejects(gravarBackupConfirmado({
    gravar: async () => { throw new Error("offline"); },
    confirmar: async () => false,
  }), /offline/);
});

test("falha na consulta bloqueia substituicao", async () => {
  await assert.rejects(gravarBackupConfirmado({
    gravar: async () => {},
    confirmar: async () => { throw new Error("sem acesso"); },
  }), /sem acesso/);
});

test("confirma apenas backup da conta, tipo e revisões corretas; não substitui duplicado", async () => {
  const service = await readFile("src/services/seguranca/backupConflitoNuvemService.ts", "utf8");
  assert.match(service, /ignoreDuplicates: true/);
  assert.match(service, /eq\("user_id", params\.usuarioId\)\.eq\("id", id\)/);
  assert.match(service, /eq\("dados->>tipo", "conflito_sincronizacao"\)/);
  assert.match(service, /eq\("dados->>revisaoLocal", String\(dados\.revisaoLocal\)\)/);
  assert.match(service, /eq\("dados->>revisaoNuvem", String\(dados\.revisaoNuvem\)\)/);
  assert.match(service, /abortSignal\(signal\)/);
});
