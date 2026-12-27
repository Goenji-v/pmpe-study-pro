import assert from "node:assert/strict";
import test from "node:test";
import { jornadaSemanal, aplicarRecompensasPendentes } from "../src/services/economiaGamificacao.ts";
import { comprarItemLoja, equiparItemLoja, CATALOGO_LOJA, disponivelNaLoja } from "../src/services/lojaGamificacao.ts";
const domingo=new Date(2026,11,27);
const segunda=new Date(2026,11,28);
const estado={moedas:300,recompensasRecebidas:[]};
test("uma oferta por semana, compra bloqueada após rotação e equipamento preservado",()=>{
  const ofertas=CATALOGO_LOJA.filter(i=>i.rodada!==undefined&&disponivelNaLoja(i,domingo));
  assert.equal(ofertas.length,1);
  const id=ofertas[0].id;
  const compra=comprarItemLoja(estado,id,domingo);
  assert.equal(compra.estado.moedas,120);
  assert.equal(comprarItemLoja(estado,id,segunda).estado,estado);
  assert.equal(equiparItemLoja(compra.estado,id,segunda).estado.molduraEquipada,id);
});
test("sequência de estudo ignora dias repetidos e reinicia metas segunda sem prêmio duplicado",()=>{
  const ocorrencias={questoes:[23,24,25,25].map((dia,i)=>({id:String(i),data:"2026-12-"+dia,materia:"A",assunto:"B",certas:10,erradas:5,minutos:10,banca:""})),sessoes:[],simulados:[],revisoes:[]};
  const j=jornadaSemanal(ocorrencias,domingo);
  assert.deepEqual(j.metas.map(m=>m.valor),[3,60,0,3]);
  assert.notEqual(j.metas[0].id,jornadaSemanal(ocorrencias,segunda).metas[0].id);
  assert.ok(jornadaSemanal(ocorrencias,segunda).metas.every(m=>!m.concluida));
  const premios=j.metas.filter(m=>m.concluida).map(m=>({...m,categoria:"missao" as const}));
  const saldo=aplicarRecompensasPendentes(estado,premios);
  assert.equal(saldo.totalMoedas,25);
  assert.equal(aplicarRecompensasPendentes(saldo.estado,premios).totalMoedas,0);
});
