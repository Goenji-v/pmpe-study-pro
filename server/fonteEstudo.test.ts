import assert from "node:assert/strict";
import test from "node:test";
import type { ConfiguracoesApp, Materia, Assunto } from "../src/types";
import type { ConfiguracoesComCursos, CursoImportado } from "../src/types/cursos";
import type { ConfiguracoesComEdital } from "../src/types/editalInteligente";
import { atualizarConclusaoDaFonte, fonteEstudoAtiva, materiasDaFonte } from "../src/utils/fonteEstudo";
import { criarPlanoAtivo } from "../src/utils/planoAtivo";
const a: Assunto = {id:"edital-a",nome:"Ortografia",prioridade:"alta",concluido:true,origemEditalId:"edital-a",aulas:[{id:"manual",nome:"Aula escolhida",url:"https://example.com/manual",ordem:1,concluida:true},{id:"curso:c:aula:1",nome:"Aula curso",url:"https://example.com/curso",ordem:2,concluida:false,origemCurso:{cursoId:"c",cursoNome:"Curso",materiaCursoId:"m",materiaCursoNome:"Português",moduloCursoId:"x",moduloCursoNome:"Geral",aulaCursoId:"1"}}]};
const b: Assunto = {id:"curso-b",nome:"Crase",prioridade:"media",concluido:false,complementarAoEdital:true,aulas:[{...a.aulas![1],id:"curso:c:aula:2",origemCurso:{...a.aulas![1].origemCurso!,aulaCursoId:"2"}}]};
const grade: Materia[] = [{id:"m",nome:"Português",assuntos:[a,b],modulos:[{id:"geral",nome:"Geral",ordem:0,assuntos:[a,b]}]}];
const curso: CursoImportado = {id:"c",nome:"Curso",origem:"texto",criadoEm:"2026-12-01",atualizadoEm:"2026-12-01",materias:[]};
const config = {nomeUsuario:"Teste",concurso:"PMPE",bancaPadrao:"",metaQuestoesDiaria:10,metaMinutosDiaria:60,metaRevisoesDiaria:3,tema:"escuro",cursos:[curso],cursosAtivosIds:["c"],editalAtivo:{analise:{concursoDetectado:"PMPE",analisadoEm:"2026-12-01",materias:[{id:"m",nome:"Português",incidenciaEstimada:3,assuntos:[{id:"edital-a",nome:"Ortografia",prioridade:"alta"}]}]}}} as ConfiguracoesApp & ConfiguracoesComCursos & ConfiguracoesComEdital;
test("sem escolha, mantém árvore original; edital exclui complemento e preserva link manual",()=>{
  const antes=JSON.stringify(grade);
  assert.equal(materiasDaFonte(grade,config),grade);
  const edital=materiasDaFonte(grade,{...config,fonteEstudo:{tipo:"edital"}});
  assert.deepEqual(edital[0].assuntos.map(s=>s.id),["edital-a"]);
  assert.deepEqual(edital[0].assuntos[0].aulas?.map(l=>l.id),["manual"]);
  assert.equal(JSON.stringify(grade),antes);
});
test("curso selecionado usa links importados sem sobrescrever histórico",()=>{
  const antes=JSON.stringify(grade);
  const modo={...config,fonteEstudo:{tipo:"curso" as const,cursoId:"c"}};
  const resultado=materiasDaFonte(grade,modo);
  assert.deepEqual(resultado[0].assuntos.map(s=>s.id),["edital-a","curso-b"]);
  assert.deepEqual(resultado[0].assuntos[0].aulas?.map(l=>l.id),["curso:c:aula:1"]);
  assert.equal(JSON.stringify(grade),antes);
  const plano=criarPlanoAtivo(modo,grade);
  assert.ok(plano.flatMap(s=>s.dias.flatMap(d=>d.missoes)).some(m=>m.assunto==="Crase"));
});
test("curso indisponível não apaga nem altera a estrutura",()=>{
  const modo={...config,fonteEstudo:{tipo:"curso" as const,cursoId:"desconhecido"}};
  assert.equal(fonteEstudoAtiva(modo),undefined);
  assert.equal(materiasDaFonte(grade,modo),grade);
});

test("marcar uma fonte não altera as aulas de outra fonte",()=>{
  const r=atualizarConclusaoDaFonte(a,new Set(["curso:c:aula:1"]),false,false,true,"2026-12-01T10:00:00Z");
  assert.equal(r.aulas?.[0].concluida,true);
  const e=atualizarConclusaoDaFonte(a,new Set(["manual"]),true,false,false,"2026-12-01T10:00:00Z");
  assert.equal(e.aulas?.[1].concluida,false);
});
