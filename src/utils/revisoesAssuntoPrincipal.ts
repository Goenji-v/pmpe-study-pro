import type { Revisao } from "../types";
import { identificarGrupoIntegrado, normalizarTopicoIntegrado } from "./catalogoRevisoesIntegradas";
import { chaveDaMateria } from "./desempenhoMaterias";
import { materiaComRevisaoManual } from "./revisoesRegulares";
import { idBlocoRdc, identificarBlocoConteudo, topicoSeguranca } from "./blocosConteudo";
import { identidadeDaDisciplina } from "./identidadeConteudo";

type Referencia = Pick<Revisao, "materia" | "assunto"> &
  Partial<Pick<Revisao, "assuntoId" | "moduloId" | "modulo" | "escopoGrupo" | "revisaoIndividualDoAssunto" | "origemSimulado" | "id" | "integradaEmId">>;

const cicloFonologia = "portugues:fonologia";

// A restauração usou IDs individuais para preservar as aulas da Rota.
// Só esta lista explícita compartilha um retorno. A grade e as aulas não mudam.
function blocoPortuguesRecuperado(ref: Referencia) {
  const recuperado = ref.assuntoId?.startsWith("individual:historico-");
  if (ref.assuntoId?.startsWith("individual:") && !recuperado) return false;
  if (chaveDaMateria(ref.materia) !== "portugues") return false;
  if (!recuperado && !ref.moduloId?.startsWith("modulo-pessoal-") &&
      normalizarTopicoIntegrado(ref.modulo ?? "") !== "meus assuntos") return false;
  return /^(?:fonologia(?: e silabas?)?|silabas?|formacao (?:d[ae]s? )?silabas?|silaba e divisao silabica|fundamentos d[ae] morfologia|fonemas letras e sons da fala|encontros vocalicos|digrafo e encontro consonantal)$/.test(normalizarTopicoIntegrado(ref.assunto));
}

/**
 * Chave estável do ASSUNTO principal, e não da aula ou do ID do conteúdo.
 * Aplicada somente às famílias curadas. Não considera texto parcial
 * indiscriminadamente, pois assuntos apenas relacionados devem permanecer
 * independentes quando não fizerem parte destas famílias.
 */
export function chaveAssuntoPrincipal(revisao: Referencia): string | null {
  if (revisao.escopoGrupo || revisao.origemSimulado || revisao.integradaEmId || revisao.id?.startsWith("ia-")) return null;
  if (blocoPortuguesRecuperado(revisao)) return cicloFonologia;
  if (revisao.assuntoId?.startsWith("individual:")) return null;
  if (identidadeDaDisciplina(revisao.materia) === "legislacao") {
    const identidade = identificarBlocoConteudo(revisao.materia,revisao.assunto);
    if (identidade.status === "identificado") return identidade.id;
  }
  // A grade RDC marca o bloco como individual. Ele ainda corresponde às aulas antigas.
  if (chaveDaMateria(revisao.materia) === "informatica" &&
      (revisao.assuntoId === idBlocoRdc ||
       topicoSeguranca(revisao.assunto, !!revisao.assuntoId?.includes("rdc-pmpe-g4uvgyi")))) {
    return "informatica:seguranca-informacao";
  }
  if (revisao.revisaoIndividualDoAssunto) return null;
  const grupo = identificarGrupoIntegrado(revisao);
  if (grupo) return chaveDaMateria(revisao.materia) + ":" + grupo.id;

  if (chaveDaMateria(revisao.materia) === "rlm" &&
      /^(?:exercicios?(?: de)? )?logica argumentativa$/.test(normalizarTopicoIntegrado(revisao.assunto))) {
    return "rlm:logica-argumentativa";
  }
  if (chaveDaMateria(revisao.materia) === "rlm" &&
      /\banalise combinatoria\b|^combinacao simples$/.test(normalizarTopicoIntegrado(revisao.assunto))) {
    return "rlm:analise-combinatoria";
  }
  if (chaveDaMateria(revisao.materia) === "rlm" &&
      /\bprobabilidade\b/.test(normalizarTopicoIntegrado(revisao.assunto))) {
    return "rlm:probabilidade";
  }

  // Windows é uma família consolidável: as partes I, II e III continuam
  // como aulas, mas formam um único ciclo de revisão de Windows.
  if (chaveDaMateria(revisao.materia) === "informatica" &&
      /\bwindows\b/.test(normalizarTopicoIntegrado(revisao.assunto))) {
    return "informatica:windows";
  }
  if (chaveDaMateria(revisao.materia) === "informatica" &&
      /^fundamentos da computacao(?:\b|$)/.test(normalizarTopicoIntegrado(revisao.assunto))) {
    return "informatica:fundamentos-computacao";
  }
  // Duplicidade legada confirmada no checklist: mesma orientação de História.
  // Não agrupar outros temas por semelhança de texto.
  if (["historia", "historia de pernambuco"].includes(chaveDaMateria(revisao.materia)) &&
      normalizarTopicoIntegrado(revisao.assunto) === "como estudar historia de pernambuco") {
    return "historia:como-estudar-historia-de-pernambuco";
  }
  return null;
}

