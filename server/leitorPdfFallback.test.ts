import assert from "node:assert/strict";
import test from "node:test";
import { arquivoTemAssinaturaPdf, mensagemFalhaPdf } from "../src/utils/validacaoLeitorPdf.ts";
test("leitor identifica PDF local por assinatura, não pela extensão",async()=>{
  assert.equal(await arquivoTemAssinaturaPdf(new Blob(["%PDF-1.7\n"])),true);
  assert.equal(await arquivoTemAssinaturaPdf(new Blob(["<html>login</html>"])),false);
});
test("falha de rede no PDF mostra saída externa e local em português",()=>{
  const m=mensagemFalhaPdf(new TypeError("Failed to fetch"));
  assert.doesNotMatch(m,/Failed to fetch/);
  assert.match(m,/Abrir no provedor/);
  assert.match(m,/neste aparelho/);
});
