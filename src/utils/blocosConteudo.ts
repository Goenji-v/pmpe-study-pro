import { CONTEUDOS_SOLDADO_PMPE } from "../data/conteudosSoldadoPMPE";
import { FAMILIAS_CATALOGO, normalizarNomeCatalogo } from "./catalogoAssuntosCentral";
import { identificarPastaConteudo, identidadeDaDisciplina } from "./identidadeConteudo";

// A identidade de cada aula continua existindo. O bloco é a unidade de navegação e revisão.
export const ID_SEGURANCA = "informatica/informatica.seguranca";
const seguranca = CONTEUDOS_SOLDADO_PMPE.find(d => d.id === "informatica")!
  .assuntos.find(([id]) => id === "seguranca")!;
const aulasSeguranca = new Set(seguranca[2].flatMap(([,nome,,aliases]) =>
  [nome,...(aliases ?? [])].map(normalizarNomeCatalogo)));

function palavras(nome: string) {
  return normalizarNomeCatalogo(nome).replace(/^(?:em producao |pos edital |pre edital )+/, "")
    .replace(/^(?:parte|aula) (?:[ivx]+|\d+) /,"")
    .replace(/\b(?:do|da|de|dos|das)\b/g,"").trim().replace(/ +/g," ");
}

// Um erro em uma palavra longa pode ser corrigido somente se o título inteiro
// corresponder a um único destino na mesma disciplina. Nunca aproximar números.
function umaEdicao(a: string, b: string) {
  if (Math.min(a.length,b.length) < 6 || Math.abs(a.length-b.length)>1 ||
      !/^[a-z]+$/.test(a) || !/^[a-z]+$/.test(b)) return false;
  if (a.length < b.length) return umaEdicao(b,a);
  let i=0;
  while (i < b.length && a[i] === b[i]) i++;
  if (a.length > b.length) return a.slice(i+1) === b.slice(i);
  return a.slice(i+1) === b.slice(i+1) ||
    (a[i] === b[i+1] && a[i+1] === b[i] && a.slice(i+2) === b.slice(i+2));
}

function mesmoTitulo(a: string, b: string) {
  if (a === b) return true;
  const partes = a.split(" ");
  const outras = b.split(" ");
  if (partes.length !== outras.length) return false;
  let corrigiu = false;
  return partes.every((p,i) => {
    if (p === outras[i]) return true;
    if (corrigiu || !umaEdicao(p,outras[i])) return false;
    corrigiu = true;
    return true;
  });
}

const catalogo = new Map<string, Map<string, Set<string>>>();
function incluir(disciplina: string, nome: string, aliases: readonly string[]) {
  const entradas = catalogo.get(disciplina) ?? new Map<string, Set<string>>();
  for (const titulo of [nome,...aliases]) {
    const chave = palavras(titulo);
    if (!chave || /\d/.test(chave)) continue;
    const candidatos = entradas.get(chave) ?? new Set<string>();
    candidatos.add(nome);
    entradas.set(chave,candidatos);
  }
  catalogo.set(disciplina,entradas);
}
for (const d of CONTEUDOS_SOLDADO_PMPE) {
  for (const [,nome,,aliases] of d.assuntos) incluir(identidadeDaDisciplina(d.nome),nome,aliases ?? []);
}
for (const f of FAMILIAS_CATALOGO) {
  incluir(f.disciplinaId,f.nome,f.nomesAlternativos);
  for (const sub of f.subassuntos) incluir(f.disciplinaId,sub.nome,sub.nomesAlternativos);
}

