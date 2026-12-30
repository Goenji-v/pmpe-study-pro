import assert from "node:assert/strict";
import test from "node:test";
import { parseHTML } from "linkedom";
import { extrairEstruturaDocumento } from "../supabase/functions/importar-curso-publico/extrairEstrutura.ts";

test("importador público lê estrutura e entidades sem executar ou incorporar HTML", () => {
  const { document } = parseHTML(`<html><head><title>Curso &amp; revisão</title></head><body>
  <h2>Português</h2><h3>Gramática</h3>
  <script><a href="/fantasma">Aula falsa</a></script>
  <style>fake</style><template><a href="/template">Aula falsa</a></template>
  <a href="/aula/1">Aula <b>Crase</b> &amp; regência</a>
  <a href='/material.pdf'>PDF &#x1F4DA;</a>
  <a href="javascript:alert(1)">Não importar</a>
  <a href="https://user:pass@curso.example/aula">Não importar</a>
  <a href="#aula">Não importar</a>
  <a href="https://127.0.0.1/privado">Não importar</a>
  </body></html>`);
  const curso = extrairEstruturaDocumento(document, new URL("https://curso.example/grade"), h => h === "127.0.0.1");
  assert.equal(curso.nome, "Curso & revisão");
  assert.deepEqual(curso.disciplinas[0].modulos[0].aulas.map(a => [a.titulo, a.url, a.tipo]), [
    ["Aula Crase & regência", "https://curso.example/aula/1", "video"],
    ["PDF 📚", "https://curso.example/material.pdf", "material"],
  ]);
});

test("importador rejeita página sem aulas aproveitáveis", () => {
  const { document } = parseHTML("<html><body><script><a href='/aula'>Aula falsa</a></script></body></html>");
  assert.throws(() => extrairEstruturaDocumento(document, new URL("https://curso.example/"), () => false), /grade aproveitável/);
});
