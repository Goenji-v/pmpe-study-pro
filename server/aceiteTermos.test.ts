import assert from "node:assert/strict";
import test from "node:test";
import { precisaAceitarTermos, registroTermos } from "../src/utils/aceiteTermos";

test("contas existentes continuam entrando e novas contas têm o aceite conferido após a autenticação", () => {
  const nova = { created_at: "2026-12-26T00:00:00Z", user_metadata: {} };
  assert.equal(precisaAceitarTermos({...nova,created_at:"2026-12-01T00:00:00Z"}), false);
  assert.equal(precisaAceitarTermos(nova), true);
  assert.equal(precisaAceitarTermos({...nova,user_metadata:{termos_versao:"2026-09-27"}}), true);
  assert.equal(precisaAceitarTermos({...nova,user_metadata:registroTermos()}), false);
});
