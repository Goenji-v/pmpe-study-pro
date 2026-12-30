import assert from "node:assert/strict";
import test from "node:test";
import { termometro } from "../src/utils/termometro.ts";
import { criarMateriaPessoal } from "../src/utils/materiaPessoal.ts";
const {materia:m}=criarMateriaPessoal("Português","Crase","media");
const hoje=new Date(2026,11,27);
const q={id:"1",data:"2026-12-27",certas:8,erradas:7,emBranco:2,minutos:5,banca:"",assunto:"Crase",assuntoId:m.assuntos[0].id,materia:"Língua Portuguesa"};
test("termômetro não inventa dados, respeita aliases e compara períodos sem sobreposição",()=>{
  assert.equal(termometro(m,[],[],hoje).indice,null);
  const leitura=termometro(m,[q,{...q,certas:4,erradas:6,data:"2026-12-20"}],[],hoje);
  assert.equal(leitura.atual.taxa,53);
  assert.equal(leitura.evolucao,13);
  assert.equal(leitura.geral.total,25);
  assert.equal(leitura.pontoFraco?.nome,"Crase");
  assert.equal(leitura.indice,30);
});
test("termômetro evita futuro e integração de revisões na base de cálculo",()=>{
  const r={...q,materiaId:m.id,assuntoId:m.assuntos[0].id,etapa:1 as const,dataPrevista:"2026-12-27",concluida:false};
  const leitura=termometro(m,[q],[r,{...r,concluida:true},{...r,integradaEmId:"2"},{...r,dataPrevista:"2026-12-28"}],hoje);
  assert.equal(leitura.indicadores[2].valor,50);
  assert.equal(leitura.indice,37);
});
