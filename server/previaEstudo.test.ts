import assert from "node:assert/strict";
import test from "node:test";
import type { Materia, QuestaoIA, Revisao, SessaoEstudo } from "../src/types/index";
import { aplicarEdicaoSessao, reconciliarSessoesComConteudos } from "../src/services/conteudos/sincronizacaoCanonica";
import { pertenceAoCatalogo, reconciliarQuestoesComCatalogo } from "../src/services/catalogoQuestoesIAUtils";
import { dividirAssuntosCatalogo, correspondeFiltroCatalogo, filtroAssuntoCatalogo, nomesAssuntoCatalogo } from "../src/services/filtrosCatalogoIA";
import { calcularCentralInteligencia } from "../src/services/inteligencia/calcularCentralInteligencia";
import { gerarRelatorioInteligente } from "../src/services/inteligencia/relatorioInteligenteService";
import { confirmarPdfDoPlano } from "../src/utils/planoEdital";
import { validarRegistroQuestoes } from "../src/utils/validarRegistroQuestoes";

const data = "2020-01-01T12:00:00Z";
const materia = "Informática";
const entrada = { questoes: [], sessoes: [], revisoes: [], simulados: [],
  metaMinutos: 120, metaMinutosDiaria: 120, metaQuestoes: 15, metaRevisoes: 5 };

test("trocar o assunto da sessão desfaz referências antigas e sobrevive à sincronização", () => {
  const assuntos = ["Backup","Windows"].map(nome => ({ id: nome, nome, concluido: false, prioridade: "media" as const }));
  const grade: Materia[] = [{ id: "inf", nome: materia, assuntos, modulos: [{id:"m",nome:"Geral",ordem:1,assuntos}] }];
  const antes: SessaoEstudo = { id:"s", materia, materiaId:"inf", assunto:"Backup", assuntoId:"Backup",
    tipo:"aula", aulaId:"a", aulaNome:"Cópia completa", minutos:20, data, missaoId:"antiga" };
  const editada = aplicarEdicaoSessao(grade, antes, {...antes, assunto:"Windows", minutos:31});
  const [salva] = reconciliarSessoesComConteudos(grade, [editada]);
  assert.equal(salva.assunto, "Windows");
  assert.equal(salva.assuntoId, "Windows");
  assert.equal(salva.minutos, 31);
  assert.equal(salva.aulaId, undefined);
  assert.equal(salva.missaoId, undefined);
  assert.equal(aplicarEdicaoSessao(grade, antes, {...antes, minutos:32}).aulaId, "a");
  assert.equal(aplicarEdicaoSessao(grade, antes, {...antes, assunto:"Outro título livre"}).assuntoId, undefined);
});

test("o plano novo exige seu próprio PDF mesmo após falha de upload", async () => {
  const a = { storagePath: "a", nomeArquivo: "a.pdf" };
  const b = { storagePath: "b", nomeArquivo: "b.pdf" };
  const arquivo = new File(["teste"], "b.pdf");
  const falha = async () => { throw new Error("sem conexão"); };
  await assert.rejects(confirmarPdfDoPlano(a, null, arquivo, falha), /sem conexão/);
  assert.deepEqual(await confirmarPdfDoPlano(a, null, arquivo, async f => {
    assert.equal(f, arquivo);
    return b;
  }), { pdf:b, usaNovoPdf:true });
  assert.equal((await confirmarPdfDoPlano(a, b, arquivo, falha)).pdf, b);
  assert.equal((await confirmarPdfDoPlano(a, null, null, falha)).pdf, a);
  await assert.rejects(confirmarPdfDoPlano({...a,catalogoId:"catalogo"},null,null,falha));
});

test("treino misto preserva posição e UUID pessoal, retira anulada e atualiza gabarito", () => {
  const q: QuestaoIA = {id:crypto.randomUUID(), origem:"pessoal", materia, assunto:"Backup", banca:"AOCP",
    dificuldade:"Média", enunciado:"Teste", alternativas:{A:"Sim",B:"Não",C:"",D:"",E:""}, respostaCorreta:"A", explicacao:""};
  const oficial = {...q, origem:"prova_oficial" as const, id:crypto.randomUUID()};
  const anulada = {...oficial, id:crypto.randomUUID()};
  assert.equal(pertenceAoCatalogo(q),false);
  assert.equal(pertenceAoCatalogo(oficial),true);
  const treino = reconciliarQuestoesComCatalogo([q,anulada,oficial],[{...oficial,respostaCorreta:"B"}],pertenceAoCatalogo);
  assert.deepEqual(treino.map(r => [r.id,r.respostaCorreta]),[[q.id,"A"],[oficial.id,"B"]]);
});

