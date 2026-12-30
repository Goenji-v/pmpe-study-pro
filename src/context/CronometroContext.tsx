import { armazenamentoLocalDaConta as localStorage } from "../services/armazenamentoConta";
import "./CronometroBloqueio.css";
/* Contexto exporta Provider e hook intencionalmente no mesmo módulo. */
/* oxlint-disable react/only-export-components */
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { avaliarRevisaoPorQuestoes, concluirRevisaoNaLista, revisaoCorrespondeASessao } from "../utils/revisoes";
import { registrarRetornoDeRevisaoAvulsa } from "../utils/continuidadeRevisoes";
import { assuntoDaTrilhaRdc, ehGradeSoldadoPMPE } from "../utils/completarConteudosSoldadoPMPE";
import { aplicarRevisaoPorDuvida } from "../utils/revisaoAdaptativa";
import { useApp } from "./AppContext";
import { useAuth } from "./AuthContext";
import { useToast } from "./ToastContext";
import {
  listarModulosDaMateria,
  encontrarAssunto,
} from "../services/conteudos/navegarConteudos";
import { atualizarAssuntoNaArvore } from "../services/conteudos/migrarEstruturaConteudos";
import { obterReferenciasDaMissao, planoPMPE } from "../data/planoPMPE";
import { criarDadosSessaoDaMissao } from "../services/conteudos/sincronizacaoCanonica";
import {
  aplicarAlteracoesComVinculoSeguro,
  missaoPossuiReferenciaCanonica,
  obterMateriaEfetivaDaSessao,
} from "../utils/vinculoPlano";

import type {
  Dificuldade,
  Revisao,
  SessaoEstudo,
  TipoSessao,
} from "../types/index";

type StatusCronometro =
  | "parado"
  | "rodando"
  | "pausado";

export type SessaoAtiva = {
  /** Identificador estável criado no início para deduplicar finalizações multiaba. */
  sessaoId?: string;
  materia: string;
  materiaId?: string;
  modulo?: string;
  moduloId?: string;
  assunto: string;
  assuntoId?: string;
  aulaId?: string;
  aulaNome?: string;
  tipo: TipoSessao;
  formatoRevisao?: "teoria" | "questoes";
  objetivo: string;
  observacao: string;
  status: StatusCronometro;
  iniciadoEm: string | null;
  pausadoEm: string | null;
  segundosPausados: number;
  revisaoId?: string;
  cadernoRevisaoId?: string;
  missaoId?: string;
  semana?: number;
  dia?: number;
  urlAula?: string;
  urlQuestoes?: string;
};

export type DadosIniciarSessao = {
  materia: string;
  materiaId?: string;
  modulo?: string;
  moduloId?: string;
  assunto: string;
  assuntoId?: string;
  aulaId?: string;
  aulaNome?: string;
  tipo: TipoSessao;
  formatoRevisao?: "teoria" | "questoes";
  objetivo?: string;
  observacao?: string;
  revisaoId?: string;
  cadernoRevisaoId?: string;
  missaoId?: string;
  semana?: number;
  dia?: number;
  urlAula?: string;
  urlQuestoes?: string;
};

export type DadosFinalizacaoSessao = {
  minutosReais: number;
  observacao?: string;

  quantidadeQuestoes?: number;
  quantidadeAcertos?: number;
  quantidadeErros?: number;
  banca?: string;
  dificuldade?: Dificuldade;

  avaliacaoRevisao?:
    | "facil"
    | "media"
    | "dificil";

  formatoRevisao?: "teoria" | "questoes";

  conteudoConcluido?: boolean;
  pontoParada?: string;
  duvida?: string;
  concluirAssunto?: boolean;
  /** O resolvedor IA já registrou as questões e o simulado. */
  resultadoJaRegistrado?: boolean;
};

type ResultadoFinalizacao = {
  sessao: SessaoEstudo;
  revisaoCriada: boolean;
  revisaoConcluida: boolean;
  proximaRevisao?: Revisao;
};

type CronometroContextType = {
  sessaoAtiva: SessaoAtiva;
  segundosDecorridos: number;
  cronometroAtivo: boolean;
  iniciar: (dados: DadosIniciarSessao) => boolean;
  atualizarDados: (
    dados: Partial<
      Pick<
        SessaoAtiva,
        "materia" | "materiaId" | "modulo" | "moduloId" |
        "assunto" | "assuntoId" | "aulaId" | "tipo" | "formatoRevisao" |
        "objetivo" | "observacao" |
        "revisaoId" | "missaoId" | "semana" | "dia" |
        "urlAula" | "urlQuestoes"
      >
    >
  ) => void;
  prepararSessao: (
    dados: DadosIniciarSessao
  ) => void;
  pausar: () => void;
  continuar: () => void;
  finalizar: (
    dados: DadosFinalizacaoSessao
  ) => ResultadoFinalizacao | null;
  cancelar: (
    pedirConfirmacao?: boolean
  ) => void;
};

const sessaoInicial: SessaoAtiva = {
  materia: "",
  assunto: "",
  tipo: "aula",
  objetivo: "",
  observacao: "",
  status: "parado",
  iniciadoEm: null,
  pausadoEm: null,
  segundosPausados: 0,
};

const CronometroContext =
  createContext<CronometroContextType | null>(
    null
  );

function chaveSessao(
  userId: string
) {
  return `pmpe:${userId}:cronometro-sessao-ativa`;
}

