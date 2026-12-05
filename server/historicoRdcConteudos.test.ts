import assert from "node:assert/strict";
import test from "node:test";
import type { Assunto, Materia, Modulo } from "../src/types";
import { calcularMetricasDoAssunto } from "../src/utils/metricasAssunto";
import { conteudoConcluido, listarModulosDaMateria } from "../src/services/conteudos/navegarConteudos";
import { obterConclusoesPlanoOperacional } from "../src/utils/planoOperacional";

const assunto: Assunto = {id:"soldado-pmpe-2026:leis-extravagantes:assunto:abuso", nome:"Lei de Abuso de Autoridade",
  prioridade:"media", concluido:false, aulas:[{id:"103",nome:"Abuso de autoridade",ordem:0,concluida:true}]};
const modulo: Modulo = {id:"rdc",nome:"Aulas do RDC",ordem:0,assuntos:[assunto]};
const materia: Materia = {id:"leis",nome:"Legislação Extravagante",modulos:[modulo],assuntos:[assunto]};
const antigo = {materia:materia.nome, materiaId:"curso-materia-legislacao-extravagante", modulo:"Geral", moduloId:"geral",
  assunto:"Lei de Abuso de Autoridade (Lei n°13.869/19)",
  assuntoId:"curso-visao-assunto:curso%3Ardc-pmpe-g4uvgyi%3Amodulo%3Ardc-pmpe-g4uvgyi-modulo-9::curso%3Ardc-pmpe-g4uvgyi%3Aaula%3Ardc-pmpe-g4uvgyi-aula-103",
  data:"2026-09-05T20:47:59.649Z"};
test("a aula 103 conserva a sessão, questões e revisão do módulo Geral",()=>{
  const sessao = {...antigo,id:"s",tipo:"questoes" as const,minutos:16};
  const resultado=calcularMetricasDoAssunto({materia, modulo, assunto,
    sessoes:[sessao,{...sessao,id:"outra",assuntoId:"outro-curso:103"}],
    questoes:[{...antigo,id:"q",banca:"mista",certas:6,erradas:4,minutos:16}],
    revisoes:[{...antigo,id:"r",concluida:true,etapa:1,dataCriacao:antigo.data,dataPrevista:antigo.data,dataConclusao:antigo.data}]});
  assert.deepEqual([resultado.sessoes,resultado.minutos,resultado.questoes,resultado.certas,resultado.erradas,resultado.revisoesConcluidas],[1,16,10,6,4,1]);
});
test("a conclusão derivada considera aulas e tarefas e preserva a marcação antiga",()=>{
  assert.ok(conteudoConcluido(assunto));
  assert.deepEqual(obterConclusoesPlanoOperacional([materia],[]),[`conteudo-leis-${assunto.id}`]);
  assert.equal(assunto.concluido,false);
  assert.equal(conteudoConcluido({...assunto,aulas:[]}),false);
  assert.equal(conteudoConcluido({...assunto,tarefas:[{id:"p",tipo:"questoes",nome:"Questões",ordem:0,concluida:false}]}),false);
});
test("uma visão Geral e seu módulo de origem contam uma vez e conservam entradas exclusivas",()=>{
  const origem={...modulo,id:"curso:rdc:modulo:9",nome:materia.nome};
  const vista=listarModulosDaMateria({...materia,modulos:[origem]})[0];
  const extra={...assunto,id:"outra-aula"};
  const juntos=listarModulosDaMateria({...materia, modulos:[{...vista,assuntos:[...vista.assuntos,extra]},origem]});
  assert.equal(juntos.length,1);
  assert.deepEqual(juntos[0].assuntos.map(a=>a.id),[vista.assuntos[0].id,extra.id]);
});

test("o plano reconhece o vídeo estudado na outra estrutura e preserva exercícios pendentes",()=>{
  const url="https://app.resumodoconcurseiro.com.br/m/g4uvgyi/modulo/2?aula=9";
  const aula={id:"9",nome:"Advérbio, numeral e pronome",ordem:0,concluida:true,url};
  const aulas=[aula,{...aula,id:"139",url:url.replace("=9","=139"),concluida:false}];
  const geral={id:"geral",nome:"Geral",ordem:1,assuntos:[{...assunto,id:"legado",concluido:false,aulas:[{...aula,id:"outra",concluida:false}]}]};
  const materiaTeste={...materia,modulos:[{...modulo,assuntos:[{...assunto,aulas}]},geral]};
  const ref={materiaId:materia.id,moduloId:"geral",assuntoId:"legado"};
  const exercicio={materiaId:materia.id,moduloId:modulo.id,assuntoId:assunto.id,aulaId:"139"};
  const missao={id:"semana19",numero:1,tipo:"conteudo" as const,materia:materia.nome,assunto:aula.nome,conteudo:ref};
  const plano=[{numero:19,nome:"Semana 19",dias:[{numero:4,missoes:[missao,{...missao,id:"bloco",conteudos:[ref,exercicio]}]}]}];
  const feitas=obterConclusoesPlanoOperacional([materiaTeste],[],plano);
  assert.ok(feitas.includes("semana19"));
  assert.ok(!feitas.includes("bloco"));
});