export function topicoSeguranca(titulo: string, contextoCurso = false) {
  const nome = palavras(titulo);
  // "Conceitos e princípios" sozinho é genérico fora da grade do curso.
  if (aulasSeguranca.has(normalizarNomeCatalogo(titulo)) &&
      (contextoCurso || nome !== "conceitos e principios")) return true;
  if (/\b(?:backup|copias? seguranca|windows|word|excel|nuvem|linux|internet|redes|hardware|perifericos|lgpd)\b/.test(nome)) return false;
  if (/^(?:conceitos? protecao e seguranca|protecao e seguranca)\b/.test(nome)) return true;
  if (/^(?:autenticacao|autenticidade|confidencialidade|malwares?|phishing|politica senhas|firewall|antivirus|engenharia social)$/.test(nome)) return true;
  if (/^seguranca informacao\b|\bseguranca informacao$/.test(nome)) return true;
  const termos = nome.split(" ");
  for (let i=0; i<termos.length-1; i++) {
    if (mesmoTitulo(termos[i]+" "+termos[i+1],"seguranca informacao")) return true;
  }
  return false;
}

export function identificarBlocoConteudo(...args: Parameters<typeof identificarPastaConteudo>) {
  const [materia,titulo,,origem] = args;
  const pasta = identificarPastaConteudo(...args);
  if (pasta.confirmada || pasta.status === "revisar") return pasta;
  const disciplina = identidadeDaDisciplina(materia);
  if (disciplina === "informatica" && (
    topicoSeguranca(titulo, !!origem?.id?.includes("rdc-pmpe-g4uvgyi") ||
      [origem?.aula, ...(origem?.aulas ?? []).map(a => a.url)].some(url =>
        !!url && /^https:\/\/app\.resumodoconcurseiro\.com\.br\/m\/g4uvgyi\/modulo\/5\/?\?aula=40(?:&|$)/.test(url))) ||
    pasta.id.startsWith("informatica/inf.seg-") ||
    (pasta.status === "identificado" && !!origem?.aula && normalizarNomeCatalogo(pasta.nome) !== normalizarNomeCatalogo(titulo) && aulasSeguranca.has(normalizarNomeCatalogo(pasta.nome)))
  )) return identificarPastaConteudo("Informática","Segurança da Informação");
  if (pasta.status !== "proprio") return pasta;
  const nomes = catalogo.get(disciplina);
  if (!nomes) return pasta;
  const nome = palavras(titulo);
  if (!nome || /\d/.test(nome)) return pasta;
  const resultados = new Map<string,typeof pasta>();
  for (const [chave,candidatos] of nomes) {
    if (!mesmoTitulo(nome,chave)) continue;
    for (const candidato of candidatos) {
      const destino = identificarPastaConteudo(materia,candidato);
      if (destino.status === "identificado") resultados.set(destino.id,destino);
    }
  }
  return resultados.size === 1 ? [...resultados.values()][0] : pasta;
}

// A grade antiga trazia um PDF, nove partes e uma bateria de questões. A
// correspondência é explícita e não depende da posição no array do aluno.
export const idBlocoRdc = "soldado-pmpe-2026:informatica:assunto:seguranca";
const aulasAnteriores = new Map<string,string>(seguranca[2].map(([numero], indice) =>
  ["informatica-seguranca-informacao-aula-" + (indice + 2), idBlocoRdc + ":aula:" + numero] as const));

export function idAulaAtual(id: string) {
  return aulasAnteriores.get(id) ?? id;
}

export function reunirAulasSeguranca(aulas: import("../types").AulaAssunto[]) {
  const ids = new Set(aulas.map(a => a.id));
  if (!seguranca[2].every(([numero]) => ids.has(idBlocoRdc + ":aula:" + numero))) return aulas;
  return aulas.flatMap(a => {
    if (a.id === "informatica-seguranca-informacao-aula-1" ||
        a.id === "informatica-seguranca-informacao-aula-11") return [];
    const id = idAulaAtual(a.id);
    if (id === a.id) return [a];
    const atual = aulas.find(b => b.id === id)!;
    // Um link adicional inserido pelo aluno não é uma duplicata.
    if (a.url && a.url !== atual.url) return [a];
    return [{...atual, concluida: a.concluida, concluidaEm: a.concluidaEm, progresso:a.progresso}];
  });
}
