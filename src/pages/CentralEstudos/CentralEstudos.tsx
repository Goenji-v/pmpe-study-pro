import { IconeEstudo, IconeRecurso } from "../../components/StudyProIcons/IconeEstudo";
import { OrigemAula } from "../../components/OrigemAula";
import { agruparAssuntosParaExibicao } from "../../utils/auditoriaAgrupamentoAssuntos";
import { useTutorialAtivo } from "../../components/Tutorial/useAbrirTutorial";
import { Maximize2, Minimize2, ChevronDown, RefreshCw, PenLine, Check } from "lucide-react";
import { assuntoDaTrilhaRdc, ehGradeSoldadoPMPE } from "../../utils/completarConteudosSoldadoPMPE";
import { armazenamentoSessaoDaConta as sessionStorage } from "../../services/armazenamentoConta";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  useLocation,
  useNavigate,
} from "react-router-dom";

import {
  avaliarRevisaoPorQuestoes,
  resolverAvaliacaoRevisao,
  sessaoExigeResultadoQuestoes,
} from "../../utils/revisoes";
import { planejarRevisaoPendente } from "../../utils/revisaoAdaptativa";
import { BANCAS_CONCURSO, solicitarBancaNaFinalizacao } from "../../utils/bancasConcurso";
import "./CentralEstudos.css";
import "./CentralEstudosModal.css";

import MateriaisDoAssunto from "../../components/MateriaisDoAssunto/MateriaisDoAssunto";
import { formatarDataRevisao } from "../../utils/revisoes";
import { assuntosDoCiclo, referenciasDoCiclo, tituloDoCiclo } from "../../utils/revisoesAssuntoPrincipal";
import { resumoRevisoesDaCentral } from "../../utils/revisoesCentral";
import { localizarReferenciaCanonica } from "../../services/conteudos/sincronizacaoCanonica";
import { rotuloOrigemRevisaoSimulado, useNomesSimuladosDeRevisoes } from "../../utils/origemRevisaoSimulado";
import type { Revisao } from "../../types";

import { useApp } from "../../context/AppContext";

import {
  useCronometro,
} from "../../context/CronometroContext";

import type {
  Dificuldade,
  TipoSessao,
} from "../../types/index";

import type {
  DadosIniciarSessao,
} from "../../context/CronometroContext";

import {
  listarAssuntosUnificadosComModulo,
  listarModulosDaMateria,
} from "../../services/conteudos/navegarConteudos";
import { aulaVista, resolverAulaDaSessao, tituloDaAula } from "../../utils/aulaDaSessao";
import { resolverLinksAtividade } from "../../utils/linksAtividade";
import { criarDadosSessaoDaMissao } from "../../services/conteudos/sincronizacaoCanonica";
import { salvarArquivoMaterial } from "../../services/materiaisService";
import { acumularArquivosFinalizacao, criarArquivoTextoMaterial, observacaoComMaterialDeRecuperacao } from "../../utils/anexosFinalizacao";
import { obterReferenciasDaMissao, planoPMPE } from "../../data/planoPMPE";

type EstadoNavegacaoCentral = {
  origem?: "dashboard" | "plano";
  prefillSessao?: DadosIniciarSessao;
};

const TIPOS_ATIVIDADE_CENTRAL = [
  { tipo: "aula", icone: <IconeEstudo tipo="aula_curso" />, texto: "Aula" },
  { tipo: "questoes", icone: <IconeEstudo tipo="questoes" />, texto: "Questões" },
  { tipo: "revisao", icone: <RefreshCw size={40} strokeWidth={1.8} className="icone-estudo study-pro-icon" aria-hidden="true" />, texto: "Revisão" },
  { tipo: "redacao", icone: <PenLine size={40} strokeWidth={1.8} className="icone-estudo study-pro-icon" aria-hidden="true" />, texto: "Redação" },
] as const;

