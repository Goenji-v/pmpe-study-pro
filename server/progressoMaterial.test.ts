import assert from "node:assert/strict";
import test from "node:test";
import { progressoTransferencia } from "../src/services/progressoMaterial.ts";

test("o progresso do transporte reserva a confirmação para o servidor", () => {
  assert.equal(progressoTransferencia(0, 0).percentual, 15);
  assert.equal(progressoTransferencia(200, 400).percentual, 50);
  assert.equal(progressoTransferencia(400, 400).percentual, 85);
  assert.equal(progressoTransferencia(401, 400).percentual, 85);
  assert.match(progressoTransferencia(400, 400).etapa, /Confirmando/);
});
