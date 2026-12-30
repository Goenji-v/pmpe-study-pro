import assert from "node:assert/strict";
import test from "node:test";
import { criarMateriaPessoal } from "../src/utils/materiaPessoal.ts";
import { guardarItens, restante, restaurarArvore, progressoAnterior, restaurarProgresso } from "../src/utils/lixeira.ts";
import type { ItemLixeira } from "../src/types/index.ts";
const {materia,modulo}=criarMateriaPessoal("Matemática","Operações","media");
const item:ItemLixeira={chave:"1",nome:"Matemática",excluido:0,tipo:"Matéria",dado:materia};
test("lixeira respeita 30 dias e não reexibe upload expirado",()=>{
  const pdf:ItemLixeira={...item,tipo:"Material",dado:{id:"abc",nome:"guia.pdf"}};
  assert.equal(restante(item,30*86400000-1),1);
  assert.equal(restante(pdf,30*86400000),0);
  assert.deepEqual(guardarItens([pdf,item],[],30*86400000),[pdf]);
});
test("restaurar não sobrescreve dados novos nem duplica a árvore",()=>{
  const antes=restaurarArvore([],item);
  assert.equal(antes[0].assuntos[0].id,modulo.assuntos[0].id);
  assert.equal(restaurarArvore(antes,item),antes);
  const outra=[criarMateriaPessoal("MATEMATICA","FRAÇÕES","alta").materia];
  assert.equal(restaurarArvore(outra,item),outra);
});
test("recuperar assunto exige módulo existente e recompõe o espelho",()=>{
  const avulso:ItemLixeira={...item,tipo:"Assunto",materia:materia.id,modulo:modulo.id,dado:modulo.assuntos[0]};
  assert.deepEqual(restaurarArvore([],avulso),[]);
  assert.deepEqual(restaurarArvore([{...materia,assuntos:[],modulos:[{...modulo,assuntos:[]}]}],avulso),[materia]);
});

test("desfazer a conclusão preserva aulas já feitas, alterações de texto e novas aulas",()=>{
  const antes={...materia.assuntos[0],aulas:[
    {id:"a",nome:"A",ordem:1,concluida:true,concluidaEm:"2026-01-01"},
    {id:"b",nome:"B",ordem:2,concluida:false}
  ]};
  const registro=progressoAnterior(materia.id,modulo.id,antes);
  const depois={...antes,concluido:true,anotacoes:"MANTER",aulas:[
    ...antes.aulas.map(a=>({...a,concluida:true})),{id:"c",nome:"C",ordem:3,concluida:false}
  ]};
  const restaurado=restaurarProgresso(depois,registro.dado);
  assert.equal(restaurado.anotacoes,"MANTER");
  assert.equal(restaurado.concluido,false);
  assert.deepEqual(restaurado.aulas?.map(a=>a.concluida),[true,false,false]);
  assert.equal(restaurado.aulas?.[0].concluidaEm,"2026-01-01");
});
