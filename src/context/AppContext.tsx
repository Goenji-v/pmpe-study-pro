import TelaCarregamento from "../components/TelaCarregamento";
/* Contexto exporta Provider e hook intencionalmente no mesmo módulo. */
/* oxlint-disable react/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";

import {
  useLocalStorage,
} from "../hooks/useLocalStorage";

import {
  ehEntradaOperacionalDoPlano,
  ehMateriaOperacionalDoPlano,
  gerarMateriasDoPlano,
} from "../utils/materiasDoPlano";

import { obterReferenciasDaMissao, planoPMPE, planoPMPELegado } from "../data/planoPMPE";
import { criarPrimeiraRevisao, recuperarConclusoesRevisaoPorSessoesOrfas } from "../utils/revisoes";
import { chaveAssuntoPrincipal, reconciliarArgumentativaLegada } from "../utils/revisoesAssuntoPrincipal";
import { planejarEscopoRevisao } from "../utils/revisaoPorBloco";
import { filtrarRevisoesRegulares, mesclarRevisoesRegulares, materiaComRevisaoManual } from "../utils/revisoesRegulares";
import {
  assuntoDaTrilhaRdc,
  completarConteudosSoldadoPMPE,
  ehGradeSoldadoPMPE,
  moduloDoCatalogoSoldadoPMPE,
  vinculosDeExercicioRdc,
} from "../utils/completarConteudosSoldadoPMPE";
import { reconciliarCursosImportados } from "../utils/importacaoCurso";
import { criarConfiguracoesIniciais, criarDadosIniciaisDaConta, houveReinicioDaConta, preservarGeracaoDoReinicio, usaPlanoPadrao } from "../utils/contaInicial";
import { deveAplicarMigracaoEstruturalRemota } from "../utils/migracaoEstruturalConta";
import ArmazenamentoConta from "../components/ArmazenamentoConta/ArmazenamentoConta";
import { chaveArmazenamentoConta, criarEscopoArmazenamento } from "../services/armazenamentoConta";

import {
  atualizarAssuntoNaArvore,
  migrarMateriasParaModulos,
} from "../services/conteudos/migrarEstruturaConteudos";

import {
  encontrarAssunto,
  listarAssuntosDaMateria,
  listarModulosDaMateria,
} from "../services/conteudos/navegarConteudos";

import {
  reconciliarQuestoesComConteudos,
  reconciliarRevisoesComConteudos,
  reconciliarSessoesComConteudos,
  referenciasIguais,
} from "../services/conteudos/sincronizacaoCanonica";

import {
  useAuth,
} from "./AuthContext";
import { supabase } from "../lib/supabase";

import {
  carregarEstadoDaNuvem,
  montarEstadoNuvem,
  obterRevisaoSincronizacao,
  salvarEstadoComControleDeRevisao,
  salvarEstadoEstruturalComSeguranca,
  validarIntegridadeEstado,
  ConflitoSincronizacaoError,
  type EstadoAppNuvem,
} from "../services/sincronizacaoService";

import {
  criarBackupAutomaticoLocal,
} from "../services/seguranca/backupAutomaticoService";
import {
  arquivarBackupParaRestauracaoStaging,
  restaurarBackupHistoricoStaging,
} from "../services/seguranca/restauracaoBackupStagingService";
import {
  registrarBackupConflitoNaNuvem,
  sincronizarBackupsConflitoLocaisNaNuvem,
} from "../services/seguranca/backupConflitoNuvemService";
import {
  assinaturaConteudoSincronizacao,
  estadosEquivalentesParaSincronizacao,
} from "../utils/sincronizacaoConflito";

import {
  listarResultadosQuestoesIA,
} from "../services/resultadosQuestoesIAService";

import {
  mesclarResultadosQuestoesIANoHistorico,
  aplicarAuditoriasResultadosLocais,
} from "../utils/resultadoQuestoesIA";

import {
  limparEstadoPendenteSincronizacao,
  navegadorEstaOnline,
  obterEstadoPendenteSincronizacao,
  obterMetadadosSincronizacaoLocal,
  registrarEstadoPendenteSincronizacao,
  registrarSincronizacaoConfirmada,
  registrarTentativaPendente,
} from "../services/seguranca/protecaoSincronizacaoService";

import type {
  Assunto,
  ConfiguracoesApp,
  Materia,
  Modulo,
  QuestaoBanco,
  RegistroQuestao,
  Revisao,
  SessaoEstudo,
  Simulado,
  SimuladoGerado,
} from "../types/index";

export type StatusNuvem =
  | "carregando"
  | "sincronizado"
  | "salvando"
  | "offline"
  | "conflito"
  | "erro";

type AppContextType = {
  materias: Materia[];
  setMaterias: Dispatch<SetStateAction<Materia[]>>;

  questoes: RegistroQuestao[];
  setQuestoes: Dispatch<SetStateAction<RegistroQuestao[]>>;

  sessoes: SessaoEstudo[];
  setSessoes: Dispatch<SetStateAction<SessaoEstudo[]>>;

  revisoes: Revisao[];
  setRevisoes: Dispatch<SetStateAction<Revisao[]>>;

  simulados: Simulado[];
  setSimulados: Dispatch<SetStateAction<Simulado[]>>;

  bancoQuestoes: QuestaoBanco[];
  setBancoQuestoes: Dispatch<SetStateAction<QuestaoBanco[]>>;

  simuladosGerados: SimuladoGerado[];
  setSimuladosGerados: Dispatch<SetStateAction<SimuladoGerado[]>>;

  configuracoes: ConfiguracoesApp;
  setConfiguracoes: Dispatch<SetStateAction<ConfiguracoesApp>>;

  missoesConcluidas: string[];
  setMissoesConcluidas: Dispatch<SetStateAction<string[]>>;

  statusNuvem: StatusNuvem;
  erroNuvem: string;
  alteracoesPendentes: number;
  ultimaSincronizacao: string | null;
  sincronizarAgora: () => Promise<void>;
  excluirSessaoHistoricoSeguro: (sessaoId: string) => Promise<void>;
  resolverConflitoSincronizacao: (
    preferencia: "nuvem" | "local"
  ) => Promise<void>;
  restaurarEstadoCompleto: (estado: EstadoAppNuvem) => Promise<void>;
  restaurarBackupHistoricoSeguroStaging: (
    backupId: string | null,
    backupEstado: EstadoAppNuvem
  ) => Promise<void>;
  aplicarEstadoEstruturalSeguro: (
    estado: EstadoAppNuvem,
    motivo?: "antes_migracao_edital" | "antes_reconciliacao_estrutural"
  ) => Promise<void>;

  definirConclusaoAssunto: (
    materiaId: string,
    assuntoId: string,
    concluido: boolean,
    moduloId?: string,
    modo?: "agora" | "ja-estudado",
    preservarAulas?: boolean,
    sincronizarMissoes?: boolean
  ) => void;

  definirConclusaoAula: (
    materiaId: string,
    assuntoId: string,
    aulaId: string,
    concluida: boolean,
    moduloId?: string
  ) => void;

  importarProgressoMateria: (
    materiaId: string,
    moduloId: string,
    assuntoId: string
  ) => number;
};

const AppContext =
  createContext<AppContextType | undefined>(
    undefined
  );

type AppProviderProps = {
  children: ReactNode;
};

function clonar<T>(valor: T): T {
  if (typeof structuredClone === "function") {
    return structuredClone(valor);
  }

  return JSON.parse(JSON.stringify(valor)) as T;
}

function criarEstadoInicialDaConta(nome = ""):
  EstadoAppNuvem {
  return montarEstadoNuvem(criarDadosIniciaisDaConta(nome));
}

function reconciliarMateriasComPlano(
  materiasSalvas: Materia[],
  planoPadraoAtivo = true
): Materia[] {
  const materiasNormalizadas =
    migrarMateriasParaModulos(materiasSalvas);

  // Uma lista vazia é uma escolha válida, nunca um pedido de repor o edital.
  if (!planoPadraoAtivo || materiasNormalizadas.length === 0) return materiasNormalizadas;

  const materiasDoPlano =
    migrarMateriasParaModulos(gerarMateriasDoPlano());

  const resultado: Materia[] = [];

  materiasNormalizadas.forEach((materiaSalva) => {
    const materiaPlano = materiasDoPlano.find(
      (materia) =>
        materia.id === materiaSalva.id ||
        normalizarTexto(materia.nome) ===
          normalizarTexto(materiaSalva.nome)
    );

    if (!materiaPlano) {
      // Etapa 13: matérias criadas apenas para representar revisão, redação
      // ou tarefa livre no plano antigo deixam de poluir Conteúdos.
      if (ehMateriaOperacionalDoPlano(materiaSalva.nome) &&
          !materiaSalva.modulos?.some(modulo => moduloDoCatalogoSoldadoPMPE(modulo.id))) {
        return;
      }

      // Conteúdo personalizado que não pertence ao plano é preservado.
      resultado.push(materiaSalva);
      return;
    }

    // Português é uma trilha canônica: os módulos/aulas vêm do curso comprado.
    // Preservamos progresso, notas e materiais apenas quando a aula atual
    // corresponde a uma aula da nova trilha.
    if (normalizarTexto(materiaPlano.nome) === "portugues") {
      const assuntosSalvos = listarAssuntosDaMateria(materiaSalva);

      const modulos = listarModulosDaMateria(materiaPlano).map((moduloPlano) => ({
        ...moduloPlano,
        assuntos: moduloPlano.assuntos.map((assuntoPlano) => {
          const assuntoSalvo = assuntosSalvos.find(
            (assunto) =>
              assunto.id === assuntoPlano.id ||
              normalizarTexto(assunto.nome) === normalizarTexto(assuntoPlano.nome)
          );

          return reconciliarAssuntoPortugues(
            assuntoPlano,
            assuntoSalvo,
            assuntosSalvos
          );
        }),
      }));

      modulos.push(...(materiaSalva.modulos ?? []).filter(modulo =>
        moduloDoCatalogoSoldadoPMPE(modulo.id)
      ));

      const reconciliada = migrarMateriasParaModulos([
        {
          ...materiaPlano,
          id: materiaPlano.id,
          nome: materiaPlano.nome,
          modulos,
          assuntos: modulos.flatMap((modulo) => modulo.assuntos),
        },
      ])[0];

      if (reconciliada) {
        resultado.push(reconciliada);
      }
      return;
    }

    const assuntosCanonicos = listarAssuntosDaMateria(materiaPlano);
    const idsCanonicos = new Set(assuntosCanonicos.map((assunto) => assunto.id));
    const nomesCanonicos = new Set(
      assuntosCanonicos.map((assunto) => normalizarTexto(assunto.nome))
    );

    const usados = new Set<string>();

    let modulos = listarModulosDaMateria(materiaSalva).map((modulo) => ({
      ...modulo,
      assuntos: modulo.assuntos
        .filter(
          (assuntoSalvo) =>
            !ehEntradaOperacionalDoPlano(
              materiaSalva.nome,
              assuntoSalvo.nome
            )
        )
        .map((assuntoSalvo) => {
          const assuntoPlano = assuntosCanonicos.find(
            (assunto) =>
              assunto.id === assuntoSalvo.id ||
              normalizarTexto(assunto.nome) ===
                normalizarTexto(assuntoSalvo.nome)
          );

          if (!assuntoPlano) {
            // Assunto personalizado legítimo: mantém exatamente onde o usuário
            // colocou, desde que não seja uma tarefa operacional do plano.
            return assuntoSalvo;
          }

          usados.add(assuntoPlano.id);
          return reconciliarAssuntoCanonico(assuntoPlano, assuntoSalvo);
        }),
    }));

    const faltantes = assuntosCanonicos.filter(
      (assunto) => !usados.has(assunto.id)
    );

    if (faltantes.length > 0) {
      const moduloGeralId = listarModulosDaMateria(materiaPlano)[0]?.id;
      const indiceGeral = modulos.findIndex(
        (modulo) =>
          modulo.id === moduloGeralId ||
          normalizarTexto(modulo.nome) === "geral"
      );

      if (indiceGeral >= 0) {
        modulos = modulos.map((modulo, indice) =>
          indice === indiceGeral
            ? {
                ...modulo,
                assuntos: [
                  ...modulo.assuntos,
                  ...faltantes.map((assunto) => clonar(assunto)),
                ],
              }
            : modulo
        );
      } else {
        const moduloPlano = listarModulosDaMateria(materiaPlano)[0];
        if (moduloPlano) {
          modulos.push({
            ...moduloPlano,
            assuntos: faltantes.map((assunto) => clonar(assunto)),
          });
        }
      }
    }

    // Remove duplicidades antigas mantendo a primeira posição escolhida pelo
    // usuário. O espelho `assuntos` é reconstruído pela migração padrão.
    const vistos = new Set<string>();
    modulos = modulos.map((modulo) => ({
      ...modulo,
      assuntos: modulo.assuntos.filter((assunto) => {
        const chave = idsCanonicos.has(assunto.id)
          ? assunto.id
          : nomesCanonicos.has(normalizarTexto(assunto.nome))
            ? normalizarTexto(assunto.nome)
            : assunto.id;

        if (vistos.has(chave)) return false;
        vistos.add(chave);
        return true;
      }),
    }));

    const reconciliada = migrarMateriasParaModulos([
      {
        ...materiaPlano,
        ...materiaSalva,
        id: materiaPlano.id,
        nome: materiaPlano.nome,
        modulos,
        assuntos: modulos.flatMap((modulo) => modulo.assuntos),
      },
    ])[0];

    if (reconciliada) {
      resultado.push(reconciliada);
    }
  });

  // Garante que uma matéria/assunto canônico novo apareça também para contas
  // que já possuíam dados salvos.
  materiasDoPlano.forEach((materiaPlano) => {
    const existe = resultado.some(
      (materia) =>
        materia.id === materiaPlano.id ||
        normalizarTexto(materia.nome) === normalizarTexto(materiaPlano.nome)
    );

    if (!existe) {
      resultado.push(clonar(materiaPlano));
    }
  });

  return resultado.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

function reconciliarAssuntoCanonico(
  assuntoPlano: Assunto,
  assuntoSalvo: Assunto | undefined
): Assunto {
  if (!assuntoSalvo) {
    return clonar(assuntoPlano);
  }

  const aulas = (assuntoPlano.aulas ?? []).map((aulaPlano) => {
    const aulaSalva = assuntoSalvo.aulas?.find(
      (aula) =>
        aula.id === aulaPlano.id ||
        normalizarTexto(aula.nome) === normalizarTexto(aulaPlano.nome)
    );

    return aulaSalva
      ? {
          ...aulaPlano,
          concluida: aulaSalva.concluida,
          concluidaEm: aulaSalva.concluidaEm,
          progresso: aulaSalva.progresso,
        }
      : aulaPlano;
  });

  aulas.push(...(assuntoSalvo.aulas ?? []).filter(aula =>
    moduloDoCatalogoSoldadoPMPE(aula.id) && !aulas.some(item => item.id === aula.id)
  ));

  return {
    ...assuntoPlano,
    ...assuntoSalvo,
    id: assuntoPlano.id,
    nome: assuntoPlano.nome,
    prioridade: assuntoSalvo.prioridade ?? assuntoPlano.prioridade,
    aula: assuntoPlano.aula,
    questoes: assuntoPlano.questoes,
    aulas,
    tarefas: assuntoSalvo.tarefas ?? assuntoPlano.tarefas,
  };
}

function reconciliarAssuntoPortugues(
  assuntoPlano: Assunto,
  assuntoSalvo: Assunto | undefined,
  assuntosSalvos: Assunto[]
): Assunto {
  const aulas = (assuntoPlano.aulas ?? []).map((aulaPlano) => {
    const aulaSalva = assuntoSalvo?.aulas?.find(
      (aula) =>
        aula.id === aulaPlano.id ||
        normalizarTexto(aula.nome) === normalizarTexto(aulaPlano.nome)
    );

    // Na versão anterior cada videoaula podia estar cadastrada como um
    // assunto independente. Alguns nomes antigos não são idênticos aos nomes
    // atuais (ex.: "Sílaba - Parte 1" -> "Parte 1" e "Parte 01" -> "Parte 1").
    // O próprio Plano é a fonte mais segura de aliases porque a Etapa 14 já
    // aponta cada missão antiga para o aulaId canônico atual.
    const aliasesDoPlano = planoPMPELegado.flatMap((semana) =>
      semana.dias.flatMap((dia) =>
        dia.missoes
          .filter(
            (missao) =>
              missao.tipo === "conteudo" &&
              obterReferenciasDaMissao(missao).some(
                (referencia) =>
                  referencia.materiaId === "portugues" &&
                  referencia.aulaId === aulaPlano.id
              )
          )
          .map((missao) => normalizarTexto(missao.assunto))
      )
    );

    const assuntoLegadoDaAula = assuntosSalvos.find(
      (assunto) =>
        assunto.id === aulaPlano.id ||
        normalizarTexto(assunto.nome) === normalizarTexto(aulaPlano.nome) ||
        aliasesDoPlano.includes(normalizarTexto(assunto.nome)) ||
        Boolean(
          assunto.aula &&
          aulaPlano.url &&
          assunto.aula === aulaPlano.url
        )
    );

    return {
      ...aulaPlano,
      concluida: assuntoSalvo?.concluido
        ? true
        : aulaSalva?.concluida ?? assuntoLegadoDaAula?.concluido ?? false,
      concluidaEm:
        aulaSalva?.concluidaEm ??
        assuntoLegadoDaAula?.concluidoEm ??
        assuntoSalvo?.concluidoEm,
      progresso: aulaSalva?.progresso,
    };
  });

  const aulasDoCurso = (assuntoSalvo?.aulas ?? []).filter(aula =>
    moduloDoCatalogoSoldadoPMPE(aula.id) && !aulas.some(item => item.id === aula.id)
  );
  const aulasReconciliadas = [...aulas, ...aulasDoCurso];
  const todasAsAulasConcluidas =
    aulasReconciliadas.length > 0 && aulasReconciliadas.every((aula) => aula.concluida);

  return {
    ...assuntoPlano,
    ...(assuntoSalvo ?? {}),
    id: assuntoPlano.id,
    nome: assuntoPlano.nome,
    prioridade: assuntoSalvo?.prioridade ?? assuntoPlano.prioridade,
    aulas: aulasReconciliadas,
    tarefas: assuntoSalvo?.tarefas ?? assuntoPlano.tarefas,
    aula: aulas[0]?.url ?? assuntoPlano.aula,
    concluido: assuntoSalvo?.concluido === true || todasAsAulasConcluidas,
    concluidoEm:
      assuntoSalvo?.concluidoEm ??
      (todasAsAulasConcluidas
        ? aulasReconciliadas.map((aula) => aula.concluidaEm).filter(Boolean).sort().at(-1)
        : undefined),
  };
}

function normalizarTexto(
  texto: string
) {
  return texto
    .normalize("NFD")
    .replace(
      /[\u0300-\u036f]/g,
      ""
    )
    .trim()
    .toLowerCase()
    .replace(
      /\s+/g,
      " "
    );
}

function sincronizarMissoesDeConteudoComMaterias(
  materias: Materia[],
  atuais: string[]
) {
  const idsMissoesConteudo = new Set<string>();
  const idsConcluidos = new Set<string>();
  const atuaisSet = new Set(atuais);

  const referenciaConcluida = (
    referencia: ReturnType<typeof obterReferenciasDaMissao>[number]
  ) => {
    const materia = materias.find((item) => item.id === referencia.materiaId);
    const modulo = materia
      ? listarModulosDaMateria(materia).find((item) => item.id === referencia.moduloId)
      : undefined;
    const assunto = modulo?.assuntos.find((item) => item.id === referencia.assuntoId);
    if (!assunto) return null;

    if (referencia.aulaId) {
      const aula = assunto.aulas?.find((item) => item.id === referencia.aulaId);
      return aula ? aula.concluida : null;
    }

    return assunto.concluido;
  };

  planoPMPE.forEach((semana) => {
    semana.dias.forEach((dia) => {
      dia.missoes.forEach((missao) => {
        if (missao.tipo !== "conteudo") return;

        idsMissoesConteudo.add(missao.id);
        const referencias = obterReferenciasDaMissao(missao);
        if (referencias.length === 0) {
          if (atuaisSet.has(missao.id)) idsConcluidos.add(missao.id);
          return;
        }

        const estados = referencias.map(referenciaConcluida);
        if (estados.some((estado) => estado === null)) {
          if (atuaisSet.has(missao.id)) idsConcluidos.add(missao.id);
          return;
        }

        if (estados.every(Boolean)) idsConcluidos.add(missao.id);
      });
    });
  });

  const operacionais = atuais.filter((id) => !idsMissoesConteudo.has(id));
  return Array.from(new Set([...operacionais, ...Array.from(idsConcluidos)]));
}

function sincronizarMissoesRuntimeComMaterias(
  materias: Materia[],
  atuais: string[]
) {
  const idsConcluidos = new Set<string>();

  materias.forEach((materia) => {
    listarModulosDaMateria(materia).forEach((modulo) => {
      modulo.assuntos.forEach((assunto) => {
        if (!assunto.concluido) return;
        idsConcluidos.add(`conteudo-${materia.id}-${assunto.id}`);
      });
    });
  });

  const operacionais = atuais.filter((id) => !id.startsWith("conteudo-"));
  return Array.from(new Set([...operacionais, ...idsConcluidos]));
}

/**
 * Recupera progresso de Português gravado por versões anteriores antes de
 * recalcular as missões pela árvore canônica. A regra é intencionalmente
 * conservadora: só usa evidências fortes já existentes no histórico.
 *
 * Fontes aceitas:
 * - missão de Português já concluída;
 * - sessão vinculada a uma missão de Português;
 * - revisão de Português (uma revisão só existia após conclusão).
 *
 * Isso impede a Etapa 14 de transformar "histórico não reconhecido" em
 * "não concluído" e depois sobrescrever esse estado na nuvem.
 */
