import { chaveDaMateria } from "./desempenhoMaterias";
import type {
  RegistroQuestao,
  Revisao,
  SessaoEstudo,
} from "../types";

export type DadosReforcoAdaptado = {
  materia: string;
  materiaId?: string;
  modulo?: string;
  moduloId?: string;
  assunto: string;
  assuntoId?: string;
  questoes: number;
  percentualAcertos?: number;
};

export type DiagnosticoMateriaSemanal = {
  materia: string;
  questoes: number;
  percentualAcertos?: number;
  assuntoPrioritario?: string;
  assuntoIdPrioritario?: string;
  moduloPrioritario?: string;
  moduloIdPrioritario?: string;
  materiaIdPrioritaria?: string;
  questoesAssuntoPrioritario?: number;
  percentualAssuntoPrioritario?: number;
  minutos: number;
  sessoes: number;
  revisoesAtrasadas: number;
  revisoesProximas: number;
  sessoesComDuvida: number;
  sessoesIncompletas: number;
  diasSemEstudar?: number;
  prioridade: number;
  confianca: number;
  motivos: string[];
};

export type DiagnosticoSemanalPlano = {
  inicio: string;
  fim: string;
  janelaDias: number;
  materiaPrioritaria?: string;
  prioridade: number;
  confianca: number;
  motivos: string[];
  materias: DiagnosticoMateriaSemanal[];
  possuiDados: boolean;
};

const JANELA_DIAS = 14;
const DIA_MS = 86_400_000;

export function calcularDiagnosticoSemanalPlano(params: {
  questoes: RegistroQuestao[];
  sessoes: SessaoEstudo[];
  revisoes: Revisao[];
  materiasDisponiveis?: string[];
  agora?: Date;
}): DiagnosticoSemanalPlano {
  const agora = params.agora ?? new Date();
  const fim = fimDoDia(agora);
  const inicio = new Date(fim.getTime() - (JANELA_DIAS - 1) * DIA_MS);

  const nomes = new Map<string, string>();
  for (const nome of params.materiasDisponiveis ?? []) {
    if (nome && !ehMateriaOperacional(nome)) nomes.set(chaveDaMateria(nome), nome);
  }
  for (const item of params.questoes) {
    if (item.materia && !ehMateriaOperacional(item.materia)) nomes.set(chaveDaMateria(item.materia), item.materia);
  }
  for (const item of params.sessoes) {
    if (item.materia && !ehMateriaOperacional(item.materia)) nomes.set(chaveDaMateria(item.materia), item.materia);
  }
  for (const item of params.revisoes) {
    if (item.materia && !ehMateriaOperacional(item.materia)) nomes.set(chaveDaMateria(item.materia), item.materia);
  }

  const materias = Array.from(nomes.values())
    .map((materia) => analisarMateria(materia, params.questoes, params.sessoes, params.revisoes, inicio, fim, agora))
    .filter((item) => temEvidencia(item))
    .sort((a, b) => b.prioridade - a.prioridade || b.confianca - a.confianca);

  const primeira = materias[0];

  return {
    inicio: dataISO(inicio),
    fim: dataISO(fim),
    janelaDias: JANELA_DIAS,
    materiaPrioritaria: primeira?.materia,
    prioridade: primeira?.prioridade ?? 0,
    confianca: primeira?.confianca ?? 0,
    motivos: primeira?.motivos ?? [],
    materias,
    possuiDados: materias.length > 0,
  };
}

export type DistribuicaoMateriaAdaptativa = {
  materia: string;
  blocosRecomendados: number;
  prioridade: number;
  percentualAcertos?: number;
  motivo: string;
};

