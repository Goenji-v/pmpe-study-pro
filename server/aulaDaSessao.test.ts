import test from "node:test";
import assert from "node:assert/strict";
import { resolverAulaDaSessao, tituloDaAula } from "../src/utils/aulaDaSessao";
import { aplicarAlteracoesComVinculoSeguro } from "../src/utils/vinculoPlano";
import { idBlocoRdc } from "../src/utils/blocosConteudo";

const conceitos = {id:idBlocoRdc+":aula:40",nome:"Conceitos e princípios",url:"https://example.invalid/40",concluida:true,ordem:1};
const exercicios = {id:"ex",nome:"Exercícios",url:"https://example.invalid/ex",concluida:false,ordem:2};
const aulas = [conceitos,exercicios];

test("uma sessão por aula, sem escolher às cegas nem substituir o título por Aula",()=>{
  assert.equal(resolverAulaDaSessao(aulas),undefined);
  assert.equal(resolverAulaDaSessao([conceitos]),conceitos);
  assert.equal(resolverAulaDaSessao(aulas,"ex",conceitos.url),exercicios);
  assert.equal(tituloDaAula(exercicios,1),"Aula 02 · Exercícios");
  assert.equal(resolverAulaDaSessao(aulas,"excluida"),undefined);
});

test("atalhos de curso reconhecem IDs antigos e URLs inequívocas",()=>{
  assert.equal(resolverAulaDaSessao(aulas,"informatica-seguranca-informacao-aula-2"),conceitos);
  assert.equal(resolverAulaDaSessao(aulas,undefined,exercicios.url),exercicios);
  assert.equal(resolverAulaDaSessao([conceitos,{...exercicios,url:conceitos.url}],undefined,conceitos.url),undefined);
});

test("escolher uma aula conserva a revisão do bloco e não conclui a missão da aula anterior",()=>{
  const inicial={materia:"Informática",assunto:"Segurança da Informação",assuntoId:idBlocoRdc,
    aulaId:conceitos.id,missaoId:"missao-teoria",tipo:"revisao",revisaoId:"revisao-do-assunto"};
  const sessao = aplicarAlteracoesComVinculoSeguro(inicial,{aulaId:"ex",urlAula:exercicios.url});
  assert.equal(sessao.missaoId,undefined);
  assert.equal(sessao.revisaoId,inicial.revisaoId);
  assert.equal(aplicarAlteracoesComVinculoSeguro(sessao,{formatoRevisao:"questoes"}).revisaoId,inicial.revisaoId);
  assert.equal(aplicarAlteracoesComVinculoSeguro(sessao,{assuntoId:"backup",aulaId:"outra"}).revisaoId,undefined);
});