function recuperarHistoricoPortugues(
  materias: Materia[],
  missoesConcluidas: string[],
  sessoes: SessaoEstudo[],
  revisoes: Revisao[]
): Materia[] {
  const portugues = materias.find(
    (materia) => normalizarTexto(materia.nome) === "portugues"
  );

  if (!portugues) return materias;

  const aulasConcluidas = new Set<string>();
  const assuntosConcluidos = new Set<string>();
  const concluidaEmPorAula = new Map<string, string>();
  const concluidaEmPorAssunto = new Map<string, string>();
  const idsConcluidos = new Set(missoesConcluidas);

  const missoesPortugues = planoPMPELegado.flatMap((semana) =>
    semana.dias.flatMap((dia) =>
      dia.missoes.filter(
        (missao) =>
          missao.tipo === "conteudo" &&
          obterReferenciasDaMissao(missao).some(
            (referencia) => referencia.materiaId === portugues.id
          )
      )
    )
  );

  const missoesPorId = new Map(
    missoesPortugues.map((missao) => [missao.id, missao])
  );

  function registrarMissao(missaoId: string, data?: string) {
    const missao = missoesPorId.get(missaoId);
    if (!missao) return;

    obterReferenciasDaMissao(missao).forEach((referencia) => {
      if (referencia.aulaId) {
        aulasConcluidas.add(referencia.aulaId);
        if (data && !concluidaEmPorAula.has(referencia.aulaId)) {
          concluidaEmPorAula.set(referencia.aulaId, data);
        }
      } else {
        assuntosConcluidos.add(referencia.assuntoId);
        if (data && !concluidaEmPorAssunto.has(referencia.assuntoId)) {
          concluidaEmPorAssunto.set(referencia.assuntoId, data);
        }
      }
    });
  }

  idsConcluidos.forEach((id) => registrarMissao(id));

  sessoes.forEach((sessao) => {
    if (normalizarTexto(sessao.materia) !== "portugues") return;

    if (sessao.missaoId) {
      registrarMissao(
        sessao.missaoId,
        sessao.finalizadaEm ?? sessao.data
      );
      return;
    }

    // Compatibilidade com sessões antigas que não possuíam missaoId.
    const nomeAssunto = normalizarTexto(sessao.assunto);
    const missao = missoesPortugues.find(
      (item) => normalizarTexto(item.assunto) === nomeAssunto
    );
    if (missao) {
      registrarMissao(missao.id, sessao.finalizadaEm ?? sessao.data);
    }
  });

  revisoes.forEach((revisao) => {
    if (normalizarTexto(revisao.materia) !== "portugues") return;

    const data = revisao.dataCriacao || revisao.dataConclusao;
    const assuntoCanonico = listarAssuntosDaMateria(portugues).find(
      (assunto) =>
        assunto.id === revisao.assuntoId ||
        normalizarTexto(assunto.nome) === normalizarTexto(revisao.assunto)
    );

    if (assuntoCanonico) {
      assuntosConcluidos.add(assuntoCanonico.id);
      if (data && !concluidaEmPorAssunto.has(assuntoCanonico.id)) {
        concluidaEmPorAssunto.set(assuntoCanonico.id, data);
      }
      return;
    }

    const nomeRevisao = normalizarTexto(revisao.assunto);
    const missao = missoesPortugues.find(
      (item) => normalizarTexto(item.assunto) === nomeRevisao
    );
    if (missao) registrarMissao(missao.id, data);
  });

  if (aulasConcluidas.size === 0 && assuntosConcluidos.size === 0) {
    return materias;
  }

  let alterou = false;

  const atualizadas = materias.map((materia) => {
    if (materia.id !== portugues.id) return materia;

    const modulos = listarModulosDaMateria(materia).map((modulo) => ({
      ...modulo,
      assuntos: modulo.assuntos.map((assunto) => {
        const assuntoTinhaEvidencia = assuntosConcluidos.has(assunto.id);
        const aulas = (assunto.aulas ?? []).map((aula) => {
          const deveConcluir =
            aula.concluida ||
            assuntoTinhaEvidencia ||
            aulasConcluidas.has(aula.id);

          if (deveConcluir && !aula.concluida) alterou = true;

          return deveConcluir
            ? {
                ...aula,
                concluida: true,
                concluidaEm:
                  aula.concluidaEm ??
                  concluidaEmPorAula.get(aula.id) ??
                  concluidaEmPorAssunto.get(assunto.id) ??
                  new Date().toISOString(),
              }
            : aula;
        });

        const todasAsAulasConcluidas =
          aulas.length > 0 && aulas.every((aula) => aula.concluida);
        const deveConcluirAssunto =
          assunto.concluido || assuntoTinhaEvidencia || todasAsAulasConcluidas;

        if (deveConcluirAssunto && !assunto.concluido) alterou = true;

        return {
          ...assunto,
          aulas,
          concluido: deveConcluirAssunto,
          conclusaoOrigem: deveConcluirAssunto
            ? (assunto.conclusaoOrigem ?? "importado")
            : assunto.conclusaoOrigem,
          concluidoEm: deveConcluirAssunto
            ? (
                assunto.concluidoEm ??
                concluidaEmPorAssunto.get(assunto.id) ??
                aulas
                  .map((aula) => aula.concluidaEm)
                  .filter((data): data is string => Boolean(data))
                  .sort()
                  .at(-1) ??
                new Date().toISOString()
              )
            : assunto.concluidoEm,
        };
      }),
    }));

    return {
      ...materia,
      modulos,
      assuntos: modulos.flatMap((modulo) => modulo.assuntos),
    };
  });

  return alterou ? atualizadas : materias;
}

