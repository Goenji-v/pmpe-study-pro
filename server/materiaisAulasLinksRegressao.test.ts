import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

import { resolverLinksAtividade } from "../src/utils/linksAtividade.ts";
import { resolverCategoriaLinkMaterial, separarMateriaisPorUso } from "../src/utils/materiaisLinks.ts";
import { agruparMateriaisDaDisciplina } from "../src/utils/correspondenciaMateriais.ts";
import { listarMateriaisDaEstrutura } from "../src/utils/materiaisDoConteudo.ts";

test("Central: revisão aberta por outro caminho encontra aula já importada no curso", () => {
  const links = resolverLinksAtividade({
    urlAulaSelecionada: "https://aulas.example/seguranca",
    urlAulaAssunto: "https://aulas.example/outro",
  });
  assert.equal(links.aula, "https://aulas.example/seguranca");
  assert.equal(links.questoes, undefined);
});

test("Central: preservar URL explícita da sessão e usar questões do assunto como fallback", () => {
  const links = resolverLinksAtividade({
    urlAulaSessao: "https://aulas.example/aula-9",
    urlAulaSelecionada: "https://aulas.example/aula-10",
    urlQuestoesAssunto: "https://questoes.example/seguranca",
  });
  assert.equal(links.aula, "https://aulas.example/aula-9");
  assert.equal(links.questoes, "https://questoes.example/seguranca");
});

test("Central: link de questões cadastrado nos materiais prevalece sem esconder aula do curso", () => {
  const links = resolverLinksAtividade({
    urlAulaSelecionada: "https://aulas.example/aula-5",
    urlQuestoesMaterial: "https://questoes.example/qc",
    urlQuestoesAssunto: "https://questoes.example/outra",
  });
  assert.equal(links.aula, "https://aulas.example/aula-5");
  assert.equal(links.questoes, "https://questoes.example/qc");
});

test("Atalhos legados: reconhecer video aula, erro de digitação e questões QC", () => {
  for (const nome of ["video aula", "vidoe aula", "AULA  NO YOUTUBE", "Videoaula"]) {
    assert.equal(resolverCategoriaLinkMaterial({tipo: "link", nome}), "aula", nome);
  }
  for (const nome of ["questoes", "QUESTÕES", "questoes qc"]) {
    assert.equal(resolverCategoriaLinkMaterial({tipo: "link", nome}), "questoes", nome);
  }
  assert.equal(resolverCategoriaLinkMaterial({tipo:"link",nome:"aula 2",categoria:"personalizado"}),"personalizado");
  assert.equal(resolverCategoriaLinkMaterial({tipo:"link",nome:"Aula de combate",categoria:"personalizado"}),"personalizado");
});

test("Atalhos: aula legada aparece no botão e PDF continua na lista de materiais", () => {
  const lista = [
    { id:"aula", nome:"video aula", tipo:"link" as const, url:"https://example.org/aula" },
    { id:"questoes", nome:"questoes qc", tipo:"link" as const, url:"https://example.org/questoes" },
    { id:"pdf", nome:"Resumo_Informatica_Seguranca", tipo:"arquivo" as const },
  ];
  const separados = separarMateriaisPorUso(lista);
  assert.equal(separados.aula?.id, "aula");
  assert.equal(separados.questoes?.id, "questoes");
  assert.deepEqual(separados.vinculados.map(x=>x.id),["pdf"]);
});

test("PDF da Informática sem assunto ID não desaparece nem é atribuído a aula diferente", () => {
  const material = {
    id:"pdf-protecao", tipo:"arquivo" as const,
    materia:"Informática", materiaId:"informatica",
    modulo:"Geral", assunto:"Conceitos de proteção e segurança - aulas 5 a 9",
    nome:"Resumo_Informatica_Seguranca",
  };
  const referencia = {
    materia:"Informática", materiaId:"informatica", modulo:"Geral",
    assunto:"Conceito de aplicativos de segurança, IDS, IPS, antimalwares, antivírus e firewall",
    assuntoId:"curso-aula-48",
  };
  const resultado = agruparMateriaisDaDisciplina([material],referencia);
  assert.deepEqual(resultado.vinculados,[]);
  assert.equal(resultado.outrosDaDisciplina[0]?.nome,"Resumo_Informatica_Seguranca");
});

test("Material de outra disciplina nunca entra nos outros da Informática", () => {
  const result = agruparMateriaisDaDisciplina([
    {materia:"Direito Penal",assunto:"Conceitos de segurança",nome:"Outro"},
    {materia:"Informática",assunto:"Segurança",nome:"PDF certo"},
  ], {materia:"Informática",assunto:"Segurança"});
  assert.deepEqual(result.vinculados.map(x=>x.nome),["PDF certo"]);
  assert.deepEqual(result.outrosDaDisciplina,[]);
});

test("Central transmite IDs estáveis e o componente distingue materiais sem vínculo", async () => {
  const tela=await readFile("src/pages/CentralEstudos/CentralEstudos.tsx","utf8");
  const materiais=await readFile("src/components/MateriaisDoAssunto/MateriaisDoAssunto.tsx","utf8");
  assert.match(tela,/materiaId=\{materiaSelecionada\?\.id/);
  assert.match(tela,/assuntoId=\{assuntoSelecionado\?\.id/);
  assert.match(tela,/urlAulaSelecionada: aulaSelecionada\?\.url/);
  assert.match(materiais,/agruparMateriaisDaDisciplina/);
  assert.match(materiais,/materialPertenceAMateria\(material, \{ materia, materiaId,materiaIdsLegados \}\)/);
  assert.match(tela,/identidadeConteudoId=\{assuntoSelecionado\?\.identidadeConteudo\?\.id\}/);
  assert.match(materiais,/const \{ vinculados: lista \} =/);
  assert.doesNotMatch(materiais,/outrosDaDisciplina\.map|materiais-assunto-outros/);
  assert.match(materiais,/geracao !== geracaoRequisicao.current/);
  assert.match(materiais,/return \(\) => \{ geracaoRequisicao.current \+= 1; \}/);
});

test("PDFs da estrutura do curso aparecem apenas uma vez, sem links inseguros", () => {
  const lista = listarMateriaisDaEstrutura({
    pdf: "https://example.org/seguranca.pdf",
    materiais: [
      { id: "repetido", nome: "Mesmo PDF", tipo: "pdf", url: "https://example.org/seguranca.pdf", criadoEm: "2026-10-20" },
      { id: "outro", nome: "Resumo", tipo: "link", url: "https://example.org/resumo", criadoEm: "2026-10-20" },
      { id: "inseguro", nome: "Não abrir", tipo: "link", url: "javascript:alert(1)", criadoEm: "2026-10-20" },
    ],
  });
  assert.equal(lista.length, 2);
  assert.deepEqual(lista.map(item => item.nome), ["Mesmo PDF", "Resumo"]);
});

test("A Central repassa os PDFs do curso e abre arquivos pelo leitor interno", async () => {
  const central = await readFile("src/pages/CentralEstudos/CentralEstudos.tsx", "utf8");
  const materiais = await readFile("src/components/MateriaisDoAssunto/MateriaisDoAssunto.tsx", "utf8");
  assert.match(central, /materiaisDoConteudo=\{assuntoSelecionado\?\.materiais\}/);
  assert.match(central, /pdfDoConteudo=\{assuntoSelecionado\?\.pdf\}/);
  assert.match(materiais, /listarMateriaisDaEstrutura/);
  assert.match(materiais, /abrirPdfInterno/);
});
