import assert from "node:assert/strict";
import test from "node:test";
import type { Revisao } from "../src/types";
import { chaveEquivalenciaRdc, existeHistoricoDoAssunto } from "../src/utils/historicoAssuntoEquivalente";
function r(materia:string, assunto:string, assuntoId:string, concluida=false): Revisao {
  return {id:"r-"+assuntoId,materiaId:"m",materia,assunto,assuntoId,etapa:concluida?5:3,concluida,dataCriacao:"2026-11-01T12:00:00Z",dataPrevista:"2026-12-10T15:00:00Z"};
}
const curso=(modulo:number,aula:number)=>"curso-visao-assunto:curso%3Ardc-pmpe-g4uvgyi%3Amodulo%3Ardc-pmpe-g4uvgyi-modulo-"+modulo+"::curso%3Ardc-pmpe-g4uvgyi%3Aaula%3Ardc-pmpe-g4uvgyi-aula-"+aula;
const pares: Array<[string,string,string,number,number,string]> = [
  ["Direitos Humanos","direitos-humanos","teoria",8,101,"1. Teoria geral dos Direitos Humanos: conceito; terminologia"],
  ["Direitos Humanos","direitos-humanos","evolucao",8,421,"2. Evolução histórica e gerações de direitos humanos"],
  ["Direitos Humanos","direitos-humanos","tratados",8,422,"3. Incorporação dos tratados internacionais de Direitos Humanos ao ordenamento jurídico brasileiro"],
  ["Direitos Humanos","direitos-humanos","pacto",8,423,"Em produção - 5. Convenção Americana sobre Direitos Humanos"],
  ["História","historia-pe","orientacao",3,25,"Explicações iniciais de como estudar história de Pernambuco"],
  ["Estatuto PMPE (Pós Edital)","estatuto-pmpe","disposicoes",19,129,"Em Produção - Disposições preliminares"],
  ["Estatuto PMPE (Pós Edital)","estatuto-pmpe","funcoes",19,131,"Em Produção - Cargo e funções da PMPE"],
  ["Estatuto PMPE (Pós Edital)","estatuto-pmpe","hierarquia",19,130,"Em Produção - Hierarquia e disciplina"],
];
for (const [materia,disciplina,topico,modulo,aula,nome] of pares) {
  test("preserva histórico RDC: "+topico,()=>{
    const antigo=r(materia,nome,curso(modulo,aula),true);
    const ref={...r(materia,topico,"soldado-pmpe-2026:"+disciplina+":assunto:"+topico),materiaId:"nova"};
    assert.ok(chaveEquivalenciaRdc(antigo));
    assert.equal(chaveEquivalenciaRdc(antigo),chaveEquivalenciaRdc(ref));
    assert.equal(existeHistoricoDoAssunto([antigo],ref,true),true);
    assert.equal(existeHistoricoDoAssunto([{...antigo,concluida:false}],ref,true),true);
    assert.equal(existeHistoricoDoAssunto([antigo],ref,false),false);
  });
}
test("não confunde resumão constitucional com direitos individuais",()=>{
  assert.equal(existeHistoricoDoAssunto([r("Direito Constitucional","Direitos e deveres individuais e coletivos","outra")],r("Direito Constitucional","Direitos e garantias fundamentais","soldado-pmpe-2026:constitucional:assunto:garantias"),true),false);
});
test("não confunde exercício compartilhado nem aula parcial com assunto inteiro",()=>{
  assert.equal(chaveEquivalenciaRdc(r("RLM","Exercícios de proposições e conectivos lógicos",curso(4,73))),null);
  assert.equal(chaveEquivalenciaRdc(r("Informática","Excel - Parte I",curso(5,60))),null);
});
test("mesmo ID ou título exato preserva revisão concluída; simulado não bloqueia",()=>{
  const antigo=r("Português","Ortografia","a",true);
  assert.equal(existeHistoricoDoAssunto([antigo],r("Português","Ortografia","b"),false),true);
  assert.equal(existeHistoricoDoAssunto([{...antigo,id:"ia-x"}],antigo,false),false);
  assert.equal(existeHistoricoDoAssunto([],antigo,false),false);
});
