import assert from "node:assert/strict";
import test from "node:test";
import type {Assunto,Materia,Revisao,SessaoEstudo,RegistroQuestao} from "../src/types";
import type {CursoImportado} from "../src/types/cursos";
import {chaveAssociacaoConteudo,identificarPastaConteudo,indexarIdentidadesConteudo} from "../src/utils/identidadeConteudo";
import {encontrarAssunto,listarAssuntosUnificadosComModulo} from "../src/services/conteudos/navegarConteudos";
import {atualizarAssuntoNaArvore,migrarMateriasParaModulos} from "../src/services/conteudos/migrarEstruturaConteudos";
import {localizarReferenciaCanonica,reconciliarQuestoesComConteudos,reconciliarRevisoesComConteudos,reconciliarSessoesComConteudos} from "../src/services/conteudos/sincronizacaoCanonica";
import {materialCorrespondeAoAssunto} from "../src/utils/correspondenciaMateriais";
import {aplicarCursosAtivosNasMaterias,sincronizarProgressoCursos} from "../src/utils/importacaoCurso";
import {unificarGradeEditalCursos} from "../src/utils/uniaoGradeEstudos";
import {pendentesUnicasPorAssunto} from "../src/utils/revisoesAssuntoPrincipal";
import {calcularMetricasDoAssunto} from "../src/utils/metricasAssunto";

const materiaNome = "Legislação Extravagante";
function assunto(id:string,nome:string,url?:string):Assunto {
  return {id,nome,concluido:false,prioridade:"media",aulas:url?[{id:id+":aula",nome,url,ordem:1,concluida:false}]:[]};
}
function grade():Materia {
  const base=assunto("abuso","Lei de Abuso de Autoridade","https://curso.test/aula-1");
  const curso=assunto("abuso-curso","Lei de Abuso de Autoridade (Lei n°13.869/19)","https://outro.test/aula-2");
  return {id:"leg",nome:materiaNome,assuntos:[base,curso],modulos:[
    {id:"base",nome:"Geral",ordem:0,assuntos:[base]},
    {id:"rdc",nome:"Aulas do RDC",ordem:1,assuntos:[curso]},
  ]};
}
function curso(id:string,titulo:string):CursoImportado {
  return {id,nome:id,origem:"texto",criadoEm:"2026-12-19",atualizadoEm:"2026-12-19",materias:[
    {id:id+"-leg",nome:materiaNome,ordem:1,modulos:[{id:id+"-mod",nome:materiaNome,ordem:1,aulas:[
      {id:id+"-aula",nome:titulo,url:`https://${id}.test/aula`,ordem:1},
    ]}]},
  ]};
}

test("leis: caixa, acentos, número e ano não criam outra identidade",()=>{
  for(const [a,b] of [["Lei de Abuso de Autoridade","Lei de Abuso de Autoridade (Lei n°13.869/19)"],
    ["Lei de Drogas","LEI DE DROGAS"],["Lei Maria da Penha","Maria da Penha (Lei n° 11.340/06)"],
    ["Lei de Tortura","Lei n. 9.455/1997"], ["Crimes hediondos","Crimes Hediondos (Lei n° 8.072/90)"]]){
    assert.equal(identificarPastaConteudo(materiaNome,a).id,identificarPastaConteudo(materiaNome,b).id);
  }
  assert.notEqual(identificarPastaConteudo("Direito Penal","Lei de Drogas").id,identificarPastaConteudo(materiaNome,"Lei de Drogas").id);
  assert.equal(identificarPastaConteudo("Informática","Fundamentos da computação - I").id,
    identificarPastaConteudo("Informática","Fundamentos da computação - II").id);
});