export function calcularDistribuicaoAdaptativaSemanal(params: {
  diagnostico: DiagnosticoSemanalPlano;
  materiasDisponiveis: string[];
  totalBlocos: number;
}): DistribuicaoMateriaAdaptativa[] {
  const nomes = Array.from(
    new Map(
      params.materiasDisponiveis
        .filter((nome) => nome && !ehMateriaOperacional(nome))
        .map((nome) => [normalizar(nome), nome])
    ).values()
  );

  if (nomes.length === 0) return [];

  const totalBlocos = Math.max(nomes.length, Math.round(params.totalBlocos));
  const porMateria = new Map(
    params.diagnostico.materias.map((item) => [chaveDaMateria(item.materia), item])
  );
  const distribuicao = nomes.map((materia) => {
    const diagnostico = porMateria.get(chaveDaMateria(materia));
    const percentual = diagnostico?.percentualAcertos;
    let score = diagnostico?.prioridade ?? 10;

    if (percentual !== undefined) {
      if (percentual < 50) score += 45;
      else if (percentual < 70) score += 25;
      else if (percentual < 80) score += 10;
    }

    score += Math.min(30, (diagnostico?.revisoesAtrasadas ?? 0) * 12);
    score += Math.min(24, (diagnostico?.revisoesProximas ?? 0) * 8);
    score += Math.min(40, (diagnostico?.sessoesIncompletas ?? 0) * 20);
    score += Math.min(35, (diagnostico?.sessoesComDuvida ?? 0) * 18);

    return {
      materia,
      blocosRecomendados: 1,
      prioridade: Math.max(1, Math.round(score)),
      percentualAcertos: percentual,
      motivo: diagnostico?.motivos[0] ?? "Manutenção do contato com a matéria.",
    };
  });

  let restantes = totalBlocos - distribuicao.length;
  const limitePorMateria = Math.max(
    2,
    Math.min(5, Math.ceil(totalBlocos / Math.max(1, distribuicao.length)) + 2)
  );

  while (restantes > 0) {
    const candidatos = distribuicao
      .filter((item) => item.blocosRecomendados < limitePorMateria)
      .sort(
        (a, b) =>
          b.prioridade / (b.blocosRecomendados + 0.5) -
            a.prioridade / (a.blocosRecomendados + 0.5) ||
          a.materia.localeCompare(b.materia, "pt-BR")
      );

    const escolhido = candidatos[0];
    if (!escolhido) break;
    escolhido.blocosRecomendados += 1;
    restantes -= 1;
  }

  return distribuicao.sort(
    (a, b) =>
      b.blocosRecomendados - a.blocosRecomendados ||
      b.prioridade - a.prioridade ||
      a.materia.localeCompare(b.materia, "pt-BR")
  );
}

export function adaptarMissaoFlexivel<T extends {
  materia: string;
  assunto: string;
  tipo: string;
}>(
  missao: T,
  diagnostico: DiagnosticoSemanalPlano
): T & {
  adaptada?: boolean;
  motivoAdaptacao?: string;
  reforco?: DadosReforcoAdaptado;
} {
  const flexivel =
    missao.tipo === "livre" ||
    normalizar(missao.materia) === "materia com maior dificuldade";

  if (!flexivel || !diagnostico.materiaPrioritaria) return missao;

  const dados = diagnostico.materias.find(
    (item) => chaveDaMateria(item.materia) === chaveDaMateria(diagnostico.materiaPrioritaria as string)
  );

  const assuntoReforco =
    dados?.assuntoPrioritario;

  const detalhe = dados?.percentualAssuntoPrioritario !== undefined
    ? `${dados.percentualAssuntoPrioritario}% de acertos em ${dados.questoesAssuntoPrioritario ?? 0} questões de ${assuntoReforco ?? "assunto prioritário"}`
    : dados?.percentualAcertos !== undefined
      ? `${dados.percentualAcertos}% de acertos em ${dados.questoes} questões`
      : dados?.revisoesAtrasadas
        ? `${dados.revisoesAtrasadas} ${dados.revisoesAtrasadas === 1 ? "revisão" : "revisões"} atrasada${dados.revisoesAtrasadas === 1 ? "" : "s"}`
        : "prioridade calculada pelo desempenho recente";

  return {
    ...missao,
    materia: diagnostico.materiaPrioritaria,
    assunto: assuntoReforco ?? missao.assunto,
    adaptada: true,
    motivoAdaptacao: `Reforço automático · ${detalhe}`,
    reforco: assuntoReforco
      ? {
          materia: diagnostico.materiaPrioritaria,
          materiaId: dados?.materiaIdPrioritaria,
          modulo: dados?.moduloPrioritario,
          moduloId: dados?.moduloIdPrioritario,
          assunto: assuntoReforco,
          assuntoId: dados?.assuntoIdPrioritario,
          questoes: dados?.questoesAssuntoPrioritario ?? 0,
          percentualAcertos: dados?.percentualAssuntoPrioritario,
        }
      : undefined,
  };
}

