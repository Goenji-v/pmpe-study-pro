import { materiaComRevisaoManual } from "./revisoesRegulares";
import type { ConfiguracoesApp, Materia } from "../types";
import { obterReferenciasDaMissao, type SemanaPlano, type ReferenciaConteudoPlano } from "../data/planoPMPE";
import { chaveDaMateria } from "./desempenhoMaterias";
import { fonteEstudoAtiva, materiasDaFonte } from "./fonteEstudo";

import {
  criarPlanoCalendario,
  normalizarMissoesPorDia,
} from "./planoCalendario";
import { conteudoConcluido, listarModulosDaMateria } from "../services/conteudos/navegarConteudos";
import {
  aplicarDiasAtividadesSemanais,
} from "./atividadesSemanaisPlano";
import {
  projetarPlanoCompactado,
} from "./projecaoCronogramaIndividual";
import {
  ampliarPlanoAteSemana,
  semanaPorDataInicio,
} from "./planoUtils";

export function obterConclusoesPlanoOperacional(
  materias: Materia[],
  concluidasInformadas: readonly string[],
  plano?: SemanaPlano[]
): string[] {
  const concluidas = new Set(concluidasInformadas);

  const grade = materias.map(materia => ({ materia, modulos: listarModulosDaMateria(materia) }));
  const videosVistos = new Set<string>();
  const referenciasFeitas = new Set<string>();
  const chaveRef = (ref: ReferenciaConteudoPlano) =>
    JSON.stringify([ref.materiaId, ref.moduloId, ref.assuntoId, ref.aulaId ?? null]);
  const chaveVideo = (materia: string, url?: string) =>
    url && /^https:\/\/app\.resumodoconcurseiro\.com\.br\/m\/[^/?#]+\/modulo\/\d+\?aula=\d+$/.test(url)
      ? chaveDaMateria(materia) + "|" + url : "";

  for (const { materia, modulos } of grade) {
    for (const modulo of modulos) {
      for (const assunto of modulo.assuntos) {
        for (const aula of assunto.aulas ?? []) {
          const video = chaveVideo(materia.nome, aula.url);
          if (aula.concluida && video) videosVistos.add(video);
        }
      }
    }
  }

  for (const { materia, modulos } of grade) {
    for (const modulo of modulos) {
      for (const assunto of modulo.assuntos) {
        const ref = { materiaId: materia.id, moduloId: modulo.id, assuntoId: assunto.id };
        const aulas = assunto.aulas ?? [];
        const vistas = aulas.filter(a => a.concluida || videosVistos.has(chaveVideo(materia.nome, a.url)));
        for (const aula of vistas) referenciasFeitas.add(chaveRef({ ...ref, aulaId: aula.id }));
        if (conteudoConcluido(assunto) || (aulas.length > 0 && aulas.length === vistas.length &&
          (assunto.tarefas ?? []).every(t => t.concluida))) {
          referenciasFeitas.add(chaveRef(ref));
          concluidas.add(`conteudo-${materia.id}-${assunto.id}`);
        }
      }
    }
  }

  if (plano) {
    for (const semana of plano) for (const dia of semana.dias) for (const missao of dia.missoes) {
      if (missao.tipo !== "conteudo") continue;
      const refs = obterReferenciasDaMissao(missao);
      if (refs.length && refs.every(ref => referenciasFeitas.has(chaveRef(ref)))) concluidas.add(missao.id);
    }
    // IDs históricos de domingo continuam guardados no estado bruto,
    // mas saem da régua lógica antes da compactação para não contar
    // o mesmo simulado/redação duas vezes (ex.: semana 20 + semana 2).
    for (const id of [...concluidas]) {
      if (ehConclusaoDomingoTipada(id)) {
        concluidas.delete(id);
      }
    }

    compactarConclusoesDomingo(
      concluidas,
      concluidasInformadas,
      plano
    );
  }

  return [...concluidas];
}

function ehConclusaoDomingoTipada(id: string) {
  return /^(?:runtime-|cal-)?s\d+-d7-(redacao|simulado)$/.test(id);
}

function compactarConclusoesDomingo(
  destino: Set<string>,
  concluidasInformadas: readonly string[],
  plano: SemanaPlano[]
) {
  const semanasRedacao = new Set<number>();
  const semanasSimulado = new Set<number>();

  for (const id of concluidasInformadas) {
    const match = id.match(
      /^(?:runtime-|cal-)?s(\d+)-d7-(redacao|simulado)$/
    );

    if (!match) continue;

    const semana = Number(match[1]);
    if (!Number.isFinite(semana)) continue;

    if (match[2] === "redacao") {
      semanasRedacao.add(semana);
    } else {
      semanasSimulado.add(semana);
    }
  }

  aplicarCreditosDomingo(
    destino,
    plano,
    "redacao",
    semanasRedacao.size
  );
  aplicarCreditosDomingo(
    destino,
    plano,
    "simulado",
    semanasSimulado.size
  );
}

function aplicarCreditosDomingo(
  destino: Set<string>,
  plano: SemanaPlano[],
  tipo: "redacao" | "simulado",
  quantidade: number
) {
  if (quantidade <= 0) return;

  let restantes = quantidade;

  for (const semana of plano) {
    const domingo = semana.dias.find(
      (dia) => dia.numero === 7
    );
    const missao = domingo?.missoes.find(
      (item) => item.tipo === tipo
    );

    if (!missao) continue;

    destino.add(missao.id);
    restantes -= 1;

    if (restantes <= 0) break;
  }
}

export function criarPlanoOperacional(
  materias: Materia[],
  concluidasInformadas: readonly string[],
  configuracoes: ConfiguracoesApp
): SemanaPlano[] {
  const fonte = fonteEstudoAtiva(configuracoes);
  const materiasPlanejadas = materiasDaFonte(materias, configuracoes);
  const base = aplicarDiasAtividadesSemanais(
    criarPlanoCalendario(
      normalizarMissoesPorDia(configuracoes.missoesPorDia ?? 1),
      fonte?.tipo === "curso" ? false : configuracoes.planoPadraoAtivo !== false,
      configuracoes.materiasPorDiaSemana,
      configuracoes.redacaoIndependente ? materiasPlanejadas.filter(m => !materiaComRevisaoManual(m.nome)) : materiasPlanejadas,
      configuracoes.diasEstudo
    ),
    configuracoes
  );

  const concluidas = obterConclusoesPlanoOperacional(
    materiasPlanejadas,
    concluidasInformadas,
    base
  );

  const organizado =
    concluidas.length > 0
      ? projetarPlanoCompactado(base, concluidas)
      : base;

  // Revisões ficam na fila própria. No plano tático, segunda a sábado
  // mostram apenas conteúdo/questões. Domingo continua intocável.
  const grade = organizado.map((semana) => ({
    ...semana,
    dias: semana.dias.map((dia) => ({
      ...dia,
      missoes:
        dia.numero === 7
          ? [...dia.missoes]
          : dia.missoes.filter((missao) => !ehRevisaoOperacional(missao)),
    })),
  }));

  const semanaCalendario =
    semanaPorDataInicio(configuracoes.dataInicioPlano) ?? 1;

  return ampliarPlanoAteSemana(
    grade,
    semanaCalendario
  );
}

function ehRevisaoOperacional(
  missao: SemanaPlano["dias"][number]["missoes"][number]
) {
  if (missao.tipo === "revisao") return true;

  return /revis[aã]o|erros dos simulados/i.test(
    `${missao.materia} ${missao.assunto}`
  );
}