test("uma pasta reúne aulas, IDs antigos e todos os links sem mudar a fonte",()=>{
  const m=grade();m.modulos![0].assuntos[0].pdf="https://pdf.test/base.pdf";
  m.modulos![1].assuntos[0].pdf="https://pdf.test/curso.pdf";
  m.modulos![1].assuntos[0].questoes="https://questoes.test/abuso";
  const antes=JSON.stringify(m);const ls=listarAssuntosUnificadosComModulo(m);
  assert.equal(ls.length,1);const a=ls[0].assunto;
  assert.equal(a.nome,"Lei de Abuso de Autoridade");assert.equal(a.aulas!.length,2);
  assert.ok(a.idsLegados?.includes("abuso-curso"));assert.equal(a.origensUnificadas!.length,2);
  assert.ok(a.materiais?.some(x=>x.url==="https://pdf.test/curso.pdf"));
  assert.ok(a.materiais?.some(x=>x.url==="https://pdf.test/base.pdf"));
  assert.equal(encontrarAssunto(m,"abuso-curso","rdc")?.assunto.id,a.id);
  assert.equal(localizarReferenciaCanonica([m],{materiaId:"leg",assuntoId:"abuso-curso"})?.assunto.id,a.id);
  assert.equal(JSON.stringify(m),antes);
});

test("concluir uma aula da segunda origem grava na aula certa sem concluir a primeira",()=>{
  const m=grade();const a=listarAssuntosUnificadosComModulo(m)[0].assunto;
  const novo=atualizarAssuntoNaArvore(m,a.id,antes=>({...antes,aulas:antes.aulas!.map(aula=>aula.id==="abuso-curso:aula"?
    {...aula,concluida:true,concluidaEm:"2026-12-19",progresso:{status:"concluida",atualizadoEm:"2026-12-19"}}:aula)}),"base");
  assert.equal(novo.modulos![0].assuntos[0].aulas![0].concluida,false);
  assert.equal(novo.modulos![1].assuntos[0].aulas![0].concluida,true);
  assert.equal(novo.modulos![1].assuntos[0].aulas![0].progresso?.status,"concluida");
  assert.equal(m.modulos![1].assuntos[0].aulas![0].concluida,false);
});

test("novos cursos e reimportação reutilizam a identidade sem perder progresso",()=>{
  const c1=curso("rdc","Lei de Drogas");const c2=curso("apc","LEI DE DROGAS");
  let materias=aplicarCursosAtivosNasMaterias([],[c1,c2],[c1.id,c2.id]);
  const grupo=listarAssuntosUnificadosComModulo(materias[0]);assert.equal(grupo.length,1);assert.equal(grupo[0].assunto.aulas!.length,2);
  const id=grupo[0].assunto.identidadeConteudo!.id;const aula=grupo[0].assunto.aulas![1];
  materias=[atualizarAssuntoNaArvore(materias[0],grupo[0].assunto.id,a=>({...a,aulas:a.aulas!.map(x=>x.id===aula.id?{...x,concluida:true}:x)}),grupo[0].modulo.id)];
  const cursos=sincronizarProgressoCursos([c1,c2],materias);
  assert.equal(cursos[1].materias[0].modulos[0].aulas[0].concluida,true);
  const novamente=aplicarCursosAtivosNasMaterias(materias,cursos,[c1.id,c2.id]);
  const depois=listarAssuntosUnificadosComModulo(novamente[0]);assert.equal(depois.length,1);assert.equal(depois[0].assunto.identidadeConteudo!.id,id);
  assert.equal(depois[0].assunto.aulas!.filter(a=>a.concluida).length,1);
});

test("título que mistura três leis aguarda escolha e não herda a associação do módulo",()=>{
  const titulo="Abuso de Autoridade, Lei Maria da Penha e Lei de Drogas";
  const identidade=identificarPastaConteudo(materiaNome,titulo);assert.equal(identidade.status,"revisar");assert.equal(identidade.candidatos.length,3);
  const c=curso("misto",titulo);c.materias[0].modulos[0].nome="Lei de Abuso de Autoridade";
  const materias=unificarGradeEditalCursos({materiasAtuais:[grade()],cursos:[c],cursosAtivosIds:[c.id]});
  const pendente=listarAssuntosUnificadosComModulo(materias[0]).find(x=>x.assunto.identidadeConteudo?.status==="revisar");
  assert.ok(pendente);assert.equal(pendente.assunto.nome,titulo);
});