export function tituloAssuntoPrincipal(revisao: Referencia): string {
  const grupo = identificarGrupoIntegrado(revisao);
  if (grupo) return grupo.titulo;
  const chave = chaveAssuntoPrincipal(revisao);
  if (chave?.startsWith("legislacao/")) return identificarBlocoConteudo(revisao.materia,revisao.assunto).nome;
  if (chave === "informatica:seguranca-informacao") return "Segurança da Informação";
  if (chave === "rlm:logica-argumentativa") return "Lógica argumentativa";
  if (chave === "rlm:analise-combinatoria") return "Análise combinatória";
  if (chave === "rlm:probabilidade") return "Probabilidade";
  if (chave === "informatica:fundamentos-computacao") return "Fundamentos da computação";
  return chave === "informatica:windows" ? "Windows" : revisao.assunto;
}

export function revisaoAtiva(revisao: Revisao): boolean {
  return !materiaComRevisaoManual(revisao.materia) && !revisao.concluida && !revisao.integradaEmId &&
    !revisao.origemSimulado && !revisao.id.startsWith("ia-");
}

export function revisoesDoMesmoAssunto(
  revisoes: readonly Revisao[], referencia: Revisao
): Revisao[] {
  const chave = chaveAssuntoPrincipal(referencia);
  if (!chave) return [referencia];
  return revisoes.filter((rev) =>
    revisaoAtiva(rev) && chaveAssuntoPrincipal(rev) === chave
  );
}

/** Inclui os títulos das pendências vinculadas nas próximas rodadas, sem
 * usar o texto de exibição como ID de uma aula ou destino de materiais. */
export function referenciasDoCiclo(revisao: Revisao, revisoes: readonly Revisao[]): Revisao[] {
  if (chaveAssuntoPrincipal(revisao) !== cicloFonologia) return [];
  const referencias = new Map<string, Revisao>();
  for (const item of revisoes) {
    if (item.concluida && !item.integradaEmId) continue;
    if (chaveAssuntoPrincipal(item.integradaEmId ? {...item, integradaEmId:undefined} : item) !== cicloFonologia) continue;
    const chave = normalizarTopicoIntegrado(item.assunto);
    if (!item.integradaEmId || !referencias.has(chave)) referencias.set(chave,item);
  }
  return referencias.size > 1 ? [...referencias.values()] : [];
}

export function assuntosDoCiclo(revisao: Revisao, revisoes: readonly Revisao[]) {
  return referenciasDoCiclo(revisao, revisoes).map(item => item.assunto);
}

export function tituloDoCiclo(revisao: Revisao, revisoes: readonly Revisao[], padrao = revisao.assunto) {
  const nomes = assuntosDoCiclo(revisao,revisoes);
  if (!nomes.length) return padrao;
  return nomes.some(nome => /morfologia/.test(normalizarTopicoIntegrado(nome)))
    ? "Fonologia, sílaba e fundamentos da morfologia" : "Fonologia e Sílaba";
}

export function etapaDoCiclo(principal: Revisao, relacionadas: readonly Revisao[]) {
  // Recuperar pendências antigas não reinicia a manutenção já alcançada.
  if (chaveAssuntoPrincipal(principal) === cicloFonologia &&
      (principal.manutencao || relacionadas.some(r => r.manutencao))) return 5;
  return relacionadas.reduce((menor, r) => r.etapa < menor ? r.etapa : menor, principal.etapa);
}

function prioridade(revisao: Revisao): number {
  const instante = new Date(revisao.dataPrevista).getTime();
  return Number.isFinite(instante) ? instante : Number.POSITIVE_INFINITY;
}