export function CronometroProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { usuario } = useAuth();

  const {
    materias,
    setMaterias,
    revisoes,
    setRevisoes,
    configuracoes,
    setSessoes,
    setQuestoes,
    setSimulados,
    setMissoesConcluidas,
    definirConclusaoAssunto,
    definirConclusaoAula,
  } = useApp();

  const { showToast } = useToast();
  const finalizacaoConsumida = useRef(false);

  const chaveStorage =
    chaveSessao(
      usuario?.id ?? "sem-usuario"
    );

  const [
    sessaoAtiva,
    setSessaoAtiva,
  ] = useState<SessaoAtiva>(
    () => carregarSessao(chaveStorage)
  );

  const [agora, setAgora] =
    useState(Date.now());
  const [trocaPendente, setTrocaPendente] = useState<{ acao: "iniciar" | "preparar"; dados: DadosIniciarSessao } | null>(null);

  useEffect(() => {
    finalizacaoConsumida.current = false;
    setTrocaPendente(null);
    setSessaoAtiva(
      carregarSessao(chaveStorage)
    );
  }, [chaveStorage]);

  useEffect(() => {
    if (sessaoAtiva.status === "parado") {
      localStorage.removeItem(chaveStorage);
      return;
    }

    localStorage.setItem(
      chaveStorage,
      JSON.stringify(sessaoAtiva)
    );
  }, [chaveStorage, sessaoAtiva]);

  useEffect(() => {
    function sincronizarEntreAbas() {
      const recebida = carregarSessao(chaveStorage);
      setSessaoAtiva((anterior) => {
        if (JSON.stringify(anterior) === JSON.stringify(recebida)) return anterior;
        if (recebida.sessaoId !== anterior.sessaoId) {
          finalizacaoConsumida.current = false;
        }
        return recebida;
      });
      setAgora(Date.now());
    }

    window.addEventListener("storage", sincronizarEntreAbas);
    return () => window.removeEventListener("storage", sincronizarEntreAbas);
  }, [chaveStorage]);

  // Sessões vinculadas a conteúdo canônico são revalidadas após atualizações
  // do catálogo. Missões livres/adaptativas preservam a matéria escolhida pelo
  // diagnóstico e não podem ser sobrescritas pela definição estática do plano.
  useEffect(() => {
    if (!sessaoAtiva.missaoId || materias.length === 0) return;

    const missao = planoPMPE
      .flatMap((semana) => semana.dias)
      .flatMap((dia) => dia.missoes)
      .find((item) => item.id === sessaoAtiva.missaoId);

    if (!missaoPossuiReferenciaCanonica(missao)) return;

    const canonica = criarDadosSessaoDaMissao(
      materias,
      missao,
      sessaoAtiva.semana ?? 1,
      sessaoAtiva.dia ?? 1
    );

    const precisaAtualizar =
      sessaoAtiva.materiaId !== canonica.materiaId ||
      sessaoAtiva.moduloId !== canonica.moduloId ||
      sessaoAtiva.assuntoId !== canonica.assuntoId ||
      sessaoAtiva.aulaId !== canonica.aulaId ||
      sessaoAtiva.materia !== canonica.materia ||
      sessaoAtiva.modulo !== canonica.modulo ||
      sessaoAtiva.assunto !== canonica.assunto;

    if (!precisaAtualizar) return;

    setSessaoAtiva((anterior) => ({
      ...anterior,
      materia: canonica.materia,
      materiaId: canonica.materiaId,
      modulo: canonica.modulo,
      moduloId: canonica.moduloId,
      assunto: canonica.assunto,
      assuntoId: canonica.assuntoId,
      aulaId: canonica.aulaId,
      urlAula: canonica.urlAula,
      urlQuestoes: canonica.urlQuestoes,
    }));
  }, [
    materias,
    sessaoAtiva.missaoId,
    sessaoAtiva.semana,
    sessaoAtiva.dia,
    sessaoAtiva.materiaId,
    sessaoAtiva.moduloId,
    sessaoAtiva.assuntoId,
    sessaoAtiva.aulaId,
    sessaoAtiva.materia,
    sessaoAtiva.modulo,
    sessaoAtiva.assunto,
  ]);

  useEffect(() => {
    if (sessaoAtiva.status !== "rodando") {
      return;
    }

    const intervalo =
      window.setInterval(
        () => setAgora(Date.now()),
        1000
      );

    return () =>
      window.clearInterval(intervalo);
  }, [sessaoAtiva.status]);

  const segundosDecorridos =
    useMemo(
      () =>
        calcularSegundos(
          sessaoAtiva,
          agora
        ),
      [sessaoAtiva, agora]
    );

  const cronometroAtivo =
    sessaoAtiva.status !== "parado";

  useEffect(() => {
    const id = usuario?.id;
    if (!id) return;
    let ativo = true;
    const atualizar = () => {
      void import("../services/avisosSegundoPlano").then(servico => {
        if (!ativo || !servico.inscrito(id)) return;
        return servico.atualizarTimerPush(id, sessaoAtiva.status === "parado" ? null : sessaoAtiva.sessaoId ?? null,
          sessaoAtiva.status === "pausado", Date.parse(sessaoAtiva.iniciadoEm ?? "") || Date.now(), sessaoAtiva.segundosPausados);
      }).catch(() => {});
    };
    atualizar();
    window.addEventListener("study-pro:segundo-plano", atualizar);
    window.addEventListener("online", atualizar);
    return () => {
      ativo = false;
      window.removeEventListener("study-pro:segundo-plano", atualizar);
      window.removeEventListener("online", atualizar);
    };
  }, [usuario?.id, sessaoAtiva.status, sessaoAtiva.sessaoId, sessaoAtiva.iniciadoEm, sessaoAtiva.segundosPausados]);

  function sessaoEmExecucao() {
    // Garante o bloqueio também se outra aba iniciou uma atividade
    // antes de chegar o evento "storage".
    return cronometroAtivo || carregarSessao(chaveStorage).status !== "parado";
  }

  function iniciar(dados: DadosIniciarSessao) {
    if (sessaoEmExecucao()) {
      setTrocaPendente({ acao: "iniciar", dados });
      return false;
    }
    return iniciarSemBloqueio(dados);
  }

  function iniciarSemBloqueio(dados: DadosIniciarSessao) {
    const materiaEfetiva =
      obterMateriaEfetivaDaSessao(
        dados.tipo,
        dados.materia
      );

    if (!materiaEfetiva) {
      showToast(
        "Selecione uma matéria.",
        "warning"
      );
      return false;
    }

    if (!dados.assunto.trim()) {
      showToast(
        "Selecione ou informe um assunto.",
        "warning"
      );
      return false;
    }

    finalizacaoConsumida.current = false;
    const novaSessao: SessaoAtiva = {
      sessaoId: crypto.randomUUID(),
      materia: materiaEfetiva,
      materiaId: dados.materiaId,
      modulo: dados.modulo?.trim() || undefined,
      moduloId: dados.moduloId,
      assunto: dados.assunto.trim(),
      assuntoId: dados.assuntoId,
      aulaId: dados.aulaId,
      aulaNome: dados.aulaNome,
      tipo: dados.tipo,
      formatoRevisao: dados.formatoRevisao,
      objetivo: dados.objetivo?.trim() ?? "",
      observacao: dados.observacao?.trim() ?? "",
      status: "rodando",
      iniciadoEm: new Date().toISOString(),
      pausadoEm: null,
      segundosPausados: 0,
      revisaoId: dados.tipo === "revisao" ? dados.revisaoId : undefined,
      cadernoRevisaoId: dados.tipo === "revisao" ? dados.cadernoRevisaoId : undefined,
      missaoId: dados.missaoId,
      semana: dados.semana,
      dia: dados.dia,
      urlAula: dados.urlAula,
      urlQuestoes: dados.urlQuestoes,
    };

    // Persiste no mesmo evento do clique. Assim, mesmo que a página seja
    // atualizada imediatamente após iniciar, a sessão e o cronômetro podem
    // ser reconstruídos sem depender da execução posterior de um useEffect.
    setSessaoAtiva(novaSessao);
    localStorage.setItem(
      chaveStorage,
      JSON.stringify(novaSessao)
    );

    setAgora(Date.now());

    showToast(
      "Sessão de estudo iniciada.",
      "success"
    );

    return true;
  }

  function atualizarDados(
    dados: Partial<
      Pick<
        SessaoAtiva,
        "materia" | "materiaId" | "modulo" | "moduloId" |
        "assunto" | "assuntoId" | "aulaId" | "tipo" | "formatoRevisao" |
        "objetivo" | "observacao" |
        "revisaoId" | "missaoId" | "semana" | "dia" |
        "urlAula" | "urlQuestoes"
      >
    >
  ) {
    if (cronometroAtivo) {
      // Durante a contagem só as notas podem mudar, nunca o vínculo da sessão.
      const nota = dados.observacao;
      if (typeof nota === "string" && Object.keys(dados).length === 1) {
        setSessaoAtiva(anterior => ({ ...anterior, observacao: nota }));
      }
      return;
    }

    setSessaoAtiva(
      (anterior) =>
        aplicarAlteracoesComVinculoSeguro(
          anterior,
          dados
        )
    );
  }

  function prepararSessao(dados: DadosIniciarSessao) {
    if (sessaoEmExecucao()) {
      setTrocaPendente({ acao: "preparar", dados });
      return;
    }
    prepararSessaoSemBloqueio(dados);
  }

  function prepararSessaoSemBloqueio(dados: DadosIniciarSessao) {
    const novaSessao: SessaoAtiva = {
      ...sessaoInicial,
      materia: dados.materia.trim(),
      materiaId: dados.materiaId,
      modulo: dados.modulo?.trim() || undefined,
      moduloId: dados.moduloId,
      assunto: dados.assunto.trim(),
      assuntoId: dados.assuntoId,
      aulaId: dados.aulaId,
      aulaNome: dados.aulaNome,
      tipo: dados.tipo,
      formatoRevisao: dados.formatoRevisao,
      objetivo: dados.objetivo?.trim() ?? "",
      observacao: dados.observacao?.trim() ?? "",
      revisaoId: dados.tipo === "revisao" ? dados.revisaoId : undefined,
      cadernoRevisaoId: dados.tipo === "revisao" ? dados.cadernoRevisaoId : undefined,
      missaoId: dados.missaoId,
      semana: dados.semana,
      dia: dados.dia,
      urlAula: dados.urlAula,
      urlQuestoes: dados.urlQuestoes,
      status: "parado",
      iniciadoEm: null,
      pausadoEm: null,
      segundosPausados: 0,
    };

    setSessaoAtiva(novaSessao);
    localStorage.removeItem(chaveStorage);
  }

  function pausar() {
    if (sessaoAtiva.status !== "rodando") {
      return;
    }

    setSessaoAtiva(
      (anterior) => {
        const pausada: SessaoAtiva = {
          ...anterior,
          status: "pausado",
          pausadoEm:
            new Date().toISOString(),
        };

        localStorage.setItem(
          chaveStorage,
          JSON.stringify(pausada)
        );

        return pausada;
      }
    );
  }

  function continuar() {
    if (
      sessaoAtiva.status !== "pausado" ||
      !sessaoAtiva.pausadoEm
    ) {
      return;
    }

    const segundosDaPausa =
      Math.max(
        0,
        Math.floor(
          (
            Date.now() -
            new Date(
              sessaoAtiva.pausadoEm
            ).getTime()
          ) / 1000
        )
      );

    setSessaoAtiva(
      (anterior) => {
        const retomada: SessaoAtiva = {
          ...anterior,
          status: "rodando",
          pausadoEm: null,
          segundosPausados:
            anterior.segundosPausados +
            segundosDaPausa,
        };

        localStorage.setItem(
          chaveStorage,
          JSON.stringify(retomada)
        );

        return retomada;
      }
    );

    setAgora(Date.now());
  }

  function finalizar(
    dados: DadosFinalizacaoSessao
  ): ResultadoFinalizacao | null {
    if (!cronometroAtivo || finalizacaoConsumida.current) {
      return null;
    }

    const minutos =
      dados.minutosReais;

    if (
      !Number.isFinite(minutos) ||
      minutos < 1 ||
      minutos > 1440
    ) {
      showToast(
        "Informe um tempo válido entre 1 e 1440 minutos.",
        "warning"
      );
      return null;
    }

    const conteudoConcluido =
      sessaoAtiva.tipo !== "questoes" &&
      (sessaoAtiva.tipo !== "aula" || dados.conteudoConcluido !== false);
    const pontoParada = dados.pontoParada?.trim() || undefined;
    const duvida = dados.duvida?.trim() || undefined;

    if (sessaoAtiva.tipo === "aula" && !conteudoConcluido && !pontoParada) {
      showToast("Informe onde você parou para conseguir retomar a aula depois.", "warning");
      return null;
    }

    const formatoRevisao = dados.formatoRevisao ?? sessaoAtiva.formatoRevisao;
    const revisaoPorQuestoes = sessaoAtiva.tipo === "revisao" && formatoRevisao === "questoes";
    const revisaoComResultadoQuestoes =
      sessaoAtiva.tipo === "revisao" &&
      typeof dados.quantidadeQuestoes === "number" &&
      typeof dados.quantidadeAcertos === "number";
    const avaliacaoAutomatica =
      revisaoPorQuestoes || revisaoComResultadoQuestoes
        ? avaliarRevisaoPorQuestoes(
            dados.quantidadeQuestoes,
            dados.quantidadeAcertos
          )
        : null;
    if (revisaoPorQuestoes && !avaliacaoAutomatica && !dados.resultadoJaRegistrado) {
      showToast("Informe o total de questões e uma quantidade válida de acertos.", "warning");
      return null;
    }
    const avaliacaoRevisao = revisaoComResultadoQuestoes
      ? avaliacaoAutomatica ?? undefined
      : revisaoPorQuestoes
        ? avaliacaoAutomatica ?? undefined
        : dados.avaliacaoRevisao;
    const sessaoId = sessaoAtiva.sessaoId ?? criarIdSessaoLegada(sessaoAtiva);
    const chaveUltimaFinalizacao = `${chaveStorage}:ultima-finalizacao`;

    if (localStorage.getItem(chaveUltimaFinalizacao) === sessaoId) {
      finalizacaoConsumida.current = true;
      setSessaoAtiva({ ...sessaoInicial });
      localStorage.removeItem(chaveStorage);
      showToast("Esta sessão já foi finalizada em outra aba.", "info");
      return null;
    }

    finalizacaoConsumida.current = true;
    localStorage.setItem(chaveUltimaFinalizacao, sessaoId);
    const finalizadaEm = new Date().toISOString();

    const novaSessao:
      SessaoEstudo = {
      id: sessaoId,
      revisaoId: sessaoAtiva.revisaoId,
      tipo: sessaoAtiva.tipo,
      materia: sessaoAtiva.materia,
      materiaId: sessaoAtiva.materiaId,
      modulo: sessaoAtiva.modulo,
      moduloId: sessaoAtiva.moduloId,
      assunto: sessaoAtiva.assunto,
      assuntoId: sessaoAtiva.assuntoId,
      aulaId: sessaoAtiva.aulaId,
      aulaNome: sessaoAtiva.aulaNome,
      objetivo:
        sessaoAtiva.objetivo ||
        undefined,
      observacao:
        dados.observacao?.trim() ||
        sessaoAtiva.observacao ||
        undefined,
      conteudoConcluido:
        sessaoAtiva.tipo === "aula" ? conteudoConcluido : undefined,
      pontoParada:
        sessaoAtiva.tipo === "aula" && !conteudoConcluido ? pontoParada : undefined,
      duvida:
        sessaoAtiva.tipo === "aula" && conteudoConcluido ? duvida : undefined,

      minutos:
        Math.round(minutos),

      quantidadeQuestoes:
        dados.quantidadeQuestoes,

      quantidadeAcertos:
        dados.quantidadeAcertos,

      quantidadeErros:
        dados.quantidadeErros,

      banca:
        dados.banca?.trim() ||
        undefined,

      dificuldade:
        revisaoPorQuestoes ? avaliacaoRevisao : dados.dificuldade,

      avaliacaoRevisao,
      formatoRevisao,
      data: finalizadaEm,
      iniciadaEm:
        sessaoAtiva.iniciadoEm ??
        finalizadaEm,
      finalizadaEm,
      missaoId: sessaoAtiva.missaoId,
      semana: sessaoAtiva.semana,
      dia: sessaoAtiva.dia,
    };

    if (
      sessaoAtiva.tipo === "aula" &&
      sessaoAtiva.materiaId &&
      sessaoAtiva.assuntoId &&
      sessaoAtiva.aulaId
    ) {
      setMaterias((anteriores) =>
        anteriores.map((materia) =>
          materia.id !== sessaoAtiva.materiaId
            ? materia
            : atualizarAssuntoNaArvore(
                materia,
                sessaoAtiva.assuntoId as string,
                (assunto) => ({
                  ...assunto,
                  aulas: assunto.aulas?.map((aula) =>
                    aula.id === sessaoAtiva.aulaId
                      ? {
                          ...aula,
                          progresso: {
                            status: conteudoConcluido ? "concluida" : "em_andamento",
                            pontoParada: conteudoConcluido ? undefined : pontoParada,
                            observacao:
                              dados.observacao?.trim() ||
                              sessaoAtiva.observacao ||
                              undefined,
                            duvida: conteudoConcluido ? duvida : undefined,
                            atualizadoEm: finalizadaEm,
                          },
                        }
                      : aula
                  ),
                  atualizadoEm: finalizadaEm,
                }),
                sessaoAtiva.moduloId
              )
        )
      );
    }

    if (
      sessaoAtiva.tipo === "aula" &&
      conteudoConcluido &&
      duvida &&
      sessaoAtiva.materiaId &&
      sessaoAtiva.assuntoId
    ) {
      setRevisoes((anteriores) =>
        aplicarRevisaoPorDuvida({
          revisoes: anteriores,
          materiaId: sessaoAtiva.materiaId as string,
          moduloId: sessaoAtiva.moduloId,
          assuntoId: sessaoAtiva.assuntoId as string,
          materia: sessaoAtiva.materia,
          modulo: sessaoAtiva.modulo,
          assunto: sessaoAtiva.assunto,
          agora: new Date(finalizadaEm),
          criarId: () => `${sessaoId}:revisao-duvida`,
        }).revisoes
      );
    }

    // Simulado possui histórico próprio. Persisti-lo também como sessão faria
    // o Dashboard somar o mesmo tempo duas vezes.
    if (sessaoAtiva.tipo !== "simulado") {
      setSessoes((anteriores) =>
        anteriores.some((item) => item.id === novaSessao.id)
          ? anteriores
          : [novaSessao, ...anteriores]
      );
    }

    const quantidadeAcertos =
      dados.quantidadeAcertos;

    const quantidadeErros =
      dados.quantidadeErros;

    if (
      !dados.resultadoJaRegistrado &&
      (sessaoAtiva.tipo === "questoes" ||
        (sessaoAtiva.tipo === "revisao" && formatoRevisao === "questoes")) &&
      typeof quantidadeAcertos === "number" &&
      typeof quantidadeErros === "number"
    ) {
      setQuestoes(
        (anteriores) => [
          {
            id: `${sessaoId}:questoes`,
            materia: sessaoAtiva.materia,
            materiaId: sessaoAtiva.materiaId,
            modulo: sessaoAtiva.modulo,
            moduloId: sessaoAtiva.moduloId,
            assunto: sessaoAtiva.assunto,
            assuntoId: sessaoAtiva.assuntoId,
            aulaId: sessaoAtiva.aulaId,
            aulaNome: sessaoAtiva.aulaNome,
            banca: dados.banca?.trim() || "Não informada",
            certas: quantidadeAcertos,
            erradas: quantidadeErros,
            // O tempo já pertence à Sessão de Estudo criada acima.
            minutos: 0,
            data: finalizadaEm,
            observacao: dados.observacao?.trim() || undefined,
          },
          ...anteriores,
        ].filter(
          (item, indice, lista) =>
            lista.findIndex((candidato) => candidato.id === item.id) === indice
        )
      );
    }

    if (
      !dados.resultadoJaRegistrado &&
      sessaoAtiva.tipo === "simulado" &&
      typeof quantidadeAcertos === "number" &&
      typeof quantidadeErros === "number"
    ) {
      setSimulados((anteriores) => [
        {
          id: `${sessaoId}:simulado`,
          nome: sessaoAtiva.assunto || "Simulado",
          banca: dados.banca?.trim() || "Não informada",
          certas: quantidadeAcertos,
          erradas: quantidadeErros,
          anuladas: 0,
          totalQuestoes: quantidadeAcertos + quantidadeErros,
          minutos: Math.round(minutos),
          data: finalizadaEm,
          observacao:
            dados.observacao?.trim() ||
            sessaoAtiva.observacao ||
            undefined,
          origem: "manual" as const,
        },
        ...anteriores,
      ].filter(
        (item, indice, lista) =>
          lista.findIndex((candidato) => candidato.id === item.id) === indice
      ));
    }

    const revisaoConcluida = Boolean(avaliacaoRevisao && revisoes.some(
      (revisao) => !revisao.concluida && revisaoCorrespondeASessao(revisao, novaSessao)
    ));
    let proximaRevisao: Revisao | undefined;
    if (sessaoAtiva.tipo === "revisao" && sessaoAtiva.revisaoId && avaliacaoRevisao) {
      const proximaId = `${sessaoId}:revisao:${sessaoAtiva.revisaoId}:proxima`;
      const agoraConclusao = new Date(finalizadaEm);
      const previsao = concluirRevisaoNaLista({
        revisoes,
        revisaoId: sessaoAtiva.revisaoId,
        desempenho: avaliacaoRevisao,
        limiteDiario: configuracoes.metaRevisoesDiaria,
        agora: agoraConclusao,
        proximaId,
        sessao: novaSessao,
      });
      proximaRevisao = previsao.find((item) => item.id === proximaId);

      setRevisoes((anteriores) => concluirRevisaoNaLista({
        revisoes: anteriores,
        revisaoId: sessaoAtiva.revisaoId!,
        desempenho: avaliacaoRevisao,
        limiteDiario: configuracoes.metaRevisoesDiaria,
        agora: agoraConclusao,
        proximaId,
        sessao: novaSessao,
      }));
    }
    if (sessaoAtiva.tipo === "revisao" && !sessaoAtiva.revisaoId && avaliacaoRevisao) {
      const avulsa = registrarRetornoDeRevisaoAvulsa({ materias, revisoes, sessao: novaSessao,
        desempenho: avaliacaoRevisao, limiteDiario: configuracoes.metaRevisoesDiaria });
      proximaRevisao = avulsa.proxima;
      setRevisoes((anteriores) => registrarRetornoDeRevisaoAvulsa({ materias, revisoes: anteriores,
        sessao: novaSessao, desempenho: avaliacaoRevisao,
        limiteDiario: configuracoes.metaRevisoesDiaria }).revisoes);
    }

    const missaoPlano = sessaoAtiva.missaoId
      ? planoPMPE
          .flatMap((semana) => semana.dias)
          .flatMap((dia) => dia.missoes)
          .find((missao) => missao.id === sessaoAtiva.missaoId)
      : undefined;

    const referenciasMissao = missaoPlano
      ? obterReferenciasDaMissao(missaoPlano)
      : [];
    const referenciaMissao = referenciasMissao.find(
      (referencia) =>
        (!sessaoAtiva.materiaId || referencia.materiaId === sessaoAtiva.materiaId) &&
        (!sessaoAtiva.assuntoId || referencia.assuntoId === sessaoAtiva.assuntoId) &&
        (!sessaoAtiva.aulaId || referencia.aulaId === sessaoAtiva.aulaId)
    ) ?? referenciasMissao[0];
    let revisaoCriada = false;

    const referenciaConcluidaAposFinalizacao = (
      referencia: (typeof referenciasMissao)[number]
    ) => {
      const materia = materias.find((item) => item.id === referencia.materiaId);
      const modulo = materia
        ? listarModulosDaMateria(materia).find((item) => item.id === referencia.moduloId)
        : undefined;
      const assunto = modulo?.assuntos.find((item) => item.id === referencia.assuntoId);
      if (!assunto) return false;

      const ehReferenciaAtual = Boolean(
        referenciaMissao &&
        referencia.materiaId === referenciaMissao.materiaId &&
        referencia.assuntoId === referenciaMissao.assuntoId &&
        referencia.aulaId === referenciaMissao.aulaId
      );

      if (referencia.aulaId) {
        const aula = assunto.aulas?.find((item) => item.id === referencia.aulaId);
        return Boolean(aula?.concluida || ehReferenciaAtual);
      }

      return Boolean(assunto.concluido || ehReferenciaAtual);
    };

    if (sessaoAtiva.missaoId && sessaoAtiva.tipo === "revisao") {
      // A revisão vinculada acima não conclui uma aula de teoria.
      setMissoesConcluidas(anteriores => Array.from(new Set([...anteriores, sessaoAtiva.missaoId as string])));
    } else if (sessaoAtiva.missaoId && referenciaMissao && conteudoConcluido) {
      const materiaDaMissao = materias.find((item) => item.id === referenciaMissao.materiaId);
      const moduloDaMissao = materiaDaMissao
        ? listarModulosDaMateria(materiaDaMissao).find((item) => item.id === referenciaMissao.moduloId)
        : undefined;
      const assuntoDaMissao = moduloDaMissao?.assuntos.find((item) => item.id === referenciaMissao.assuntoId);

      if (referenciaMissao.aulaId) {
        const vaiConcluirAssunto = Boolean(
          assuntoDaMissao &&
          !assuntoDaMissao.concluido &&
          (assuntoDaMissao.aulas ?? []).length > 0 &&
          (assuntoDaMissao.aulas ?? []).every(
            (aula) => aula.id === referenciaMissao.aulaId || aula.concluida
          )
        );
        const aulaExiste = Boolean(
          assuntoDaMissao?.aulas?.some((aula) => aula.id === referenciaMissao.aulaId)
        );

        if (aulaExiste) {
          definirConclusaoAula(
            referenciaMissao.materiaId,
            referenciaMissao.assuntoId,
            referenciaMissao.aulaId,
            true,
            referenciaMissao.moduloId
          );
          revisaoCriada = vaiConcluirAssunto;
        } else if (assuntoDaMissao) {
          definirConclusaoAssunto(
            referenciaMissao.materiaId,
            referenciaMissao.assuntoId,
            true,
            referenciaMissao.moduloId
          );
          revisaoCriada = !assuntoDaMissao.concluido;
        }
      } else if (assuntoDaMissao) {
        definirConclusaoAssunto(
          referenciaMissao.materiaId,
          referenciaMissao.assuntoId,
          true,
          referenciaMissao.moduloId
        );
        revisaoCriada = !assuntoDaMissao.concluido;
      }

      const missaoCompleta = referenciasMissao.length > 0 &&
        referenciasMissao.every(referenciaConcluidaAposFinalizacao);

      setMissoesConcluidas((anteriores) =>
        missaoCompleta
          ? Array.from(new Set([...anteriores, sessaoAtiva.missaoId as string]))
          : anteriores.filter((id) => id !== sessaoAtiva.missaoId)
      );
    } else if (sessaoAtiva.missaoId && conteudoConcluido) {
      // Missões dinâmicas do edital podem apontar para uma aula importada de
      // Meus Cursos. Nesse caso, concluir a sessão precisa atualizar também o
      // conteúdo canônico que alimenta o progresso do curso.
      const materiaVinculada =
        materias.find((item) => item.id === sessaoAtiva.materiaId) ??
        materias.find((item) => mesmoTexto(item.nome, sessaoAtiva.materia));
      const bloco = materiaVinculada && sessaoAtiva.assuntoId
        ? encontrarAssunto(materiaVinculada,sessaoAtiva.assuntoId,sessaoAtiva.moduloId) : null;
      const moduloVinculado = bloco?.modulo ?? (materiaVinculada
        ? listarModulosDaMateria(materiaVinculada).find(item =>
          item.id === sessaoAtiva.moduloId || mesmoTexto(item.nome, sessaoAtiva.modulo ?? ""))
        : undefined);
      const assuntoVinculado = bloco?.assunto ?? moduloVinculado?.assuntos.find(item =>
        item.id === sessaoAtiva.assuntoId || mesmoTexto(item.nome, sessaoAtiva.assunto));
      const aulaVinculada =
        sessaoAtiva.aulaId && assuntoVinculado
          ? assuntoVinculado.aulas?.find(
              (item) => item.id === sessaoAtiva.aulaId
            )
          : undefined;

      if (materiaVinculada && moduloVinculado && assuntoVinculado) {
        if (aulaVinculada && sessaoAtiva.aulaId) {
          const vaiConcluirAssunto = Boolean(
            !assuntoVinculado.concluido &&
            (assuntoVinculado.aulas ?? []).length > 0 &&
            (assuntoVinculado.aulas ?? []).every(
              (aula) =>
                aula.id === sessaoAtiva.aulaId ||
                aula.concluida
            )
          );

          definirConclusaoAula(
            materiaVinculada.id,
            assuntoVinculado.id,
            sessaoAtiva.aulaId,
            true,
            moduloVinculado.id
          );
          revisaoCriada = vaiConcluirAssunto;
        } else if (sessaoAtiva.assuntoId && !sessaoAtiva.aulaId && (assuntoVinculado.aulas?.length ?? 0) <= 1) {
          definirConclusaoAssunto(
            materiaVinculada.id,
            assuntoVinculado.id,
            true,
            moduloVinculado.id
          );
          revisaoCriada = !assuntoVinculado.concluido;
        }
      }

      setMissoesConcluidas((anteriores) =>
        Array.from(new Set([...anteriores, sessaoAtiva.missaoId as string]))
      );
    }

    // Sessões abertas fora do Plano continuam exigindo confirmação explícita
    // para concluir o assunto. Missões do Plano já concluíram a aula exata acima.
    if (
      dados.concluirAssunto === true &&
      conteudoConcluido &&
      tipoPermiteConcluirAssunto(sessaoAtiva.tipo) &&
      !referenciaMissao
    ) {
      const materia = materias.find((item) => mesmoTexto(item.nome, sessaoAtiva.materia));
      const bloco = materia && sessaoAtiva.assuntoId
        ? encontrarAssunto(materia, sessaoAtiva.assuntoId, sessaoAtiva.moduloId) : null;
      const assunto = materia
        ? bloco ?? listarModulosDaMateria(materia)
            .flatMap((modulo) => modulo.assuntos.map((item) => ({ modulo, assunto: item })))
            .find(({ modulo, assunto }) =>
              (!sessaoAtiva.moduloId || modulo.id === sessaoAtiva.moduloId) &&
              (assunto.id === sessaoAtiva.assuntoId || mesmoTexto(assunto.nome, sessaoAtiva.assunto))
            )
        : undefined;

      if (materia && assunto) {
        const porAula = (ehGradeSoldadoPMPE(configuracoes) && assuntoDaTrilhaRdc(materia, assunto.assunto)) ||
          (assunto.assunto.aulas?.length ?? 0) > 1;
        const aulaId = sessaoAtiva.tipo === "aula" && porAula ? sessaoAtiva.aulaId : undefined;
        if (aulaId && assunto.assunto.aulas?.some(aula => aula.id === aulaId)) {
          revisaoCriada = !assunto.assunto.concluido &&
            assunto.assunto.aulas.every(aula => aula.id === aulaId || aula.concluida);
          definirConclusaoAula(materia.id, assunto.assunto.id, aulaId, true, assunto.modulo.id);
        } else if (sessaoAtiva.tipo !== "aula" || !porAula || !assunto.assunto.aulas?.length) {
          definirConclusaoAssunto(materia.id, assunto.assunto.id, true, assunto.modulo.id);
          revisaoCriada = true;
        }
      }
    }

    setSessaoAtiva({
      ...sessaoInicial,
    });

    localStorage.removeItem(chaveStorage);

    [
      "pmpe-sessoes-atualizadas",
      "pmpe-plano-atualizado",
      "pmpe-materias-atualizadas",
      "pmpe-revisoes-atualizadas",
      "pmpe-dashboard-atualizado",
    ].forEach(
      (nome) =>
        window.dispatchEvent(
          new Event(nome)
        )
    );

    showToast(
      sessaoAtiva.tipo === "simulado"
        ? "Simulado finalizado e salvo."
        : sessaoAtiva.tipo === "aula" && !conteudoConcluido
          ? `Sessão salva. Aula mantida pendente para retomar em ${pontoParada}.`
          : sessaoAtiva.tipo === "aula" && duvida
            ? "Sessão salva. Aula concluída e dúvida enviada para a revisão adaptativa."
            : revisaoConcluida
              ? proximaRevisao
                ? `Sessão salva e revisão concluída. Próximo retorno em ${new Date(proximaRevisao.dataPrevista).toLocaleDateString("pt-BR")}.`
                : "Sessão salva. Confira o aviso de continuidade: o próximo retorno precisa ser verificado."
              : sessaoAtiva.tipo === "revisao" && proximaRevisao
                ? `Sessão salva. Retorno disponível em ${new Date(proximaRevisao.dataPrevista).toLocaleDateString("pt-BR")}.`
              : "Sessão finalizada e salva.",
      "success"
    );

    return {
      sessao: novaSessao,
      revisaoCriada,
      revisaoConcluida,
      proximaRevisao,
    };
  }

  function confirmarTrocaSessao() {
    if (!trocaPendente) return;
    const { acao, dados } = trocaPendente;
    // Não descartar uma sessão válida por solicitação incompleta.
    if (acao === "iniciar" &&
        (!obterMateriaEfetivaDaSessao(dados.tipo, dados.materia) || !dados.assunto.trim())) {
      setTrocaPendente(null);
      showToast("Escolha uma matéria e um assunto antes de iniciar.", "warning");
      return;
    }
    setTrocaPendente(null);
    // O descarte só ocorre APÓS confirmação explícita. Nada é salvo como
    // sessão concluída e as atividades/revisões anteriores não são afetadas.
    finalizacaoConsumida.current = false;
    localStorage.removeItem(chaveStorage);
    if (acao === "iniciar") {
      iniciarSemBloqueio(dados);
    } else {
      prepararSessaoSemBloqueio(dados);
      showToast("Atividade anterior descartada. Pronto para começar a nova.", "warning");
    }
  }

  function cancelar(
    pedirConfirmacao = true
  ) {
    if (
      cronometroAtivo &&
      pedirConfirmacao &&
      !window.confirm(
        "Deseja cancelar esta sessão? O tempo não será salvo."
      )
    ) {
      return;
    }

    setSessaoAtiva({
      ...sessaoInicial,
    });

    localStorage.removeItem(chaveStorage);
  }

  return (
    <CronometroContext.Provider
      value={{
        sessaoAtiva,
        segundosDecorridos,
        cronometroAtivo,
        iniciar,
        atualizarDados,
        prepararSessao,
        pausar,
        continuar,
        finalizar,
        cancelar,
      }}
    >
      {children}
      {trocaPendente && (
        <div className="cronometro-bloqueio-overlay" role="presentation">
          <div className="cronometro-bloqueio-modal" role="alertdialog"
            aria-modal="true" aria-labelledby="cronometro-bloqueio-titulo"
            aria-describedby="cronometro-bloqueio-descricao">
            <span className="cronometro-bloqueio-tag">Atividade em execução</span>
            <h2 id="cronometro-bloqueio-titulo">Você já está com uma atividade em andamento</h2>
            <p id="cronometro-bloqueio-descricao">
              {sessaoAtiva.materia || "Atividade"} — {sessaoAtiva.assunto || "Sessão atual"}
              {sessaoAtiva.status === "pausado" ? " (pausada)." : " (cronômetro em execução)."}
              {" "}Você só pode usar um cronômetro por vez.
            </p>
            <p className="cronometro-bloqueio-alerta">
              Se descartar, o tempo e o progresso não salvos desta sessão serão perdidos.
              As atividades já finalizadas e salvas continuam intactas.
            </p>
            <div className="cronometro-bloqueio-acoes">
              <button type="button" className="cronometro-bloqueio-manter"
                onClick={() => setTrocaPendente(null)}>
                Manter atividade atual
              </button>
              <button type="button" className="cronometro-bloqueio-descartar"
                onClick={confirmarTrocaSessao}>
                Descartar e começar outra
              </button>
            </div>
          </div>
        </div>
      )}
    </CronometroContext.Provider>
  );
}

