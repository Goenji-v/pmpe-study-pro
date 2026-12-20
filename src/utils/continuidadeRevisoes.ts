import type { Assunto, Materia, RegistroQuestao, Revisao, SessaoEstudo } from "../types";
import { listarModulosDaMateria, conteudoConcluido } from "../services/conteudos/navegarConteudos";
import { chaveDaMateria } from "./desempenhoMaterias";
import { textoIdentidadeCurso } from "./classificacaoCurso";
import { chaveEquivalenciaRdc } from "./historicoAssuntoEquivalente";
import { chaveAssuntoPrincipal, pendentesUnicasPorAssunto } from "./revisoesAssuntoPrincipal";
import { materiaComRevisaoManual, revisaoOriginadaDeSimulado } from "./revisoesRegulares";
import { adicionarDias, criarProximaRevisao, intervaloProximaRevisao } from "./revisoes";
import { identificarConteudoCatalogo } from "./catalogoAssuntosCentral";

type Referencia = {
  materia: string; materiaId?: string; modulo?: string; moduloId?: string;
  assunto: string; assuntoId?: string; idsLegados?: string[];
  escopoGrupo?: boolean; revisaoIndividualDoAssunto?: boolean;
};
type Evidencia = { ref: Referencia; data?: string; revisao?: Revisao; sessao?: SessaoEstudo; parcial?: boolean };
export type LacunaRevisao = {
  chave: string; referencia: Referencia; ultimaAtividadeEm?: string;
  revisaoAnterior?: Revisao; sessaoAnterior?: SessaoEstudo;
};
type Entrada = {
  materias: readonly Materia[]; revisoes: readonly Revisao[];
  sessoes: readonly SessaoEstudo[]; questoes?: readonly RegistroQuestao[];
};

function nome(valor: string) {
  return textoIdentidadeCurso(valor).replace(/^em producao /, "");
}

/** Identidades comprovadas, sem similaridade de palavras ou mistura de disciplinas. */
function chaves(ref: Referencia): string[] {
  const materia = chaveDaMateria(ref.materia);
  const prefixo = materia + (ref.escopoGrupo ? ":bloco:" : ":assunto:");
  const resultado = [prefixo + "nome:" + nome(ref.assunto)];
  for (const id of [ref.assuntoId, ...(ref.idsLegados ?? [])]) {
    if (id) resultado.push(prefixo + "id:" + id);
  }
  const catalogo = chaveEquivalenciaRdc(ref);
  if (catalogo) resultado.push(materia + ":catalogo:" + catalogo);
  const principal = chaveAssuntoPrincipal(ref);
  if (principal) resultado.push(materia + ":familia:" + principal);
  const identificado = identificarConteudoCatalogo(ref.materia, ref.assunto);
  if (identificado.tipo === "subassunto" && identificado.idsSubassuntos.length === 1) {
    resultado.push(materia + ":subassunto:" + identificado.idsSubassuntos[0]);
  }
  return resultado;
}

function regulares(revisao: Revisao) {
  return !materiaComRevisaoManual(revisao.materia) && !revisaoOriginadaDeSimulado(revisao);
}

function refConteudo(materia: Materia, modulo: { id: string; nome: string }, assunto: Assunto): Referencia {
  return { materia: materia.nome, materiaId: materia.id, modulo: modulo.nome,
    moduloId: modulo.id, assunto: assunto.nome, assuntoId: assunto.id,
    idsLegados: [...(assunto.idsLegados ?? []), ...(assunto.referenciasEdital ?? [])] };
}

