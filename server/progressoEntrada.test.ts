import assert from "node:assert/strict";
import test from "node:test";
import { calcularProgressoEntrada } from "../src/utils/progressoEntrada";

test("entrada nunca chega a 100 enquanto uma etapa real estiver carregando", () => {
  assert.equal(calcularProgressoEntrada({ decorrido: 15000, livrePor: null }).percentual, 94);
  assert.equal(calcularProgressoEntrada({ decorrido: 15000, livrePor: null }).encerrar, false);
});
test("entrada rápida respeita tempo visual mínimo e exibe 100 antes de sair", () => {
  assert.equal(calcularProgressoEntrada({ decorrido: 1000, livrePor: 900 }).encerrar, false);
  assert.deepEqual(calcularProgressoEntrada({ decorrido: 2800, livrePor: 2000 }), { percentual: 100, encerrar: false });
  assert.deepEqual(calcularProgressoEntrada({ decorrido: 3050, livrePor: 2250 }), { percentual: 100, encerrar: true });
});
test("intervalo entre etapas não encerra a tela prematuramente", () => {
  assert.equal(calcularProgressoEntrada({ decorrido: 4000, livrePor: 100 }).percentual, 94);
  assert.equal(calcularProgressoEntrada({ decorrido: 4000, livrePor: 300 }).encerrar, false);
});
test("movimento reduzido não impõe tempo mínimo de animação", () => {
  assert.deepEqual(calcularProgressoEntrada({ decorrido: 400, livrePor: 300, reduzirMovimento: true }), { percentual: 100, encerrar: true });
});
