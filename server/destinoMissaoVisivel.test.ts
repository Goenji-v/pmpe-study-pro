import assert from "node:assert/strict";
import test from "node:test";
import type { Materia } from "../src/types";
import { localizarDestinoVisivel } from "../src/utils/destinoMissaoVisivel";
const url = "https://curso.exemplo/modulo/3?aula=27";
const assunto = { id: "importancia", nome: "A importância de Pernambuco", prioridade: "media" as const, concluido:false, aulas: [{ id:"27", nome:"A importância de Pernambuco", ordem:1, url }] };
const materia: Materia = {id:"historia",nome:"História",assuntos:[assunto],modulos:[{id:"geral",nome:"Geral",ordem:1,assuntos:[assunto]}]};
const missao = {id:"m1",numero:1,materia:"História de Pernambuco",assunto:"A importância do açúcar para a economia local",tipo:"conteudo" as const,urlAula:url};
test("missão abre o assunto de título diferente quando o link identifica a aula", () => {
  const destino = localizarDestinoVisivel([materia],missao);
  assert.equal(destino?.assunto.id,"importancia");
  assert.equal(destino?.aula?.id,"27");
  assert.equal(localizarDestinoVisivel([materia],{...missao,urlAula:undefined}),null);
});
test("não seleciona um link compartilhado por dois assuntos sem referência", () => {
  const outro={...assunto,id:"outro",nome:"Outro tema"};
  const m={...materia,modulos:[{...materia.modulos![0],assuntos:[assunto,outro]}]};
  assert.equal(localizarDestinoVisivel([m],missao),null);
});
