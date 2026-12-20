import assert from "node:assert/strict";
import test from "node:test";
import type {Assunto, Materia, SessaoEstudo} from "../src/types";
import {DISCIPLINAS_CATALOGO, FAMILIAS_CATALOGO, identificarConteudoCatalogo, identificarDisciplinaCatalogo, normalizarNomeCatalogo} from "../src/utils/catalogoAssuntosCentral";
import {localizarReferenciaCanonica, reconciliarSessoesComConteudos} from "../src/services/conteudos/sincronizacaoCanonica";
import {atualizarAssuntoNaArvore} from "../src/services/conteudos/migrarEstruturaConteudos";
import {chaveAssociacaoConteudo} from "../src/utils/identidadeConteudo";

test("índice estático preserva todos os aliases e a precedência entre família e subassunto", () => {
  for (const disciplina of DISCIPLINAS_CATALOGO) {
    for (const nome of [disciplina.nome, ...disciplina.nomesAlternativos]) {
      assert.equal(identificarDisciplinaCatalogo(nome.toUpperCase())?.id, disciplina.id);
    }
    const familias = FAMILIAS_CATALOGO.filter(f => f.disciplinaId === disciplina.id);
    for (const familia of familias) {
      for (const titulo of [familia.nome, ...familia.nomesAlternativos,
        ...familia.subassuntos.flatMap(s => [s.nome, ...s.nomesAlternativos])]) {
        const alvo = normalizarNomeCatalogo(titulo);
        const primeira = familias.find(f => f.subassuntos.some(s => [s.nome, ...s.nomesAlternativos]
          .some(n => normalizarNomeCatalogo(n) === alvo)) || [f.nome, ...f.nomesAlternativos]
          .some(n => normalizarNomeCatalogo(n) === alvo))!;
        const sub = primeira.subassuntos.find(s => [s.nome, ...s.nomesAlternativos]
          .some(n => normalizarNomeCatalogo(n) === alvo));
        const atual = identificarConteudoCatalogo(disciplina.nome, titulo);
        assert.equal(atual.familiaId, primeira.id, titulo);
        assert.equal(atual.tipo, sub ? "subassunto" : "familia", titulo);
        assert.deepEqual(atual.idsSubassuntos, sub ? [sub.id] : []);
        atual.idsSubassuntos.push("alteração externa");
        assert.deepEqual(identificarConteudoCatalogo(disciplina.nome, titulo).idsSubassuntos, sub ? [sub.id] : []);
      }
    }
  }
});

test("histórico longo não reconstrói as pastas para cada registro", () => {
  let leituras = 0;
  const assunto: Assunto = {id:"vida", get nome() {leituras++; return "Direito à vida";}, concluido:false, prioridade:"media"};
  const materia: Materia = {id:"dc", nome:"Direito Constitucional", assuntos:[assunto],
    modulos:[{id:"base",nome:"Geral",ordem:0,assuntos:[assunto]}]};
  const sessoes: SessaoEstudo[] = Array.from({length:1000}, (_, i) => ({id:"sessao-"+i,
    materia:materia.nome,materiaId:materia.id,assunto:"Direito à vida",assuntoId:assunto.id,
    tipo:"questoes",data:"2026-12-20",minutos:10}));
  const antes = JSON.stringify(sessoes);
  const resultado = reconciliarSessoesComConteudos([materia], sessoes);
  assert.equal(resultado.length, 1000);
  assert.ok(resultado.every(s => s.assuntoId === assunto.id && s.minutos === 10));
  assert.ok(leituras < 30, `O assunto foi relido ${leituras} vezes para o mesmo histórico`);
  assert.equal(JSON.stringify(sessoes), antes);
});

test("consulta reutilizada acompanha conclusão de aula e associação/desassociação posteriores", () => {
  const criar = (id:string,nome:string):Assunto => ({id,nome,concluido:false,prioridade:"media",
    aulas:[{id:id+"-aula",nome,url:"https://curso.test/"+id,ordem:0,concluida:false}]});
  const base=criar("abuso","Lei de Abuso de Autoridade");
  const misto=criar("misto","Abuso de Autoridade e Lei Maria da Penha");
  const materia:Materia={id:"leg",nome:"Legislação Extravagante",assuntos:[base,misto],
    modulos:[{id:"base",nome:"Geral",ordem:0,assuntos:[base,misto]}]};
  const entrada={materiaId:materia.id,assuntoId:base.id};
  assert.equal(localizarReferenciaCanonica([materia],entrada)?.assunto.aulas![0].concluida,false);
  const concluida=atualizarAssuntoNaArvore(materia,base.id,a=>({...a,aulas:a.aulas!.map(x=>({...x,concluida:true}))}));
  assert.equal(localizarReferenciaCanonica([concluida],entrada)?.assunto.aulas![0].concluida,true);
  const chave=chaveAssociacaoConteudo(materia.nome,misto.nome);
  materia.associacoesConteudo={[chave]:{destinoId:"legislacao/leg.abuso",destinoNome:base.nome,decididoEm:"2026-12-20"}};
  assert.equal(localizarReferenciaCanonica([materia],{materiaId:materia.id,assuntoId:misto.id})?.assunto.id,base.id);
  materia.associacoesConteudo={};
  assert.equal(localizarReferenciaCanonica([materia],{materiaId:materia.id,assuntoId:misto.id})?.assunto.id,misto.id);
});
