import { CONTEUDOS_SOLDADO_PMPE } from "../data/conteudosSoldadoPMPE";
import { FAMILIAS_CATALOGO } from "../utils/catalogoAssuntosCentral";
import { identificarBlocoConteudo } from "../utils/blocosConteudo";
import { identidadeDaDisciplina } from "../utils/identidadeConteudo";
import { chaveDaMateria, nomesEquivalentesMateria } from "../utils/desempenhoMaterias";
import { normalizarBancaConcurso } from "../utils/bancasConcurso";
import { normalizarChaveIA } from "./catalogoQuestoesIAUtils";

export function filtroMateriaCatalogo(materia: string) {
  const nomes = nomesEquivalentesMateria(materia).map(nome => JSON.stringify(nome)).join(",");
  return `materia_chave.in.(${nomes}),materia_chave.is.null`;
}

function chaveBanca(valor: string) {
  const conhecida = normalizarBancaConcurso(valor);
  return normalizarChaveIA(conhecida === "Não informada" ? valor : conhecida);
}

type Filtro = { materia: string; assunto: string; banca: string; modulo?: string };
type Linha = { materia: string; assunto: string; banca: string; modulo?: string | null };

// Uma aula específica não deve buscar todas as outras aulas do bloco.
// Expansão somente por nomes cadastrados, nunca por coincidência parcial.
export function nomesAssuntoCatalogo(materia: string, assunto: string) {
  const disciplina = identidadeDaDisciplina(materia);
  const nomes = new Set([normalizarChaveIA(assunto)]);
  const incluir = (lista: readonly string[]) => lista.forEach(nome => nomes.add(normalizarChaveIA(nome)));
  const solicitado = normalizarChaveIA(assunto);
  const contem = (lista: readonly string[]) => lista.some(nome => normalizarChaveIA(nome) === solicitado);
  const bloco = identificarBlocoConteudo(materia, assunto);
  if (bloco.status === "revisar") return nomes;

  for (const familia of FAMILIAS_CATALOGO) {
    if (familia.disciplinaId !== disciplina) continue;
    const principais = [familia.nome, ...familia.nomesAlternativos];
    const geral = contem(principais);
    if (geral) incluir(principais);
    for (const sub of familia.subassuntos) {
      if (sub.tipo === "material") continue;
      const titulos = [sub.nome, ...sub.nomesAlternativos];
      if (contem(titulos)) {
        incluir(titulos);
        if (familia.subassuntos.length === 1) incluir(principais);
      }
      if (geral && identificarBlocoConteudo(materia, sub.nome).id === bloco.id) incluir(titulos);
    }
  }
  for (const curso of CONTEUDOS_SOLDADO_PMPE) {
    if (identidadeDaDisciplina(curso.nome) !== disciplina) continue;
    for (const [, nome, aulas, aliases] of curso.assuntos) {
      const principais = [nome, ...(aliases ?? [])];
      const geral = contem(principais) || nomes.has(normalizarChaveIA(nome));
      if (geral) incluir(principais);
      for (const [, titulo,, outros] of aulas) {
        const titulos = [titulo, ...(outros ?? [])];
        if (contem(titulos) || (geral && bloco.status === "identificado" &&
            identificarBlocoConteudo(materia, titulo).id === bloco.id)) incluir(titulos);
      }
    }
  }
  return nomes;
}

// Quando a pessoa seleciona um bloco e uma aula dele, reserve as questões
// específicas para a aula. Contagem e montagem recebem os mesmos conjuntos.
export function dividirAssuntosCatalogo(materia: string, titulos: string[]) {
  const lotes = titulos.map(titulo => nomesAssuntoCatalogo(materia, titulo));
  const donos = new Map<string, number>();
  for (const [indice, lote] of lotes.entries()) {
    for (const nome of lote) {
      const dono = donos.get(nome);
      if (dono === undefined || normalizarChaveIA(titulos[indice]) === nome ||
          (normalizarChaveIA(titulos[dono]) !== nome && lote.size < lotes[dono].size)) donos.set(nome, indice);
    }
  }
  return lotes.map((lote, indice) => new Set([...lote].filter(nome => donos.get(nome) === indice)));
}

export function filtroAssuntoCatalogo(nomes: ReadonlySet<string>) {
  return `assunto_chave.in.(${[...nomes].map(nome => JSON.stringify(nome)).join(",")}),assunto_chave.is.null`;
}

const modulosBase = new Set(["", "geral", "rdc", "edital", "edital atual", "aulas rdc"]);

/** A mesma seleção é usada na consulta, na contagem e na montagem do treino. */
export function correspondeFiltroCatalogo(linha: Linha, filtros: Filtro,
  assuntos = nomesAssuntoCatalogo(filtros.materia, filtros.assunto)) {
  const banca = normalizarChaveIA(filtros.banca);
  const todasBancas = ["aleatorias", "aleatoria", "banca aleatoria", "todas"].includes(banca);
  const modulo = normalizarChaveIA(filtros.modulo ?? "");
  const origem = normalizarChaveIA(linha.modulo ?? "");
  return chaveDaMateria(linha.materia) === chaveDaMateria(filtros.materia)
    && assuntos.has(normalizarChaveIA(linha.assunto))
    && (!modulo || origem === modulo || (modulosBase.has(modulo) && modulosBase.has(origem)))
    && (todasBancas || chaveBanca(linha.banca) === chaveBanca(filtros.banca));
}