function mesmosIds(a: string[], b: string[]) {
  if (a.length !== b.length) return false;
  const conjunto = new Set(a);
  return b.every((id) => conjunto.has(id));
}

function reconciliarEstadoComConteudos(
  estado: EstadoAppNuvem
): EstadoAppNuvem {
  const estadoCursos = reconciliarCursosImportados(estado);
  // Reapply imports after the canonical syllabus so same-label lessons survive.
  const materiasBase = completarConteudosSoldadoPMPE(
    reconciliarCursosImportados({
      ...estadoCursos,
      materias: reconciliarMateriasComPlano(estadoCursos.materias, usaPlanoPadrao(estadoCursos.configuracoes)),
    }).materias,
    estadoCursos.configuracoes
  );
  const materias = usaPlanoPadrao(estadoCursos.configuracoes) ? recuperarHistoricoPortugues(
    materiasBase,
    estado.missoesConcluidas,
    estado.sessoes,
    estado.revisoes
  ) : materiasBase;
  const sessoes = reconciliarSessoesComConteudos(materias, estado.sessoes);
  const questoes = reconciliarQuestoesComConteudos(materias, estado.questoes);
  const revisoes = reconciliarRevisoesComConteudos(materias, estado.revisoes);
  const missoesConcluidas = usaPlanoPadrao(estadoCursos.configuracoes)
    ? sincronizarMissoesDeConteudoComMaterias(
        materias,
        estado.missoesConcluidas
      )
    : sincronizarMissoesRuntimeComMaterias(
        materias,
        estado.missoesConcluidas
      );

  return {
    ...estadoCursos,
    materias,
    sessoes,
    questoes,
    revisoes,
    missoesConcluidas,
  };
}

function chaveDaConta(
  userId: string,
  nome: string
) {
  return `pmpe:${userId}:${nome}`;
}

export function AppProvider({ children }: AppProviderProps) {
  const { usuario } = useAuth();
  return <EstadoDaConta key={usuario?.id ?? "sem-usuario"}>{children}</EstadoDaConta>;
}

