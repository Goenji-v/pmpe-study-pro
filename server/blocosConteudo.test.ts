import test from "node:test";
import assert from "node:assert/strict";
import { identificarBlocoConteudo, ID_SEGURANCA, idBlocoRdc } from "../src/utils/blocosConteudo";
import { chaveAssociacaoConteudo } from "../src/utils/identidadeConteudo";
import { materialCorrespondeAoAssunto } from "../src/utils/correspondenciaMateriais";
import { completarConteudosSoldadoPMPE } from "../src/utils/completarConteudosSoldadoPMPE";
import { gerarMateriasDoPlano } from "../src/utils/materiasDoPlano";
import { aplicarCursosAtivosNasMaterias } from "../src/utils/importacaoCurso";
import { atualizarAssuntoNaArvore } from "../src/services/conteudos/migrarEstruturaConteudos";
import { localizarReferenciaCanonica } from "../src/services/conteudos/sincronizacaoCanonica";
import { listarAssuntosUnificadosComModulo as listar } from "../src/services/conteudos/navegarConteudos";
import { existeHistoricoDoAssunto } from "../src/utils/historicoAssuntoEquivalente";
import { pendentesUnicasPorAssunto, tituloAssuntoPrincipal } from "../src/utils/revisoesAssuntoPrincipal";
import { planejarEscopoRevisao } from "../src/utils/revisaoPorBloco";
import type { Revisao } from "../src/types";
import type { CursoImportado } from "../src/types/cursos";

const materia = "Informática";
const bloco = (titulo: string) => identificarBlocoConteudo(materia,titulo);
const lei = (titulo: string) => identificarBlocoConteudo("Legislação Extravagante",titulo);
const assuntos = ["O que é Segurança da Informação?", "Seguranca de Informacao — Conceitos",
  "SEGURANÇA DA INFORMÇÃO · autenticação", "Política de senhas", "Visão geral dos malwares"];

test("nomes, números e variações pequenas convergem, sem inventar outro número", () => {
  for (const titulo of ["Lei da Abuso da Autoridade", "Lei de Abuso de Autoriddade", "Lei 13.869/19", "13.869/2019"])
    assert.equal(lei(titulo).id, "legislacao/leg.abuso", titulo);
  assert.equal(lei("Abuso de autoridade — Lei nº 13.868/19").status, "revisar");
  assert.notEqual(lei("Lei nº 13.868/19").id, lei("13.869/19").id);
  assert.equal(lei("Lei de Abuso de Autoridade e Lei Maria da Penha").status, "revisar");
  assert.equal(identificarBlocoConteudo("Português","Acentuaçao grafca").id,
    identificarBlocoConteudo("Português","Acentuação gráfica").id);
  assert.notEqual(identificarBlocoConteudo("Direito Penal", "Lei 13.869/19").id, lei("13.869/19").id);
});

test("bloco de segurança mantém assuntos vizinhos e escolhas explícitas independentes", () => {
  for (const nome of assuntos) assert.equal(bloco(nome).id, ID_SEGURANCA, nome);
  for (const nome of ["Backup","Cópias de segurança","Segurança da informação e Backup","Conceitos e princípios","Windows","Redes e Internet"])
    assert.notEqual(bloco(nome).id, ID_SEGURANCA, nome);
  assert.notEqual(identificarBlocoConteudo("Direitos Humanos",assuntos[0]).id, ID_SEGURANCA);
  assert.notEqual(identificarBlocoConteudo(materia,assuntos[0],undefined,{id:"individual:teste"}).id,ID_SEGURANCA);
  const separado = identificarBlocoConteudo(materia,assuntos[0],{
    [chaveAssociacaoConteudo(materia,assuntos[0])]:{destinoId:"proprio",destinoNome:assuntos[0],decididoEm:"2026-12-28"},
  });
  assert.equal(separado.confirmada,true);
  assert.notEqual(separado.id,ID_SEGURANCA);
});

