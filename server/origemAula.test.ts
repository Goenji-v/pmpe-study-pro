import test from "node:test";
import assert from "node:assert/strict";
import { origemDaAula } from "../src/utils/origemAula";
import { agruparAssuntosParaExibicao } from "../src/utils/auditoriaAgrupamentoAssuntos";
import { cursoPortuguesModulos } from "../src/data/cursoPortugues";
import { listarAssuntosUnificadosComModulo } from "../src/services/conteudos/navegarConteudos";

test("Fonologia mantém os quatro assuntos e as oito aulas da Rota na visão RDC e na comum", () => {
  const assuntos = cursoPortuguesModulos[0].assuntos.map(a => ({...a,id:"individual:historico-"+a.id}));
  const antes = structuredClone(assuntos);
  for (const rdc of [true,false]) {
    const grupos = agruparAssuntosParaExibicao("Língua Portuguesa","m",[...assuntos].reverse(),rdc);
    assert.equal(grupos.length,1);
    assert.equal(grupos[0].titulo,"Fonologia");
    assert.deepEqual(grupos[0].assuntos,antes);
    const aulas=grupos[0].assuntos.flatMap(a=>a.aulas ?? []);
    assert.equal(aulas.length,8);
    assert.ok(aulas.every(a => origemDaAula(a) === "Rota do Policial"));
  }
  assert.equal(agruparAssuntosParaExibicao("Informática","m",assuntos,true).length,4);
  assert.deepEqual(assuntos,antes);
});
test("uma pasta com aulas dos dois cursos preserva os links e o progresso por origem", () => {
  const materias = ["https://rotapolicial.curseduca.pro/m/lessons/1","https://app.resumodoconcurseiro.com.br/m/2"];
  const assuntos = materias.map((url,i)=>({id:String(i),nome:"Sílaba",concluido:!i,prioridade:"media" as const,
    aulas:[{id:"a"+i,nome:"Parte 1",url,ordem:0,concluida:!i}]}));
  const lista = listarAssuntosUnificadosComModulo({id:"pt",nome:"Português",assuntos});
  assert.equal(lista.length,1);
  assert.deepEqual(lista[0].assunto.aulas?.map(a=>[origemDaAula(a),a.concluida]),[["Rota do Policial",true],["RDC",false]]);
});
test("metadados de outros cursos são aceitos sem adivinhar pela matéria ou por trecho da URL", () => {
  assert.equal(origemDaAula({url:"https://example.invalid/rotapolicial.curseduca.pro"}),undefined);
  assert.equal(origemDaAula({url:"https://resumodoconcurseiro.com.br.example.invalid"}),undefined);
  assert.equal(origemDaAula({origemCurso:{cursoNome:"Curso adicional",cursoId:"c",materiaCursoId:"m",materiaCursoNome:"M",moduloCursoId:"a",moduloCursoNome:"A",aulaCursoId:"l"}}),"Curso adicional");
});