test("decisão manual persiste por nome e disciplina e pode ser desfeita sem mexer no histórico",()=>{
  const titulo="Abuso de Autoridade e Lei Maria da Penha";const m=grade();m.modulos![1].assuntos.push(assunto("misto",titulo));
  const chave=chaveAssociacaoConteudo(materiaNome,titulo);const destino=identificarPastaConteudo(materiaNome,"Lei de Abuso de Autoridade");
  const config={[chave]:{destinoId:destino.id,destinoNome:destino.nome,decididoEm:"2026-12-19"}};
  const resolvida=indexarIdentidadesConteudo([m],config);assert.equal(listarAssuntosUnificadosComModulo(resolvida[0]).length,1);
  assert.equal(identificarPastaConteudo(materiaNome,titulo.toUpperCase(),config).id,destino.id);
  assert.notEqual(identificarPastaConteudo("Direito Constitucional",titulo,config).id,destino.id);
  const desfeita=indexarIdentidadesConteudo(resolvida,{});assert.equal(listarAssuntosUnificadosComModulo(desfeita[0]).length,2);
  assert.equal(m.modulos![1].assuntos.at(-1)!.id,"misto");
});

test("Constitucional mantém família, princípios, vida, igualdade e liberdade separados",()=>{
  const titulos=["Direitos e garantias fundamentais","Princípios fundamentais","Direito à vida","Direito a igualdade","Direito à liberdade"];
  assert.equal(new Set(titulos.map(t=>identificarPastaConteudo("Direito Constitucional",t).id)).size,5);
  assert.notEqual(identificarPastaConteudo("Direito Constitucional","Direito à liberdade").id,
    identificarPastaConteudo("Direito Constitucional","Direito à liberdade religiosa").id);
});

test("curso sem correspondência fica separado para decidir, inclusive nomes de módulos derivados",()=>{
  const c=curso("novo","Aula introdutória");c.materias[0].modulos[0].nome="Técnicas especiais";
  const materias=aplicarCursosAtivosNasMaterias([],[c],[c.id]);
  const entrada=listarAssuntosUnificadosComModulo(materias[0])[0].assunto;
  assert.equal(entrada.nome,"Técnicas especiais");assert.equal(entrada.identidadeConteudo!.status,"revisar");
  const chave=chaveAssociacaoConteudo(materiaNome,entrada.nome);
  const indexadas=indexarIdentidadesConteudo(materias,{[chave]:{destinoId:"proprio",destinoNome:entrada.nome,decididoEm:"2026-12-19"}});
  const confirmada=listarAssuntosUnificadosComModulo(indexadas[0])[0].assunto;
  assert.equal(confirmada.identidadeConteudo!.status,"proprio");assert.equal(confirmada.identidadeConteudo!.confirmada,true);
  assert.equal(confirmada.id,entrada.id);assert.equal(confirmada.aulas!.length,entrada.aulas!.length);
  assert.equal(identificarPastaConteudo(materiaNome,"Lei de Abuso de Autoridade e Lei de Licitações").status,"revisar");
});

test("aula já catalogada é reconhecida pelo endereço exato, sem adivinhar por texto ou outro domínio",()=>{
  const titulo="Conceito e princípios da Segurança da Informação";
  const url="https://app.resumodoconcurseiro.com.br/m/g4uvgyi/modulo/5?aula=40";
  const conhecida=identificarPastaConteudo("Informática",titulo,undefined,{aula:url});
  assert.equal(conhecida.status,"identificado");
  const outroDominio=identificarPastaConteudo("Informática",titulo,undefined,{aula:url.replace("app.resumodoconcurseiro.com.br","outro.test")});
  assert.notEqual(outroDominio.id,conhecida.id);
  const misturada=identificarPastaConteudo("Informática","Bloco novo",undefined,{aulas:[
    {id:"a",nome:"A",url,ordem:1,concluida:false},
    {id:"b",nome:"B",url:url.replace("aula=40","aula=41"),ordem:2,concluida:false},
  ]});
  assert.equal(misturada.status,"proprio");
});

