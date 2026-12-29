import { obterReferenciasDaMissao, planoPMPE, type MissaoPlano } from "../../data/planoPMPE";
import type {
  Assunto,
  Materia,
  Modulo,
  RegistroQuestao,
  Revisao,
  SessaoEstudo,
  TipoSessao,
} from "../../types";
import { listarModulosDaMateria, listarAssuntosUnificadosComModulo } from "./navegarConteudos";
import { identificarBlocoConteudo } from "../../utils/blocosConteudo";
import {
  materiasEquivalentes,
  scoreAssociacaoAssunto,
} from "../../utils/uniaoGradeEstudos";
import { localizarConteudoDaMissao } from "./localizarConteudo";

export type ReferenciaCanonica = {
  materia: Materia;
  modulo: Modulo;
  assunto: Assunto;
};

type EntradaReferencia = {
  materia?: string;
  materiaId?: string;
  modulo?: string;
  moduloId?: string;
  assunto?: string;
  assuntoId?: string;
  missaoId?: string;
};

const missoes = planoPMPE.flatMap((semana) =>
  semana.dias.flatMap((dia) => dia.missoes)
);

const missoesPorId = new Map(
  missoes.map((missao) => [missao.id, missao])
);

// Matérias são atualizadas de forma imutável. A mesma árvore pode resolver
// centenas de registros sem reconstruir suas pastas para cada registro.
// O WeakMap libera a projeção quando a árvore antiga deixa de ser usada.
const pastasPorMateria = new WeakMap<Materia, {
  modulos: Materia["modulos"];
  assuntos: Materia["assuntos"];
  associacoes: Materia["associacoesConteudo"];
  nome: string;
  lista: ReturnType<typeof listarAssuntosUnificadosComModulo>;
}>();

function pastasDaMateria(materia: Materia) {
  const anterior = pastasPorMateria.get(materia);
  if (anterior && anterior.modulos === materia.modulos && anterior.assuntos === materia.assuntos &&
      anterior.associacoes === materia.associacoesConteudo && anterior.nome === materia.nome) return anterior.lista;
  const lista = listarAssuntosUnificadosComModulo(materia);
  pastasPorMateria.set(materia, {modulos: materia.modulos, assuntos: materia.assuntos,
    associacoes: materia.associacoesConteudo, nome: materia.nome, lista});
  return lista;
}

/**
 * Etapa 15 — fonte única para resolver qualquer referência de conteúdo.
 * IDs canônicos têm prioridade; nomes antigos e missões do plano são apenas
 * mecanismos de compatibilidade. Nenhuma tela precisa adivinhar o conteúdo.
 */
export function localizarReferenciaCanonica(
  materias: Materia[],
  entrada: EntradaReferencia
): ReferenciaCanonica | null {
  const materiaUnificada = materias.find(m => m.id === entrada.materiaId ||
    (entrada.materiaId && m.idsLegados?.includes(entrada.materiaId)) ||
    (entrada.materia && materiasEquivalentes(m.nome,entrada.materia)));
  if (materiaUnificada) {
    const lista = pastasDaMateria(materiaUnificada);
    const exata = entrada.assuntoId && lista.find(({assunto}) => assunto.id === entrada.assuntoId || assunto.idsLegados?.includes(entrada.assuntoId!));
    if (exata) return {materia:materiaUnificada,...exata};
    if (entrada.assunto) {
      const nomes = lista.filter(({assunto}) => [assunto.nome,...(assunto.nomesAlternativos ?? [])]
        .some(nome => normalizar(nome) === normalizar(entrada.assunto!)));
      if (nomes.length === 1) return {materia:materiaUnificada,...nomes[0]};
      const identidade = identificarBlocoConteudo(materiaUnificada.nome,entrada.assunto);
      if (identidade.status === "revisar") return null;
      const porIdentidade = lista.filter(({assunto}) => assunto.identidadeConteudo?.id === identidade.id);
      if (porIdentidade.length === 1) return {materia:materiaUnificada,...porIdentidade[0]};
    }
  }
  const porIds = localizarPorIds(materias, entrada);
  if (porIds) return porIds;

  if (entrada.missaoId) {
    const missao = missoesPorId.get(entrada.missaoId);
    const porMissao = missao
      ? localizarReferenciaDaMissao(materias, missao)
      : null;
    if (porMissao) return porMissao;
  }

  const materia = materias.find(
    (item) =>
      Boolean(
        entrada.materiaId &&
          (item.id === entrada.materiaId ||
            item.idsLegados?.includes(entrada.materiaId))
      ) ||
      Boolean(
        entrada.materia &&
          (
            normalizar(item.nome) === normalizar(entrada.materia) ||
            materiasEquivalentes(item.nome, entrada.materia)
          )
      )
  );

  if (materia) {
    const porNomes = localizarDentroDaMateria(materia, entrada);
    if (porNomes) return porNomes;
  }

  // Compatibilidade com versões em que Português guardava a videoaula como
  // assunto independente (ex.: "Sílaba - Parte 1"). O Plano já conhece o
  // assunto/aula canônicos e funciona como alias seguro.
  if (entrada.materia && entrada.assunto) {
    const missaoLegada = missoes.find(
      (missao) =>
        missao.tipo === "conteudo" &&
        normalizar(missao.materia) === normalizar(entrada.materia as string) &&
        normalizar(missao.assunto) === normalizar(entrada.assunto as string)
    );

    if (missaoLegada) {
      return localizarReferenciaDaMissao(materias, missaoLegada);
    }
  }

  return null;
}

