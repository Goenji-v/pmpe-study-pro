import assert from "node:assert/strict";
import test from "node:test";
import { apresentarStatusNuvem } from "../src/components/CloudStatus/apresentarStatusNuvem";

const dataConfirmada = "2026-12-18T12:00:00Z";

test("somente confirmação válida e sem pendências exibe salvo", () => {
  assert.equal(apresentarStatusNuvem("sincronizado", 0, dataConfirmada).curto, "Salvo");
  assert.notEqual(apresentarStatusNuvem("sincronizado", 0, null).curto, "Salvo");
  assert.notEqual(apresentarStatusNuvem("sincronizado", 0, "inválida").curto, "Salvo");
  assert.equal(apresentarStatusNuvem("sincronizado", 1, dataConfirmada).classe, "salvando");
});

test("estados transitórios e falhas não informam salvamento confirmado", () => {
  for (const status of ["salvando", "carregando", "offline", "erro", "conflito"] as const) {
    assert.notEqual(apresentarStatusNuvem(status, 0, dataConfirmada).curto, "Salvo");
    assert.equal(apresentarStatusNuvem(status, 1, dataConfirmada).classe, status);
  }
  assert.match(apresentarStatusNuvem("offline", 2, dataConfirmada).texto, /2 pendentes/);
});