/**
 * Projeção de leitura: um cartão por assunto principal, mesmo se as
 * pendências antigas tiverem IDs, etapas ou DATAS DIFERENTES.
 * Esta função não salva nem altera nenhum registro.
 */
export function pendentesUnicasPorAssunto(revisoes: readonly Revisao[]): Revisao[] {
  const ordenadas = revisoes.filter(revisaoAtiva).sort(
    (a, b) => prioridade(a) - prioridade(b) || a.etapa - b.etapa || a.id.localeCompare(b.id)
  );
  const exibidas: Revisao[] = [];
  const vistos = new Map<string,number>();
  for (const revisao of ordenadas) {
    const chave = chaveAssuntoPrincipal(revisao);
    const indice = chave ? vistos.get(chave) : undefined;
    if (indice !== undefined) {
      const atual = exibidas[indice];
      if (chave === cicloFonologia && revisao.manutencao && !atual.manutencao) {
        // A agenda usa a primeira data devida e o cartão com a nota de manutenção.
        exibidas[indice] = { ...revisao, dataPrevista: atual.dataPrevista };
      }
      continue;
    }
    if (chave) vistos.set(chave,exibidas.length);
    exibidas.push(revisao);
  }
  return exibidas;
}

/**
 * As revisões absorvidas permanecem guardadas com ID, data, etapa e status
 * originais. Não são "concluídas" por ficarem ocultas da agenda.
 * Somente a conclusão explícita da revisão representante aplica a união.
 */
export function integrarPendenciasNaConclusao(params: {
  revisoes: Revisao[];
  revisaoPrincipal: Revisao;
  agora: Date;
}): { revisoes: Revisao[]; etapaMaisConservadora: Revisao["etapa"]; quantidadeIntegradas: number } {
  const { revisoes, revisaoPrincipal, agora } = params;
  const grupo = revisoesDoMesmoAssunto(revisoes, revisaoPrincipal);
  const etapaMaisConservadora = etapaDoCiclo(revisaoPrincipal, grupo);
  const idsIntegradas = new Set(
    grupo.filter((r) => r.id !== revisaoPrincipal.id).map((r) => r.id)
  );
  if (idsIntegradas.size === 0) {
    return { revisoes, etapaMaisConservadora, quantidadeIntegradas: 0 };
  }
  const data = agora.toISOString();
  return {
    revisoes: revisoes.map((revisao) => idsIntegradas.has(revisao.id)
      ? { ...revisao, integradaEmId: revisaoPrincipal.id, integradaEm: data }
      : revisao),
    etapaMaisConservadora,
    quantidadeIntegradas: idsIntegradas.size,
  };
}

/** Repara a duplicidade legada somente com conclusão e retorno comprovados.
 * Preserva IDs, etapas, resultados, datas e status originais. */
export function reconciliarArgumentativaLegada(revisoes: Revisao[]): Revisao[] {
  const familia = revisoes.filter(r => chaveAssuntoPrincipal(r) === "rlm:logica-argumentativa");
  const ultima = familia.filter(r => r.concluida && r.dataConclusao &&
    Number.isFinite(Date.parse(r.dataConclusao)))
    .sort((a,b) => Date.parse(b.dataConclusao!) - Date.parse(a.dataConclusao!))[0];
  if (!ultima?.dataConclusao) return revisoes;
  const data = Date.parse(ultima.dataConclusao);
  const ativas = familia.filter(revisaoAtiva);
  const retornos = ativas.filter(r => r.assuntoId === ultima.assuntoId &&
    normalizarTopicoIntegrado(r.assunto) === normalizarTopicoIntegrado(ultima.assunto) &&
    r.etapa === ultima.etapa + 1 && Date.parse(r.dataCriacao) === data &&
    Date.parse(r.dataPrevista) > data);
  if (retornos.length !== 1) return revisoes;
  const absorvidas = new Set(ativas.filter(r => r.id !== retornos[0].id &&
    normalizarTopicoIntegrado(r.assunto) !== normalizarTopicoIntegrado(ultima.assunto) &&
    r.etapa <= ultima.etapa && Date.parse(r.dataCriacao) <= data &&
    Date.parse(r.dataPrevista) <= data).map(r => r.id));
  if (absorvidas.size === 0) return revisoes;
  return revisoes.map(r => absorvidas.has(r.id)
    ? { ...r, integradaEmId: ultima.id, integradaEm: ultima.dataConclusao }
    : r);
}
