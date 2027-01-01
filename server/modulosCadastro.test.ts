import assert from "node:assert/strict";
import test from "node:test";
import { cadastroUnico, localizarOpcao, modulosCadastro } from "../src/utils/modulosCadastro";
import type { ConfiguracoesApp, Materia, Modulo } from "../src/types";

const materia: Materia = {id:"hist", nome:"História", assuntos:[], modulos:[
  {id:"modulo-geral-hist",nome:"Geral",ordem:0,assuntos:[]},
  {id:"soldado-pmpe-2026:hist:rdc",nome:"Aulas do RDC",ordem:1,assuntos:[]},
  {id:"meu",nome:"Mapas",ordem:2,assuntos:[]}
]};
test("filtro dos cadastros alterna as duas fontes e preserva o módulo manual sem editar a grade",()=>{
  const nomes = (curso:boolean, edital:boolean) => modulosCadastro([materia],{curso,edital})[0].modulos?.map(m=>m.nome);
  assert.deepEqual(nomes(true,false),["Aulas do RDC","Mapas"]);
  assert.deepEqual(nomes(false,true),["Geral","Mapas"]);
  assert.deepEqual(nomes(true,true),["Geral","Aulas do RDC","Mapas"]);
  assert.equal(materia.modulos?.length,3);
  assert.deepEqual(modulosCadastro([materia],undefined)[0].modulos?.map(m=>m.nome),nomes(true,false));
});
test("distingue curso importado chamado Geral e respeita fonte sem módulos",()=>{
  const materias = [{...materia,modulos:[{id:"curso-visao:rdc::hist",nome:"Geral",ordem:0,assuntos:[]}]}];
  assert.equal(modulosCadastro(materias,{curso:true,edital:false})[0].modulos?.[0].nome,"Curso importado");
  assert.deepEqual(modulosCadastro(materias,{curso:false,edital:true})[0].modulos,[]);
  assert.equal(modulosCadastro([{...materia,modulos:[]}],undefined)[0].modulos?.[0].nome,"Geral");
});

test("um único módulo por fonte, sem associar assuntos homônimos pelo nome", () => {
  const modulos: Modulo[] = ["Meus assuntos","Curso importado","Aulas do RDC","Geral"].map((nome,ordem)=>({
    id:["modulo-pessoal-pt","importado","rdc","modulo-geral-pt"][ordem], nome, ordem,
    assuntos:[{id:"id-"+ordem,nome:ordem ? "Silaba" : "Sílaba",prioridade:"media",concluido:false}],
  }));
  const opcoesPara = (curso:boolean) => cadastroUnico(modulosCadastro(
    [{...materia,modulos}], {curso,edital:!curso}
  )[0].modulos);
  const {principal,opcoes} = opcoesPara(true);
  assert.equal(principal?.nome,"Aulas do RDC");
  assert.deepEqual(opcoes.map(o=>o.rotulo),["Sílaba · Meus assuntos","Silaba · Curso importado","Silaba · Aulas do RDC"]);
  assert.equal(localizarOpcao(opcoes,{assunto:"SÍLABA"}),undefined);
  assert.equal(localizarOpcao(opcoes,{assuntoId:"id-0"})?.modulo.id,"modulo-pessoal-pt");
  assert.equal(localizarOpcao(opcoes,{assuntoId:"id-0",moduloId:"rdc"}),undefined);
  const edital = opcoesPara(false);
  assert.equal(edital.principal?.nome,"Geral");
  assert.deepEqual(edital.opcoes.map(o=>o.assunto.id),["id-0","id-3"]);
});

test("filtra a visão de outro curso sem remover módulos da matéria", () => {
  const modulos = ["rota","rdc"].map((curso,ordem)=>({
    id:"curso-visao:"+curso+"::pt",nome:"Geral",ordem,assuntos:[],
  }));
  const config = {fonteEstudo:{tipo:"curso",cursoId:"rdc"},cursos:[{id:"rota"},{id:"rdc"}],
    cursosAtivosIds:["rota","rdc"]} as unknown as ConfiguracoesApp;
  const filtrados = modulosCadastro([{...materia,modulos}],{curso:true,edital:false},config);
  assert.deepEqual(filtrados[0].modulos?.map(m=>m.id),["curso-visao:rdc::pt"]);
  assert.equal(modulos.length,2);
});