export function criarDadosSessaoDaMissao(
  materias: Materia[],
  missao: MissaoPlano,
  semana: number,
  dia: number
) {
  const referencias = obterReferenciasDaMissao(missao);
  const materiaPorId = referencias.length > 0
    ? materias.find((item) => item.id === referencias[0].materiaId)
    : undefined;
  const materiaPorNome = materias.find(
    (item) => normalizar(item.nome) === normalizar(missao.materia)
  );
  const materia = materiaPorId ?? materiaPorNome;
  const localizacao = materia ? localizarConteudoDaMissao(materia, missao) : null;

  return {
    materia: materia?.nome ?? missao.materia,
    materiaId: materia?.id,
    modulo: localizacao?.modulo.nome,
    moduloId: localizacao?.modulo.id,
    assunto: localizacao?.assunto.nome ?? missao.assunto,
    assuntoId: localizacao?.assunto.id,
    aulaId: localizacao?.aula?.id,
    tipo: tipoSessaoDaMissao(missao),
    objetivo: `Semana ${semana} — Dia ${dia} — Missão ${missao.numero}`,
    missaoId: missao.id,
    semana,
    dia,
    urlAula:
      localizacao?.aula?.url ??
      localizacao?.assunto.aulas?.find((aula) => !aula.concluida)?.url ??
      localizacao?.assunto.aula ??
      missao.urlAula,
    urlQuestoes: localizacao?.assunto.questoes ?? missao.urlQuestoes,
  };
}

/** A troca de conteúdo é explícita. Os IDs antigos teriam prioridade sobre os nomes editados. */
export function aplicarEdicaoSessao(materias: Materia[], anterior: SessaoEstudo, edicao: SessaoEstudo): SessaoEstudo {
  const materia = edicao.materia.trim();
  const assunto = edicao.assunto.trim();
  const nova = { ...edicao, materia, assunto, objetivo: edicao.objetivo?.trim(), observacao: edicao.observacao?.trim() };
  if (normalizar(materia) === normalizar(anterior.materia) && normalizar(assunto) === normalizar(anterior.assunto)) return nova;

  const ref = localizarReferenciaCanonica(materias, { materia, assunto });
  if (ref && ref.materia.id === anterior.materiaId && ref.assunto.id === anterior.assuntoId) return nova;
  return {
    ...nova,
    materia: ref?.materia.nome ?? materia, materiaId: ref?.materia.id,
    modulo: ref?.modulo.nome, moduloId: ref?.modulo.id,
    assunto: ref?.assunto.nome ?? assunto, assuntoId: ref?.assunto.id,
    aulaId: undefined, aulaNome: undefined, revisaoId: undefined,
    missaoId: undefined, semana: undefined, dia: undefined,
  };
}

export function reconciliarSessoesComConteudos(
  materias: Materia[],
  sessoes: SessaoEstudo[]
): SessaoEstudo[] {
  return sessoes.map((sessao) => {
    const referencia = localizarReferenciaCanonica(materias, sessao);
    if (!referencia) return sessao;
    if ((referencia.assunto.origensUnificadas?.length ?? 0) > 1) return sessao;

    return {
      ...sessao,
      materia: referencia.materia.nome,
      materiaId: referencia.materia.id,
      modulo: referencia.modulo.nome,
      moduloId: referencia.modulo.id,
      assunto: referencia.assunto.nome,
      assuntoId: referencia.assunto.id,
    };
  });
}

export function reconciliarQuestoesComConteudos(
  materias: Materia[],
  questoes: RegistroQuestao[]
): RegistroQuestao[] {
  return questoes.map((registro) => {
    const referencia = localizarReferenciaCanonica(materias, registro);
    if (!referencia) return registro;
    if ((referencia.assunto.origensUnificadas?.length ?? 0) > 1) return registro;

    return {
      ...registro,
      materia: referencia.materia.nome,
      materiaId: referencia.materia.id,
      modulo: referencia.modulo.nome,
      moduloId: referencia.modulo.id,
      assunto: referencia.assunto.nome,
      assuntoId: referencia.assunto.id,
    };
  });
}

