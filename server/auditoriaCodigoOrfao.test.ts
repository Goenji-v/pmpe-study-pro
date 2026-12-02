import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

test("auditoria conservadora de arquivos sem referência", () => {
  const resultado = spawnSync(process.execPath, ["scripts/auditar-codigo-orfaos.mjs"], {encoding:"utf8"});
  assert.equal(resultado.status, 0, resultado.stderr);
  console.log(resultado.stdout.trim());
});
