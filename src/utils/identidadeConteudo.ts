import type { Assunto, ConfiguracoesApp, Materia } from "../types";
import { FAMILIAS_CATALOGO, identificarConteudoCatalogo, identificarDisciplinaCatalogo, normalizarNomeCatalogo } from "./catalogoAssuntosCentral";
import { CONTEUDOS_SOLDADO_PMPE } from "../data/conteudosSoldadoPMPE";

type Identidade = NonNullable<Assunto["identidadeConteudo"]>;
type Associacoes = ConfiguracoesApp["associacoesConteudo"];

function limparTitulo(titulo: string) {
  return normalizarNomeCatalogo(titulo).replace(/^em producao\s+/, "").replace(/^\d{1,2}\s+(?=[a-z])/, "");
}

function semParteDoTitulo(normal: string) {
  return normal.replace(/^(?:aulas?|exercicios?)(?: de)?\s+/, "")
    .replace(/^(fundamentos da computacao)\s+(?:[ivx]+|[123])$/, "$1")
    .replace(/\s+(?:parte|aula)\s+(?:\d+|[ivx]+)(?:\s.*)?$/, "");
}

// A grade já existente também é uma tabela de nomes conhecidos. O código
// pedagógico usa o nome normalizado, sem o ID do curso ou do concurso.
const unidadesConhecidas = new Map<string,{id:string;nome:string}>();
const titulosPorAula = new Map<string,string>();
for (const disciplina of CONTEUDOS_SOLDADO_PMPE) {
  const disciplinaId = identidadeDaDisciplina(disciplina.nome);
  for (const [,titulo,aulas,aliases] of disciplina.assuntos) {
    for (const aula of aulas) titulosPorAula.set(`${disciplinaId}:${aula[2] ?? disciplina.moduloRdc}:${aula[0]}`,aula[1]);
    const entradas = [[titulo,...(aliases ?? [])],...aulas.map(aula => [aula[1],...(aula[3] ?? [])])];
    for (const [principal,...alternativos] of entradas) {
      const normal = semParteDoTitulo(limparTitulo(principal));
      const unidade = {id:`${disciplinaId}/nome/${normal}`,nome:principal
        .replace(/^em\s+produ[cç][aã]o\s*[-–—:]?\s*/i, "").replace(/^\d+[.\s]+/, "")
        .replace(/\s*[-–—:]?\s*(?:parte|aula)\s+(?:\d+|[ivx]+)(?:\s.*)?$/i, "")};
      for (const alias of [principal,...alternativos]) {
        const chave = disciplinaId+":"+semParteDoTitulo(limparTitulo(alias));
        if (!unidadesConhecidas.has(chave)) unidadesConhecidas.set(chave,unidade);
      }
    }
  }
}

export function identidadeDaDisciplina(nome: string) {
  return identificarDisciplinaCatalogo(nome)?.id ?? normalizarNomeCatalogo(nome).replace(/ /g, "-");
}

export function chaveAssociacaoConteudo(materia: string, assunto: string) {
  return identidadeDaDisciplina(materia) + ":" + normalizarNomeCatalogo(assunto);
}

/** Aula de uma família explícita, sem fundir a identidade do filho com a do pai. */
export function conteudoPertenceAoGrupo(materia: string, titulo: string, grupo: string) {
  const disciplinaId = identidadeDaDisciplina(materia);
  const filha = identificarPastaConteudo(materia,titulo);
  const pai = identificarPastaConteudo(materia,grupo);
  const familia = FAMILIAS_CATALOGO.find(f => pai.id === `${disciplinaId}/${f.id}`);
  if (familia?.subassuntos.some(s => filha.id === `${disciplinaId}/${s.id}`)) return true;
  const disciplina = CONTEUDOS_SOLDADO_PMPE.find(d => identidadeDaDisciplina(d.nome) === disciplinaId);
  return disciplina?.assuntos.some(([,nome,aulas,aliases]) =>
    [nome,...(aliases ?? [])].some(alias => identificarPastaConteudo(materia,alias).id === pai.id) &&
    aulas.some(aula => [aula[1],...(aula[3] ?? [])].some(alias =>
      semParteDoTitulo(limparTitulo(alias)) === semParteDoTitulo(limparTitulo(titulo))))) ?? false;
}

