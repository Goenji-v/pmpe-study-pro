import assert from "node:assert/strict";
import test from "node:test";
import { criarArquivoTextoMaterial, observacaoComMaterialDeRecuperacao } from "../src/utils/anexosFinalizacao.ts";

test("texto de material gera TXT com MIME aceito e mantém UTF-8", async () => {
  const arquivo = criarArquivoTextoMaterial("anotacoes.txt", "Crase e regência — revisão");
  assert.equal(arquivo.type, "text/plain");
  assert.equal(await arquivo.text(), "Crase e regência — revisão");
});

test("material digitado fica recuperável na mesma sessão se o upload falhar", () => {
  assert.equal(observacaoComMaterialDeRecuperacao("Meta concluída", "  Bizu de crase  "), "Meta concluída\n\nTexto do material (cópia de segurança):\nBizu de crase");
  assert.equal(observacaoComMaterialDeRecuperacao("Nota original", " "), "Nota original");
});