/** Detecta também histórico de conteúdo que saiu da grade. Não altera nenhum registro. */
export function auditarContinuidadeRevisoes(entrada: Entrada): {
  lacunas: LacunaRevisao[]; semIdentificacao: Referencia[];
} {
  // As mesmas referências participam da união, do agrupamento e da cobertura.
  // Seus aliases são calculados uma vez por auditoria, sem cache persistente.
  const chavesPorReferencia = new Map<Referencia, string[]>();
  const chavesDaReferencia = (ref: Referencia) => {
    let resultado = chavesPorReferencia.get(ref);
    if (!resultado) { resultado = chaves(ref); chavesPorReferencia.set(ref, resultado); }
    return resultado;
  };
  const materiasPorChave = new Map<string, Materia>();
  for (const materia of entrada.materias) {
    const chave = chaveDaMateria(materia.nome);
    if (!materiasPorChave.has(chave)) materiasPorChave.set(chave, materia);
  }
  const evidencias: Evidencia[] = [];
  const referenciasConteudo: Referencia[] = [];
  for (const materia of entrada.materias) {
    for (const modulo of listarModulosDaMateria(materia)) {
      for (const assunto of modulo.assuntos) {
        const ref = refConteudo(materia, modulo, assunto);
        referenciasConteudo.push(ref);
        if (conteudoConcluido(assunto)) {
          evidencias.push({ ref, data: assunto.concluidoEm ?? assunto.atualizadoEm });
        } else {
          // Uma aula concluída de um assunto com várias partes não autoriza
          // inferir conclusão ou revisão das partes que ainda não foram vistas.
          for (const aula of assunto.aulas ?? []) if (aula.concluida) {
            evidencias.push({ ref: { ...ref, assunto: aula.nome, assuntoId: aula.id, idsLegados: [] }, data: aula.concluidaEm, parcial: true });
          }
        }
      }
    }
  }
  for (const revisao of entrada.revisoes) if (regulares(revisao) && revisao.concluida) {
    evidencias.push({ ref: revisao, revisao, data: revisao.dataConclusao ?? revisao.dataCriacao });
  }
  for (const sessao of entrada.sessoes) {
    if (sessao.tipo !== "simulado" && sessao.tipo !== "redacao" &&
        (sessao.minutos > 0 || sessao.conteudoConcluido || (sessao.quantidadeQuestoes ?? 0) > 0)) {
      evidencias.push({ ref: sessao, sessao, data: sessao.finalizadaEm ?? sessao.data });
    }
  }
  for (const questao of entrada.questoes ?? []) {
    if (questao.origem !== "simulado-ia" && questao.certas + questao.erradas + (questao.emBranco ?? 0) > 0) {
      evidencias.push({ ref: questao, data: questao.data });
    }
  }

  // União transitiva somente por ID, título exato ou catálogo curado. Os
  // aliases ligam IDs antigos ao mesmo assunto sem apagar o histórico.
  const pais = new Map<string, string>();
  const raiz = (chave: string): string => {
    let atual = chave;
    while (pais.has(atual) && pais.get(atual) !== atual) atual = pais.get(atual)!;
    let cursor = chave;
    while (pais.has(cursor) && pais.get(cursor) !== atual) {
      const proxima = pais.get(cursor)!; pais.set(cursor, atual); cursor = proxima;
    }
    return atual;
  };
  const unir = (ref: Referencia) => {
    const lista = chavesDaReferencia(ref);
    for (const chave of lista) if (!pais.has(chave)) pais.set(chave, chave);
    const principal = raiz(lista[0]);
    for (const chave of lista) pais.set(raiz(chave), principal);
  };
  for (const ref of referenciasConteudo) unir(ref);
  for (const e of evidencias) unir(e.ref);
  const ativas = entrada.revisoes.filter((r) => regulares(r) && !r.concluida && !r.integradaEmId);
  for (const ref of ativas) unir(ref);

  const grupos = new Map<string, Evidencia[]>();
  const semIdentificacao: Referencia[] = [];
  for (const e of evidencias) {
    if (materiaComRevisaoManual(e.ref.materia)) continue;
    const materia = materiasPorChave.get(chaveDaMateria(e.ref.materia));
    if (!materia || !nome(e.ref.assunto) ||
        /^(geral|revisao geral|conteudo|assunto)$|^reforco direcionado\b|^revisao das leis ja estudadas\b/.test(nome(e.ref.assunto)) ||
        chaveDaMateria(e.ref.materia) === "revisao dos erros dos simulados") {
      semIdentificacao.push(e.ref); continue;
    }
    const chave = raiz(chavesDaReferencia(e.ref)[0]);
    const grupo = grupos.get(chave) ?? []; grupo.push(e); grupos.set(chave, grupo);
  }
  const cobertas = new Set(ativas.map((r) => raiz(chavesDaReferencia(r)[0])));
  const lacunas: LacunaRevisao[] = [];
  for (const [chave, grupo] of grupos) {
    if (cobertas.has(chave)) continue;
    const ordenadas = [...grupo].sort((a, b) => (Date.parse(b.data ?? "") || 0) - (Date.parse(a.data ?? "") || 0));
    const ultima = ordenadas[0];
    const revisaoAnterior = ordenadas.find((e) => e.revisao)?.revisao;
    const sessaoAnterior = ordenadas.find((e) => e.sessao)?.sessao;
    // Um representante que pertence ao catálogo/curso tem prioridade sobre
    // nomes antigos, mas só quando a identidade já foi comprovada acima.
    const ref = grupo.every((e) => e.parcial) ? ultima.ref
      : referenciasConteudo.find((r) => raiz(chavesDaReferencia(r)[0]) === chave) ?? ultima.ref;
    const materia = materiasPorChave.get(chaveDaMateria(ref.materia))!;
    lacunas.push({ chave, referencia: { ...ref, materiaId: materia.id, materia: materia.nome },
      ultimaAtividadeEm: ordenadas.find((e) => e.data && Number.isFinite(Date.parse(e.data)))?.data,
      revisaoAnterior, sessaoAnterior });
  }
  lacunas.sort((a, b) => (Date.parse(a.ultimaAtividadeEm ?? "") || 0) - (Date.parse(b.ultimaAtividadeEm ?? "") || 0));
  return { lacunas, semIdentificacao };
}