export default function CentralEstudos() {
  const location = useLocation();
  const emTutorial = useTutorialAtivo();
  const navigate = useNavigate();

  const {
    materias,
    sessoes,
    revisoes,
    configuracoes,
  } = useApp();
  const nomesSimulados = useNomesSimuladosDeRevisoes(revisoes);
  // A lista resumida é derivada das revisões reais; nunca altera o progresso.
  const resumoRevisoes = resumoRevisoesDaCentral(revisoes);

  const {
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
  } = useCronometro();

  const estado = {
    ...sessaoAtiva,
    ativo:
      cronometroAtivo,
    pausado:
      sessaoAtiva.status ===
      "pausado",
  };

  const missaoPlanoAtual = useMemo(
    () =>
      estado.missaoId
        ? planoPMPE
            .flatMap((semana) => semana.dias)
            .flatMap((dia) => dia.missoes)
            .find((missao) => missao.id === estado.missaoId)
        : undefined,
    [estado.missaoId]
  );

  const sessaoVinculadaAConteudo = Boolean(
    missaoPlanoAtual?.conteudo ||
      (estado.missaoId && (estado.assuntoId || estado.aulaId))
  );

  const sessaoVinculadaAAula = Boolean(
    estado.aulaId
  );

  const [mensagem, setMensagem] =
    useState("");
  const assuntoLivreRef = useRef<HTMLInputElement>(null);
  const escolhaRef = useRef<HTMLDetailsElement>(null);
  const [mostrarRevisoes, setMostrarRevisoes] = useState(false);

  const [
    atalhosMateriais,
    setAtalhosMateriais,
  ] = useState<{
    aula?: string;
    questoes?: string;
  }>({});

  useEffect(() => {
    setAtalhosMateriais({});
  }, [
    estado.materia,
    estado.materiaId,
    estado.modulo,
    estado.moduloId,
    estado.assunto,
    estado.assuntoId,
  ]);

const [
  modalFinalizacaoAberto,
  setModalFinalizacaoAberto,
] = useState(false);

  const [modoFoco, setModoFoco] = useState(false);
  const emFoco = modoFoco && cronometroAtivo;
  useEffect(() => {
    if (!cronometroAtivo) setModoFoco(false);
    if (!emFoco || modalFinalizacaoAberto) return;
    function sair(evento: KeyboardEvent) {
      if (evento.key === "Escape" && !document.querySelector('[role="dialog"]')) setModoFoco(false);
    }
    window.addEventListener("keydown", sair);
    return () => window.removeEventListener("keydown", sair);
  }, [emFoco, cronometroAtivo, modalFinalizacaoAberto]);

const [
  minutosFinalizacao,
  setMinutosFinalizacao,
] = useState("");

const [
  quantidadeQuestoes,
  setQuantidadeQuestoes,
] = useState("");

const [
  quantidadeAcertos,
  setQuantidadeAcertos,
] = useState("");

const [
  banca,
  setBanca,
] = useState("");

const [
  dificuldade,
  setDificuldade,
] = useState<Dificuldade>(
  "media"
);

const [
  avaliacaoRevisao,
  setAvaliacaoRevisao,
] = useState<
  "facil" | "media" | "dificil"
>("media");


const [
  observacaoFinalizacao,
  setObservacaoFinalizacao,
] = useState("");

const [
  conteudoConcluido,
  setConteudoConcluido,
] = useState(true);

const [
  pontoParada,
  setPontoParada,
] = useState("");

const [
  ficouComDuvida,
  setFicouComDuvida,
] = useState(false);

const [
  duvidaFinalizacao,
  setDuvidaFinalizacao,
] = useState("");

const [
  concluirAssunto,
  setConcluirAssunto,
] = useState(false);

const [
  arquivosFinalizacao,
  setArquivosFinalizacao,
] = useState<File[]>([]);

const [
  textoMaterialFinalizacao,
  setTextoMaterialFinalizacao,
] = useState("");

const [
  salvandoFinalizacao,
  setSalvandoFinalizacao,
] = useState(false);

  const prefillAplicadoRef = useRef(false);

  useEffect(() => {
    if (emTutorial || prefillAplicadoRef.current || materias.length === 0) {
      return;
    }

    const estadoNavegacao =
      location.state as EstadoNavegacaoCentral | null;

    let prefill = estadoNavegacao?.prefillSessao;

    if (!prefill) {
      const prefillSalvo = sessionStorage.getItem(
        "pmpe:central-estudos:prefill"
      );

      if (prefillSalvo) {
        try {
          prefill = JSON.parse(prefillSalvo) as DadosIniciarSessao;
        } catch {
          sessionStorage.removeItem(
            "pmpe:central-estudos:prefill"
          );
        }
      }
    }

    if (!prefill) {
      return;
    }

    // Conteúdo canônico pode ser reconstruído com segurança. Missões livres
    // podem ter sido adaptadas pelo diagnóstico; nesses casos preservamos a
    // matéria/assunto recebidos do Plano em vez de voltar ao texto estático.
    if (prefill.missaoId) {
      const missao = planoPMPE
        .flatMap((semana) => semana.dias)
        .flatMap((dia) => dia.missoes)
        .find((item) => item.id === prefill?.missaoId);

      if (missao && obterReferenciasDaMissao(missao).length > 0) {
        const objetivoRecebido = prefill.objetivo;
        const canonica = criarDadosSessaoDaMissao(
          materias,
          missao,
          prefill.semana ?? 1,
          prefill.dia ?? 1
        );

        prefill = {
          ...prefill,
          ...canonica,
          objetivo: objetivoRecebido ?? canonica.objetivo,
        };
      }
    }

    const materia =
      materias.find((item) => item.id === prefill.materiaId) ??
      materias.find((item) => item.nome === prefill.materia);

    const modulos = materia
      ? listarModulosDaMateria(materia)
      : [];

    let modulo =
      modulos.find((item) => item.id === prefill.moduloId) ??
      modulos.find((item) => item.nome === prefill.modulo) ??
      modulos.find((item) =>
        item.assuntos.some((assunto) =>
          assunto.id === prefill.assuntoId ||
          assunto.nome === prefill.assunto
        )
      ) ??
      modulos[0];

    let assunto =
      modulo?.assuntos.find((item) => item.id === prefill.assuntoId) ??
      modulo?.assuntos.find((item) => item.nome === prefill.assunto);

    // Um atalho do curso pode trazer só o link da aula e o ID antigo.
    const entrada = prefill;
    let aulaId = entrada.aulaId;
    const destino = !entrada.missaoId && !entrada.revisaoId && materia && entrada.urlAula
      ? listarAssuntosUnificadosComModulo(materia).filter(item =>
          item.assunto.aulas?.some(a => a.url === entrada.urlAula))
      : [];
    if (destino.length === 1 && (!assunto || destino[0].assunto.id === assunto.id ||
        destino[0].assunto.idsLegados?.includes(assunto.id) || entrada.assuntoId?.startsWith("curso:"))) {
      const bloco = destino[0];
      modulo = bloco.modulo;
      assunto = bloco.assunto;
      aulaId = resolverAulaDaSessao(assunto.aulas ?? [], entrada.aulaId, entrada.urlAula)?.id;
    }

    prefillAplicadoRef.current = true;

    prepararSessao({
      materia: prefill.revisaoId && prefill.tipo === "revisao"
        ? prefill.materia
        : materia?.nome ?? prefill.materia,
      materiaId: prefill.revisaoId && prefill.tipo === "revisao"
        ? prefill.materiaId
        : materia?.id ?? prefill.materiaId,
      modulo: prefill.revisaoId && prefill.tipo === "revisao"
        ? prefill.modulo
        : modulo?.nome ?? prefill.modulo,
      moduloId: prefill.revisaoId && prefill.tipo === "revisao"
        ? prefill.moduloId
        : modulo?.id ?? prefill.moduloId,
      assunto: prefill.revisaoId && prefill.tipo === "revisao"
        ? prefill.assunto
        : assunto?.nome ?? prefill.assunto,
      assuntoId: prefill.revisaoId && prefill.tipo === "revisao"
        ? prefill.assuntoId
        : assunto?.id ?? prefill.assuntoId,
      aulaId,
      tipo:
        prefill.tipo === "estudo"
          ? "aula"
          : prefill.tipo,
      revisaoId: prefill.revisaoId,
      formatoRevisao: prefill.formatoRevisao,
      objetivo: prefill.objetivo ?? "",
      observacao: prefill.observacao ?? "",
      missaoId: prefill.missaoId,
      semana: prefill.semana,
      dia: prefill.dia,
      urlAula: prefill.urlAula,
      urlQuestoes: prefill.urlQuestoes,
    });

    sessionStorage.removeItem(
      "pmpe:central-estudos:prefill"
    );

    if (location.state) {
      navigate(location.pathname, {
        replace: true,
        state: null,
      });
    }
  }, [
    emTutorial,
    location.pathname,
    location.state,
    materias,
    navigate,
    prepararSessao,
  ]);

  const materiaSelecionada =
    useMemo(
      () =>
        materias.find(
          (materia) =>
            materia.id === estado.materiaId ||
            materia.nome === estado.materia
        ),
      [materias, estado.materia, estado.materiaId]
    );

  const assuntosComModulo = useMemo(
    () =>
      materiaSelecionada
        ? listarAssuntosUnificadosComModulo(materiaSelecionada)
        : [],
    [materiaSelecionada]
  );

  const opcoesDeAssunto = useMemo(() => {
    const grupos = agruparAssuntosParaExibicao(materiaSelecionada?.nome ?? "", "central",
      assuntosComModulo.map(item => item.assunto), true);
    const fonologia = grupos.find(g => g.tipo === "tema");
    const demais = grupos.filter(g => g !== fonologia).flatMap(g => g.assuntos);
    return {
      fonologia: fonologia?.assuntos ?? [],
      comuns: demais.filter(a => a.identidadeConteudo?.status !== "revisar"),
      separados: demais.filter(a => a.identidadeConteudo?.status === "revisar"),
    };
  }, [materiaSelecionada, assuntosComModulo]);

  const selecaoAssunto = useMemo(() => {
    const porAlias = assuntosComModulo.find(({assunto}) => assunto.id === estado.assuntoId ||
      (estado.assuntoId && assunto.idsLegados?.includes(estado.assuntoId)));
    if (porAlias) return porAlias;
    if (materiaSelecionada && estado.assunto && (estado.revisaoId || estado.assuntoId)) {
      const referencia = localizarReferenciaCanonica([materiaSelecionada], {
        materia: materiaSelecionada.nome, assunto: estado.assunto, assuntoId: estado.assuntoId
      });
      if (referencia) return referencia;
    }
    const modulo = materiaSelecionada?.modulos?.find(m => m.id === estado.moduloId);
    const exato = modulo?.assuntos.find(a => a.id === estado.assuntoId);
    const unificado = assuntosComModulo.find(({ assunto }) => assunto.id === estado.assuntoId);
    if (unificado && (!modulo || modulo.id === unificado.modulo.id)) return unificado;
    if (modulo && exato) return { modulo, assunto: exato };
    return assuntosComModulo.find(({ assunto }) => assunto.id === estado.assuntoId) ??
      assuntosComModulo.find(({ assunto }) => estado.assuntoId && assunto.idsLegados?.includes(estado.assuntoId)) ??
      assuntosComModulo.find(({ assunto }) => assunto.nome === estado.assunto);
  }, [assuntosComModulo, materiaSelecionada, estado.moduloId, estado.assunto, estado.assuntoId, estado.revisaoId]);

  const assuntoSelecionado = selecaoAssunto?.assunto;
  const outrosDoCiclo = useMemo(() => {
    if (estado.tipo !== "revisao" || !estado.revisaoId || !materiaSelecionada) return [];
    const atual = revisoes.find(r => r.id === estado.revisaoId);
    if (!atual) return [];
    const ids = new Set(referenciasDoCiclo(atual, revisoes).map(r => r.assuntoId));
    return assuntosComModulo.filter(({assunto}) => assunto.id !== assuntoSelecionado?.id &&
      (ids.has(assunto.id) || assunto.idsLegados?.some(id => ids.has(id))));
  }, [estado.revisaoId, estado.tipo, materiaSelecionada, revisoes, assuntosComModulo, assuntoSelecionado]);
  const [consulta, setConsulta] = useState<{revisaoId?:string; assuntoId:string}>();
  const apoio = consulta && consulta.revisaoId === estado.revisaoId
    ? outrosDoCiclo.find(item => item.assunto.id === consulta.assuntoId) : undefined;

  const aulasDisponiveis = useMemo(
    () =>
      [...(assuntoSelecionado?.aulas ?? [])]
        .sort((aulaA, aulaB) => aulaA.ordem - aulaB.ordem),
    [assuntoSelecionado]
  );

  const usaAulas = ["aula","questoes","revisao"].includes(estado.tipo);
  const mostrarAulas = usaAulas && aulasDisponiveis.length > 0 && !estado.ativo;
  const variasAulas = usaAulas && aulasDisponiveis.length > 1;
  const aulaSelecionada = usaAulas
    ? resolverAulaDaSessao(aulasDisponiveis, estado.aulaId, estado.urlAula)
    : undefined;
  const faltaAula = variasAulas && !aulaSelecionada;
  const nomeAula = estado.ativo && estado.aulaNome ? estado.aulaNome : aulaSelecionada
    ? tituloDaAula(aulaSelecionada, aulasDisponiveis.indexOf(aulaSelecionada)) : undefined;

  const vistas = aulasDisponiveis.filter(aulaVista).length;
  const assuntoComAula = nomeAula && [assuntoSelecionado?.nome ?? estado.assunto, nomeAula].join(" — ");

  const assuntoRdc = Boolean(
    materiaSelecionada && assuntoSelecionado && ehGradeSoldadoPMPE(configuracoes) &&
      assuntoDaTrilhaRdc(materiaSelecionada, assuntoSelecionado)
  );
  const concluirAula = estado.tipo === "aula" && (assuntoRdc || aulasDisponiveis.length > 1) && Boolean(aulaSelecionada);

  const materiaObrigatoria =
    estado.tipo === "aula" ||
    estado.tipo === "questoes" ||
    estado.tipo === "revisao";

  const assuntoLivre =
    estado.tipo === "simulado";

  const formatoRevisao = estado.formatoRevisao ?? "teoria";

  const revisaoPorQuestoes = estado.tipo === "revisao" && formatoRevisao === "questoes";
  const solicitarBanca = solicitarBancaNaFinalizacao(
    estado.tipo,
    estado.tipo === "revisao" ? formatoRevisao : undefined
  );
  const linksAtividade = resolverLinksAtividade({
    urlAulaSessao: estado.urlAula,
    urlQuestoesSessao: estado.urlQuestoes,
    urlAulaSelecionada: aulaSelecionada?.url,
    urlAulaAssunto: assuntoSelecionado?.aula,
    urlQuestoesAssunto: assuntoSelecionado?.questoes,
    urlAulaMaterial: atalhosMateriais.aula,
    urlQuestoesMaterial: atalhosMateriais.questoes,
  });
  // Uma aula sem link não pode abrir a primeira aula do bloco por engano.
  const urlAulaPrincipal = variasAulas
    ? (aulaSelecionada?.url && /^https?:\/\//i.test(aulaSelecionada.url) ? aulaSelecionada.url : undefined)
    : linksAtividade.aula;
  const urlQuestoesPrincipal = linksAtividade.questoes;
  const finalizacaoComQuestoes = sessaoExigeResultadoQuestoes(
    estado.tipo,
    estado.tipo === "revisao" ? formatoRevisao : undefined
  );
  const avaliacaoAutomatica = quantidadeQuestoes.trim() && quantidadeAcertos.trim()
    ? avaliarRevisaoPorQuestoes(Number(quantidadeQuestoes), Number(quantidadeAcertos)) : null;
  const rotulosAvaliacao = { facil: "Fácil", media: "Média", dificil: "Difícil" };


  function alterarCampo(
    campo:
      | "materiaId"
      | "modulo"
      | "moduloId"
      | "assunto"
      | "assuntoId"
      | "objetivo"
      | "observacao",
    valor: string
  ) {
    if (campo === "assunto") {
      atualizarDados({assunto:valor, assuntoId:undefined, aulaId:undefined, urlAula:undefined, urlQuestoes:undefined});
      return;
    }
    atualizarDados({
      [campo]:
        valor,
    });
  }

  function selecionarRevisaoPendente(revisao: Revisao) {
    if (cronometroAtivo) return;
    const referencia = localizarReferenciaCanonica(materias, {
      materia: revisao.materia, materiaId: revisao.materiaId,
      modulo: revisao.modulo, moduloId: revisao.moduloId,
      assunto: revisao.assunto, assuntoId: revisao.assuntoId,
    });
    const plano = planejarRevisaoPendente(revisao);
    prepararSessao({
      materia: referencia?.materia.nome ?? revisao.materia,
      // IDs históricos ficam na sessão vinculada: a conclusão exige o
      // mesmo identificador da revisão, mesmo após uma renomeação de conteúdo.
      materiaId: revisao.materiaId,
      modulo: referencia?.modulo.nome ?? revisao.modulo,
      moduloId: revisao.moduloId,
      assunto: referencia?.assunto.nome ?? revisao.assunto,
      assuntoId: revisao.assuntoId,
      tipo: "revisao", revisaoId: revisao.id,
      formatoRevisao: plano.formatoInicial,
      objetivo: "Revisar " + (assuntosDoCiclo(revisao, revisoes).join(" · ") || revisao.assunto),
      observacao: "Revisão etapa " + revisao.etapa + " · " + plano.titulo,
    });
    setMostrarRevisoes(false);
    setMensagem("Revisão selecionada. Ela será concluída somente ao finalizar a sessão.");
  }

  function alterarTipo(
    tipo: TipoSessao
  ) {
    if (cronometroAtivo) {
      return;
    }

    setMensagem("");

    if (
      estado.revisaoId &&
      estado.tipo === "revisao"
    ) {
      if (tipo === "questoes") {
        atualizarDados({
          formatoRevisao: "questoes",
        });
        setMensagem(
          "Revisão vinculada preservada. Formato alterado para Questões."
        );
        return;
      }

      if (tipo === "aula") {
        atualizarDados({
          formatoRevisao: "teoria",
        });
        setMensagem(
          "Revisão vinculada preservada. Formato alterado para Teoria."
        );
        return;
      }

      if (tipo === "revisao") {
        return;
      }
    }

    if (tipo !== "simulado") {
      atualizarDados({
        tipo,
        // Uma revisão começa com a escolha em branco, mesmo após estudar uma aula.
        ...(tipo === "revisao" && estado.tipo !== "revisao" && aulasDisponiveis.length > 1
          ? {aulaId: undefined, urlAula: undefined,
              ...(estado.objetivo === "Estudar " + estado.assunto + " · " + aulaSelecionada?.nome ? {objetivo:""} : {})}
          : {}),
        formatoRevisao:
          tipo === "revisao"
            ? estado.formatoRevisao ?? "teoria"
            : undefined,
      });

      return;
    }

    atualizarDados({
      tipo,
      formatoRevisao: undefined,
      materia: "",
      materiaId: undefined,
      modulo: undefined,
      moduloId: undefined,
      assunto: "",
      assuntoId: undefined,
      aulaId: undefined,
      urlAula: undefined,
      urlQuestoes: undefined,
    });
  }

  function selecionarMateria(
    materiaId: string
  ) {
    if (cronometroAtivo) {
      return;
    }

    const materia = materias.find(
      (item) => item.id === materiaId
    );

    const primeiroModulo = materia
      ? listarModulosDaMateria(materia)[0]
      : undefined;

    atualizarDados({
      materia: materia?.nome ?? "",
      materiaId: materia?.id,
      modulo: primeiroModulo?.nome,
      moduloId: primeiroModulo?.id,
      assunto: "",
      assuntoId: undefined,
      aulaId: undefined,
      urlAula: undefined,
      urlQuestoes: undefined,
    });
  }

  function selecionarAssunto(
    assuntoId: string
  ) {
    const selecao = assuntosComModulo.find(
      ({ assunto }) => assunto.id === assuntoId
    );
    const assunto = selecao?.assunto;
    const proximaAula = assunto?.aulas?.length === 1 ? assunto.aulas[0] : undefined;

    atualizarDados({
      modulo: selecao?.modulo.nome,
      moduloId: selecao?.modulo.id,
      assunto: assunto?.nome ?? "",
      assuntoId: assunto?.id,
      aulaId: proximaAula?.id,
      urlAula: proximaAula?.url ?? ((assunto?.aulas?.length ?? 0) > 1 ? undefined : assunto?.aula),
      urlQuestoes: assunto?.questoes,
    });
  }

  function selecionarAula(
    aulaId: string
  ) {
    const aula = aulasDisponiveis.find(
      (item) => item.id === aulaId
    );

    if (!aula || estado.ativo) return;
    setMensagem("");
    const anterior = aulaSelecionada?.nome;
    const objetivo = anterior && estado.objetivo.endsWith(anterior) && estado.objetivo.startsWith("Estudar ")
      ? estado.objetivo.slice(0, -anterior.length) + aula.nome
      : estado.objetivo;
    atualizarDados({ aulaId:aula.id, urlAula:aula.url, objetivo });
  }

  function iniciarSessao() {
    setMensagem("");

    if (faltaAula) {
      const escolha = escolhaRef.current;
      if (escolha) {
        escolha.open = true;
        escolha.querySelector("input")?.focus();
        escolha.scrollIntoView({block:"center"});
      }
      return;
    }
    // Uma missão genérica sem aula explícita não pode encerrar o bloco inteiro.
    const semAulaDaMissao = variasAulas && missaoPlanoAtual &&
      !obterReferenciasDaMissao(missaoPlanoAtual).some(ref => ref.aulaId === aulaSelecionada?.id);
    const iniciada =
      iniciar({
        materia:
          estado.materia,

        materiaId:
          estado.materiaId,

        modulo:
          estado.modulo,

        moduloId:
          estado.moduloId,

        assunto:
          estado.assunto,

        assuntoId:
          estado.assuntoId,

        aulaId: usaAulas ? aulaSelecionada?.id ?? estado.aulaId : undefined,
        aulaNome: nomeAula,

        tipo:
          estado.tipo,

        formatoRevisao:
          estado.tipo === "revisao" ? formatoRevisao : undefined,

        objetivo:
          estado.objetivo,

        observacao:
          estado.observacao,

        revisaoId: estado.revisaoId,
        missaoId: semAulaDaMissao ? undefined : estado.missaoId,
        semana: semAulaDaMissao ? undefined : estado.semana,
        dia: semAulaDaMissao ? undefined : estado.dia,

        urlAula: variasAulas ? urlAulaPrincipal : estado.urlAula,

        urlQuestoes:
          estado.urlQuestoes,
      });

    if (iniciada) {
      setMensagem(
        "Sessão iniciada."
      );
    }
  }

  function pausarSessao() {
    pausar();
  }

  function continuarSessao() {
    continuar();
  }

  function cancelarSessao() {
    cancelar(
      cronometroAtivo
    );

    setMensagem("");
  }

  function abrirModalFinalizacao() {
    if (!cronometroAtivo) {
      return;
    }

    const minutosCronometro =
      Math.max(
        1,
        Math.round(
          segundosDecorridos /
          60
        )
      );

    setMinutosFinalizacao(
      String(
        minutosCronometro
      )
    );

    setQuantidadeQuestoes("");
    setQuantidadeAcertos("");
    setBanca("");
    setDificuldade("media");
    setAvaliacaoRevisao("media");
    setConteudoConcluido(true);
    setPontoParada("");
    setFicouComDuvida(false);
    setDuvidaFinalizacao("");
    setConcluirAssunto(false);
    setArquivosFinalizacao([]);
    setTextoMaterialFinalizacao("");
    setSalvandoFinalizacao(false);

    setObservacaoFinalizacao(
      estado.observacao || ""
    );

    setModalFinalizacaoAberto(
      true
    );
  }

  async function salvarMateriaisDaFinalizacao(
    materia: string,
    assunto: string,
    dataSessao: string
  ) {
    const itens: Array<{
      arquivo: File;
      nome: string;
    }> = arquivosFinalizacao.map((arquivo) => ({
      arquivo,
      nome: nomeSemExtensao(arquivo.name) || "Material da sessão",
    }));

    const texto = textoMaterialFinalizacao.trim();
    if (texto) {
      const nomeBase = `Anotações - ${assunto || "sessão"}`;
      itens.push({
        nome: nomeBase,
        arquivo: criarArquivoTextoMaterial(`${slugArquivo(nomeBase)}.txt`, texto),
      });
    }

    if (itens.length === 0) {
      return { salvos: 0, falhas: 0 };
    }

    const resultados = await Promise.allSettled(
      itens.map(({ arquivo, nome }) =>
        salvarArquivoMaterial({
          nome,
          materia,
          materiaId: estado.materiaId,
          modulo: estado.modulo,
          moduloId: estado.moduloId,
          assunto,
          assuntoId: estado.assuntoId,
          observacao: `Anexado ao finalizar a sessão de ${new Date(dataSessao).toLocaleString("pt-BR")}.`,
          arquivo,
        })
      )
    );

    return resultados.reduce(
      (total, resultado) => {
        if (resultado.status === "fulfilled") {
          total.salvos += 1;
        } else {
          total.falhas += 1;
          console.error("Falha ao anexar material à sessão:", resultado.reason);
        }
        return total;
      },
      { salvos: 0, falhas: 0 }
    );
  }

  async function confirmarFinalizacao() {
    if (salvandoFinalizacao) {
      return;
    }

    const minutos =
      Number(
        minutosFinalizacao
          .trim()
          .replace(
            ",",
            "."
          )
      );

    if (
      !Number.isFinite(
        minutos
      ) ||
      minutos < 1 ||
      minutos > 1440
    ) {
      window.alert(
        "Informe um tempo válido entre 1 e 1440 minutos."
      );

      return;
    }

    if (
      estado.tipo === "aula" &&
      !conteudoConcluido &&
      !pontoParada.trim()
    ) {
      window.alert(
        "Informe onde você parou na aula para conseguir retomar depois."
      );
      return;
    }

    if (
      estado.tipo === "aula" &&
      conteudoConcluido &&
      ficouComDuvida &&
      !duvidaFinalizacao.trim()
    ) {
      window.alert(
        "Escreva qual dúvida ficou antes de salvar."
      );
      return;
    }

    let totalQuestoes:
      number | undefined;

    let acertos:
      number | undefined;

    let erros:
      number | undefined;

    const exigeQuestoes =
      finalizacaoComQuestoes;
    const informouQuestoesNaRevisao =
      estado.tipo === "revisao" &&
      (quantidadeQuestoes.trim() !== "" ||
        quantidadeAcertos.trim() !== "");
    const deveValidarQuestoes =
      exigeQuestoes || informouQuestoesNaRevisao;

    if (deveValidarQuestoes) {
      totalQuestoes =
        Number(
          quantidadeQuestoes
        );

      acertos =
        Number(
          quantidadeAcertos
        );

      if (
        !Number.isInteger(
          totalQuestoes
        ) ||
        totalQuestoes < 1
      ) {
        window.alert(
          "Informe a quantidade de questões realizadas."
        );

        return;
      }

      if (
        !quantidadeAcertos.trim() ||
        !Number.isInteger(
          acertos
        ) ||
        acertos < 0 ||
        acertos >
          totalQuestoes
      ) {
        window.alert(
          "Informe uma quantidade válida de acertos."
        );

        return;
      }

      erros =
        totalQuestoes -
        acertos;
    }

    const avaliacaoFinalRevisao =
      estado.tipo === "revisao"
        ? resolverAvaliacaoRevisao({
            formato: formatoRevisao,
            avaliacaoManual: avaliacaoRevisao,
            total: totalQuestoes,
            acertos,
          })
        : null;

    if (
      estado.tipo === "revisao" &&
      !avaliacaoFinalRevisao
    ) {
      window.alert(
        "Não foi possível calcular como foi a revisão."
      );
      return;
    }

    setSalvandoFinalizacao(true);

    const resultado =
      finalizar({
        minutosReais:
          Math.round(
            minutos
          ),

        observacao:
          observacaoComMaterialDeRecuperacao(observacaoFinalizacao, textoMaterialFinalizacao),

        quantidadeQuestoes:
          totalQuestoes,

        quantidadeAcertos:
          acertos,

        quantidadeErros:
          erros,

        banca: solicitarBanca ? banca.trim() || undefined : undefined,

        dificuldade:
          exigeQuestoes && estado.tipo !== "revisao"
            ? dificuldade
            : undefined,

        avaliacaoRevisao:
          estado.tipo === "revisao"
            ? avaliacaoFinalRevisao ?? undefined
            : undefined,

        formatoRevisao:
          estado.tipo === "revisao"
            ? formatoRevisao
            : undefined,

        conteudoConcluido:
          estado.tipo === "aula"
            ? conteudoConcluido
            : undefined,

        pontoParada:
          estado.tipo === "aula" && !conteudoConcluido
            ? pontoParada.trim()
            : undefined,

        duvida:
          estado.tipo === "aula" && conteudoConcluido && ficouComDuvida
            ? duvidaFinalizacao.trim()
            : undefined,

        concluirAssunto: concluirAssunto && estado.tipo === "aula",
      });

    if (!resultado) {
      setSalvandoFinalizacao(false);
      return;
    }

    const materiais = await salvarMateriaisDaFinalizacao(
      resultado.sessao.materia,
      resultado.sessao.assunto,
      resultado.sessao.data
    );

    setSalvandoFinalizacao(false);
    setModalFinalizacaoAberto(
      false
    );

    const mensagemBase =
      estado.tipo === "aula" &&
      resultado.sessao.conteudoConcluido === false
        ? `Sessão salva. Aula pendente para retomar em ${resultado.sessao.pontoParada ?? "onde você parou"}.`
        : estado.tipo === "aula" &&
            resultado.sessao.duvida
          ? "Sessão salva. Aula concluída e dúvida registrada na revisão adaptativa."
          : estado.tipo === "simulado"
        ? "Simulado salvo no histórico."
        : estado.tipo === "questoes"
          ? "Treino salvo nas estatísticas. Agenda de revisões mantida."
        : resultado.revisaoConcluida
          ? resultado.proximaRevisao
            ? `Sessão salva e revisão concluída. ${descreverProximaRevisao(resultado.proximaRevisao)}`
            : "Sessão salva e revisão concluída. O próximo retorno precisa ser conferido no aviso de continuidade."
        : estado.tipo === "revisao" && resultado.proximaRevisao
          ? `Sessão salva. ${descreverProximaRevisao(resultado.proximaRevisao)}`
        : resultado.revisaoCriada
          ? "Sessão salva. Assunto concluído e revisão programada."
          : "Sessão salva sem duplicar o tempo.";

    const mensagemMateriais = materiais.falhas > 0
      ? ` ${materiais.salvos} material(is) salvo(s), mas ${materiais.falhas} não puderam ser enviados. Você pode reenviá-los pelo Centro de Materiais. O texto digitado, se houver, está preservado na observação do histórico desta sessão.`
      : materiais.salvos > 0
        ? ` ${materiais.salvos} material(is) salvo(s) no Centro de Materiais.`
        : "";

    setMensagem(
      `${mensagemBase}${mensagemMateriais}`
    );
  }

  return (
    <section className="central-estudos-container" data-foco={emFoco}>
      <div className="central-estudos-cabecalho">
        <div>
          <h1>
            ⏱ Central de Estudos
          </h1>

          <p>
            Uma sessão, um único tempo.
            Aula, revisão e redação ficam
            organizadas no conteúdo correto.
          </p>
        </div>

        <div className="central-estudos-total">
          <span>
            Sessões registradas
          </span>

          <strong>
            {sessoes.length}
          </strong>
        </div>
      </div>

      {mensagem && (
        <div className="central-estudos-mensagem">
          {mensagem}
        </div>
      )}

      <div className="central-estudos-grid">
        <div className="central-estudos-configuracao">
          <h2>
            Tipo de atividade
          </h2>

          <div className="central-estudos-tipos">
            {TIPOS_ATIVIDADE_CENTRAL.map((atividade) => (
              <BotaoTipo
                key={atividade.tipo}
                ativo={estado.tipo === atividade.tipo}
                icone={atividade.icone}
                texto={atividade.texto}
                onClick={() => alterarTipo(atividade.tipo)}
              />
            ))}
          </div>

          <div className="central-estudos-formulario">
            <div className="central-estudos-campo">
              <label>
                Matéria
                {!materiaObrigatoria && (
                  <small>
                    {" "}
                    (opcional)
                  </small>
                )}
              </label>

              <select
                value={
                  materiaSelecionada?.id ?? ""
                }
                onChange={(evento) =>
                  selecionarMateria(
                    evento.target
                      .value
                  )
                }
                disabled={
                  estado.ativo
                }
              >
                <option value="">
                  {materiaObrigatoria
                    ? "Selecione a matéria"
                    : "Atividade geral"}
                </option>

                {materias.map(
                  (materia) => (
                    <option
                      key={
                        materia.id
                      }
                      value={
                        materia.id
                      }
                    >
                      {
                        materia.nome
                      }
                    </option>
                  )
                )}
              </select>
            </div>

            <div className="central-estudos-campo">
              <label>
                {estado.tipo === "simulado"
                  ? "Nome do simulado"
                  : "Assunto"}
              </label>

              {assuntoLivre ? (
                <input
                  value={
                    estado.assunto
                  }
                  onChange={(
                    evento
                  ) =>
                    atualizarDados({
                      assunto: evento.target.value,
                      assuntoId: undefined,
                    })
                  }
                  disabled={
                    estado.ativo
                  }
                  placeholder="Digite o nome do simulado"
                />
              ) : (
                <>
                  <select
                    value={
                      assuntoSelecionado?.id ?? estado.assuntoId ?? ""
                    }
                    onChange={(
                      evento
                    ) =>
                      selecionarAssunto(
                        evento.target.value
                      )
                    }
                    disabled={
                      estado.ativo ||
                      !estado.materia
                    }
                  >
                    <option value="">
                      {estado.materia
                        ? "Selecione o assunto"
                        : "Selecione primeiro a matéria"}
                    </option>

                    {opcoesDeAssunto.fonologia.length > 0 && (
                      <optgroup label="Fonologia">
                        {opcoesDeAssunto.fonologia.map(a => <option key={a.id} value={a.id}>{a.nome}</option>)}
                      </optgroup>
                    )}
                    {opcoesDeAssunto.comuns.map(a => <option key={a.id} value={a.id}>{a.nome}</option>)}
                    {opcoesDeAssunto.separados.length > 0 && (
                      <optgroup label="Assuntos separados">
                        {opcoesDeAssunto.separados.map(a => <option key={a.id} value={a.id}>{a.nome}</option>)}
                      </optgroup>
                    )}
                  </select>

                  {assuntoComAula ? (
                    <div className="central-assunto-escolhido">
                      <output aria-label="Assunto e aula">{assuntoComAula}</output>
                      {aulaSelecionada && <OrigemAula aula={aulaSelecionada}/>}
                      {aulaSelecionada && !mostrarAulas && aulaVista(aulaSelecionada) &&
                        <span className="central-topico-feito"><Check size={15} aria-hidden="true" /> Vista</span>}
                      {!estado.ativo && <button type="button" onClick={() => {
                        alterarCampo("assunto", "");
                        requestAnimationFrame(() => assuntoLivreRef.current?.focus());
                      }}>Digitar outro assunto</button>}
                    </div>
                  ) : (
                    <input
                      ref={assuntoLivreRef}
                      value={estado.assunto}
                      onChange={evento => alterarCampo("assunto", evento.target.value)}
                      disabled={estado.ativo}
                      placeholder="Ou digite um assunto personalizado"
                    />
                  )}
                </>
              )}
            </div>

            {mostrarAulas && (
              <details className="central-topicos" key={assuntoSelecionado?.id} ref={escolhaRef} open>
                <summary>
                  <span>{estado.tipo === "revisao" ? "Aula para revisar" : "Aulas do assunto"}
                    <b>{vistas} de {aulasDisponiveis.length} {variasAulas ? "vistas" : "vista"}</b>
                  </span>
                  <ChevronDown size={19} aria-hidden="true" />
                </summary>
                <p>{!variasAulas && aulaSelecionada
                  ? "A única aula deste assunto já está selecionada."
                  : estado.tipo === "revisao" ? "Selecione uma aula para esta sessão. A revisão continua vinculada ao assunto."
                  : estado.tipo === "questoes" ? "As questões serão registradas na aula escolhida."
                  : "Selecione a aula que você vai estudar agora."}</p>
                <ol role="radiogroup" aria-label="Aula da sessão" aria-required="true">
                  {aulasDisponiveis.map((aula, indice) => {
                    const url = aula.url && /^https?:\/\//i.test(aula.url) ? aula.url : undefined;
                    const titulo = tituloDaAula(aula, indice);
                    const vista = aulaVista(aula);
                    return <li key={aula.id}>
                      <label>
                        <input type="radio" name="aula-da-sessao" value={aula.id}
                          checked={aulaSelecionada?.id === aula.id}
                          onChange={() => selecionarAula(aula.id)}/>
                        <span>{titulo} <OrigemAula aula={aula}/>
                          {vista && <span className="central-topico-feito"><Check size={15} aria-hidden="true" /> Vista</span>}
                          {!vista && <small>{aula.progresso?.status === "em_andamento" ? "Em andamento" : "Ainda não vista"}</small>}
                          {!url && <small>Sem link de aula</small>}
                        </span>
                      </label>
                      {url && <a href={url} target="_blank" rel="noopener noreferrer"
                        aria-label={"Selecionar e abrir " + titulo} onClick={() => selecionarAula(aula.id)}>
                        <IconeRecurso recurso={{ url, categoriaLink: "aula" }} />
                      </a>}
                    </li>;
                  })}
                </ol>
              </details>
            )}

            {(aulaSelecionada?.progresso?.status === "em_andamento" || aulaSelecionada?.progresso?.duvida) && (
                <div className="central-estudos-campo">
                  {aulaSelecionada?.progresso?.status === "em_andamento" && (
                    <small>
                      ⏸ Em andamento · retomar em{" "}
                      <strong>{aulaSelecionada.progresso.pontoParada || "ponto salvo"}</strong>
                      {aulaSelecionada.progresso.observacao
                        ? ` · ${aulaSelecionada.progresso.observacao}`
                        : ""}
                    </small>
                  )}

                  {aulaSelecionada?.progresso?.status === "concluida" &&
                    aulaSelecionada.progresso.duvida && (
                      <small>
                        ⚠ Dúvida registrada: {aulaSelecionada.progresso.duvida}
                      </small>
                    )}
                </div>
              )}

            {estado.tipo === "revisao" && (
              <div className="central-estudos-campo central-estudos-revisao-formato">
                <label>Formato da revisão</label>
                <div className="central-revisao-opcoes">
                  <button
                    type="button"
                    className={formatoRevisao === "teoria" ? "ativo" : ""}
                    onClick={() => atualizarDados({ formatoRevisao: "teoria" })}
                    disabled={estado.ativo}
                  >
                    📖 Teoria
                  </button>
                  <button
                    type="button"
                    className={formatoRevisao === "questoes" ? "ativo" : ""}
                    onClick={() => atualizarDados({ formatoRevisao: "questoes" })}
                    disabled={estado.ativo}
                  >
                    📝 Questões
                  </button>
                </div>
                <small>
                  {formatoRevisao === "teoria"
                    ? "Releitura, resumo, anotações ou revisão do material."
                    : "Ao finalizar, informe total, acertos, banca e dificuldade. O desempenho entra nas estatísticas do assunto."}
                </small>
              </div>
            )}

            {estado.tipo === "revisao" && (
              <div className="central-estudos-revisoes-acesso">
                <button
                  type="button"
                  className="central-estudos-ver-revisoes"
                  aria-expanded={mostrarRevisoes}
                  aria-controls="central-resumo-revisoes"
                  onClick={() => setMostrarRevisoes((anterior) => !anterior)}
                >
                  {mostrarRevisoes ? "Ocultar revisões" : "Ver revisões"}
                </button>

                {mostrarRevisoes && (
                  <section
                    id="central-resumo-revisoes"
                    className="central-estudos-revisoes-pendentes"
                    aria-label="Revisões pendentes até amanhã"
                  >
                    <h3>Revisões pendentes</h3>
                    <p className="central-estudos-revisoes-ajuda">
                      Até três revisões atrasadas, de hoje ou de amanhã.
                    </p>
                    {resumoRevisoes.grupos.length === 0 && (
                      <p>Não há revisões pendentes atrasadas, para hoje ou para amanhã.</p>
                    )}
                    {resumoRevisoes.grupos.map((grupo) => (
                      <div key={grupo.id} className={`central-estudos-grupo-revisoes grupo-${grupo.id}`}>
                        <h4>{grupo.titulo} <span className="central-estudos-grupo-contagem">({grupo.itens.length})</span></h4>
                        {grupo.itens.map((revisao) => (
                          <div key={revisao.id} className="central-estudos-item-revisao">
                            <div className="central-estudos-revisao-conteudo">
                              <strong className="central-estudos-revisao-titulo">
                                <span className="central-estudos-revisao-materia">{revisao.materia}</span>
                                <span aria-hidden="true"> · </span>
                                {tituloDoCiclo(revisao, revisoes)}
                              </strong>
                              <div className="central-estudos-revisao-etiquetas">
                                {revisao.modulo && (
                                  <span className="central-estudos-revisao-etiqueta">{revisao.modulo}</span>
                                )}
                                <time className="central-estudos-revisao-etiqueta" dateTime={revisao.dataPrevista}>
                                  {formatarDataRevisao(revisao.dataPrevista)}
                                </time>
                                {revisao.origemSimulado && (
                                  <span className="central-estudos-revisao-etiqueta central-estudos-revisao-origem">
                                    {rotuloOrigemRevisaoSimulado(revisao, nomesSimulados)}
                                  </span>
                                )}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={cronometroAtivo}
                              onClick={() => selecionarRevisaoPendente(revisao)}
                            >
                              {estado.revisaoId === revisao.id ? "Selecionada" : "Selecionar"}
                            </button>
                          </div>
                        ))}
                      </div>
                    ))}
                    <p className="central-estudos-revisoes-ajuda">
                      Selecionar não conclui a revisão. Ela só é concluída ao finalizar a sessão vinculada.
                    </p>
                    <button
                      type="button"
                      className="central-estudos-todas-revisoes"
                      onClick={() => navigate("/revisoes")}
                    >
                      Ver todas as revisões
                      {resumoRevisoes.totalPendentes > resumoRevisoes.quantidadeExibida
                        ? ` (${resumoRevisoes.totalPendentes} pendentes)`
                        : ""}
                    </button>
                  </section>
                )}
              </div>
            )}

            <div className="central-estudos-campo">
              <label>
                Objetivo
                <small>
                  {" "}
                  (opcional)
                </small>
              </label>

              <input
                value={
                  estado.objetivo
                }
                onChange={(evento) =>
                  alterarCampo(
                    "objetivo",
                    evento.target
                      .value
                  )
                }
                disabled={
                  estado.ativo
                }
                placeholder="Objetivo da sessão"
              />
            </div>

            <div className="central-estudos-campo">
              <label>
                Observações
                <small>
                  {" "}
                  (opcional)
                </small>
              </label>

              <textarea
                value={
                  estado.observacao
                }
                onChange={(evento) =>
                  alterarCampo(
                    "observacao",
                    evento.target
                      .value
                  )
                }
                placeholder="Anotações sobre a sessão..."
              />
            </div>
          </div>
        </div>

        <div className="central-estudos-cronometro">
          {cronometroAtivo && <button type="button" className="central-alternar-foco" aria-pressed={emFoco}
            onClick={()=>setModoFoco(!emFoco)}>
            {emFoco?<Minimize2 size={17}/>:<Maximize2 size={17}/>}
            {emFoco?"Sair do foco":"Modo foco"}
          </button>}
          <div className="central-estudos-status">
            <span
              className={
                estado.ativo
                  ? estado.pausado
                    ? "pausado"
                    : "ativo"
                  : "parado"
              }
            />

            <strong>
              {!estado.ativo
                ? "Pronto para iniciar"
                : estado.pausado
                  ? "Sessão pausada"
                  : "Sessão em andamento"}
            </strong>
          </div>

          <div className="central-estudos-tempo">
            {formatarSegundos(
              segundosDecorridos
            )}
          </div>

          <div className="central-estudos-resumo">
            <span>
              {iconePorTipo(
                estado.tipo
              )}{" "}
              {nomePorTipo(
                estado.tipo
              )}
            </span>

            <strong>
              {estado.materia ||
                materiaPadraoPorTipo(
                  estado.tipo
                )}
            </strong>


            <p>
              {estado.assunto ||
                "Nenhum assunto informado"}
            </p>

            {nomeAula && <strong className="central-aula-atual">{nomeAula}</strong>}
            {faltaAula && !estado.ativo && <small>Escolha uma aula para iniciar a sessão.</small>}
            {estado.tipo === "revisao" && (
              <small>Formato: {formatoRevisao === "questoes" ? "Questões" : "Teoria"}</small>
            )}

            {estado.objetivo && (
              <small>
                Objetivo:{" "}
                {estado.objetivo}
              </small>
            )}
          </div>

          <MateriaisDoAssunto
            aulasEmRevisao={variasAulas ? aulasDisponiveis : undefined}
            materia={materiaSelecionada?.nome ?? estado.materia}
            materiaId={materiaSelecionada?.id ?? estado.materiaId}
            modulo={assuntoSelecionado ? "Assuntos" : estado.modulo}
            moduloId={selecaoAssunto?.modulo.id ?? estado.moduloId}
            assunto={assuntoSelecionado?.nome ?? estado.assunto}
            assuntoId={assuntoSelecionado?.id ?? estado.assuntoId}
            assuntoIdsLegados={assuntoSelecionado?.idsLegados}
            assuntoNomesAlternativos={assuntoSelecionado?.nomesAlternativos}
            identidadeConteudoId={assuntoSelecionado?.identidadeConteudo?.id}
            materiaIdsLegados={materiaSelecionada?.idsLegados}
            materiaisDoConteudo={assuntoSelecionado?.materiais}
            pdfDoConteudo={assuntoSelecionado?.pdf}
            onAtalhosCarregados={setAtalhosMateriais}
          />

          {materiaSelecionada && outrosDoCiclo.length > 0 && (
            <section className="central-apoio-ciclo" aria-label="Outros materiais desta revisão">
              <strong>Consultar outros assuntos da revisão</strong>
              {outrosDoCiclo.map(({assunto}) => (
                <button key={assunto.id} type="button" aria-expanded={apoio?.assunto.id === assunto.id}
                  onClick={() => setConsulta(apoio?.assunto.id === assunto.id ? undefined
                    : {revisaoId:estado.revisaoId, assuntoId:assunto.id})}>
                  {assunto.nome}
                </button>
              ))}
              {apoio && <MateriaisDoAssunto key={apoio.assunto.id}
                materia={materiaSelecionada.nome} materiaId={materiaSelecionada.id}
                materiaIdsLegados={materiaSelecionada.idsLegados}
                modulo={apoio.modulo.nome} moduloId={apoio.modulo.id}
                assunto={apoio.assunto.nome} assuntoId={apoio.assunto.id}
                assuntoIdsLegados={apoio.assunto.idsLegados}
                assuntoNomesAlternativos={apoio.assunto.nomesAlternativos}
                identidadeConteudoId={apoio.assunto.identidadeConteudo?.id}
                materiaisDoConteudo={[...(apoio.assunto.materiais ?? []),
                  ...(apoio.assunto.aulas ?? []).flatMap(aula => aula.url ? [{
                    id:aula.id, tipo:"link" as const, nome:aula.nome, url:aula.url, criadoEm:""
                  }] : [])]}
                pdfDoConteudo={apoio.assunto.pdf}
              />}
            </section>
          )}

          {emFoco && <label className="central-foco-notas">Anotações da sessão
            <textarea value={estado.observacao??""} rows={6} placeholder="Anote o que você quer lembrar…"
              onChange={e=>alterarCampo("observacao",e.target.value)}/>
          </label>}
          <div className="central-estudos-acoes">
            {urlAulaPrincipal && (
              <button
                type="button"
                className="central-botao-aula"
                onClick={() =>
                  window.open(
                    urlAulaPrincipal,
                    "_blank",
                    "noopener,noreferrer"
                  )
                }
              >
                <IconeRecurso recurso={{ url: urlAulaPrincipal, categoriaLink: "aula" }} />
                {nomeAula ? "Abrir " + nomeAula : "Aula"}
              </button>
            )}

            {!emFoco && !faltaAula && urlQuestoesPrincipal && (
              <button
                type="button"
                className="central-botao-questoes"
                onClick={() =>
                  window.open(
                    urlQuestoesPrincipal,
                    "_blank",
                    "noopener,noreferrer"
                  )
                }
              >
                <IconeEstudo tipo="questoes" />
                {variasAulas ? "Questões do assunto" : "Questões"}
              </button>
            )}

            {!estado.ativo && (
              <button
                type="button"
                className="central-botao-iniciar"
                onClick={
                  iniciarSessao
                }
              >
                {faltaAula ? "Escolher aula" : "▶ Iniciar sessão"}
              </button>
            )}

            {estado.ativo &&
              !estado.pausado && (
                <button
                  type="button"
                  className="central-botao-pausar"
                  onClick={
                    pausarSessao
                  }
                >
                  ⏸ Pausar
                </button>
              )}

            {estado.ativo &&
              estado.pausado && (
                <button
                  type="button"
                  className="central-botao-continuar"
                  onClick={
                    continuarSessao
                  }
                >
                  ▶ Continuar
                </button>
              )}

            {estado.ativo && (
              <button
                type="button"
                className="central-botao-finalizar"
                onClick={
                  abrirModalFinalizacao
                }
              >
                ✓ Finalizar e salvar
              </button>
            )}

            <button
              type="button"
              className="central-botao-cancelar"
              onClick={
                cancelarSessao
              }
            >
              Limpar
            </button>
          </div>
        </div>
      </div>
    
      {modalFinalizacaoAberto && (
        <div
          className="finalizacao-overlay"
          role="presentation"
          onMouseDown={(evento) => {
            if (
              !salvandoFinalizacao &&
              evento.target ===
              evento.currentTarget
            ) {
              setModalFinalizacaoAberto(
                false
              );
            }
          }}
        >
          <div
            className="finalizacao-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-finalizacao"
          >
            <div className="finalizacao-cabecalho">
              <div>
                <h2 id="titulo-finalizacao">
                  Finalizar sessão
                </h2>

                <p>
                  {estado.materia} —{" "}
                  {estado.assunto}
                </p>
                {nomeAula && <p>{nomeAula}</p>}
              </div>

              <button
                type="button"
                className="finalizacao-fechar"
                onClick={() =>
                  setModalFinalizacaoAberto(
                    false
                  )
                }
                aria-label="Fechar"
                disabled={salvandoFinalizacao}
              >
                ×
              </button>
            </div>

            <div className="finalizacao-grid">
              <label>
                Tempo real em minutos

                <input
                  type="number"
                  min="1"
                  max="1440"
                  value={
                    minutosFinalizacao
                  }
                  onChange={(evento) =>
                    setMinutosFinalizacao(
                      evento.target.value
                    )
                  }
                />
              </label>

              {estado.tipo === "aula" && (
                <>
                  <label className="finalizacao-campo-largo">
                    Terminou todo o conteúdo planejado desta aula?

                    <select
                      value={conteudoConcluido ? "sim" : "nao"}
                      onChange={(evento) => {
                        const terminou = evento.target.value === "sim";
                        setConteudoConcluido(terminou);

                        if (!terminou) {
                          setConcluirAssunto(false);
                          setFicouComDuvida(false);
                          setDuvidaFinalizacao("");
                        }
                      }}
                    >
                      <option value="sim">✅ Sim, terminei</option>
                      <option value="nao">⏸️ Não, ainda falta uma parte</option>
                    </select>
                  </label>

                  {!conteudoConcluido && (
                    <label className="finalizacao-campo-largo">
                      Onde você parou?

                      <input
                        value={pontoParada}
                        onChange={(evento) => setPontoParada(evento.target.value)}
                        placeholder="Ex.: 42:30 da videoaula ou antes de equivalência lógica"
                      />

                      <small>
                        A aula ficará em andamento e este ponto aparecerá quando você voltar.
                      </small>
                    </label>
                  )}

                  {conteudoConcluido && (
                    <label className="finalizacao-campo-largo">
                      Ficou com alguma dúvida?

                      <select
                        value={ficouComDuvida ? "sim" : "nao"}
                        onChange={(evento) => {
                          const ficou = evento.target.value === "sim";
                          setFicouComDuvida(ficou);
                          if (!ficou) setDuvidaFinalizacao("");
                        }}
                      >
                        <option value="nao">✅ Não, entendi bem</option>
                        <option value="sim">🤔 Sim, fiquei com dúvida</option>
                      </select>
                    </label>
                  )}

                  {conteudoConcluido && ficouComDuvida && (
                    <label className="finalizacao-campo-largo">
                      Qual foi sua dúvida?

                      <textarea
                        value={duvidaFinalizacao}
                        onChange={(evento) => setDuvidaFinalizacao(evento.target.value)}
                        placeholder="Ex.: não entendi a negação do SE... ENTÃO."
                      />

                      <small>
                        A dúvida vai antecipar uma revisão e entrar no diagnóstico do planejamento.
                      </small>
                    </label>
                  )}
                </>
              )}

              {finalizacaoComQuestoes && (
                <>
                  <label>
                    Questões realizadas

                    <input
                      type="number"
                      min="1"
                      value={
                        quantidadeQuestoes
                      }
                      onChange={(evento) =>
                        setQuantidadeQuestoes(
                          evento.target.value
                        )
                      }
                    />
                  </label>

                  <label>
                    Acertos

                    <input
                      type="number"
                      min="0"
                      value={
                        quantidadeAcertos
                      }
                      onChange={(evento) =>
                        setQuantidadeAcertos(
                          evento.target.value
                        )
                      }
                    />
                  </label>

                  <label>
                    Erros calculados

                    <input
                      value={
                        quantidadeQuestoes &&
                        quantidadeAcertos
                          ? Math.max(
                              0,
                              Number(
                                quantidadeQuestoes
                              ) -
                                Number(
                                  quantidadeAcertos
                                )
                            )
                          : ""
                      }
                      readOnly
                    />
                  </label>

                  {estado.tipo !== "revisao" && <label>
                    Dificuldade

                    <select
                      value={dificuldade}
                      onChange={(evento) =>
                        setDificuldade(
                          evento.target
                            .value as
                            Dificuldade
                        )
                      }
                    >
                      <option value="facil">
                        Fácil
                      </option>

                      <option value="media">
                        Média
                      </option>

                      <option value="dificil">
                        Difícil
                      </option>
                    </select>
                  </label>}
                </>
              )}

              {solicitarBanca && (
                <label>
                  Banca

                  <input
                    list="bancas-concurso"
                    value={banca}
                    onChange={(evento) =>
                      setBanca(
                        evento.target.value
                      )
                    }
                    placeholder="Selecione uma banca ou Aleatórias"
                  />
                  <datalist id="bancas-concurso">
                    <option value="Aleatórias" label="Questões de bancas variadas" />
                    {BANCAS_CONCURSO.map((nomeBanca) => (
                      <option key={nomeBanca} value={nomeBanca} />
                    ))}
                  </datalist>
                  <small>Use “Aleatórias” quando resolver questões de bancas diferentes.</small>
                </label>
              )}

              {estado.tipo === "revisao" &&
                revisaoPorQuestoes && (
                <div className="finalizacao-campo-largo finalizacao-avaliacao" role="status" aria-live="polite">
                  <strong>Avaliação automática da revisão</strong>
                  <p>{avaliacaoAutomatica
                    ? `${rotulosAvaliacao[avaliacaoAutomatica]} · ${Number(quantidadeAcertos)} de ${Number(quantidadeQuestoes)} acertos (${(Number(quantidadeAcertos) / Number(quantidadeQuestoes) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%)`
                    : "Informe as questões realizadas e os acertos para calcular."}</p>
                  <small>Fácil: 80% ou mais · Média: 60% a menos de 80% · Difícil: abaixo de 60%.</small>
                  {estado.revisaoId && <p>Ao salvar, esta nota define automaticamente a data e o tipo da próxima revisão.</p>}
                </div>
              )}
              {estado.tipo === "revisao" && (
                <label>
                  Como foi a revisão?

                  <select
                    value={
                      revisaoPorQuestoes
                        ? avaliacaoAutomatica ?? ""
                        : avaliacaoRevisao
                    }
                    onChange={(evento) => {
                      if (revisaoPorQuestoes) {
                        return;
                      }

                      setAvaliacaoRevisao(
                        evento.target
                          .value as
                          | "facil"
                          | "media"
                          | "dificil"
                      );
                    }}
                    disabled={revisaoPorQuestoes}
                  >
                    {revisaoPorQuestoes && !avaliacaoAutomatica && (
                      <option value="">
                        Calculado automaticamente
                      </option>
                    )}

                    <option value="facil">
                      Fácil
                    </option>

                    <option value="media">
                      Média
                    </option>

                    <option value="dificil">
                      Difícil
                    </option>
                  </select>

                  {revisaoPorQuestoes && (
                    <small>
                      Preenchido automaticamente pelos acertos: 80% ou mais = Fácil; 60% a menos de 80% = Médio; abaixo de 60% = Difícil.
                    </small>
                  )}
                </label>
              )}

              {estado.tipo === "aula" &&
                !sessaoVinculadaAConteudo && (
                <label className="finalizacao-concluir finalizacao-campo-largo">
                  <input
                    type="checkbox"
                    checked={concluirAssunto}
                    onChange={(evento) =>
                      setConcluirAssunto(evento.target.checked)
                    }
                    disabled={estado.tipo === "aula" && !conteudoConcluido}
                  />

                  <span>
                    <strong>{concluirAula ? "Concluir esta aula" : "Concluir este assunto"}</strong>
                    <small>
                      {concluirAula
                        ? "A revisão do assunto será agendada quando todas as aulas estiverem concluídas."
                        : "Marque quando terminar o conteúdo. A revisão 1–5–7–14–30 será agendada uma única vez."}
                    </small>
                  </span>
                </label>
              )}

              {estado.tipo === "questoes" && (
                <p className="finalizacao-campo-largo">
                  Este treino entra nas estatísticas do assunto. Para atualizar a agenda, abra a atividade em Revisões.
                </p>
              )}

              {estado.tipo === "aula" &&
                sessaoVinculadaAConteudo && (
                  <div className="finalizacao-concluir finalizacao-campo-largo">
                    <span>
                      <strong>Conteúdo vinculado ao Plano</strong>
                      <small>
                        {estado.tipo === "aula" && !conteudoConcluido
                          ? "A sessão será salva, mas a aula continuará pendente com o ponto de retomada registrado."
                          : sessaoVinculadaAAula
                            ? "Ao finalizar, esta aula será marcada como concluída. O assunto só fecha quando todas as aulas dele forem concluídas."
                            : "Ao finalizar, este assunto será marcado como concluído e o Plano será atualizado junto com Conteúdos."}
                      </small>
                    </span>
                  </div>
                )}

              <label className="finalizacao-campo-largo">
                Observações

                <textarea
                  value={
                    observacaoFinalizacao
                  }
                  onChange={(evento) =>
                    setObservacaoFinalizacao(
                      evento.target.value
                    )
                  }
                  placeholder="O que foi estudado, dificuldades e pontos importantes..."
                />
              </label>
            </div>

            <div className="finalizacao-materiais">
              <div className="finalizacao-materiais-topo">
                <div>
                  <strong>Materiais da sessão</strong>
                  <span>PDF, imagem, documento ou texto</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    sessionStorage.setItem(
                      "pmpe:materiais:prefill",
                      JSON.stringify({
                        materia: estado.materia,
                        materiaId: materiaSelecionada?.id ?? estado.materiaId,
                        modulo: estado.modulo,
                        moduloId: selecaoAssunto?.modulo.id ?? estado.moduloId,
                        assunto: estado.assunto,
                        assuntoId: assuntoSelecionado?.id ?? estado.assuntoId,
                      })
                    );
                    navigate("/materiais");
                  }}
                  disabled={salvandoFinalizacao}
                >
                  Centro de Materiais
                </button>
              </div>

              <label className="finalizacao-arquivo">
                <span>📎 Adicionar arquivos</span>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg,.webp"
                  disabled={salvandoFinalizacao}
                  onChange={(evento) => {
                    const selecionados = Array.from(evento.currentTarget.files ?? []);
                    setArquivosFinalizacao((anteriores) =>
                      acumularArquivosFinalizacao(anteriores, selecionados)
                    );
                    // Permite adicionar mais arquivos depois, inclusive reescolher
                    // um que tenha sido removido da lista.
                    evento.currentTarget.value = "";
                  }}
                />
                <small>Escolha vários arquivos de uma vez ou adicione mais em etapas. Os anteriores continuam na lista.</small>
              </label>
              <p className="finalizacao-arquivos-contador" role="status" aria-live="polite">
                {arquivosFinalizacao.length === 0
                  ? "Nenhum arquivo selecionado."
                  : `${arquivosFinalizacao.length} arquivo(s) pronto(s) para salvar neste assunto.`}
              </p>

              {arquivosFinalizacao.length > 0 && (
                <div className="finalizacao-arquivos-lista">
                  {arquivosFinalizacao.map((arquivo, indice) => (
                    <div key={`${arquivo.name}-${arquivo.size}-${indice}`}>
                      <span>
                        {iconeArquivo(arquivo)} {arquivo.name}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remover ${arquivo.name}`}
                        onClick={() =>
                          setArquivosFinalizacao((anteriores) =>
                            anteriores.filter((_, itemIndice) => itemIndice !== indice)
                          )
                        }
                        disabled={salvandoFinalizacao}
                      >
                        Remover
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <label className="finalizacao-texto-material">
                <span>📝 Texto para guardar como material</span>
                <textarea
                  value={textoMaterialFinalizacao}
                  onChange={(evento) =>
                    setTextoMaterialFinalizacao(evento.target.value)
                  }
                  placeholder="Cole aqui um resumo, anotação, bizu ou texto que queira guardar junto deste assunto."
                  disabled={salvandoFinalizacao}
                />
              </label>

              <small>
                Os anexos são enviados quando você salva a sessão. Depois ficam disponíveis no Centro de Materiais e vinculados a este conteúdo no histórico. O texto digitado também fica protegido na observação da sessão para recuperação em caso de falha no envio.
              </small>
            </div>

            <div className="finalizacao-acoes">
              <button
                type="button"
                className="finalizacao-cancelar"
                onClick={() =>
                  setModalFinalizacaoAberto(
                    false
                  )
                }
                disabled={salvandoFinalizacao}
              >
                Voltar
              </button>

              <button
                type="button"
                className="finalizacao-confirmar"
                onClick={
                  confirmarFinalizacao
                }
                disabled={salvandoFinalizacao}
              >
                {salvandoFinalizacao
                  ? "Salvando sessão e materiais..."
                  : "Salvar sessão"}
              </button>
            </div>
          </div>
        </div>
      )}
</section>
  );
}

function BotaoTipo({
  ativo,
  icone,
  texto,
  onClick,
}: {
  ativo: boolean;
  icone: React.ReactNode;
  texto: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={
        ativo
          ? "central-tipo central-tipo-ativo"
          : "central-tipo"
      }
      onClick={onClick}
    >
      {icone}
      <strong>{texto}</strong>
    </button>
  );
}

function descreverProximaRevisao(
  revisao: import("../../types").Revisao
) {
  const plano = planejarRevisaoPendente(revisao);
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const data = new Date(revisao.dataPrevista);
  data.setHours(0, 0, 0, 0);
  const dias = Math.round(
    (data.getTime() - hoje.getTime()) / (1000 * 60 * 60 * 24)
  );
  const quando =
    dias <= 0
      ? "Próxima revisão hoje"
      : dias === 1
        ? "Próxima revisão amanhã"
        : `Próxima revisão daqui a ${dias} dias`;

  return `${quando} (${new Date(revisao.dataPrevista).toLocaleDateString("pt-BR")}) — ${plano.titulo}.`;
}

function nomePorTipo(
  tipo: TipoSessao
) {
  const nomes: Partial<
    Record<TipoSessao, string>
  > = {
    aula: "Aula",
    videoaula: "Aula",
    estudo: "Aula",
    leitura: "Aula",
    revisao: "Revisão",
    questoes: "Questões",
    simulado: "Simulado",
    redacao: "Redação",
  };

  return nomes[tipo] || "Estudo";
}

function iconePorTipo(
  tipo: TipoSessao
) {
  const icones: Partial<
    Record<TipoSessao, string>
  > = {
    aula: "🎥",
    videoaula: "🎥",
    estudo: "📚",
    leitura: "📄",
    revisao: "🔁",
    questoes: "📝",
    simulado: "🎯",
    redacao: "✍️",
  };

  return icones[tipo] || "📚";
}

function materiaPadraoPorTipo(
  tipo: TipoSessao
) {
  if (tipo === "revisao") {
    return "Revisões";
  }

  if (tipo === "simulado") {
    return "Simulados";
  }

  if (tipo === "redacao") {
    return "Redação";
  }

  return "Estudo geral";
}

function formatarSegundos(
  segundosTotais: number
) {
  const horas =
    Math.floor(
      segundosTotais / 3600
    );

  const minutos =
    Math.floor(
      (segundosTotais % 3600) /
        60
    );

  const segundos =
    segundosTotais % 60;

  return [
    horas,
    minutos,
    segundos,
  ]
    .map((valor) =>
      String(valor).padStart(
        2,
        "0"
      )
    )
    .join(":");
}

function nomeSemExtensao(nome: string) {
  return nome.replace(/\.[^.]+$/, "").trim();
}

function slugArquivo(nome: string) {
  return nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "anotacoes-sessao";
}

function iconeArquivo(arquivo: File) {
  if (arquivo.type.includes("pdf")) return "📕";
  if (arquivo.type.includes("image")) return "🖼️";
  if (arquivo.type.includes("text")) return "📝";
  return "📄";
}