const leis: Array<{ id: string; nome: string; termos: RegExp; numero: RegExp }> = [
  {id:"leg.abuso",nome:"Lei de Abuso de Autoridade",termos:/\babuso (?:de|da|a) autoridade\b/,numero:/\b13\s*869\b/},
  {id:"leg.maria",nome:"Lei Maria da Penha",termos:/\bmaria da penha\b/,numero:/\b11\s*340\b/},
  {id:"leg.drogas",nome:"Lei de Drogas",termos:/\b(?:lei (?:de|das) drogas|lei antidrogas|trafico de drogas)\b/,numero:/\b11\s*343\b/},
  {id:"leg.tortura",nome:"Lei de Tortura",termos:/\b(?:lei (?:de|da) tortura|crimes? de tortura)\b/,numero:/\b9\s*455\b/},
  {id:"leg.hediondos",nome:"Crimes hediondos",termos:/\bcrimes? hediondos?\b/,numero:/\b8\s*072\b/},
  {id:"leg.racismo",nome:"Lei de Racismo",termos:/\bracismo\b|\bpreconceito de raca ou de cor\b/,numero:/\b7\s*716\b/},
  {id:"leg.ambientais",nome:"Crimes ambientais",termos:/\bcrimes? ambientais\b/,numero:/\b9\s*605\b/},
  {id:"leg.eca",nome:"Estatuto da Criança e do Adolescente",termos:/\bestatuto da crianca e do adolescente\b|\beca\b/,numero:/\b8\s*069\b/},
  {id:"leg.idosa",nome:"Estatuto da Pessoa Idosa",termos:/\bestatuto (?:da pessoa idosa|do idoso)\b/,numero:/\b10\s*741\b/},
  {id:"leg.juventude",nome:"Estatuto da Juventude",termos:/\bestatuto da juventude\b/,numero:/\b12\s*852\b/},
];

function identidadeUnica(disciplinaId: string, id: string, nome: string): Identidade {
  return {id: `${disciplinaId}/${id}`, nome, status:"identificado", candidatos:[]};
}

/** Não usa distância textual: uma palavra a mais pode ser outro conteúdo. */
export function identificarPastaConteudo(materia: string, titulo: string, associacoes?: Associacoes, origem?: Pick<Assunto,"aula"|"aulas"> & {id?:string}): Identidade {
  const disciplinaId = identidadeDaDisciplina(materia);
  const normal = limparTitulo(titulo);
  const proprio: Identidade = {id:`${disciplinaId}/nome/${normal}`,nome:titulo,status:"proprio",candidatos:[]};
  const manual = associacoes?.[chaveAssociacaoConteudo(materia,titulo)];
  if (origem?.id?.startsWith("individual:") && (!manual || manual.destinoId==="proprio")) {
    return {...proprio,id:disciplinaId+"/individual/"+origem.id,confirmada:true};
  }
  if (manual?.destinoId === "proprio") return {...proprio,confirmada:true};
  // Uma escolha não pode atravessar disciplinas, mesmo em dados importados.
  if (manual?.destinoId.startsWith(disciplinaId + "/")) {
    return {id:manual.destinoId,nome:manual.destinoNome,status:"identificado",confirmada:true,candidatos:[]};
  }
  if (/^(?:aula|aulas|geral|revisao geral|pdf|material|materiais|introducao|questoes|resumo)$/.test(normal)) {
    return {...proprio,status:"revisar"};
  }
  if (disciplinaId === "legislacao") {
    const encontradas = leis.filter(lei => lei.termos.test(normal) || lei.numero.test(normal));
    const segundaLeiSemIdentidade = encontradas.length === 1 && /\b(?:e|ou) (?:lei|estatuto)\b/.test(normal);
    const numeros = normal.match(/\b(?:\d{1,2} \d{3}|\d{5})\b/g) ?? [];
    const numeroDivergente = encontradas.length === 1 && numeros.some(n => !encontradas[0].numero.test(n));
    if (segundaLeiSemIdentidade || numeroDivergente) return {...proprio,status:"revisar",
      candidatos:encontradas.map(lei => ({id:`${disciplinaId}/${lei.id}`,nome:lei.nome}))};
    if (encontradas.length === 1) return identidadeUnica(disciplinaId,encontradas[0].id,encontradas[0].nome);
    if (encontradas.length > 1) return {...proprio,status:"revisar",
      candidatos:encontradas.map(lei => ({id:`${disciplinaId}/${lei.id}`,nome:lei.nome}))};
  }
  const familias = FAMILIAS_CATALOGO.filter(f => f.disciplinaId === disciplinaId);
  // Parte, aula e exercícios são unidades internas da mesma pasta quando o
  // título-base é inequívoco. Qualificadores como "liberdade religiosa" ficam separados.
  const semParte = semParteDoTitulo(normal);
  const identificada = identificarConteudoCatalogo(materia,semParte);
  if (identificada.tipo === "subassunto") {
    const sub = familias.flatMap(f => f.subassuntos).find(s => s.id === identificada.idsSubassuntos[0]);
    if (sub) return identidadeUnica(disciplinaId,sub.id,sub.nome);
  }
  if (identificada.tipo === "familia") {
    const familia = familias.find(f => f.id === identificada.familiaId)!;
    if (familia.subassuntos.length === 1) return identidadeUnica(disciplinaId,familia.subassuntos[0].id,familia.subassuntos[0].nome);
    return identidadeUnica(disciplinaId,familia.id,familia.nome);
  }
  const conhecida = unidadesConhecidas.get(disciplinaId+":"+semParte);
  if (conhecida) return {...conhecida,status:"identificado",candidatos:[]};
  if (identificada.tipo === "composto") return {...proprio,status:"revisar",candidatos:
    familias.flatMap(f => f.subassuntos).filter(s => identificada.idsSubassuntos.includes(s.id))
      .map(s => ({id:`${disciplinaId}/${s.id}`,nome:s.nome}))};
  const urls = [...new Set([origem?.aula,...(origem?.aulas ?? []).map(a => a.url)].filter((url):url is string => Boolean(url)))];
  if (urls.length) {
    const correspondencias = urls.map(url => {
      try {
        const u = new URL(url); const modulo = u.pathname.match(/^\/m\/g4uvgyi\/modulo\/(\d+)\/?$/)?.[1];
        if (u.origin !== "https://app.resumodoconcurseiro.com.br" || !modulo) return undefined;
        return titulosPorAula.get(`${disciplinaId}:${modulo}:${u.searchParams.get("aula")}`);
      } catch { return undefined; }
    });
    if (correspondencias.every((nome): nome is string => Boolean(nome))) {
      const identidades = correspondencias.map(nome => identificarPastaConteudo(materia,nome,associacoes));
      if (new Set(identidades.map(i => i.id)).size === 1) return identidades[0];
    }
  }
  return proprio;
}