/** Acrescenta retornos; jamais apaga ou reabre uma conclusão anterior. */
export function recuperarContinuidadeRevisoes(params: Entrada & {
  agora: Date; limiteDiario: number; priorizarHoje?: (lacuna: LacunaRevisao) => boolean;
}): { revisoes: Revisao[]; criadas: Revisao[]; semIdentificacao: Referencia[] } {
  const auditoria = auditarContinuidadeRevisoes(params);
  const criadas: Revisao[] = [];
  let revisoes = [...params.revisoes];
  const lacunas = [...auditoria.lacunas].sort((a, b) => Number(Boolean(params.priorizarHoje?.(b))) - Number(Boolean(params.priorizarHoje?.(a))));
  for (const lacuna of lacunas) {
    const ref = lacuna.referencia;
    const identidade = lacuna.revisaoAnterior?.id ?? lacuna.sessaoAnterior?.id ?? ref.assuntoId ?? lacuna.chave;
    const id = "retomada:" + encodeURIComponent(identidade) + ":" + encodeURIComponent(lacuna.ultimaAtividadeEm ?? "conteudo-concluido");
    if (revisoes.some((r) => r.id === id)) continue;
    const anterior = lacuna.revisaoAnterior;
    const base: Revisao = { id, materia: ref.materia, materiaId: ref.materiaId!,
      modulo: ref.modulo, moduloId: ref.moduloId, assunto: ref.assunto,
      assuntoId: ref.assuntoId ?? "historico:" + encodeURIComponent(lacuna.chave),
      etapa: anterior ? Math.min(5, anterior.etapa + 1) as Revisao["etapa"] : 1, dataCriacao: params.agora.toISOString(),
      dataPrevista: params.agora.toISOString(), concluida: false,
      ...(ref.escopoGrupo ? { escopoGrupo: true, grupoAssuntosIds: anterior?.grupoAssuntosIds } : {}),
      ...(ref.revisaoIndividualDoAssunto ? { revisaoIndividualDoAssunto: true } : {}),
    };
    const hoje = Boolean(params.priorizarHoje?.(lacuna));
    const datasRevisao = [anterior?.dataConclusao,
      lacuna.sessaoAnterior?.tipo === "revisao" ? lacuna.sessaoAnterior.finalizadaEm ?? lacuna.sessaoAnterior.data : undefined]
      .filter((data): data is string => Boolean(data && Number.isFinite(Date.parse(data)))).sort();
    const dataBase = datasRevisao.at(-1) ?? lacuna.ultimaAtividadeEm;
    const ideal = dataBase && Number.isFinite(Date.parse(dataBase))
      ? adicionarDias(new Date(dataBase), anterior ? intervaloProximaRevisao(anterior) : 1)
      : new Date(params.agora);
    const data = hoje ? new Date(params.agora) : new Date(Math.max(params.agora.getTime(), ideal.getTime()));
    const nova: Revisao = { ...base, dataPrevista: data.toISOString(),
      ...(anterior?.etapa === 5 ? { manutencao: true } : {}),
      retomada: { recuperadaEm: params.agora.toISOString(), ultimaAtividadeEm: lacuna.ultimaAtividadeEm,
        revisaoAnteriorId: anterior?.id, sessaoAnteriorId: lacuna.sessaoAnterior?.id,
        motivo: "historico_sem_retorno", ...(hoje ? { prioridadeHoje: true } : {}) } };
    // Resultados originais continuam somente no histórico; não se inventa
    // uma nota para a sessão de recuperação que o aluno ainda vai fazer.
    criadas.push(nova); revisoes.push(nova);
  }
  return { revisoes: criadas.length ? revisoes : params.revisoes as Revisao[], criadas,
    semIdentificacao: auditoria.semIdentificacao };
}