function analisarMateria(
  materia: string,
  questoes: RegistroQuestao[],
  sessoes: SessaoEstudo[],
  revisoes: Revisao[],
  inicio: Date,
  fim: Date,
  agora: Date
): DiagnosticoMateriaSemanal {
  const chave = chaveDaMateria(materia);
  const questoesMateria = questoes.filter(
    (item) => chaveDaMateria(item.materia) === chave && dentroDaJanela(item.data, inicio, fim)
  );
  const sessoesMateria = sessoes.filter(
    (item) => chaveDaMateria(item.materia) === chave && dentroDaJanela(item.data, inicio, fim)
  );
  const revisoesDaMateria = revisoes.filter((item) => chaveDaMateria(item.materia) === chave);
  const hojeData = inicioDoDia(agora);
  const hoje = hojeData.getTime();
  const limiteProximas = fimDoDia(adicionarDiasLocais(hojeData, 2)).getTime();
  const revisoesAtrasadas = revisoesDaMateria.filter((item) => {
    const prevista = dataValida(item.dataPrevista);
    return !item.concluida && Boolean(prevista && prevista.getTime() < hoje);
  }).length;
  const revisoesProximas = revisoesDaMateria.filter((item) => {
    const prevista = dataValida(item.dataPrevista);
    if (item.concluida || !prevista) return false;
    const tempo = prevista.getTime();
    return tempo >= hoje && tempo <= limiteProximas;
  }).length;

  const certas = questoesMateria.reduce((total, item) => total + numero(item.certas), 0);
  const erradas = questoesMateria.reduce((total, item) => total + numero(item.erradas), 0);
  const totalQuestoes = certas + erradas;
  const percentualAcertos = totalQuestoes > 0
    ? Math.round((certas / totalQuestoes) * 100)
    : undefined;
  const assuntoPrioritario =
    escolherAssuntoPrioritario(
      questoesMateria
    );
  const minutos = sessoesMateria.reduce((total, item) => total + numero(item.minutos), 0) +
    questoesMateria.reduce((total, item) => total + numero(item.minutos), 0);
  const sessoesComDuvida = sessoesMateria.filter(
    (item) => Boolean(item.duvida?.trim())
  ).length;
  const sessoesIncompletas = sessoesMateria.filter(
    (item) => item.conteudoConcluido === false
  ).length;

  const ultimaData = [...questoesMateria.map((item) => item.data), ...sessoesMateria.map((item) => item.data), ...revisoesDaMateria.filter(item => item.concluida && item.dataConclusao).map(item => item.dataConclusao!)]
    .map(dataValida)
    .filter((item): item is Date => Boolean(item))
    .sort((a, b) => b.getTime() - a.getTime())[0];
  const diasSemEstudar = ultimaData
    ? Math.max(0, Math.floor((inicioDoDia(agora).getTime() - inicioDoDia(ultimaData).getTime()) / DIA_MS))
    : undefined;

  const erroScore = percentualAcertos === undefined ? 35 : limitar(100 - percentualAcertos, 0, 100);
  const revisaoScore = limitar(
    revisoesAtrasadas * 28 + revisoesProximas * 14,
    0,
    100
  );
  const intervaloScore = diasSemEstudar === undefined ? 55 : limitar((diasSemEstudar / 7) * 100, 0, 100);
  const volumeScore = totalQuestoes >= 20 ? 0 : limitar(((20 - totalQuestoes) / 20) * 100, 0, 100);
  const aprendizagemScore = limitar(
    sessoesIncompletas * 35 + sessoesComDuvida * 25,
    0,
    100
  );

  const prioridade = Math.round(
    erroScore * 0.4 +
    revisaoScore * 0.18 +
    intervaloScore * 0.15 +
    volumeScore * 0.07 +
    aprendizagemScore * 0.2
  );

  const revisoesConcluidas = revisoesDaMateria.filter(
    (item) => item.concluida && dentroDaJanela(item.dataConclusao || item.dataPrevista, inicio, fim)
  ).length;
  const confianca = Math.round(limitar(
    Math.min(55, (totalQuestoes / 20) * 55) +
    Math.min(20, (sessoesMateria.length / 3) * 20) +
    Math.min(15, (sessoesComDuvida + sessoesIncompletas) * 7.5) +
    Math.min(
      10,
      (
        (revisoesAtrasadas > 0 ? 1 : 0) +
        (revisoesProximas > 0 ? 1 : 0) +
        Math.min(1, revisoesConcluidas)
      ) / 3 * 10
    ),
    0,
    100
  ));

  const motivos: string[] = [];
  if (percentualAcertos !== undefined && percentualAcertos < 70) motivos.push(`Aproveitamento de ${percentualAcertos}% nos últimos ${JANELA_DIAS} dias.`);
  if (revisoesAtrasadas > 0) motivos.push(`${revisoesAtrasadas} ${revisoesAtrasadas === 1 ? "revisão" : "revisões"} atrasada${revisoesAtrasadas === 1 ? "" : "s"}.`);
  if (revisoesProximas > 0) motivos.push(`${revisoesProximas} ${revisoesProximas === 1 ? "revisão" : "revisões"} vence${revisoesProximas === 1 ? "" : "m"} entre hoje e os próximos 2 dias.`);
  if (sessoesIncompletas > 0) motivos.push(`${sessoesIncompletas} sessão${sessoesIncompletas === 1 ? "" : "ões"} com conteúdo ainda pendente.`);
  if (sessoesComDuvida > 0) motivos.push(`${sessoesComDuvida} sessão${sessoesComDuvida === 1 ? "" : "ões"} com dúvida registrada.`);
  if (diasSemEstudar !== undefined && diasSemEstudar >= 5) motivos.push(`${diasSemEstudar} dias sem registro recente de estudo.`);
  if (totalQuestoes > 0 && totalQuestoes < 10) motivos.push(`Amostra ainda curta: ${totalQuestoes} questões registradas.`);
  if (motivos.length === 0 && totalQuestoes >= 5) motivos.push(`Maior pontuação de reforço entre as matérias com dados recentes (${prioridade}/100).`);

  return {
    materia,
    questoes: totalQuestoes,
    percentualAcertos,
    assuntoPrioritario:
      assuntoPrioritario?.assunto,
    assuntoIdPrioritario:
      assuntoPrioritario?.assuntoId,
    moduloPrioritario:
      assuntoPrioritario?.modulo,
    moduloIdPrioritario:
      assuntoPrioritario?.moduloId,
    materiaIdPrioritaria:
      assuntoPrioritario?.materiaId,
    questoesAssuntoPrioritario:
      assuntoPrioritario?.questoes,
    percentualAssuntoPrioritario:
      assuntoPrioritario?.percentualAcertos,
    minutos,
    sessoes: sessoesMateria.length,
    revisoesAtrasadas,
    revisoesProximas,
    sessoesComDuvida,
    sessoesIncompletas,
    diasSemEstudar,
    prioridade,
    confianca,
    motivos,
  };
}

