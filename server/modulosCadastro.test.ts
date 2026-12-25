import assert from "node:assert/strict";
import test from "node:test";
import { modulosCadastro } from "../src/utils/modulosCadastro";
import type { Materia } from "../src/types";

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