export function useCronometro() {
  const contexto =
    useContext(CronometroContext);

  if (!contexto) {
    throw new Error(
      "useCronometro deve ser utilizado dentro de CronometroProvider."
    );
  }

  return contexto;
}

function carregarSessao(
  chave: string
): SessaoAtiva {
  const salvo =
    localStorage.getItem(chave);

  if (!salvo) {
    return {
      ...sessaoInicial,
    };
  }

  try {
    const carregada = {
      ...sessaoInicial,
      ...JSON.parse(salvo),
    } as SessaoAtiva;

    if (carregada.status !== "parado" && !carregada.sessaoId) {
      carregada.sessaoId = criarIdSessaoLegada(carregada);
    }

    return carregada;
  } catch {
    return {
      ...sessaoInicial,
    };
  }
}

function criarIdSessaoLegada(sessao: SessaoAtiva) {
  const base = [
    sessao.iniciadoEm ?? "sem-inicio",
    sessao.materia,
    sessao.modulo ?? "",
    sessao.assunto,
    sessao.tipo,
  ].join("|");

  let hash = 2166136261;
  for (let indice = 0; indice < base.length; indice += 1) {
    hash ^= base.charCodeAt(indice);
    hash = Math.imul(hash, 16777619);
  }

  return `legacy-${(hash >>> 0).toString(16)}`;
}

