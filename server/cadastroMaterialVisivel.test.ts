import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { selecionarCadastroMaterial } from "../src/utils/cadastroMaterialVisivel";

test("cadastro de material não escolhe arbitrariamente assuntos homônimos", () => {
  const itens = [{ id: "geral", nome: "Guerra dos Mascates" }, { id: "rdc", nome: "Guerra dos Mascates" }];
  assert.equal(selecionarCadastroMaterial(itens, "", itens[0].nome), undefined);
  assert.equal(selecionarCadastroMaterial(itens, "rdc", itens[0].nome)?.id, "rdc");
  assert.equal(selecionarCadastroMaterial([itens[0]], "rdc", itens[0].nome), undefined);
  assert.equal(selecionarCadastroMaterial([itens[0]], "", itens[0].nome)?.id, "geral");
});

test("cadastro segue a fonte de Estudos sem filtrar registros antigos da biblioteca", () => {
  const fonte = readFileSync("src/pages/CentroMateriais/CentroMateriais.tsx", "utf8");
  assert.match(fonte, /materiasVisiveisNosEstudos\(materias, configuracoes\)/);
  assert.match(fonte, /materiasCadastro\.map/);
  assert.match(fonte, /return materiais\.filter/);
  assert.match(fonte, /assuntoId: assuntoAtual\?\.id/);
});