/** Acrescenta identidade sem renumerar registros nem alterar aulas/progresso. */
export function indexarIdentidadesConteudo(materias: Materia[], associacoes?: Associacoes): Materia[] {
  let mudou = false;
  const resultado = materias.map(materia => {
    let mudouMateria = false;
    const indexar = (assunto: Assunto) => {
      let identidadeConteudo = identificarPastaConteudo(materia.nome,assunto.nome,associacoes,assunto);
      if (identidadeConteudo.status === "proprio" && assunto.identidadeConteudo?.status === "proprio") {
        identidadeConteudo = {...identidadeConteudo,id:assunto.identidadeConteudo.id};
      }
      if (JSON.stringify(assunto.identidadeConteudo) === JSON.stringify(identidadeConteudo)) return assunto;
      mudouMateria = true;
      return {...assunto,identidadeConteudo};
    };
    const modulos = materia.modulos?.map(modulo => ({...modulo,assuntos:modulo.assuntos.map(indexar)}));
    const assuntos = modulos?.length ? modulos.flatMap(modulo => modulo.assuntos) : materia.assuntos.map(indexar);
    const identidadeConteudoId = identidadeDaDisciplina(materia.nome);
    const idLegado = CONTEUDOS_SOLDADO_PMPE.find(d => identidadeDaDisciplina(d.nome) === identidadeConteudoId)?.id;
    const legados = [...new Set([...(materia.idsLegados ?? []),...(idLegado && idLegado !== materia.id ? [idLegado] : [])])];
    const idsLegados = legados.length ? legados : undefined;
    const registros = Object.entries(associacoes ?? {}).filter(([chave]) => chave.startsWith(identidadeConteudoId+":"));
    const associacoesConteudo = registros.length ? Object.fromEntries(registros) : undefined;
    if (!mudouMateria && materia.identidadeConteudoId === identidadeConteudoId &&
        JSON.stringify(materia.associacoesConteudo) === JSON.stringify(associacoesConteudo) &&
        JSON.stringify(materia.idsLegados) === JSON.stringify(idsLegados)) return materia;
    mudou = true;
    return {...materia,identidadeConteudoId,associacoesConteudo,idsLegados,modulos,assuntos};
  });
  return mudou ? resultado : materias;
}