test("edital e curso compartilham questões sem misturar aulas específicas, bancas ou módulos personalizados", () => {
  const filtro = {materia,assunto:"Segurança da Informação",banca:"AOCP",modulo:"Geral"};
  const aula = {...filtro,assunto:"Política de senhas",modulo:"RDC"};
  assert.ok(correspondeFiltroCatalogo(aula,filtro));
  const [geral, especifica] = dividirAssuntosCatalogo(materia,[filtro.assunto,aula.assunto]);
  assert.ok(!correspondeFiltroCatalogo(aula,filtro,geral));
  assert.ok(correspondeFiltroCatalogo(aula,aula,especifica));
  assert.ok(!correspondeFiltroCatalogo({...aula,assunto:"Backup"},filtro));
  assert.ok(!correspondeFiltroCatalogo({...aula,assunto:"Visão geral dos malwares"},aula));
  assert.ok(!correspondeFiltroCatalogo({...aula,banca:"FGV"},filtro));
  assert.ok(!correspondeFiltroCatalogo({...aula,modulo:"Módulo específico"},filtro));
  const lei = {...filtro,materia:"Leis extravagantes",assunto:"Lei de Abuso de Autoridade"};
  assert.ok(correspondeFiltroCatalogo({...lei,assunto:"Lei 13.869/2019"},lei));
  assert.ok(filtroAssuntoCatalogo(nomesAssuntoCatalogo(lei.materia,lei.assunto)).includes("lei 13.869/2019"));
});

test("inteligência segue a agenda antes e depois da integração de aulas", () => {
  const principal: Revisao = { id:"principal", materia, materiaId:"inf", assunto:"Segurança da Informação",
    assuntoId:"seg", dataPrevista:data, dataCriacao:data, etapa:1, concluida:false };
  const aula = {...principal, id:"secundaria", assuntoId:"senhas", assunto:"Política de senhas"};
  const antes = {...entrada, revisoes:[principal,aula]};
  const central = calcularCentralInteligencia(antes);
  assert.equal(central.revisoesAtrasadas.length,1);
  assert.equal(central.missoes[0].revisaoId, central.revisoesAtrasadas[0].id);
  assert.equal(gerarRelatorioInteligente(antes).revisoesAtrasadas,1);
  const depois = {...entrada, revisoes:[{...principal,concluida:true,dataConclusao:data},{...aula,integradaEmId:principal.id}]};
  assert.equal(calcularCentralInteligencia(depois).revisoesAtrasadas.length,0);
  assert.equal(gerarRelatorioInteligente(depois).revisoesAtrasadas,0);
  assert.ok(!calcularCentralInteligencia(depois).missoes.some(m => m.tipo === "revisao"));
});

test("Português tem 45% em 20 itens incluindo brancos, com o mesmo tempo no relatório", () => {
  const q = { id:"q1", data, materia:"Português", assunto:"Crase", certas:8, erradas:2, banca:"AOCP", minutos:15 };
  const dados = {...entrada, questoes:[q,{...q,id:"q2",materia:"Língua Portuguesa",certas:1,erradas:8,emBranco:1,minutos:0}]};
  const central = calcularCentralInteligencia(dados);
  const rel = gerarRelatorioInteligente(dados);
  assert.equal(central.materias.length,1);
  assert.equal(central.materias[0].percentual,45);
  assert.equal(rel.materias[0].aproveitamento,45);
  assert.equal(rel.materias[0].minutos,central.materias[0].minutos);
  assert.equal(central.missoes.find(m => m.tipo === "questoes")?.assunto,"Crase");
});

test("contagem de questões aceita somente inteiros válidos", () => {
  for (const n of [-1,0.5,Infinity,NaN,Number.MAX_SAFE_INTEGER]) {
    assert.ok(validarRegistroQuestoes(n,1,0));
    assert.ok(validarRegistroQuestoes(1,n,0));
  }
  assert.ok(validarRegistroQuestoes(0,0,1));
  assert.equal(validarRegistroQuestoes(8,7,0),null);
});