/** Uma revisão avulsa também tem retorno, preservando a conclusão da sessão. */
export function registrarRetornoDeRevisaoAvulsa(params: {
  materias: readonly Materia[]; revisoes: Revisao[]; sessao: SessaoEstudo;
  desempenho: NonNullable<Revisao["desempenho"]>; limiteDiario: number;
}): { revisoes: Revisao[]; proxima?: Revisao } {
  const { sessao } = params;
  if (sessao.tipo !== "revisao" || sessao.revisaoId || materiaComRevisaoManual(sessao.materia)) return { revisoes: params.revisoes };
  const ref = { ...sessao };
  const busca = new Set(chaves(ref));
  const mesma = (r: Revisao) => chaveDaMateria(r.materia) === chaveDaMateria(sessao.materia) && chaves(r).some((k) => busca.has(k));
  // Uma pendência existente continua acessível. A sessão avulsa não pode
  // concluir um cartão que o aluno não escolheu nem duplicar seu próximo retorno.
  const pendente = pendentesUnicasPorAssunto(params.revisoes).find(mesma);
  if (pendente) return { revisoes: params.revisoes, proxima: pendente };
  const id = sessao.id + ":revisao-avulsa";
  if (params.revisoes.some((r) => r.id === id)) return { revisoes: params.revisoes };
  const anterior = params.revisoes.filter((r) => regulares(r) && r.concluida && mesma(r))
    .sort((a, b) => Date.parse(b.dataConclusao ?? b.dataCriacao) - Date.parse(a.dataConclusao ?? a.dataCriacao))[0];
  const materia = params.materias.find((m) => chaveDaMateria(m.nome) === chaveDaMateria(sessao.materia));
  const agora = new Date(sessao.finalizadaEm ?? sessao.data);
  const concluida: Revisao = { id, materia: sessao.materia, materiaId: sessao.materiaId ?? materia?.id ?? "",
    assunto: sessao.assunto, assuntoId: sessao.assuntoId ?? anterior?.assuntoId ?? "historico:" + encodeURIComponent(sessao.assunto),
    modulo: sessao.modulo, moduloId: sessao.moduloId, etapa: anterior?.etapa ?? 1,
    dataCriacao: agora.toISOString(), dataPrevista: agora.toISOString(), dataConclusao: agora.toISOString(),
    concluida: true, desempenho: params.desempenho, sessaoId: sessao.id,
    certas: sessao.quantidadeAcertos, erradas: sessao.quantidadeErros };
  const atualizadas = [...params.revisoes, concluida];
  const proxima = criarProximaRevisao(concluida, atualizadas, params.limiteDiario, agora, id + ":proxima");
  return { revisoes: proxima ? [...atualizadas, proxima] : atualizadas, proxima: proxima ?? undefined };
}