function escolherAssuntoPrioritario(
  questoes: RegistroQuestao[]
) {
  const grupos = new Map<
    string,
    {
      materiaId?: string;
      modulo?: string;
      moduloId?: string;
      assunto: string;
      assuntoId?: string;
      certas: number;
      erradas: number;
    }
  >();

  for (const registro of questoes) {
    const assunto =
      registro.assunto?.trim();

    if (
      !assunto ||
      normalizar(assunto).startsWith(
        "reforco direcionado"
      )
    ) {
      continue;
    }

    const chave =
      registro.assuntoId ||
      normalizar(assunto);
    const atual =
      grupos.get(chave) ?? {
        materiaId: registro.materiaId,
        modulo: registro.modulo,
        moduloId: registro.moduloId,
        assunto,
        assuntoId: registro.assuntoId,
        certas: 0,
        erradas: 0,
      };

    atual.certas += numero(
      registro.certas
    );
    atual.erradas += numero(
      registro.erradas
    );

    if (!atual.materiaId) {
      atual.materiaId =
        registro.materiaId;
    }
    if (!atual.modulo) {
      atual.modulo =
        registro.modulo;
    }
    if (!atual.moduloId) {
      atual.moduloId =
        registro.moduloId;
    }
    if (!atual.assuntoId) {
      atual.assuntoId =
        registro.assuntoId;
    }

    grupos.set(
      chave,
      atual
    );
  }

  return Array.from(
    grupos.values()
  )
    .map((grupo) => {
      const questoes =
        grupo.certas +
        grupo.erradas;
      const percentualAcertos =
        questoes > 0
          ? Math.round(
              grupo.certas /
                questoes *
                100
            )
          : 100;
      const evidencia =
        limitar(
          questoes / 10,
          0,
          1
        );
      const prioridade =
        (100 -
          percentualAcertos) *
          0.75 +
        evidencia * 25;

      return {
        ...grupo,
        questoes,
        percentualAcertos,
        prioridade,
      };
    })
    .filter(
      (grupo) =>
        grupo.questoes > 0
    )
    .sort(
      (a, b) =>
        b.prioridade -
          a.prioridade ||
        b.questoes -
          a.questoes
    )[0];
}