export function reconciliarRevisoesComConteudos(
  materias: Materia[],
  revisoes: Revisao[]
): Revisao[] {
  const reconciliadas = revisoes.map((revisao) => {
    // Um bloco didático não deve ser reescrito como se fosse apenas uma de suas aulas.
    if (revisao.escopoGrupo) return revisao;
    const referencia = localizarReferenciaCanonica(materias, revisao);
    if (!referencia) return revisao;
    if ((referencia.assunto.origensUnificadas?.length ?? 0) > 1) return revisao;

    return {
      ...revisao,
      materia: referencia.materia.nome,
      materiaId: referencia.materia.id,
      modulo: referencia.modulo.nome,
      moduloId: referencia.modulo.id,
      assunto: referencia.assunto.nome,
      assuntoId: referencia.assunto.id,
    };
  });

  // A conciliação só atualiza REFERÊNCIAS. Nunca descarta revisões,
  // mesmo quando duas pendências têm mesmo assunto e etapa: podem ter
  // históricos, sessões, notas e datas distintas. A lista exibida usa
  // pendentesUnicasPorAssunto, mas a fonte de verdade mantém todos os IDs.
  return reconciliadas;
}

export function referenciasIguais<T>(a: T, b: T) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function localizarReferenciaDaMissao(
  materias: Materia[],
  missao: MissaoPlano
): ReferenciaCanonica | null {
  for (const referencia of obterReferenciasDaMissao(missao)) {
    const materia = materias.find((item) => item.id === referencia.materiaId);
    if (!materia) continue;
    const modulo = listarModulosDaMateria(materia).find((item) => item.id === referencia.moduloId);
    const assunto = modulo?.assuntos.find((item) => item.id === referencia.assuntoId);
    if (modulo && assunto) return { materia, modulo, assunto };
  }
  return null;
}

function localizarPorIds(
  materias: Materia[],
  entrada: EntradaReferencia
): ReferenciaCanonica | null {
  if (!entrada.materiaId || !entrada.assuntoId) return null;

  const materia = materias.find(
    (item) =>
      item.id === entrada.materiaId ||
      item.idsLegados?.includes(entrada.materiaId as string)
  );
  if (!materia) return null;

  const modulos = listarModulosDaMateria(materia);
  const assuntoAceitaId = (assunto: Assunto) =>
    assunto.id === entrada.assuntoId ||
    assunto.idsLegados?.includes(entrada.assuntoId as string);

  const moduloPreferido = entrada.moduloId
    ? modulos.find((item) => item.id === entrada.moduloId)
    : undefined;
  const modulo =
    moduloPreferido?.assuntos.some(assuntoAceitaId)
      ? moduloPreferido
      : modulos.find((item) => item.assuntos.some(assuntoAceitaId));
  const assunto = modulo?.assuntos.find(assuntoAceitaId);

  return modulo && assunto
    ? { materia, modulo, assunto }
    : null;
}

function localizarDentroDaMateria(
  materia: Materia,
  entrada: EntradaReferencia
): ReferenciaCanonica | null {
  const modulos = listarModulosDaMateria(materia);
  const candidatos = entrada.moduloId
    ? modulos.filter((item) => item.id === entrada.moduloId)
    : entrada.modulo
      ? modulos.filter(
          (item) => normalizar(item.nome) === normalizar(entrada.modulo as string)
        )
      : modulos;

  for (const modulo of candidatos.length > 0 ? candidatos : modulos) {
    const assunto = modulo.assuntos.find(
      (item) =>
        Boolean(
          entrada.assuntoId &&
            (
              item.id === entrada.assuntoId ||
              item.idsLegados?.includes(entrada.assuntoId)
            )
        ) ||
        Boolean(
          entrada.assunto &&
            (
              normalizar(item.nome) === normalizar(entrada.assunto) ||
              scoreAssociacaoAssunto(item.nome, entrada.assunto) >= 0.92
            )
        )
    );

    if (assunto) return { materia, modulo, assunto };
  }

  return null;
}

function tipoSessaoDaMissao(missao: MissaoPlano): TipoSessao {
  switch (missao.tipo) {
    case "revisao":
      return "revisao";
    case "questoes":
      return "questoes";
    case "redacao":
      return "redacao";
    case "simulado":
      return "simulado";
    case "livre":
      return "estudo";
    default:
      return "aula";
  }
}

function normalizar(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}