function calcularSegundos(
  sessao: SessaoAtiva,
  momentoAtual: number
) {
  if (
    sessao.status === "parado" ||
    !sessao.iniciadoEm
  ) {
    return 0;
  }

  const fim =
    sessao.status === "pausado" &&
    sessao.pausadoEm
      ? new Date(
          sessao.pausadoEm
        ).getTime()
      : momentoAtual;

  const inicio =
    new Date(
      sessao.iniciadoEm
    ).getTime();

  return Math.max(
    0,
    Math.floor(
      (fim - inicio) / 1000
    ) -
      sessao.segundosPausados
  );
}

function tipoPermiteConcluirAssunto(
  tipo: TipoSessao
) {
  return [
    "aula",
    "videoaula",
    "estudo",
    "leitura",
  ].includes(tipo);
}

function mesmoTexto(
  a: string,
  b: string
) {
  return normalizar(a) === normalizar(b);
}

function normalizar(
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
    .replace(/\s+/g, " ");
}

export function formatarTempo(
  segundos: number
) {
  const horas =
    Math.floor(segundos / 3600);

  const minutos =
    Math.floor(
      (segundos % 3600) / 60
    );

  const segundosRestantes =
    segundos % 60;

  return [
    horas,
    minutos,
    segundosRestantes,
  ]
    .map(
      (valor) =>
        String(valor).padStart(
          2,
          "0"
        )
    )
    .join(":");
}