function EstadoDaConta({
  children,
}: AppProviderProps) {
  const { usuario } = useAuth();
  const usuarioId = usuario?.id;

  const userId =
    usuarioId ?? "sem-usuario";

  const nomeCadastro = typeof usuario?.user_metadata?.nome === "string" ? usuario.user_metadata.nome : "";
  const [configuracoes, setConfiguracoes] = useLocalStorage<ConfiguracoesApp>(
    chaveDaConta(userId, "configuracoes"), criarConfiguracoesIniciais(nomeCadastro)
  );

  const [materias, setMaterias] =
    useLocalStorage<Materia[]>(
      chaveDaConta(userId, "materias"),
      []
    );

  useEffect(() => {
    const reconciliadas = completarConteudosSoldadoPMPE(
      reconciliarMateriasComPlano(materias, usaPlanoPadrao(configuracoes)),
      configuracoes
    );

    if (
      JSON.stringify(reconciliadas) !==
      JSON.stringify(materias)
    ) {
      setMaterias(reconciliadas);
    }
  }, [materias, setMaterias, configuracoes]);

  const [questoes, setQuestoes] =
    useLocalStorage<RegistroQuestao[]>(
      chaveDaConta(userId, "questoes"),
      []
    );

  const [sessoes, setSessoes] =
    useLocalStorage<SessaoEstudo[]>(
      chaveDaConta(userId, "sessoes"),
      []
    );

  const [revisoes, setRevisoes] =
    useLocalStorage<Revisao[]>(
      chaveDaConta(userId, "revisoes"),
      []
    );

  // Projeção segura: o histórico de simulado permanece íntegro na nuvem,
  // mas não é exibido, reagendado nem usado como revisão comum.
  const revisoesRegulares = useMemo(
    () => filtrarRevisoesRegulares(revisoes),
    [revisoes]
  );
  const setRevisoesRegulares = useCallback<Dispatch<SetStateAction<Revisao[]>>>(
    (proxima) => {
      setRevisoes((anteriores) => {
        const visiveis = filtrarRevisoesRegulares(anteriores);
        const atualizadas = typeof proxima === "function" ? proxima(visiveis) : proxima;
        return mesclarRevisoesRegulares(anteriores, atualizadas);
      });
    },
    [setRevisoes]
  );

  const [simulados, setSimulados] =
    useLocalStorage<Simulado[]>(
      chaveDaConta(userId, "simulados"),
      []
    );

  const [bancoQuestoes, setBancoQuestoes] =
    useLocalStorage<QuestaoBanco[]>(
      chaveDaConta(userId, "banco-questoes"),
      []
    );

  const [
    simuladosGerados,
    setSimuladosGerados,
  ] = useLocalStorage<SimuladoGerado[]>(
    chaveDaConta(userId, "simulados-gerados"),
    []
  );

  const [
    missoesConcluidas,
    setMissoesConcluidas,
  ] = useLocalStorage<string[]>(
    chaveDaConta(userId, "missoes-concluidas"),
    []
  );

  // Etapa 15: sessões, questões e revisões antigas passam a apontar para os
  // mesmos IDs canônicos de Conteúdos. Isso também corrige nomes legados de
  // Português sem apagar histórico concluído.
  useEffect(() => {
    const sessoesCanonicas = reconciliarSessoesComConteudos(materias, sessoes);
    const questoesCanonicas = reconciliarQuestoesComConteudos(materias, questoes);
    const revisoesCanonicas = reconciliarArgumentativaLegada(reconciliarRevisoesComConteudos(materias, revisoes));

    if (!referenciasIguais(sessoes, sessoesCanonicas)) {
      setSessoes(sessoesCanonicas);
    }
    if (!referenciasIguais(questoes, questoesCanonicas)) {
      setQuestoes(questoesCanonicas);
    }
    if (!referenciasIguais(revisoes, revisoesCanonicas)) {
      setRevisoes(revisoesCanonicas);
    }
  }, [
    materias,
    sessoes,
    questoes,
    revisoes,
    setSessoes,
    setQuestoes,
    setRevisoes,
  ]);

  // Etapa 14.1: antes de derivar as missões pela árvore canônica, recupera
  // qualquer evidência de progresso de Português gravada por versões antigas.
  // A recuperação roda primeiro e, se alterar a árvore, a sincronização das
  // missões só acontece no render seguinte. Assim nenhum histórico antigo é
  // apagado antes de ser convertido para aula/assunto canônico.
  useEffect(() => {
    if (configuracoes.planoPadraoAtivo === false) {
      setMissoesConcluidas((anteriores) => {
        const sincronizadas = sincronizarMissoesRuntimeComMaterias(
          materias,
          anteriores
        );

        return mesmosIds(anteriores, sincronizadas)
          ? anteriores
          : sincronizadas;
      });
      return;
    }

    const recuperadas = recuperarHistoricoPortugues(
      materias,
      missoesConcluidas,
      sessoes,
      revisoes
    );

    if (recuperadas !== materias) {
      setMaterias(recuperadas);
      return;
    }

    setMissoesConcluidas((anteriores) => {
      const sincronizadas = sincronizarMissoesDeConteudoComMaterias(
        materias,
        anteriores
      );

      return mesmosIds(anteriores, sincronizadas)
        ? anteriores
        : sincronizadas;
    });
  }, [
    materias,
    missoesConcluidas,
    sessoes,
    revisoes,
    setMaterias,
    setMissoesConcluidas,
    configuracoes.planoPadraoAtivo,
  ]);

  useEffect(() => {
    // Espelho legado: o valor principal já é protegido pelo hook da conta.
    // Falta de espaço neste cache não pode interromper a interface.
    try {
      localStorage.setItem(
        chaveArmazenamentoConta("pmpe_plano_missoes_concluidas", criarEscopoArmazenamento(userId, configuracoes)),
        JSON.stringify(missoesConcluidas)
      );
    } catch { /* A cópia canônica e a fila de sincronização são preservadas. */ }

    window.dispatchEvent(new Event("pmpe-plano-atualizado"));
  }, [missoesConcluidas, userId, configuracoes]);

  const [
    statusNuvem,
    setStatusNuvem,
  ] = useState<StatusNuvem>(
    usuario ? "carregando" : "sincronizado"
  );

  const [erroNuvem, setErroNuvem] =
    useState("");

  const [alteracoesPendentes, setAlteracoesPendentes] =
    useState(0);

  const [ultimaSincronizacao, setUltimaSincronizacao] =
    useState<string | null>(null);

  const nuvemInicializadaRef =
    useRef(false);

  const hidratandoRef =
    useRef(false);

  const timerSalvarRef =
    useRef<ReturnType<typeof setTimeout> | null>(
      null
    );

  const ultimoEstadoSalvoRef =
    useRef("");

  const revisaoBaseRef = useRef(0);
  const conflitoRef = useRef(false);

  // A importação do histórico de questões IA deve acontecer apenas uma vez
  // quando a conta entra no estado sincronizado. Antes ela era disparada
  // novamente após cada autosave bem-sucedido (salvando -> sincronizado) e,
  // ao reconciliar o histórico, podia alterar o estado outra vez e iniciar um
  // novo autosave em sequência.
  // Recupera conclusões confirmadas assim que a nuvem termina de hidratar.
  // Desempenho, Histórico e Revisões passam a ler o mesmo estado, sem
  // depender de o aluno visitar a página de Revisões primeiro.
  useEffect(() => {
    if (!usuarioId || statusNuvem !== "sincronizado" || !nuvemInicializadaRef.current || hidratandoRef.current) {
      return;
    }
    const recuperacao = recuperarConclusoesRevisaoPorSessoesOrfas({
      revisoes,
      sessoes,
      limiteDiario: configuracoes.metaRevisoesDiaria,
    });
    if (recuperacao.recuperadas.length === 0) return;
    // Atualização funcional protege contra alterações ocorridas desde a leitura.
    setRevisoes((anteriores) =>
      recuperarConclusoesRevisaoPorSessoesOrfas({
        revisoes: anteriores,
        sessoes,
        limiteDiario: configuracoes.metaRevisoesDiaria,
      }).revisoes
    );
  }, [usuarioId, statusNuvem, revisoes, sessoes, configuracoes.metaRevisoesDiaria, setRevisoes]);

  const importacaoInicialResultadosIARef =
    useRef<string | null>(null);

  // Todas as operações de sincronização desta aba passam pela mesma fila.
  // Isso impede dois autosaves (ou um autosave + sincronização manual) de
  // lerem a mesma revisão e tentarem gravar simultaneamente.
  const filaOperacoesNuvemRef =
    useRef<Promise<void>>(Promise.resolve());

  function executarOperacaoNuvemSerializada<T>(
    operacao: () => Promise<T>
  ): Promise<T> {
    const anterior =
      filaOperacoesNuvemRef.current.catch(
        () => undefined
      );

    const atual = anterior.then(
      () => operacao()
    );

    filaOperacoesNuvemRef.current =
      atual.then(
        () => undefined,
        () => undefined
      );

    return atual;
  }

  const dadosAtuaisRef = useRef({
    materias,
    questoes,
    sessoes,
    revisoes,
    simulados,
    bancoQuestoes,
    simuladosGerados,
    configuracoes,
    missoesConcluidas,
  });

  useEffect(() => {
    dadosAtuaisRef.current = {
      materias,
      questoes,
      sessoes,
      revisoes,
      simulados,
      bancoQuestoes,
      simuladosGerados,
      configuracoes,
      missoesConcluidas,
    };
  }, [
    materias,
    questoes,
    sessoes,
    revisoes,
    simulados,
    bancoQuestoes,
    simuladosGerados,
    configuracoes,
    missoesConcluidas,
  ]);


  useEffect(() => {
    if (userId === "sem-usuario" || statusNuvem !== "sincronizado") {
      return;
    }

    let ativo = true;

    async function importarTentativasIA() {
      try {
        const resultados = await listarResultadosQuestoesIA();
        if (!ativo) return;

        try {
          const chave = chaveArmazenamentoConta("pmpe_resultados_simulados_ia", criarEscopoArmazenamento(userId, dadosAtuaisRef.current.configuracoes));
          const locais: unknown = JSON.parse(localStorage.getItem(chave) || "[]");
          if (Array.isArray(locais)) {
            const atualizados = aplicarAuditoriasResultadosLocais(locais, resultados);
            if (atualizados !== locais) {
              localStorage.setItem(chave, JSON.stringify(atualizados));
              window.dispatchEvent(new Event("pmpe-simulado-ia-finalizado"));
            }
          }
        } catch (erro) {
          console.error("Não foi possível atualizar o cache da tentativa revisada:", erro);
        }

        setQuestoes((anteriores) =>
          mesclarResultadosQuestoesIANoHistorico({
            questoes: anteriores,
            simulados: [],
            resultados,
          }).questoes
        );

        setSimulados((anteriores) =>
          mesclarResultadosQuestoesIANoHistorico({
            questoes: [],
            simulados: anteriores,
            resultados,
          }).simulados
        );
      } catch (erro) {
        console.error(
          "Erro ao reconciliar tentativas de questões IA:",
          erro
        );
      }
    }

    function aoSalvarResultadoIA() {
      void importarTentativasIA();
    }

    if (
      importacaoInicialResultadosIARef.current !== userId
    ) {
      importacaoInicialResultadosIARef.current = userId;
      void importarTentativasIA();
    }

    window.addEventListener(
      "pmpe-resultado-questoes-ia-salvo",
      aoSalvarResultadoIA
    );

    return () => {
      ativo = false;
      window.removeEventListener(
        "pmpe-resultado-questoes-ia-salvo",
        aoSalvarResultadoIA
      );
    };
  }, [
    userId,
    statusNuvem,
    setQuestoes,
    setSimulados,
  ]);

  const aplicarEstadoDaNuvem =
    useCallback(
      (
        estado: EstadoAppNuvem
      ) => {
        hidratandoRef.current = true;

        const estadoReconciliado =
          reconciliarEstadoComConteudos(estado);

        setMaterias(estadoReconciliado.materias);
        setQuestoes(estadoReconciliado.questoes);
        setSessoes(estadoReconciliado.sessoes);
        setRevisoes(estadoReconciliado.revisoes);
        setSimulados(estadoReconciliado.simulados);
        setBancoQuestoes(estadoReconciliado.bancoQuestoes);
        setSimuladosGerados(estadoReconciliado.simuladosGerados);
        setConfiguracoes(estadoReconciliado.configuracoes);
        setMissoesConcluidas(estadoReconciliado.missoesConcluidas);

        ultimoEstadoSalvoRef.current =
          assinaturaEstado(
            estadoReconciliado
          );

        window.setTimeout(() => {
          hidratandoRef.current = false;
        }, 0);
      },
      [
        setMaterias,
        setQuestoes,
        setSessoes,
        setRevisoes,
        setSimulados,
        setBancoQuestoes,
        setSimuladosGerados,
        setConfiguracoes,
        setMissoesConcluidas,
      ]
    );

  function confirmarSincronizacaoLocal(
    idDaConta: string,
    estado: EstadoAppNuvem
  ) {
    revisaoBaseRef.current = obterRevisaoSincronizacao(estado);
    conflitoRef.current = false;
    registrarSincronizacaoConfirmada(idDaConta, estado);
    limparEstadoPendenteSincronizacao(idDaConta);
    setAlteracoesPendentes(0);
    setUltimaSincronizacao(
      estado.atualizadoEm ?? estado.salvoEm
    );
    setErroNuvem("");
    setStatusNuvem("sincronizado");
    ultimoEstadoSalvoRef.current = assinaturaEstado(estado);

    window.dispatchEvent(
      new Event(
        "pmpe-nuvem-sincronizada"
      )
    );
  }

  function marcarConflito(
    erro: ConflitoSincronizacaoError
  ) {
    conflitoRef.current = true;
    setAlteracoesPendentes(1);
    setErroNuvem(erro.message);
    setStatusNuvem("conflito");
  }

  async function tentarResolverConflitoEquivalente(
    idDaConta: string,
    estadoLocal?: EstadoAppNuvem
  ) {
    const pendente =
      obterEstadoPendenteSincronizacao(idDaConta);
    const local =
      pendente?.estado ??
      estadoLocal ??
      montarEstadoNuvem(dadosAtuaisRef.current);
    const nuvem =
      await carregarEstadoDaNuvem(idDaConta);

    if (
      !nuvem ||
      !estadosEquivalentesParaSincronizacao(
        local,
        nuvem
      )
    ) {
      return false;
    }

    aplicarEstadoDaNuvem(nuvem);
    confirmarSincronizacaoLocal(
      idDaConta,
      nuvem
    );
    return true;
  }

  useEffect(() => {
    if (!usuarioId) {
      nuvemInicializadaRef.current = false;
      hidratandoRef.current = false;
      ultimoEstadoSalvoRef.current = "";
      revisaoBaseRef.current = 0;
      conflitoRef.current = false;
      importacaoInicialResultadosIARef.current = null;
      setErroNuvem("");
      setAlteracoesPendentes(0);
      setUltimaSincronizacao(null);
      setStatusNuvem("sincronizado");
      return;
    }

    const idDaConta = usuarioId;
    let ativo = true;

    void sincronizarBackupsConflitoLocaisNaNuvem(
      idDaConta
    ).catch((erroBackup) => {
      console.error(
        "Falha ao preservar backups locais de conflito no Supabase:",
        erroBackup
      );
    });

    async function iniciarNuvem() {
      const metadadosLocais =
        obterMetadadosSincronizacaoLocal(idDaConta);
      revisaoBaseRef.current =
        metadadosLocais.ultimaRevisaoConfirmada;
      setUltimaSincronizacao(
        metadadosLocais.ultimaSincronizacaoEm
      );

      const pendenteLocal =
        obterEstadoPendenteSincronizacao(idDaConta);

      if (pendenteLocal) {
        setAlteracoesPendentes(1);
      }

      if (!navegadorEstaOnline()) {
        nuvemInicializadaRef.current = true;
        setStatusNuvem("offline");
        setErroNuvem(
          "Sem conexão. As alterações continuarão salvas neste aparelho e serão sincronizadas quando a internet voltar."
        );
        return;
      }

      try {
        nuvemInicializadaRef.current = false;
        setStatusNuvem("carregando");
        setErroNuvem("");

        const estadoNuvem =
          await carregarEstadoDaNuvem(
            idDaConta
          );

        if (!ativo) return;

        // Uma limpeza solicitada pelo titular prevalece sobre cópias offline antigas.
        // Conflitos comuns continuam protegidos pelo controle de revisão existente.
        if (estadoNuvem && houveReinicioDaConta(
          pendenteLocal?.estado.configuracoes ?? dadosAtuaisRef.current.configuracoes,
          estadoNuvem.configuracoes
        )) {
          aplicarEstadoDaNuvem(estadoNuvem);
          confirmarSincronizacaoLocal(idDaConta, estadoNuvem);
          nuvemInicializadaRef.current = true;
          return;
        }

        // Uma migração estrutural confirmada (ex.: edital novo) também precisa
        // prevalecer sobre um cache antigo. Antes de substituir o aparelho,
        // preservamos a cópia local no Supabase para que nenhum progresso
        // offline fique irrecuperável.
        const estadoLocalAntesDaMigracao =
          pendenteLocal?.estado ??
          montarEstadoNuvem(dadosAtuaisRef.current);

        if (
          estadoNuvem &&
          deveAplicarMigracaoEstruturalRemota(
            estadoLocalAntesDaMigracao,
            estadoNuvem
          )
        ) {
          try {
            criarBackupAutomaticoLocal(
              idDaConta,
              estadoLocalAntesDaMigracao,
              "antes_resolucao_conflito"
            );
          } catch (erroBackupLocal) {
            console.warn(
              "Backup local pré-hidratação da migração indisponível; preservando no Supabase:",
              erroBackupLocal
            );
          }

          await registrarBackupConflitoNaNuvem({
            usuarioId: idDaConta,
            estadoLocal: estadoLocalAntesDaMigracao,
            estadoNuvem,
          });

          if (!ativo) return;

          aplicarEstadoDaNuvem(estadoNuvem);
          confirmarSincronizacaoLocal(idDaConta, estadoNuvem);
          nuvemInicializadaRef.current = true;
          return;
        }

        // Se havia trabalho offline, ele é enviado primeiro. Isso impede que
        // uma carga da nuvem apague silenciosamente o estado local pendente.
        if (pendenteLocal) {
          const revisaoNuvem = obterRevisaoSincronizacao(estadoNuvem);

          if (
            estadoNuvem &&
            revisaoNuvem !== pendenteLocal.baseRevision
          ) {
            if (
              estadosEquivalentesParaSincronizacao(
                pendenteLocal.estado,
                estadoNuvem
              )
            ) {
              aplicarEstadoDaNuvem(estadoNuvem);
              confirmarSincronizacaoLocal(
                idDaConta,
                estadoNuvem
              );
              nuvemInicializadaRef.current = true;
              return;
            }

            marcarConflito(
              new ConflitoSincronizacaoError(
                revisaoNuvem,
                pendenteLocal.baseRevision
              )
            );
            revisaoBaseRef.current = pendenteLocal.baseRevision;
            nuvemInicializadaRef.current = true;
            return;
          }

          const salvo =
            await salvarEstadoComControleDeRevisao(
              idDaConta,
              pendenteLocal.estado,
              pendenteLocal.baseRevision
            );

          if (!ativo) return;

          aplicarEstadoDaNuvem(salvo);
          confirmarSincronizacaoLocal(idDaConta, salvo);
          nuvemInicializadaRef.current = true;
          return;
        }

        if (estadoNuvem) {
          const estadoReconciliado =
            reconciliarEstadoComConteudos(estadoNuvem);

          const estruturaMudou =
            assinaturaEstado(estadoReconciliado) !==
            assinaturaEstado(estadoNuvem);

          let estadoFinal = estadoReconciliado;

          // Mudança estrutural intencional também avança a revisão. Assim um
          // segundo aparelho antigo não consegue salvar por cima dela depois.
          if (estruturaMudou) {
            const agora = new Date().toISOString();
            estadoFinal = {
              ...estadoReconciliado,
              syncRevision: obterRevisaoSincronizacao(estadoNuvem) + 1,
              atualizadoEm: agora,
              salvoEm: agora,
            };

            await salvarEstadoEstruturalComSeguranca(
              idDaConta,
              estadoNuvem,
              estadoFinal
            );
          }

          if (!ativo) return;

          aplicarEstadoDaNuvem(estadoFinal);
          confirmarSincronizacaoLocal(idDaConta, estadoFinal);
        } else {
          const agora = new Date().toISOString();
          const estadoInicial = {
            ...criarEstadoInicialDaConta(nomeCadastro),
            syncRevision: 1,
            atualizadoEm: agora,
            salvoEm: agora,
          };

          // Conta criada em outra sessão após a consulta inicial:
          // CAS com revisão zero impede sobrescrever aquele estado.
          const inicialConfirmado = await salvarEstadoComControleDeRevisao(
            idDaConta,
            estadoInicial,
            0
          );

          if (!ativo) return;

          aplicarEstadoDaNuvem(inicialConfirmado);
          confirmarSincronizacaoLocal(idDaConta, inicialConfirmado);
        }

        nuvemInicializadaRef.current = true;
      } catch (erro) {
        if (!ativo) return;

        if (erro instanceof ConflitoSincronizacaoError) {
          marcarConflito(erro);
          nuvemInicializadaRef.current = true;
          return;
        }

        const mensagem =
          obterMensagemErro(
            erro,
            "Erro desconhecido na sincronização."
          );

        console.error(
          "Erro ao iniciar nuvem:",
          erro
        );

        // Em falha de rede o estado local continua utilizável e poderá entrar
        // na fila assim que o usuário fizer uma alteração.
        setErroNuvem(mensagem);
        setStatusNuvem(
          navegadorEstaOnline() ? "erro" : "offline"
        );
        nuvemInicializadaRef.current = true;
      }
    }

    void iniciarNuvem();

    return () => {
      ativo = false;

      if (timerSalvarRef.current) {
        clearTimeout(
          timerSalvarRef.current
        );
        timerSalvarRef.current = null;
      }
    };
  }, [
    usuarioId,
    nomeCadastro,
    aplicarEstadoDaNuvem,
  ]);

  const estadoAtual =
    useMemo(
      () =>
        montarEstadoNuvem({
          materias,
          questoes,
          sessoes,
          revisoes,
          simulados,
          bancoQuestoes,
          simuladosGerados,
          configuracoes,
          missoesConcluidas,
        }),
      [
        materias,
        questoes,
        sessoes,
        revisoes,
        simulados,
        bancoQuestoes,
        simuladosGerados,
        configuracoes,
        missoesConcluidas,
      ]
    );

  useEffect(() => {
    if (
      !usuarioId ||
      !nuvemInicializadaRef.current ||
      hidratandoRef.current
    ) {
      return;
    }

    const assinatura =
      assinaturaEstado(
        estadoAtual
      );

    if (
      assinatura ===
      ultimoEstadoSalvoRef.current
    ) {
      return;
    }

    try {
      registrarEstadoPendenteSincronizacao(
        usuarioId,
        estadoAtual,
        revisaoBaseRef.current
      );
      setAlteracoesPendentes(1);
    } catch (erroFila) {
      const mensagem = obterMensagemErro(
        erroFila,
        "Não foi possível criar a cópia local da alteração pendente."
      );
      setErroNuvem(mensagem);
      setStatusNuvem("erro");
      return;
    }

    if (!navegadorEstaOnline()) {
      setStatusNuvem("offline");
      setErroNuvem(
        "Sem conexão. Alteração guardada neste aparelho e aguardando sincronização."
      );
      return;
    }

    if (conflitoRef.current) {
      setStatusNuvem("conflito");
      return;
    }

    if (timerSalvarRef.current) {
      clearTimeout(
        timerSalvarRef.current
      );
    }

    setStatusNuvem("salvando");

    const idDaConta = usuarioId;

    timerSalvarRef.current =
      setTimeout(() => {
        void salvarAlteracao(
          idDaConta,
          estadoAtual,
          assinatura
        );
      }, 1200);

    return () => {
      if (timerSalvarRef.current) {
        clearTimeout(
          timerSalvarRef.current
        );
        timerSalvarRef.current = null;
      }
    };
    // salvarAlteracao lê as refs/estado de sincronização no momento da
    // execução; o autosave deve reagir somente ao estado serializado e à conta.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [
    estadoAtual,
    usuarioId,
  ]);

  async function salvarAlteracao(
    idDaConta: string,
    estado: EstadoAppNuvem,
    assinatura: string
  ) {
    return executarOperacaoNuvemSerializada(
      async () => {
        try {
          if (conflitoRef.current) {
            setStatusNuvem("conflito");
            return;
          }

          setStatusNuvem("salvando");

          // A revisão é lida somente quando esta operação chega à frente da
          // fila. Assim um save que ficou aguardando usa a revisão confirmada
          // pelo save anterior, em vez de reutilizar uma revisão antiga.
          const revisaoBase =
            revisaoBaseRef.current;

          registrarEstadoPendenteSincronizacao(
            idDaConta,
            estado,
            revisaoBase
          );
          registrarTentativaPendente(idDaConta);

          const salvo =
            await salvarEstadoComControleDeRevisao(
              idDaConta,
              estado,
              revisaoBase
            );

          ultimoEstadoSalvoRef.current =
            assinatura;

          confirmarSincronizacaoLocal(
            idDaConta,
            salvo
          );
        } catch (erro) {
          if (
            erro instanceof
            ConflitoSincronizacaoError
          ) {
            try {
              if (
                await tentarResolverConflitoEquivalente(
                  idDaConta,
                  estado
                )
              ) {
                return;
              }
            } catch (erroComparacao) {
              console.error(
                "Falha ao comparar conflito equivalente:",
                erroComparacao
              );
            }

            marcarConflito(erro);
            return;
          }

          const mensagem =
            obterMensagemErro(
              erro,
              "Erro ao salvar na nuvem."
            );

          console.error(
            "Erro ao salvar na nuvem:",
            erro
          );

          setErroNuvem(mensagem);
          setStatusNuvem(
            navegadorEstaOnline()
              ? "erro"
              : "offline"
          );
          setAlteracoesPendentes(1);
        }
      }
    );
  }

  async function sincronizarAgora() {
    if (!usuario) {
      throw new Error(
        "Nenhum usuário autenticado."
      );
    }

    if (!navegadorEstaOnline()) {
      setStatusNuvem("offline");
      throw new Error("Sem conexão com a internet.");
    }

    return executarOperacaoNuvemSerializada(
      async () => {
  
      try {
        setStatusNuvem("salvando");
  
        const estado =
          montarEstadoNuvem(
            dadosAtuaisRef.current
          );
        const assinaturaAtual = assinaturaEstado(estado);
        let pendente = obterEstadoPendenteSincronizacao(usuario.id);
  
        if (pendente) {
          const estadoNuvem = await carregarEstadoDaNuvem(usuario.id);

          if (
            estadoNuvem &&
            deveAplicarMigracaoEstruturalRemota(
              pendente.estado,
              estadoNuvem
            )
          ) {
            try {
              criarBackupAutomaticoLocal(
                usuario.id,
                pendente.estado,
                "antes_resolucao_conflito"
              );
            } catch (erroBackupLocal) {
              console.warn(
                "Backup local da migração remota indisponível; preservando as duas versões no Supabase:",
                erroBackupLocal
              );
            }

            await registrarBackupConflitoNaNuvem({
              usuarioId: usuario.id,
              estadoLocal: pendente.estado,
              estadoNuvem,
            });

            aplicarEstadoDaNuvem(estadoNuvem);
            confirmarSincronizacaoLocal(usuario.id, estadoNuvem);
            return;
          }

          if (
            estadoNuvem &&
            houveReinicioDaConta(
              pendente.estado.configuracoes,
              estadoNuvem.configuracoes
            )
          ) {
            aplicarEstadoDaNuvem(estadoNuvem);
            confirmarSincronizacaoLocal(usuario.id, estadoNuvem);
            return;
          }
        }
  
        // Sem alteração local pendente, "sincronizar" significa primeiro
        // consultar a nuvem. Assim um aparelho que apenas voltou a ficar online
        // recebe uma revisão mais nova em vez de tentar sobrescrevê-la.
        if (
          !pendente &&
          assinaturaAtual === ultimoEstadoSalvoRef.current
        ) {
          const estadoNuvem = await carregarEstadoDaNuvem(usuario.id);
  
          if (estadoNuvem) {
            aplicarEstadoDaNuvem(estadoNuvem);
            confirmarSincronizacaoLocal(usuario.id, estadoNuvem);
            return;
          }
        }
  
        if (!pendente) {
          pendente = registrarEstadoPendenteSincronizacao(
            usuario.id,
            estado,
            revisaoBaseRef.current
          );
        }
  
        setAlteracoesPendentes(1);
        registrarTentativaPendente(usuario.id);
  
        const salvo =
          await salvarEstadoComControleDeRevisao(
            usuario.id,
            pendente.estado,
            pendente.baseRevision
          );
  
        confirmarSincronizacaoLocal(usuario.id, salvo);
      } catch (erro) {
        if (erro instanceof ConflitoSincronizacaoError) {
          try {
            if (
              await tentarResolverConflitoEquivalente(
                usuario.id
              )
            ) {
              return;
            }
          } catch (erroComparacao) {
            console.error(
              "Falha ao comparar conflito equivalente:",
              erroComparacao
            );
          }
  
          marcarConflito(erro);
          throw erro;
        }
  
        const mensagem =
          obterMensagemErro(
            erro,
            "Erro ao sincronizar."
          );
  
        setErroNuvem(mensagem);
        setStatusNuvem(
          navegadorEstaOnline() ? "erro" : "offline"
        );
        throw erro;
      }
      }
    );
  }

  // In staging, intentional deletion must use an atomic, backup-protected RPC.
  // An ordinary autosave shrinking sessoes is correctly rejected by anti-regression.
  async function excluirSessaoHistoricoSeguro(sessaoId: string): Promise<void> {
    if (import.meta.env.VITE_STUDY_PRO_STAGING_GUARD !== "true") {
      setSessoes((atuais) => atuais.filter((sessao) => sessao.id !== sessaoId));
      return;
    }
    if (!usuario || !navegadorEstaOnline()) {
      throw new Error("É necessário entrar na conta e estar online para excluir uma sessão.");
    }

    return executarOperacaoNuvemSerializada(async () => {
      if (conflitoRef.current || obterEstadoPendenteSincronizacao(usuario.id)) {
        throw new Error("Resolva primeiro a sincronização pendente escolhendo a nuvem. Nenhuma sessão foi excluída.");
      }
      const atual = montarEstadoNuvem(dadosAtuaisRef.current);
      if (assinaturaEstado(atual) !== ultimoEstadoSalvoRef.current) {
        throw new Error("Aguarde a sincronização das alterações atuais antes de excluir. Nenhuma sessão foi excluída.");
      }
      setStatusNuvem("salvando");
      try {
        const { data, error } = await supabase.rpc("excluir_sessao_historico_cas", {
          p_expected_revision: revisaoBaseRef.current,
          p_sessao_id: sessaoId,
        });
        if (error) throw new Error(error.message);
        const resultado = Array.isArray(data) ? data[0] : data;
        if (!resultado?.ok || !resultado?.estado) {
          marcarConflito(new ConflitoSincronizacaoError(
            Number(resultado?.revisao_atual ?? 0),
            revisaoBaseRef.current,
            "Outro aparelho modificou o histórico. Carregue a nuvem antes de excluir. Nenhuma sessão foi apagada."
          ));
          throw new Error("A nuvem mudou. Nenhuma sessão foi excluída; atualize os dados.");
        }
        const estado = resultado.estado as EstadoAppNuvem;
        validarIntegridadeEstado(estado);
        aplicarEstadoDaNuvem(estado);
        confirmarSincronizacaoLocal(usuario.id, estado);
      } catch (erro) {
        if (!conflitoRef.current) {
          setErroNuvem(erro instanceof Error ? erro.message : "Falha ao excluir a sessão.");
          setStatusNuvem("erro");
        }
        throw erro;
      }
    });
  }

  async function resolverConflitoSincronizacao(
    preferencia: "nuvem" | "local"
  ) {
    if (!usuario) {
      throw new Error("Nenhum usuário autenticado.");
    }

    if (!navegadorEstaOnline()) {
      throw new Error("É necessário estar online para resolver o conflito.");
    }


    if (timerSalvarRef.current) {
      clearTimeout(timerSalvarRef.current);
      timerSalvarRef.current = null;
    }

    return executarOperacaoNuvemSerializada(
      async () => {
        try {
              setStatusNuvem("salvando");
          
              const estadoNuvem = await carregarEstadoDaNuvem(usuario.id);
              const pendenteLocal =
                obterEstadoPendenteSincronizacao(usuario.id);
              const estadoLocal =
                pendenteLocal?.estado ??
                montarEstadoNuvem(dadosAtuaisRef.current);
          
              if (!estadoNuvem) {
                throw new Error(
                  "Não existe estado na nuvem para resolver este conflito."
                );
              }
          
              if (
                estadosEquivalentesParaSincronizacao(
                  estadoLocal,
                  estadoNuvem
                )
              ) {
                aplicarEstadoDaNuvem(estadoNuvem);
                confirmarSincronizacaoLocal(
                  usuario.id,
                  estadoNuvem
                );
                return;
              }
          
              try {
                criarBackupAutomaticoLocal(
                  usuario.id,
                  estadoLocal,
                  "antes_resolucao_conflito"
                );
              } catch (erroBackupLocal) {
                // O localStorage pode estar cheio. Não bloqueamos a resolução
                // porque o backup completo das duas versões no Supabase é a
                // proteção obrigatória antes de qualquer substituição.
                console.warn(
                  "Backup local do conflito indisponível; seguindo com backup no Supabase:",
                  erroBackupLocal
                );
              }
          
              await registrarBackupConflitoNaNuvem({
                usuarioId: usuario.id,
                estadoLocal,
                estadoNuvem,
              });
          
              if (preferencia === "nuvem" || houveReinicioDaConta(estadoLocal.configuracoes, estadoNuvem.configuracoes)) {
                aplicarEstadoDaNuvem(estadoNuvem);
                confirmarSincronizacaoLocal(usuario.id, estadoNuvem);
                return;
              }
          
              const revisaoNuvem = obterRevisaoSincronizacao(estadoNuvem);

              // As duas versões já foram preservadas no Supabase. A troca pela
              // versão local usa CAS atômico para impedir que uma terceira
              // gravação feita por outro aparelho seja sobrescrita no intervalo
              // entre a leitura do conflito e a confirmação do usuário.
              const localConfirmado =
                await salvarEstadoComControleDeRevisao(
                  usuario.id,
                  estadoLocal,
                  revisaoNuvem
                );

              aplicarEstadoDaNuvem(localConfirmado);
              confirmarSincronizacaoLocal(
                usuario.id,
                localConfirmado
              );
           
        } catch (erro) {
          const mensagem =
            obterMensagemErro(
              erro,
              "Erro ao resolver o conflito de sincronização."
            );

          console.error(
            "Erro ao resolver conflito de sincronização:",
            erro
          );

          setErroNuvem(mensagem);
          setAlteracoesPendentes(1);
          setStatusNuvem(
            navegadorEstaOnline()
              ? "conflito"
              : "offline"
          );
          throw erro;
        }
      }
    );
  }

  async function aplicarEstadoEstruturalSeguro(
    estado: EstadoAppNuvem,
    motivo:
      | "antes_migracao_edital"
      | "antes_reconciliacao_estrutural" =
        "antes_reconciliacao_estrutural"
  ) {
    validarIntegridadeEstado(estado);

    if (!usuario) {
      aplicarEstadoDaNuvem(estado);
      return;
    }

    await executarOperacaoNuvemSerializada(async () => {
      const estadoNuvem =
        await carregarEstadoDaNuvem(usuario.id);
      const revisaoNuvem =
        obterRevisaoSincronizacao(estadoNuvem);

      if (
        estadoNuvem &&
        revisaoNuvem !== revisaoBaseRef.current
      ) {
        throw new ConflitoSincronizacaoError(
          revisaoNuvem,
          revisaoBaseRef.current
        );
      }

      const anterior =
        estadoNuvem ??
        montarEstadoNuvem(dadosAtuaisRef.current);
      const agora = new Date().toISOString();
      const proximo: EstadoAppNuvem = {
        ...estado,
        syncRevision: revisaoNuvem + 1,
        atualizadoEm: agora,
        salvoEm: agora,
      };

      validarIntegridadeEstado(proximo);

      await salvarEstadoEstruturalComSeguranca(
        usuario.id,
        anterior,
        proximo,
        motivo
      );

      aplicarEstadoDaNuvem(proximo);
      confirmarSincronizacaoLocal(
        usuario.id,
        proximo
      );
    });
  }

  // Experimental staging-only restore. Do not offer this method in the
  // production UI until the privileged SQL RPC and full E2E are approved.
  async function restaurarBackupHistoricoSeguroStaging(
    backupId: string | null,
    backupEstado: EstadoAppNuvem
  ): Promise<void> {
    if (!usuario) {
      throw new Error("É necessário entrar na conta de testes antes de restaurar.");
    }
    if (!navegadorEstaOnline()) {
      throw new Error("A restauração de backup da nuvem exige conexão ativa.");
    }

    validarIntegridadeEstado(backupEstado);

    return executarOperacaoNuvemSerializada(async () => {
      if (
        statusNuvem !== "sincronizado" ||
        alteracoesPendentes > 0 ||
        conflitoRef.current ||
        obterEstadoPendenteSincronizacao(usuario.id)
      ) {
        throw new Error(
          "Existem alterações pendentes ou conflito de sincronização. Sincronize a conta antes de restaurar."
        );
      }

      const estadoLocal = montarEstadoNuvem(dadosAtuaisRef.current);
      if (assinaturaEstado(estadoLocal) !== ultimoEstadoSalvoRef.current) {
        throw new Error(
          "Há mudanças neste aparelho que ainda não foram confirmadas na nuvem. Sincronize antes de restaurar."
        );
      }

      const remoto = await carregarEstadoDaNuvem(usuario.id);
      if (!remoto) {
        throw new Error("Não foi possível confirmar a revisão atual da nuvem.");
      }
      const revisaoRemota = obterRevisaoSincronizacao(remoto);
      if (
        revisaoRemota !== revisaoBaseRef.current ||
        !estadosEquivalentesParaSincronizacao(estadoLocal, remoto)
      ) {
        throw new ConflitoSincronizacaoError(
          revisaoRemota,
          revisaoBaseRef.current,
          "Outro aparelho alterou o estado na nuvem. Atualize ou resolva o conflito antes de restaurar."
        );
      }

      // A RPC também faz um backup em nuvem na mesma transação.
      // Guardamos a cópia local antes de enviar a restauração.
      criarBackupAutomaticoLocal(
        usuario.id,
        estadoLocal,
        "antes_restauracao_manual"
      );
      setStatusNuvem("salvando");

      try {
        // Local/imported checkpoints get stored under the same user's
        // backup RLS policy first. On a failure the imported checkpoint
        // remains available for manual inspection; never auto-retry.
        const idRestaurar = backupId ??
          await arquivarBackupParaRestauracaoStaging(
            usuario.id,
            backupEstado
          );
        const restaurado = await restaurarBackupHistoricoStaging(
          idRestaurar,
          revisaoRemota
        );
        aplicarEstadoDaNuvem(restaurado);
        confirmarSincronizacaoLocal(usuario.id, restaurado);
      } catch (erro) {
        if (erro instanceof ConflitoSincronizacaoError) {
          marcarConflito(erro);
        } else {
          // The RPC may have committed even if the network response was lost.
          // Never retry automatically or write the previous state back.
          setStatusNuvem("erro");
          setErroNuvem(
            erro instanceof Error ? erro.message : "Falha na restauração."
          );
        }
        throw erro;
      }
    });
  }

  async function restaurarEstadoCompleto(
    estado: EstadoAppNuvem
  ) {
    validarIntegridadeEstado(estado);

    const estadoAtualLocal = montarEstadoNuvem(dadosAtuaisRef.current);
    const estadoReconciliado = reconciliarEstadoComConteudos({
      ...estado,
      configuracoes: preservarGeracaoDoReinicio(
        estado.configuracoes,
        estadoAtualLocal.configuracoes
      ),
    });

    if (!usuario) {
      criarBackupAutomaticoLocal(
        "sem-usuario",
        estadoAtualLocal,
        "antes_restauracao_manual"
      );
      aplicarEstadoDaNuvem(estadoReconciliado);
      return;
    }

    criarBackupAutomaticoLocal(
      usuario.id,
      estadoAtualLocal,
      "antes_restauracao_manual"
    );

    if (!navegadorEstaOnline()) {
      const restauradoOffline: EstadoAppNuvem = {
        ...estadoReconciliado,
        syncRevision: revisaoBaseRef.current,
        atualizadoEm: new Date().toISOString(),
        salvoEm: new Date().toISOString(),
      };

      registrarEstadoPendenteSincronizacao(
        usuario.id,
        restauradoOffline,
        revisaoBaseRef.current
      );
      setAlteracoesPendentes(1);
      aplicarEstadoDaNuvem(restauradoOffline);
      setStatusNuvem("offline");
      setErroNuvem(
        "Backup restaurado neste aparelho. A nuvem será atualizada quando a internet voltar."
      );
      return;
    }

    const estadoNuvem = await carregarEstadoDaNuvem(usuario.id);
    const agora = new Date().toISOString();
    const restaurado: EstadoAppNuvem = {
      ...estadoReconciliado,
      syncRevision: obterRevisaoSincronizacao(estadoNuvem) + 1,
      atualizadoEm: agora,
      salvoEm: agora,
    };

    validarIntegridadeEstado(restaurado);

    if (estadoNuvem) {
      await salvarEstadoEstruturalComSeguranca(
        usuario.id,
        estadoNuvem,
        restaurado,
        "antes_restauracao_manual"
      );
    } else {
      // Mesmo sem estado remoto na leitura, outra aba pode criá-lo antes
      // desta gravação. CAS de criação impede sobrescrita silenciosa.
      const salvo = await salvarEstadoComControleDeRevisao(
        usuario.id,
        restaurado,
        0
      );
      aplicarEstadoDaNuvem(salvo);
      confirmarSincronizacaoLocal(usuario.id, salvo);
      return;
    }

    aplicarEstadoDaNuvem(restaurado);
    confirmarSincronizacaoLocal(usuario.id, restaurado);
  }

  useEffect(() => {
    if (!usuarioId) return;
    const idDaConta = usuarioId;

    function ficouOffline() {
      setStatusNuvem("offline");
      setErroNuvem(
        "Sem conexão. O Study Pro continuará salvando localmente."
      );
    }

    function voltouOnline() {
      if (conflitoRef.current) {
        setStatusNuvem("conflito");
        return;
      }

      void sincronizarAgora().catch(() => {
        // O estado visual e a fila já são atualizados por sincronizarAgora.
      });
    }

    let ultimaAtualizacaoAoRetomar = 0;

    function atualizarAoRetomar() {
      if (
        document.visibilityState === "hidden" ||
        conflitoRef.current ||
        obterEstadoPendenteSincronizacao(idDaConta)
      ) {
        return;
      }

      const agora = Date.now();
      if (
        agora - ultimaAtualizacaoAoRetomar <
        5000
      ) {
        return;
      }
      ultimaAtualizacaoAoRetomar = agora;

      void sincronizarAgora().catch(() => {
        // O estado visual da nuvem já registra qualquer falha.
      });
    }

    function mudouVisibilidade() {
      if (document.visibilityState === "visible") {
        atualizarAoRetomar();
      }
    }

    window.addEventListener("offline", ficouOffline);
    window.addEventListener("online", voltouOnline);
    window.addEventListener("focus", atualizarAoRetomar);
    document.addEventListener(
      "visibilitychange",
      mudouVisibilidade
    );

    return () => {
      window.removeEventListener("offline", ficouOffline);
      window.removeEventListener("online", voltouOnline);
      window.removeEventListener("focus", atualizarAoRetomar);
      document.removeEventListener(
        "visibilitychange",
        mudouVisibilidade
      );
    };
    // sincronizarAgora lê os dados atuais por refs; o listener deve mudar apenas com a conta.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [usuarioId]);

  function definirConclusaoAssunto(
    materiaId: string,
    assuntoId: string,
    concluido: boolean,
    moduloId?: string,
    modo: "agora" | "ja-estudado" = "agora",
    preservarAulas = false,
    sincronizarMissoes = true
  ) {
    const materia = materias.find(
      (item) => item.id === materiaId
    );

    const localizacao = materia
      ? encontrarAssunto(materia, assuntoId, moduloId)
      : null;

    const assunto = localizacao?.assunto;

    if (!materia || !assunto) return;

    setMaterias((anteriores) =>
      anteriores.map((itemMateria) =>
        itemMateria.id !== materiaId
          ? itemMateria
          : atualizarAssuntoNaArvore(
              itemMateria,
              assuntoId,
              (itemAssunto) => ({
                ...itemAssunto,
                concluido,
                aulas: preservarAulas
                  ? itemAssunto.aulas
                  : itemAssunto.aulas?.map((aula) => ({
                      ...aula,
                      concluida: concluido,
                      concluidaEm: concluido ? (aula.concluidaEm ?? new Date().toISOString()) : undefined,
                    })),
                conclusaoOrigem: concluido
                  ? (modo === "ja-estudado" ? "importado" : "estudo")
                  : undefined,
                concluidoEm: concluido ? new Date().toISOString() : undefined,
                atualizadoEm:
                  new Date().toISOString(),
              }),
              localizacao?.modulo.id
            )
      )
    );

    const missoesRelacionadas = planoPMPE.flatMap((semana) =>
      semana.dias.flatMap((dia) =>
        dia.missoes.filter((missao) => {
          const referencias = obterReferenciasDaMissao(missao);
          if (referencias.length > 0) {
            return referencias.some(
              (referencia) =>
                referencia.materiaId === materia.id &&
                referencia.assuntoId === assunto.id
            );
          }

          return (
            missao.tipo === "conteudo" &&
            normalizarTexto(missao.materia) === normalizarTexto(materia.nome) &&
            normalizarTexto(missao.assunto) === normalizarTexto(assunto.nome)
          );
        })
      )
    );

    const referenciaFicaraConcluida = (
      referencia: ReturnType<typeof obterReferenciasDaMissao>[number]
    ) => {
      const materiaRef = materias.find((item) => item.id === referencia.materiaId);
      const moduloRef = materiaRef
        ? listarModulosDaMateria(materiaRef).find((item) => item.id === referencia.moduloId)
        : undefined;
      const assuntoRef = moduloRef?.assuntos.find((item) => item.id === referencia.assuntoId);
      if (!assuntoRef) return false;

      if (
        referencia.materiaId === materia.id &&
        referencia.assuntoId === assunto.id
      ) {
        return concluido;
      }

      if (referencia.aulaId) {
        return Boolean(assuntoRef.aulas?.find((item) => item.id === referencia.aulaId)?.concluida);
      }

      return assuntoRef.concluido;
    };

    if (sincronizarMissoes) {
      const idsConcluir = missoesRelacionadas
        .filter((missao) => {
          const referencias = obterReferenciasDaMissao(missao);
          return referencias.length > 0 && referencias.every(referenciaFicaraConcluida);
        })
        .map((missao) => missao.id);
      const idsDesmarcar = missoesRelacionadas
        .filter((missao) => {
          const referencias = obterReferenciasDaMissao(missao);
          return referencias.length === 0 || !referencias.every(referenciaFicaraConcluida);
        })
        .map((missao) => missao.id);

      setMissoesConcluidas((anteriores) =>
        Array.from(
          new Set(
            anteriores
              .filter((id) => !idsDesmarcar.includes(id))
              .concat(idsConcluir)
          )
        )
      );
    }


    const revisaoIndividualDoAssunto = ehGradeSoldadoPMPE(configuracoes) && assuntoDaTrilhaRdc(materia, assunto);
    const escopoRevisao = planejarEscopoRevisao({
      materia, modulo: localizacao.modulo, assunto, concluido,
      revisarAssuntoIndividual: revisaoIndividualDoAssunto,
    });
    // Partes do mesmo bloco não agendam ciclos independentes.
    if (!materiaComRevisaoManual(materia.nome) && concluido && modo === "agora" && escopoRevisao.completo) {
      setRevisoes((anteriores) => {
        const chavePrincipal = chaveAssuntoPrincipal({
          materia: materia.nome,
          assunto: escopoRevisao.assunto,
          escopoGrupo: escopoRevisao.escopoGrupo,
          revisaoIndividualDoAssunto,
        });
        const jaExiste = anteriores.some((revisao) =>
          !revisao.concluida && !revisao.integradaEmId &&
          (chavePrincipal
            ? chaveAssuntoPrincipal(revisao) === chavePrincipal
            : revisao.materiaId === materia.id &&
              (
                revisao.assuntoId === escopoRevisao.assuntoId ||
                normalizarTexto(revisao.assunto) === normalizarTexto(escopoRevisao.assunto)
              ))
        );
        if (jaExiste) return anteriores;
        const nova = criarPrimeiraRevisao({
          materiaId: materia.id,
          moduloId: localizacao.modulo.id,
          assuntoId: escopoRevisao.assuntoId,
          materia: materia.nome,
          modulo: escopoRevisao.modulo,
          assunto: escopoRevisao.assunto,
          revisoesExistentes: anteriores,
          limiteDiario: configuracoes.metaRevisoesDiaria,
        });
        return [
          escopoRevisao.escopoGrupo
            ? { ...nova, escopoGrupo: true, grupoAssuntosIds: escopoRevisao.grupoAssuntosIds }
            : revisaoIndividualDoAssunto ? { ...nova, revisaoIndividualDoAssunto: true } : nova,
          ...anteriores,
        ];
      });
    } else if (!materiaComRevisaoManual(materia.nome) && (!concluido || modo === "ja-estudado")) {
      // Reabrir parte do bloco cancela somente a revisão pendente do próprio bloco;
      // tentativas e revisões concluídas nunca são removidas.
      setRevisoes((anteriores) =>
        anteriores.filter((revisao) =>
          revisao.concluida ||
          revisao.materiaId !== materia.id ||
          (
            revisao.assuntoId !== escopoRevisao.assuntoId &&
            normalizarTexto(revisao.assunto) !== normalizarTexto(escopoRevisao.assunto)
          )
        )
      );
    }

    window.dispatchEvent(new Event("pmpe-materias-atualizadas"));
    window.dispatchEvent(new Event("pmpe-dashboard-atualizado"));
  }

  function definirConclusaoAula(
    materiaId: string,
    assuntoId: string,
    aulaId: string,
    concluida: boolean,
    moduloId?: string
  ) {
    const materia = materias.find((item) => item.id === materiaId);
    const localizacao = materia
      ? encontrarAssunto(materia, assuntoId, moduloId)
      : null;
    const assunto = localizacao?.assunto;
    if (!materia || !assunto || !assunto.aulas?.some((aula) => aula.id === aulaId)) return;

    const aula = assunto.aulas.find(item => item.id === aulaId);
    aplicarConclusaoAulaNoAssunto(materia, localizacao.modulo, assunto, aulaId, concluida);
    if (aula && ehGradeSoldadoPMPE(configuracoes)) {
      for (const vinculo of vinculosDeExercicioRdc(materia, assunto.id, aula)) {
        if (vinculo.aula.concluida === concluida) continue;
        const destino = encontrarAssunto(materia, vinculo.assuntoId, vinculo.moduloId);
        if (destino) aplicarConclusaoAulaNoAssunto(materia, destino.modulo, destino.assunto, vinculo.aula.id, concluida);
      }
    }
    window.dispatchEvent(new Event("pmpe-materias-atualizadas"));
  }

  function aplicarConclusaoAulaNoAssunto(
    materia: Materia,
    modulo: Modulo,
    assunto: Assunto,
    aulaId: string,
    concluida: boolean
  ) {
    const materiaId = materia.id;
    const assuntoId = assunto.id;
    const agora = new Date().toISOString();
    const aulasAtualizadas = (assunto.aulas ?? []).map((aula) =>
      aula.id === aulaId
        ? { ...aula, concluida, concluidaEm: concluida ? agora : undefined }
        : aula
    );
    const assuntoCompleto = aulasAtualizadas.length > 0 && aulasAtualizadas.every((aula) => aula.concluida);

    setMaterias((anteriores) =>
      anteriores.map((itemMateria) =>
        itemMateria.id !== materiaId
          ? itemMateria
          : atualizarAssuntoNaArvore(
              itemMateria,
              assuntoId,
              (itemAssunto) => ({
                ...itemAssunto,
                aulas: itemAssunto.aulas?.map((aula) =>
                  aula.id === aulaId
                    ? { ...aula, concluida, concluidaEm: concluida ? agora : undefined }
                    : aula
                ),
                atualizadoEm: agora,
              }),
              modulo.id
            )
      )
    );

    const missoesRelacionadas = planoPMPE.flatMap((semana) =>
      semana.dias.flatMap((dia) =>
        dia.missoes.filter((missao) =>
          obterReferenciasDaMissao(missao).some(
            (referencia) =>
              referencia.materiaId === materiaId &&
              referencia.assuntoId === assuntoId &&
              referencia.aulaId === aulaId
          )
        )
      )
    );

    const referenciaFicaraConcluida = (
      referencia: ReturnType<typeof obterReferenciasDaMissao>[number]
    ) => {
      const materiaRef = materias.find((item) => item.id === referencia.materiaId);
      const moduloRef = materiaRef
        ? listarModulosDaMateria(materiaRef).find((item) => item.id === referencia.moduloId)
        : undefined;
      const assuntoRef = moduloRef?.assuntos.find((item) => item.id === referencia.assuntoId);
      if (!assuntoRef) return false;

      if (referencia.aulaId) {
        if (
          referencia.materiaId === materiaId &&
          referencia.assuntoId === assuntoId &&
          referencia.aulaId === aulaId
        ) return concluida;
        return Boolean(assuntoRef.aulas?.find((item) => item.id === referencia.aulaId)?.concluida);
      }

      return assuntoRef.concluido;
    };

    const idsConcluir = missoesRelacionadas
      .filter((missao) => obterReferenciasDaMissao(missao).every(referenciaFicaraConcluida))
      .map((missao) => missao.id);
    const idsDesmarcar = missoesRelacionadas
      .filter((missao) => !obterReferenciasDaMissao(missao).every(referenciaFicaraConcluida))
      .map((missao) => missao.id);

    setMissoesConcluidas((anteriores) =>
      Array.from(new Set(anteriores.filter((id) => !idsDesmarcar.includes(id)).concat(idsConcluir)))
    );

    // A revisão e a conclusão do edital só mudam quando o assunto inteiro
    // passa de incompleto para completo (ou é reaberto). As missões individuais
    // das aulas são sincronizadas acima, para não desmarcar aulas irmãs.
    if (assunto.concluido !== assuntoCompleto) {
      definirConclusaoAssunto(
        materiaId,
        assuntoId,
        assuntoCompleto,
        modulo.id,
        "agora",
        true,
        false
      );
    }

  }

  function importarProgressoMateria(
    materiaId: string,
    moduloId: string,
    assuntoId: string
  ) {
    const materia = materias.find((item) => item.id === materiaId);
    if (!materia) return 0;

    const modulosOrdenados = listarModulosDaMateria(materia)
      .slice()
      .sort((a, b) => a.ordem - b.ordem);
    const alvos: Array<{ moduloId: string; assuntoId: string }> = [];
    let encontrou = false;

    for (const modulo of modulosOrdenados) {
      for (const assunto of modulo.assuntos) {
        alvos.push({ moduloId: modulo.id, assuntoId: assunto.id });
        if (modulo.id === moduloId && assunto.id === assuntoId) {
          encontrou = true;
          break;
        }
      }
      if (encontrou) break;
    }

    if (!encontrou || alvos.length === 0) return 0;

    const idsAssuntos = new Set(alvos.map((item) => item.assuntoId));

    setMaterias((anteriores) =>
      anteriores.map((itemMateria) => {
        if (itemMateria.id !== materiaId) return itemMateria;
        const modulos = listarModulosDaMateria(itemMateria).map((modulo) => ({
          ...modulo,
          assuntos: modulo.assuntos.map((assunto) =>
            idsAssuntos.has(assunto.id)
              ? {
                  ...assunto,
                  concluido: true,
                  aulas: assunto.aulas?.map((aula) => ({
                    ...aula,
                    concluida: true,
                    concluidaEm: aula.concluidaEm ?? new Date().toISOString(),
                  })),
                  conclusaoOrigem: "importado" as const,
                  concluidoEm: assunto.concluidoEm ?? new Date().toISOString(),
                  atualizadoEm: new Date().toISOString(),
                }
              : assunto
          ),
        }));
        return { ...itemMateria, modulos, assuntos: modulos.flatMap((modulo) => modulo.assuntos) };
      })
    );

    // Itens importados são histórico: remove somente revisões pendentes ligadas a eles.
    setRevisoes((anteriores) =>
      anteriores.filter(
        (revisao) =>
          revisao.concluida ||
          revisao.materiaId !== materiaId ||
          !idsAssuntos.has(revisao.assuntoId)
      )
    );

    const nomesAlvo = new Set(
      listarAssuntosDaMateria(materia)
        .filter((assunto) => idsAssuntos.has(assunto.id))
        .map((assunto) => normalizarTexto(assunto.nome))
    );
    const idsMissoes = planoPMPE.flatMap((semana) =>
      semana.dias.flatMap((dia) =>
        dia.missoes
          .filter((missao) => {
            const referencias = obterReferenciasDaMissao(missao);
            if (referencias.length > 0) {
              return referencias.every(
                (referencia) =>
                  referencia.materiaId === materiaId &&
                  idsAssuntos.has(referencia.assuntoId)
              );
            }

            return (
              missao.tipo === "conteudo" &&
              normalizarTexto(missao.materia) === normalizarTexto(materia.nome) &&
              nomesAlvo.has(normalizarTexto(missao.assunto))
            );
          })
          .map((missao) => missao.id)
      )
    );
    setMissoesConcluidas((anteriores) =>
      Array.from(new Set([...anteriores, ...idsMissoes]))
    );

    window.dispatchEvent(new Event("pmpe-materias-atualizadas"));
    window.dispatchEvent(new Event("pmpe-dashboard-atualizado"));
    return alvos.length;
  }

  return (
    <AppContext.Provider
      value={{
        materias,
        setMaterias,
        questoes,
        setQuestoes,
        sessoes,
        setSessoes,
        revisoes: revisoesRegulares,
        setRevisoes: setRevisoesRegulares,
        simulados,
        setSimulados,
        bancoQuestoes,
        setBancoQuestoes,
        simuladosGerados,
        setSimuladosGerados,
        configuracoes,
        setConfiguracoes,
        missoesConcluidas,
        setMissoesConcluidas,
        statusNuvem,
        erroNuvem,
        alteracoesPendentes,
        ultimaSincronizacao,
        sincronizarAgora,
        excluirSessaoHistoricoSeguro,
        resolverConflitoSincronizacao,
        restaurarEstadoCompleto,
        restaurarBackupHistoricoSeguroStaging,
        aplicarEstadoEstruturalSeguro,
        definirConclusaoAssunto,
        definirConclusaoAula,
        importarProgressoMateria,
      }}
    >
      {statusNuvem === "carregando" ? <TelaCarregamento mensagem="Carregando seus dados..." /> : <ArmazenamentoConta>{children}</ArmazenamentoConta>}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context =
    useContext(AppContext);

  if (!context) {
    throw new Error(
      "useApp deve ser utilizado dentro de AppProvider."
    );
  }

  return context;
}

function assinaturaEstado(
  estado: EstadoAppNuvem
) {
  return assinaturaConteudoSincronizacao(
    estado
  );
}

function obterMensagemErro(
  erro: unknown,
  padrao: string
) {
  return erro instanceof Error
    ? erro.message
    : padrao;
}
