import assert from "node:assert/strict";
import test from "node:test";
import { calcularPorMateria, rotuloSessoes } from "../src/utils/estatisticasTempoSessoes.ts";

test("tempo por matéria soma aliases sem editar as sessões ou o total", () => {
  const dados = [["Português",816],["Língua Portuguesa",382],["Raciocínio Lógico",765],["RLM",372],["Direito Constitucional",744],["Constitucional",46],["Direitos Humanos",1003],["Direitos humanos",45],["Direito Penal",10],["Direito Penal Militar",20]].map(([materia,minutos]) => ({ materia: String(materia), minutos:Number(minutos) }));
  const antes = JSON.stringify(dados);
  const total = dados.reduce((s,d)=>s+d.minutos,0);
  const r = calcularPorMateria(dados,total);
  assert.equal(r.length,6);
  assert.equal(r.find(x=>x.materia==="Português")?.minutos,1198);
  assert.equal(r.find(x=>x.materia==="Raciocínio Lógico e Matemática")?.minutos,1137);
  assert.equal(r.find(x=>x.materia==="Direito Constitucional")?.minutos,790);
  assert.equal(r.find(x=>x.materia==="Direitos Humanos")?.minutos,1048);
  assert.equal(r.reduce((s,x)=>s+x.minutos,0),total);
  assert.equal(r.reduce((s,x)=>s+x.sessoes,0),dados.length);
  assert.equal(JSON.stringify(dados),antes);
  assert.equal(rotuloSessoes(1),"1 sessão");
  assert.equal(rotuloSessoes(2),"2 sessões");
});