test("materiais de Geral e RDC são reunidos só no assunto comprovado",()=>{
  const a=listarAssuntosUnificadosComModulo(grade())[0].assunto;
  const ref={materia:materiaNome,materiaId:"leg",moduloId:"base",assunto:a.nome,assuntoId:a.id,
    assuntoIdsLegados:a.idsLegados,identidadeConteudoId:a.identidadeConteudo!.id,assuntoNomesAlternativos:a.nomesAlternativos};
  assert.equal(materialCorrespondeAoAssunto({materia:materiaNome,materiaId:"leg",moduloId:"rdc",assunto:"Lei de Abuso de Autoridade (Lei n°13.869/19)",assuntoId:"abuso-curso"},ref),true);
  assert.equal(materialCorrespondeAoAssunto({materia:materiaNome,materiaId:"leg",moduloId:"outro",assunto:"Lei Maria da Penha"},ref),false);
  assert.equal(materialCorrespondeAoAssunto({materia:materiaNome,materiaId:"leg",assunto:"Abuso de Autoridade e Lei de Drogas"},ref),false);
  assert.equal(materialCorrespondeAoAssunto({materia:"Direito Penal",materiaId:"penal",assunto:"Lei de Abuso de Autoridade"},ref),false);
  const indexada=indexarIdentidadesConteudo([grade()])[0];
  assert.ok(indexada.idsLegados?.includes("leis-extravagantes"));
  assert.equal(materialCorrespondeAoAssunto({materia:"Leis extravagantes",materiaId:"leis-extravagantes",moduloId:"modulo-geral-leis-extravagantes",assunto:"Abuso de autoridade",assuntoId:"leis-extravagantes-abuso-de-autoridade"},
    {...ref,materiaIdsLegados:indexada.idsLegados}),true);
});

test("índice é idempotente e sobrevive ao backup sem renumerar os registros",()=>{
  const entrada=[grade()];const antes=JSON.stringify(entrada);const indexadas=indexarIdentidadesConteudo(entrada);
  assert.equal(indexarIdentidadesConteudo(indexadas),indexadas);
  const lidas=migrarMateriasParaModulos(JSON.parse(JSON.stringify(indexadas)));
  assert.equal(lidas[0].identidadeConteudoId,"legislacao");
  assert.equal(lidas[0].modulos![0].assuntos[0].identidadeConteudo!.id,"legislacao/leg.abuso");
  assert.equal(lidas[0].modulos![0].assuntos[0].id,"abuso");
  assert.equal(JSON.stringify(entrada),antes);
});

test("unificação de leitura preserva as referências originais das atividades e um único retorno por lei",()=>{
  const m=grade();const ref={materia:m.nome,materiaId:m.id,modulo:"Aulas do RDC",moduloId:"rdc",assunto:m.modulos![1].assuntos[0].nome,assuntoId:"abuso-curso"};
  const r:Revisao={...ref,id:"revisao-antiga",etapa:5,concluida:false,revisaoIndividualDoAssunto:true,dataCriacao:"2026-11-01",dataPrevista:"2026-12-20"};
  const s:SessaoEstudo={...ref,id:"sessao-antiga",tipo:"revisao",data:"2026-11-01",minutos:20};
  const q:RegistroQuestao={...ref,id:"questoes-antigas",banca:"AOCP",certas:7,erradas:3,minutos:10,data:"2026-11-01"};
  assert.deepEqual(reconciliarSessoesComConteudos([m],[s]),[s]);
  assert.deepEqual(reconciliarQuestoesComConteudos([m],[q]),[q]);
  assert.deepEqual(reconciliarRevisoesComConteudos([m],[r]),[r]);
  const nova={...r,id:"outra-origem",assunto:"Lei de Abuso de Autoridade",assuntoId:"abuso"};
  assert.equal(pendentesUnicasPorAssunto([r,nova]).length,1);
  assert.equal(r.assuntoId,"abuso-curso");
  const indexada=indexarIdentidadesConteudo([m])[0];
  const unificado=listarAssuntosUnificadosComModulo(indexada)[0];
  const metricas=calcularMetricasDoAssunto({materia:indexada,...unificado,sessoes:[s],questoes:[q],revisoes:[r]});
  assert.equal(metricas.minutos,30);assert.equal(metricas.questoes,10);
  assert.equal(metricas.sessoesDoAssunto.length,1);
});