test("grade PMPE e grade anterior preservam nove aulas, PDF e progresso, sem escrever na origem", () => {
  const m = completarConteudosSoldadoPMPE(gerarMateriasDoPlano(), {planoPadraoAtivo:true}).find(item => item.id==="informatica")!;
  const antigo = m.assuntos.find(a => a.id === "informatica-seguranca-da-informacao-pdf")!;
  antigo.aulas![1].concluida = true;
  antigo.anotacoes = "minha nota";
  const original = JSON.stringify(m);
  const seguranca = listar(m).filter(a=>a.assunto.identidadeConteudo?.id===ID_SEGURANCA);
  assert.equal(seguranca.length,1);
  const {assunto,modulo} = seguranca[0];
  assert.equal(assunto.id,idBlocoRdc);
  assert.equal(assunto.aulas?.length,9);
  assert.deepEqual(assunto.aulas?.map(a=>new URL(a.url!).searchParams.get("aula")),["40","41","42","43","44","45","46","47","48"]);
  assert.equal(assunto.aulas?.filter(a=>a.concluida).length,1);
  assert.equal(assunto.concluido,false);
  assert.equal(assunto.anotacoes,"minha nota");
  assert.ok(assunto.materiais?.some(item=>item.url===antigo.aula && item.nome.includes("PDF")));
  assert.equal(localizarReferenciaCanonica([m],{materia,assuntoId:antigo.id,assunto:antigo.nome})?.assunto.id,idBlocoRdc);
  assert.equal(planejarEscopoRevisao({materia:m,modulo,assunto,concluido:false}).completo,false);
  assert.equal(planejarEscopoRevisao({materia:m,modulo,assunto,concluido:true}).assuntoId,idBlocoRdc);
  const atualizada = atualizarAssuntoNaArvore(m, assunto.id, a => ({...a,
    aulas:a.aulas?.map((x,i)=>i===1?{...x,concluida:true}:x)}),modulo.id);
  const nova = listar(atualizada).find(a=>a.assunto.id===assunto.id)!.assunto;
  assert.equal(nova.aulas?.filter(a=>a.concluida).length,2);
  assert.equal(nova.concluido,false);
  assert.equal(JSON.stringify(m),original);
});

function importar(titulos: string[]) {
  const curso: CursoImportado = {id:"web",nome:"Aulas",origem:"texto",criadoEm:"2026-12-28",atualizadoEm:"2026-12-28",
    materias:[{id:"inf",nome:materia,ordem:1,modulos:titulos.map((nome,i)=>({id:"mod"+i,nome,ordem:i,
      aulas:[{id:"a"+i,nome,url:"https://example.invalid/"+i,ordem:1,concluida:i===0}]}))}]};
  return aplicarCursosAtivosNasMaterias([],[curso],[curso.id])[0];
}

test("títulos específicos repetidos fora do catálogo mantêm ambas as aulas, títulos genéricos ficam separados",()=>{
  const entradas = listar(importar(["Proteção de dados avançada", "PROTECAO DE DADOS AVANCADA", "Introdução", "Introdução"]));
  assert.equal(entradas.length,3);
  const bloco = entradas.find(e=>e.assunto.nome==="Proteção de dados avançada")!.assunto;
  assert.equal(bloco.aulas?.length,2);
  assert.equal(bloco.concluido,false);
  assert.equal(bloco.aulas?.filter(a=>a.concluida).length,1);
  assert.equal(entradas.filter(e=>e.assunto.identidadeConteudo?.status==="revisar").length,2);
});

test("importação em módulos diferentes mantém aulas, links e materiais identificados",()=>{
  const m = importar(assuntos);
  const entradas = listar(m);
  assert.equal(entradas.length,1);
  const {assunto} = entradas[0];
  assert.equal(assunto.aulas?.length,assuntos.length);
  assert.equal(assunto.concluido,false);
  assert.equal(assunto.aulas?.filter(a=>a.concluida).length,1);
  const ref = {materia,assunto:assunto.nome,assuntoId:assunto.id,identidadeConteudoId:assunto.identidadeConteudo!.id};
  assert.equal(materialCorrespondeAoAssunto({materia,assunto:"Segurança da informação — autenticação"},ref),true);
  assert.equal(materialCorrespondeAoAssunto({materia,assunto:"Backup"},ref),false);
});

test("a agenda reúne as pendências de segurança sem excluir o histórico ou antecipar outro tema",()=>{
  const criar = (id:string, assunto:string):Revisao => ({ id, materia, assunto, etapa:1, concluida:false,
    dataCriacao:"2026-12-20", dataPrevista:"2026-12-30", assuntoId:id, materiaId:"inf" });
  const principal = {...criar(idBlocoRdc,"Segurança da informação"),revisaoIndividualDoAssunto:true};
  const legado = criar("legado","Política de senhas");
  const revisoes = [principal,legado,criar("backup","Backup"),criar("individual:outro","Segurança da informação")];
  assert.equal(existeHistoricoDoAssunto([legado],principal,true),true);
  assert.equal(tituloAssuntoPrincipal(legado),"Segurança da Informação");
  assert.equal(pendentesUnicasPorAssunto(revisoes).length,3);
  assert.equal(revisoes.length,4);
  assert.ok(revisoes.every(r=>!r.integradaEmId && !r.concluida));
});