function temEvidencia(item: DiagnosticoMateriaSemanal) {
  return (
    item.questoes > 0 ||
    item.sessoes > 0 ||
    item.revisoesAtrasadas > 0 ||
    item.revisoesProximas > 0
  );
}

function ehMateriaOperacional(nome: string) {
  const valor = normalizar(nome);
  return valor === "redacao" || valor === "simulado" || valor === "revisao da semana" || valor === "materia com maior dificuldade";
}

function dentroDaJanela(valor: string | undefined, inicio: Date, fim: Date) {
  const data = dataValida(valor);
  if (!data) return false;
  const tempo = data.getTime();
  return tempo >= inicio.getTime() && tempo <= fim.getTime();
}

function dataValida(valor?: string) {
  if (!valor) return undefined;
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? undefined : data;
}

function inicioDoDia(data: Date) {
  const copia = new Date(data);
  copia.setHours(0, 0, 0, 0);
  return copia;
}

function adicionarDiasLocais(data: Date, dias: number) {
  const copia = new Date(data);
  copia.setDate(copia.getDate() + dias);
  return copia;
}

function fimDoDia(data: Date) {
  const copia = new Date(data);
  copia.setHours(23, 59, 59, 999);
  return copia;
}

function dataISO(data: Date) {
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}-${String(data.getDate()).padStart(2, "0")}`;
}

function normalizar(texto: string) {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/\s+/g, " ");
}

function numero(valor: unknown) {
  const convertido = Number(valor);
  return Number.isFinite(convertido) ? convertido : 0;
}

function limitar(valor: number, minimo: number, maximo: number) {
  return Math.max(minimo, Math.min(maximo, valor));
}
