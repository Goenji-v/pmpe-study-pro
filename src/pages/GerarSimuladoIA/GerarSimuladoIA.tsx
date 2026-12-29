import { armazenamentoLocalDaConta as localStorage, armazenamentoSessaoDaConta as sessionStorage } from "../../services/armazenamentoConta";
import {
  useEffect,
  useMemo,
  useState,
} from "react";

import { CHAVE_ORIGEM_REVISAO_QUESTOES, type OrigemRevisaoIA } from "../../utils/resultadoQuestoesIA";
import { dividirAssuntosCatalogo } from "../../services/filtrosCatalogoIA";
import { useNavigate } from "react-router-dom";

import "./GerarSimuladoIA.css";

import { useApp } from "../../context/AppContext";

import {
  aguardarGeracaoQuestoesIA,
  gerarQuestoesIA,
  iniciarGeracaoQuestoesIA,
  type DificuldadeIA,
  type JobGeracaoIAPublico,
  type ParametrosGeracaoIA,
} from "../../services/gemini";

import {
  salvarAtividadeGeracaoIA,
  type EtapaGeracaoIA,
} from "../../services/geracaoIAAtividadeService";

import {
  listarModulosDaMateria,
} from "../../services/conteudos/navegarConteudos";

import {
  listarSemanasDoPlano,
  pegarAssuntosDaSemana,
} from "../../utils/conteudosSemana";

import {
  gerarMateriasDoPlano,
} from "../../utils/materiasDoPlano";

import {
  definirTipoSessaoQuestoesIAAtiva,
  registrarQuestoesAtuaisComoCaderno,
} from "../../services/cadernosSimuladosIAService";

import {
  consultarResumoCatalogoIA, listarIdsRespondidos,
  salvarQuestoesGeradasNoCatalogo,
  selecionarDoCatalogoIA,
  selecionarDoCatalogoParaSimuladoIA,
} from "../../services/catalogoQuestoesIAService";

import {
  embaralhar,
  type PreferenciaReusoIA,
} from "../../services/catalogoQuestoesIAUtils";

import {
  calcularTotalQuestoesMultiAssunto,
  consolidarBlocosMultiAssunto,
  LIMITE_QUESTOES_SESSAO,
  validarGeracaoMultiAssunto,
} from "../../utils/geracaoMultiAssunto";

import type {
  QuestaoIA,
} from "../../types/index";

type OrigemGeracao =
  | "assunto"
  | "semana";

type AssuntoSelecionavel = {
  chave: string;
  modulo: string;
  moduloId?: string;
  assunto: string;
  assuntoId?: string;
};

type PrefillPendente = {
  modulo?: string;
  assunto: string;
  quantidade?: number;
};

type SelecaoCatalogoBloco =
  Awaited<ReturnType<typeof selecionarDoCatalogoIA>>;

type PlanoBlocoAssunto = {
  item: AssuntoSelecionavel;
  selecaoCatalogo: SelecaoCatalogoBloco;
  parametrosIA?: ParametrosGeracaoIA;
  job?: JobGeracaoIAPublico;
};

type GeracaoPendente = {
  origemRevisao?: OrigemRevisaoIA;
  id: string;
  criadaEm: string;
  origem: OrigemGeracao;
  materiaSelecionada: string;
  assuntosSelecionados: string[];
  assuntoPersonalizado: string;
  semanaSelecionada: number;
  banca: string;
  dificuldade: DificuldadeIA;
  quantidade: number;
  salvarNoBanco: boolean;
  preferenciaReuso: PreferenciaReusoIA;
};

const CHAVE_QUESTOES_IA = "pmpe_questoes_ia";
const CHAVE_BANCO_IA = "pmpe_banco_questoes_ia";
const CHAVE_GERACAO_PENDENTE = "pmpe:geracao-questoes-ia:pendente";
const QUANTIDADES_DISPONIVEIS = [1, 2, 3, 4, 5, 10, 15, 20, 30, 40, 50, 60];

export default function GerarSimuladoIA() {
  const navigate = useNavigate();
  const { materias, configuracoes } = useApp();

  const [origem, setOrigem] = useState<OrigemGeracao>("assunto");
  const [materiaSelecionada, setMateriaSelecionada] = useState("");
  const [assuntosSelecionados, setAssuntosSelecionados] = useState<string[]>([]);
  const [assuntoPersonalizado, setAssuntoPersonalizado] = useState("");
  const [origemRevisao, setOrigemRevisao] = useState<OrigemRevisaoIA>();
  const [prefillPendente, setPrefillPendente] = useState<PrefillPendente | null>(null);
  const [semanaSelecionada, setSemanaSelecionada] = useState(1);
  const [banca, setBanca] = useState("AOCP");
  const [dificuldade, setDificuldade] = useState<DificuldadeIA>("Mista");
  const [quantidade, setQuantidade] = useState(5);
  const [salvarNoBanco, setSalvarNoBanco] = useState(true);
  const [preferenciaReuso, setPreferenciaReuso] =
    useState<PreferenciaReusoIA>("nao_respondidas");
  const [falhaBanco, setFalhaBanco] = useState(false);
  const [tentativaBanco, setTentativaBanco] = useState(0);
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");
  const [questoesGeradas, setQuestoesGeradas] = useState<QuestaoIA[]>([]);
  const [geracaoPendente, setGeracaoPendente] =
    useState<GeracaoPendente | null>(null);
  const [resumoBanco, setResumoBanco] = useState({
    totalCompativeis: 0,
    naoRespondidas: 0,
    disponiveisParaReuso: 0,
    quantidadeGerar: 0,
  });
  const [carregandoResumoBanco, setCarregandoResumoBanco] =
    useState(false);

  useEffect(() => {
    const pendente = carregarGeracaoPendente();
    if (pendente) {
      setOrigem(pendente.origem);
      setMateriaSelecionada(pendente.materiaSelecionada);
      setAssuntosSelecionados(pendente.assuntosSelecionados);
      setAssuntoPersonalizado(pendente.assuntoPersonalizado);
      setSemanaSelecionada(pendente.semanaSelecionada);
      setBanca(pendente.banca);
      setDificuldade(pendente.dificuldade);
      setQuantidade(pendente.quantidade);
      setSalvarNoBanco(pendente.salvarNoBanco);
      setPreferenciaReuso(pendente.preferenciaReuso);
      setGeracaoPendente(pendente);
      return;
    }
    const modoSolicitado = sessionStorage.getItem("pmpe:gerar-ia:modo");
    if (modoSolicitado === "simulado") setOrigem("semana");
    if (modoSolicitado === "questoes") setOrigem("assunto");
    sessionStorage.removeItem("pmpe:gerar-ia:modo");

    const salvo = sessionStorage.getItem("pmpe:gerar-ia:prefill");
    if (!salvo) return;

    try {
      const prefill = JSON.parse(salvo) as {
        origemRevisao?: OrigemRevisaoIA;
        materia?: string;
        modulo?: string;
        assunto?: string;
        quantidade?: number;
        banca?: string;
      };

      setOrigem("assunto");
      setOrigemRevisao(prefill.origemRevisao);
      if (prefill.materia) setMateriaSelecionada(prefill.materia);
      if (prefill.banca?.trim()) setBanca(prefill.banca.trim());
      if (
        typeof prefill.quantidade === "number" &&
        QUANTIDADES_DISPONIVEIS.includes(prefill.quantidade)
      ) {
        setQuantidade(prefill.quantidade);
      }
      if (prefill.assunto) {
        setPrefillPendente({
          modulo: prefill.modulo,
          assunto: prefill.assunto,
          quantidade: prefill.quantidade,
        });
      }
    } finally {
      sessionStorage.removeItem("pmpe:gerar-ia:prefill");
    }
  }, []);

  const semanas = useMemo(
    () => listarSemanasDoPlano(),
    []
  );

  const materiaAtual = useMemo(
    () =>
      materias.find(
        (materia) => materia.nome === materiaSelecionada
      ),
    [materias, materiaSelecionada]
  );

  const materiaDoEdital = useMemo(
    () =>
      gerarMateriasDoPlano().find(
        (materia) =>
          normalizarTexto(materia.nome) ===
          normalizarTexto(materiaSelecionada)
      ),
    [materiaSelecionada]
  );

  const modulosDisponiveis = useMemo(
    () => {
      if (!materiaAtual) return [];

      const modulosAtuais = listarModulosDaMateria(materiaAtual);
      const assuntosEdital = materiaDoEdital
        ? listarModulosDaMateria(materiaDoEdital)
            .flatMap((modulo) => modulo.assuntos)
        : [];

      if (assuntosEdital.length === 0) {
        return modulosAtuais;
      }

      const nomesEdital = new Set(
        assuntosEdital.map((assunto) =>
          normalizarTexto(assunto.nome)
        )
      );

      const modulosExtras = modulosAtuais
        .map((modulo) => ({
          ...modulo,
          assuntos: modulo.assuntos.filter(
            (assunto) =>
              !nomesEdital.has(
                normalizarTexto(assunto.nome)
              )
          ),
        }))
        .filter((modulo) => modulo.assuntos.length > 0);

      return [
        {
          id: `edital:${materiaAtual.id}`,
          nome: "Edital PMPE",
          ordem: -1,
          assuntos: assuntosEdital,
        },
        ...modulosExtras,
      ];
    },
    [materiaAtual, materiaDoEdital]
  );

  const opcoesAssuntos = useMemo<AssuntoSelecionavel[]>(
    () =>
      modulosDisponiveis.flatMap((modulo) =>
        modulo.assuntos.map((assunto) => ({
          chave: `${modulo.id}::${assunto.id}`,
          modulo: modulo.nome,
          moduloId: modulo.id,
          assunto: assunto.nome,
          assuntoId: assunto.id,
        }))
      ),
    [modulosDisponiveis]
  );

  useEffect(() => {
    if (!prefillPendente || opcoesAssuntos.length === 0) return;

    const correspondencia =
      opcoesAssuntos.find(
        (item) =>
          normalizarTexto(item.assunto) ===
            normalizarTexto(prefillPendente.assunto) &&
          (!prefillPendente.modulo ||
            normalizarTexto(item.modulo) ===
              normalizarTexto(prefillPendente.modulo))
      ) ??
      opcoesAssuntos.find(
        (item) =>
          normalizarTexto(item.assunto) ===
          normalizarTexto(prefillPendente.assunto)
      );

    if (correspondencia) {
      setAssuntosSelecionados([correspondencia.chave]);
      setAssuntoPersonalizado("");
    } else {
      setAssuntoPersonalizado(prefillPendente.assunto);
    }

    setPrefillPendente(null);
  }, [opcoesAssuntos, prefillPendente]);

  const assuntosParaGerar = useMemo<AssuntoSelecionavel[]>(() => {
    const chaves = new Set(assuntosSelecionados);
    const selecionados = opcoesAssuntos.filter((item) => chaves.has(item.chave));
    const livre = assuntoPersonalizado.trim();

    if (
      livre &&
      !selecionados.some(
        (item) => normalizarTexto(item.assunto) === normalizarTexto(livre)
      )
    ) {
      selecionados.push({
        chave: `personalizado::${normalizarTexto(livre)}`,
        modulo: "Geral",
        assunto: livre,
      });
    }

    return selecionados;
  }, [assuntoPersonalizado, assuntosSelecionados, opcoesAssuntos]);

  const lotesCatalogo = useMemo(
    () => dividirAssuntosCatalogo(materiaSelecionada, assuntosParaGerar.map(item => item.assunto)),
    [materiaSelecionada, assuntosParaGerar]
  );

  const validacaoMultiAssunto = useMemo(
    () =>
      validarGeracaoMultiAssunto(
        assuntosParaGerar.length,
        quantidade, LIMITE_QUESTOES_SESSAO, preferenciaReuso!=="completar"
      ),
    [assuntosParaGerar.length, quantidade, preferenciaReuso]
  );

  const conteudosSemana = useMemo(
    () => pegarAssuntosDaSemana(semanaSelecionada),
    [semanaSelecionada]
  );

  const quantidadeTotalPrevista =
    origem === "assunto"
      ? validacaoMultiAssunto.total
      : quantidade;

  useEffect(() => {
    let ativo = true;

    if (
      (origem === "assunto" ? !materiaSelecionada.trim() || assuntosParaGerar.length === 0 : !conteudosSemana.length) ||
      !banca.trim()
    ) {
      setResumoBanco({
        totalCompativeis: 0,
        naoRespondidas: 0,
        disponiveisParaReuso: 0,
        quantidadeGerar: 0,
      });
      setCarregandoResumoBanco(false);
      return () => {
        ativo = false;
      };
    }

    setCarregandoResumoBanco(true);
    setFalhaBanco(false);
    const carregarResumo = async () => {

      try {
        const concursoAlvo =
          configuracoes.concurso || "PMPE";

        if (origem === "semana") {
          const semana = await selecionarDoCatalogoParaSimuladoIA({
            conteudos: conteudosSemana, banca: banca.trim(), dificuldade, quantidade,
            preferencia: preferenciaReuso, concursoAlvo,
          });
          if (ativo) setResumoBanco({totalCompativeis: semana.totalCompativeis, naoRespondidas: semana.naoRespondidas,
            disponiveisParaReuso: semana.reutilizadas.length, quantidadeGerar: semana.quantidadeGerar});
          return;
        }
        const historico = preferenciaReuso==="banco" ? new Set<string>() : await listarIdsRespondidos();
        const resumos = await Promise.all(
          assuntosParaGerar.map((item, indice) =>
            consultarResumoCatalogoIA({
              nomesAssunto: lotesCatalogo[indice],
              materia: materiaSelecionada,
              materiaId: materiaAtual?.id,
              modulo: item.modulo,
              moduloId: item.moduloId,
              assunto: item.assunto,
              assuntoId: item.assuntoId,
              banca: banca.trim(),
              dificuldade,
              quantidade,
              preferencia: preferenciaReuso,
              concursoAlvo,
            },historico)
          )
        );

        if (!ativo) return;

        setResumoBanco(
          resumos.reduce(
            (total, item) => ({
              totalCompativeis:
                total.totalCompativeis +
                item.totalCompativeis,
              naoRespondidas:
                total.naoRespondidas +
                item.naoRespondidas,
              disponiveisParaReuso:
                total.disponiveisParaReuso +
                item.disponiveisParaReuso,
              quantidadeGerar:
                total.quantidadeGerar +
                item.quantidadeGerar,
            }),
            {
              totalCompativeis: 0,
              naoRespondidas: 0,
              disponiveisParaReuso: 0,
              quantidadeGerar: 0,
            }
          )
        );
      } catch (erroResumo) {
        console.error(
          "Erro ao consultar resumo do banco de questões:",
          erroResumo
        );

        if (ativo) {
          setFalhaBanco(true);
          setResumoBanco({
            totalCompativeis: 0,
            naoRespondidas: 0,
            disponiveisParaReuso: 0,
            quantidadeGerar: 0,
          });
        }
      } finally {
        if (ativo) {
          setCarregandoResumoBanco(false);
        }
      }
    };

    const timer = window.setTimeout(() => void carregarResumo(), 300);
    return () => {
      ativo = false;
      window.clearTimeout(timer);
    };
  }, [
    conteudosSemana,
    tentativaBanco,
    assuntosParaGerar,
    lotesCatalogo,
    banca,
    configuracoes.concurso,
    dificuldade,
    materiaAtual?.id,
    materiaSelecionada,
    origem,
    preferenciaReuso,
    quantidade,
  ]);

  const resumoPorMateria = useMemo(() => {
    const mapa = new Map<string, string[]>();

    conteudosSemana.forEach((conteudo) => {
      const assuntos = mapa.get(conteudo.materia) ?? [];
      if (!assuntos.includes(conteudo.assunto)) {
        assuntos.push(conteudo.assunto);
      }
      mapa.set(conteudo.materia, assuntos);
    });

    return Array.from(mapa.entries());
  }, [conteudosSemana]);

  function alterarOrigem(novaOrigem: OrigemGeracao) {
    if (gerando) return;
    setOrigemRevisao(undefined);
    setOrigem(novaOrigem);
    setErro("");
    setSucesso("");
    setQuestoesGeradas([]);
    localStorage.removeItem(CHAVE_GERACAO_PENDENTE);
    setGeracaoPendente(null);
    salvarAtividadeGeracaoIA(null);
  }

  function alterarMateria(novaMateria: string) {
    setOrigemRevisao(undefined);
    setMateriaSelecionada(novaMateria);
    setAssuntosSelecionados([]);
    setAssuntoPersonalizado("");
    setPrefillPendente(null);
    setErro("");
    setSucesso("");
  }

  function alternarAssunto(chave: string) {
    setAssuntosSelecionados((atuais) =>
      atuais.includes(chave)
        ? atuais.filter((item) => item !== chave)
        : [...atuais, chave]
    );
    setErro("");
    setSucesso("");
  }

  function selecionarTodosAssuntos() {
    const totalSeSelecionarTodos = calcularTotalQuestoesMultiAssunto(
      opcoesAssuntos.length + (assuntoPersonalizado.trim() ? 1 : 0),
      quantidade
    );

    if (totalSeSelecionarTodos > LIMITE_QUESTOES_SESSAO) {
      setErro(
        `Selecionar todos criaria ${totalSeSelecionarTodos} questões. O limite da sessão é ${LIMITE_QUESTOES_SESSAO}.`
      );
      return;
    }

    setAssuntosSelecionados(opcoesAssuntos.map((item) => item.chave));
    setErro("");
  }

  async function prepararBlocoAssunto(
    item: AssuntoSelecionavel,
    indice: number,
    operacao: GeracaoPendente,
    retomando: boolean
  ): Promise<PlanoBlocoAssunto> {
    const concursoAlvo = configuracoes.concurso || "PMPE";

    const selecaoCatalogo = await selecionarDoCatalogoIA({
      nomesAssunto: lotesCatalogo[indice],
      materia: materiaSelecionada,
      materiaId: materiaAtual?.id,
      modulo: item.modulo,
      moduloId: item.moduloId,
      assunto: item.assunto,
      assuntoId: item.assuntoId,
      banca: banca.trim(),
      dificuldade,
      quantidade,
      preferencia: preferenciaReuso,
      concursoAlvo,
    });

    if (selecaoCatalogo.quantidadeGerar <= 0) {
      return {
        item,
        selecaoCatalogo,
      };
    }

    if (preferenciaReuso !== "completar") {
      throw new Error("O banco tem " + selecaoCatalogo.reutilizadas.length + " questões para " + item.assunto +
        ". Reduza a quantidade ou mude a seleção. Nenhuma questão foi gerada com IA.");
    }
    const parametrosIA: ParametrosGeracaoIA = {
      origem: "assunto",
      materia: materiaSelecionada,
      modulo: item.modulo,
      moduloId: item.moduloId,
      assunto: item.assunto,
      banca: banca.trim(),
      dificuldade,
      quantidade: selecaoCatalogo.quantidadeGerar,
      enunciadosEvitar: selecaoCatalogo.reutilizadas.map(
        (questao) => questao.enunciado
      ),
      requestId: `${operacao.id}:assunto:${indice}`,
      retomarErro: retomando,
    };

    const job = await iniciarGeracaoQuestoesIA(parametrosIA);

    return {
      item,
      selecaoCatalogo,
      parametrosIA,
      job,
    };
  }

  async function concluirBlocoAssunto(
    plano: PlanoBlocoAssunto,
    operacao: GeracaoPendente,
    blocoAtual: number,
    blocosTotal: number
  ): Promise<{
    questoes: QuestaoIA[];
    reutilizadas: number;
    novas: number;
  }> {
    const concursoAlvo = configuracoes.concurso || "PMPE";
    let novasQuestoes: QuestaoIA[] = [];

    if (plano.job && plano.parametrosIA) {
      const resposta = await aguardarGeracaoQuestoesIA(
        plano.job,
        {
          ...plano.parametrosIA,
          onEtapa: (etapa) =>
            atualizarAtividadeGeracao(
              operacao,
              etapa,
              `${plano.item.assunto} · ${dificuldade} · ${banca.trim()}`,
              blocoAtual,
              blocosTotal
            ),
        }
      );

      novasQuestoes = resposta.questoes;
    }

    if (salvarNoBanco && novasQuestoes.length > 0) {
      novasQuestoes = await salvarQuestoesGeradasNoCatalogo(
        novasQuestoes,
        {
          concursoAlvo,
          editalAlvo: concursoAlvo,
          materiaId: materiaAtual?.id,
          assuntoId: plano.item.assuntoId,
        }
      );
    }

    const questoes = [
      ...plano.selecaoCatalogo.reutilizadas,
      ...novasQuestoes,
    ]
      .slice(0, quantidade)
      .map((questao) => ({
        ...questao,
        materia: materiaSelecionada,
        materiaId: materiaAtual?.id ?? questao.materiaId,
        modulo: plano.item.modulo,
        moduloId: plano.item.moduloId ?? questao.moduloId,
        assunto: plano.item.assunto,
        assuntoId: plano.item.assuntoId ?? questao.assuntoId,
      }));

    if (questoes.length !== quantidade) {
      throw new Error(
        `O subassunto “${plano.item.assunto}” ficou com ${questoes.length} questões, mas eram esperadas ${quantidade}. Tente gerar novamente.`
      );
    }

    return {
      questoes,
      reutilizadas: plano.selecaoCatalogo.reutilizadas.length,
      novas: novasQuestoes.length,
    };
  }

  function atualizarAtividadeGeracao(
    operacao: GeracaoPendente,
    etapa: EtapaGeracaoIA,
    descricao: string,
    blocoAtual = 1,
    blocosTotal = 1,
    erroDetalhe?: string
  ) {
    const totalQuestoes =
      operacao.origem === "assunto"
        ? Math.max(operacao.quantidade, quantidadeTotalPrevista)
        : operacao.quantidade;

    salvarAtividadeGeracaoIA({
      id: operacao.id,
      etapa,
      titulo:
        operacao.origem === "semana"
          ? `Simulado da Semana ${operacao.semanaSelecionada}`
          : operacao.materiaSelecionada || "Questões por assunto",
      descricao,
      quantidade: totalQuestoes,
      blocoAtual,
      blocosTotal,
      criadaEm: operacao.criadaEm,
      atualizadaEm: new Date().toISOString(),
      ...(erroDetalhe ? { erro: erroDetalhe } : {}),
    });
  }

  async function gerarSimulado(operacaoExistente?: GeracaoPendente) {
    setErro("");
    setSucesso("");

    if (origem === "assunto" && !materiaSelecionada.trim()) {
      setErro("Selecione uma matéria.");
      return;
    }

    if (origem === "assunto" && !validacaoMultiAssunto.valida) {
      setErro(validacaoMultiAssunto.mensagem);
      return;
    }

    if (origem === "semana" && conteudosSemana.length === 0) {
      setErro("A semana selecionada não possui conteúdos válidos.");
      return;
    }

    if (!banca.trim()) {
      setErro("Informe a banca.");
      return;
    }

    if (quantidade < 1 || quantidade > LIMITE_QUESTOES_SESSAO) {
      setErro(`A quantidade deve ficar entre 1 e ${LIMITE_QUESTOES_SESSAO}.`);
      return;
    }

    if (carregandoResumoBanco || falhaBanco || (faltam > 0 && !comIA)) {
      setErro("Confira a disponibilidade do banco antes de montar o caderno.");
      return;
    }
    const retomando = Boolean(operacaoExistente && operacaoExistente.preferenciaReuso === preferenciaReuso);

    const operacao: GeracaoPendente =
      (retomando ? operacaoExistente : undefined) ?? {
        id: crypto.randomUUID(),
        criadaEm: new Date().toISOString(),
        origemRevisao,
        origem,
        materiaSelecionada,
        assuntosSelecionados: [...assuntosSelecionados],
        assuntoPersonalizado,
        semanaSelecionada,
        banca,
        dificuldade,
        quantidade,
        salvarNoBanco,
        preferenciaReuso,
      };

    localStorage.setItem(CHAVE_GERACAO_PENDENTE, JSON.stringify(operacao));
    setGeracaoPendente(operacao);

    const totalBlocos =
      operacao.origem === "assunto"
        ? Math.max(1, assuntosParaGerar.length)
        : 1;

    atualizarAtividadeGeracao(
      operacao,
      "preparando",
      operacao.origem === "assunto"
        ? `${banca.trim()} · ${dificuldade} · preparando os subassuntos`
        : `${banca.trim()} · ${dificuldade} · preparando o simulado`,
      1,
      totalBlocos
    );

    try {
      setGerando(true);
      setQuestoesGeradas([]);

      let questoesFinais: QuestaoIA[] = [];
      let totalReutilizadas = 0;
      let totalNovas = 0;

      if (origem === "assunto") {
        atualizarAtividadeGeracao(
          operacao,
          "preparando",
          "Enfileirando todos os subassuntos no servidor",
          1,
          totalBlocos
        );

        const planos = await Promise.all(
          assuntosParaGerar.map((item, indice) =>
            prepararBlocoAssunto(
              item,
              indice,
              operacao,
              retomando
            )
          )
        );

        const blocos: QuestaoIA[][] = [];

        for (const [indice, plano] of planos.entries()) {
          const blocoAtual = indice + 1;

          const bloco = await concluirBlocoAssunto(
            plano,
            operacao,
            blocoAtual,
            totalBlocos
          );

          blocos.push(bloco.questoes);
          totalReutilizadas += bloco.reutilizadas;
          totalNovas += bloco.novas;
        }

        questoesFinais = embaralhar(
          consolidarBlocosMultiAssunto(blocos, quantidade)
        );
      } else {
        atualizarAtividadeGeracao(
          operacao,
          "preparando",
          "Consultando o banco para montar o simulado",
          1,
          1
        );

        const concursoAlvo =
          configuracoes.concurso || "PMPE";

        const selecaoBanco =
          await selecionarDoCatalogoParaSimuladoIA({
            conteudos: conteudosSemana,
            banca: banca.trim(),
            dificuldade,
            quantidade,
            preferencia: preferenciaReuso,
            concursoAlvo,
          });

        totalReutilizadas =
          selecaoBanco.reutilizadas.length;

        let novasQuestoes: QuestaoIA[] = [];

        if (selecaoBanco.quantidadeGerar > 0 && preferenciaReuso !== "completar") {
          throw new Error("Faltam questões compatíveis no banco. Ajuste a quantidade ou a seleção.");
        }
        if (selecaoBanco.quantidadeGerar > 0) {
          const resposta = await gerarQuestoesIA({
            origem: "semana",
            semana: semanaSelecionada,
            conteudosSemana,
            banca: banca.trim(),
            dificuldade,
            quantidade: selecaoBanco.quantidadeGerar,
            enunciadosEvitar:
              selecaoBanco.reutilizadas.map(
                (questao) => questao.enunciado
              ),
            requestId: `${operacao.id}:semana`,
            onEtapa: (etapa) =>
              atualizarAtividadeGeracao(
                operacao,
                etapa,
                `Semana ${semanaSelecionada} · ${banca.trim()}`,
                1,
                1
              ),
            retomarErro: retomando,
          });

          novasQuestoes = resposta.questoes;

          if (salvarNoBanco && novasQuestoes.length > 0) {
            novasQuestoes =
              await salvarQuestoesGeradasNoCatalogo(
                novasQuestoes,
                {
                  concursoAlvo,
                  editalAlvo: concursoAlvo,
                }
              );
          }
        }

        totalNovas = novasQuestoes.length;
        questoesFinais = embaralhar([
          ...selecaoBanco.reutilizadas,
          ...novasQuestoes,
        ]).slice(0, quantidade);

        if (questoesFinais.length !== quantidade) {
          throw new Error(
            `O simulado ficou com ${questoesFinais.length} questões, mas eram esperadas ${quantidade}. Tente novamente.`
          );
        }
      }

      atualizarAtividadeGeracao(
        operacao,
        "salvando",
        "Organizando e salvando o caderno",
        totalBlocos,
        totalBlocos
      );

      localStorage.setItem(
        CHAVE_QUESTOES_IA,
        JSON.stringify(questoesFinais)
      );

      if (salvarNoBanco) {
        salvarQuestoesNoBanco(questoesFinais);
      }

      const tipoSessao = origem === "assunto" ? "questoes" : "simulado";
      definirTipoSessaoQuestoesIAAtiva(tipoSessao);
      const caderno = await registrarQuestoesAtuaisComoCaderno(
        tipoSessao,
        operacao.id
      );

      sessionStorage.removeItem(CHAVE_ORIGEM_REVISAO_QUESTOES);
      if (operacao.origemRevisao && caderno && tipoSessao === "questoes") {
        sessionStorage.setItem(CHAVE_ORIGEM_REVISAO_QUESTOES, JSON.stringify({
          ...operacao.origemRevisao, cadernoId: caderno.id, geracaoId: operacao.id,
        }));
      }
      setOrigemRevisao(undefined);
      setQuestoesGeradas(questoesFinais);

      setSucesso(
        origem === "assunto"
          ? `${questoesFinais.length} questões prontas em ${assuntosParaGerar.length} subassunto(s): ${totalReutilizadas} reutilizadas do banco e ${totalNovas} novas geradas por IA.${salvarNoBanco && totalNovas > 0 ? " As novas aguardam curadoria antes de entrarem no banco compartilhado." : ""}`
          : `${questoesFinais.length} questões prontas para o simulado da semana: ${totalReutilizadas} reutilizadas do banco e ${totalNovas} novas geradas por IA.${salvarNoBanco && totalNovas > 0 ? " As novas aguardam curadoria antes de entrarem no banco compartilhado." : ""}`
      );

      localStorage.removeItem(CHAVE_GERACAO_PENDENTE);
      setGeracaoPendente(null);

      atualizarAtividadeGeracao(
        operacao,
        "concluida",
        "Caderno pronto para resolver",
        totalBlocos,
        totalBlocos
      );

      window.dispatchEvent(
        new Event("pmpe-questoes-ia-atualizadas")
      );
    } catch (erroGeracao) {
      const mensagem = mensagemAmigavelGeracao(erroGeracao);

      console.error("Erro ao gerar questões:", erroGeracao);
      setErro(
        `${mensagem} Sua seleção foi preservada e você pode tentar novamente.`
      );
      atualizarAtividadeGeracao(
        operacao,
        "erro",
        "A operação foi preservada para retomada",
        1,
        totalBlocos,
        mensagem
      );
    } finally {
      setGerando(false);
    }
  }

  function resolverAgora() {
    if (questoesGeradas.length === 0) {
      setErro("Gere as questões antes de abrir a sessão.");
      return;
    }

    navigate("/resolver-simulado-ia");
  }

  function limparFormulario() {
    if (gerando) return;

    setOrigemRevisao(undefined);
    setOrigem("assunto");
    setMateriaSelecionada("");
    setAssuntosSelecionados([]);
    setAssuntoPersonalizado("");
    setPrefillPendente(null);
    setSemanaSelecionada(1);
    setBanca("AOCP");
    setDificuldade("Mista");
    setQuantidade(5);
    setSalvarNoBanco(true);
    setPreferenciaReuso("nao_respondidas");
    setErro("");
    setSucesso("");
    setQuestoesGeradas([]);
    salvarAtividadeGeracaoIA(null);
  }

  const todosSelecionados =
    opcoesAssuntos.length > 0 &&
    opcoesAssuntos.every((item) => assuntosSelecionados.includes(item.chave));

  const comIA = preferenciaReuso === "completar";
  const faltam = resumoBanco.quantidadeGerar;
  const temSelecao = origem === "assunto" ? assuntosParaGerar.length > 0 : conteudosSemana.length > 0;
  const previaBanco = <div className="sp-banco-resumo" role="status">
    {!temSelecao || !banca.trim() ? "Escolha o conteúdo e a banca para consultar o banco."
      : carregandoResumoBanco ? "Consultando questões compatíveis…"
      : falhaBanco ? <>Não foi possível consultar o banco. <button type="button" onClick={() => setTentativaBanco(i => i+1)}>Tentar novamente</button></>
      : <>
        <strong>{quantidadeTotalPrevista} questões · {banca} · {dificuldade}</strong>
        <span>{origem === "semana" ? "Semana " + semanaSelecionada : assuntosParaGerar.map(a=>a.assunto).join(" · ")}</span>
        <span>Banco compartilhado · {resumoBanco.totalCompativeis} compatíveis
          {preferenciaReuso!=="banco" && " · "+resumoBanco.naoRespondidas+" inéditas para você"}</span>
        <div><b>{quantidadeTotalPrevista - faltam} do banco</b> · {comIA ? faltam + " novas com IA" : "Sem nova geração"}</div>
        {faltam > 0 && !comIA && <small>Faltam {faltam} para este pedido. Reduza a quantidade ou altere a seleção.</small>}
        {preferenciaReuso === "misturar" && <small>Intercala inéditas e já respondidas quando há opções dos dois tipos.</small>}
      </>}
  </div>;
  return (
    <section className="gerar-ia-container">
      <div className="gerar-ia-cabecalho">
        <div>
          <h1>Questões e simulados</h1>
          <p>
            Pratique um ou vários subassuntos da mesma matéria ou monte um
            simulado com os conteúdos da semana. O banco inclui provas, simulados e questões já geradas com IA.
          </p>
        </div>

        <div className="gerar-ia-status gerar-ia-status-banco">
          <span>
            {origem === "assunto"
              ? "Banco para esta seleção"
              : "Banco compartilhado"}
          </span>

          <strong>{carregandoResumoBanco ? "Consultando…" : falhaBanco ? "Indisponível" : !temSelecao ? "Selecione o conteúdo" :
            (quantidadeTotalPrevista - faltam) + " de " + quantidadeTotalPrevista + " disponíveis"}</strong>
          <small>{comIA ? "A IA completa apenas o que faltar." : "Somente banco · sem nova geração por IA"}</small>
        </div>
      </div>

      {erro && (
        <div className="gerar-ia-mensagem gerar-ia-erro" role="alert">
          <span>{erro}</span>
          {geracaoPendente && !gerando && (
            <button
              type="button"
              onClick={() => void gerarSimulado(geracaoPendente)}
            >
              Tentar novamente
            </button>
          )}
        </div>
      )}

      {sucesso && (
        <div className="gerar-ia-mensagem gerar-ia-sucesso" role="status">
          {sucesso}
        </div>
      )}

      <div className="gerar-ia-card">
        <div className="gerar-ia-origem">
          <h2>Modo de treino</h2>
          <div>
            <button
              type="button"
              className={origem === "assunto" ? "ativo" : ""}
              onClick={() => alterarOrigem("assunto")}
              disabled={gerando}
            >
              📝 Questões por assunto
            </button>

            <button
              type="button"
              className={origem === "semana" ? "ativo" : ""}
              onClick={() => alterarOrigem("semana")}
              disabled={gerando}
            >
              🎯 Simulado da semana
            </button>
          </div>
        </div>

        {origem === "assunto" ? (
          <>
            <div className="gerar-ia-form-grid gerar-ia-materia-grid">
              <div className="gerar-ia-campo">
                <label htmlFor="gerar-ia-materia">Matéria</label>
                <select
                  id="gerar-ia-materia"
                  value={materiaSelecionada}
                  onChange={(evento) => alterarMateria(evento.target.value)}
                  disabled={gerando}
                >
                  <option value="">Selecione a matéria</option>
                  {materias.map((materia) => (
                    <option key={materia.id} value={materia.nome}>
                      {materia.nome}
                    </option>
                  ))}
                </select>
              </div>

              <div className="gerar-ia-campo">
                <label>Seleção atual</label>
                <div className="gerar-ia-contador">
                  <strong>{assuntosParaGerar.length}</strong>
                  <span>
                    subassunto{assuntosParaGerar.length === 1 ? "" : "s"}
                  </span>
                </div>
              </div>
            </div>

            <section className="gerar-ia-multiassunto" aria-label="Seleção de subassuntos">
              <div className="gerar-ia-multiassunto-topo">
                <div>
                  <h2>Subassuntos</h2>
                  <p>
                    Os tópicos do edital aparecem primeiro. Você também pode
                    marcar conteúdos extras do curso, sem duplicidades.
                  </p>
                </div>

                {materiaSelecionada && opcoesAssuntos.length > 0 && (
                  <div className="gerar-ia-multiassunto-acoes">
                    <button
                      type="button"
                      onClick={selecionarTodosAssuntos}
                      disabled={gerando || todosSelecionados}
                    >
                      Selecionar todos
                    </button>
                    <button
                      type="button"
                      onClick={() => setAssuntosSelecionados([])}
                      disabled={gerando || assuntosSelecionados.length === 0}
                    >
                      Limpar seleção
                    </button>
                  </div>
                )}
              </div>

              {!materiaSelecionada ? (
                <p className="gerar-ia-multiassunto-vazio">
                  Selecione uma matéria para ver os subassuntos disponíveis.
                </p>
              ) : opcoesAssuntos.length === 0 ? (
                <p className="gerar-ia-multiassunto-vazio">
                  Essa matéria ainda não possui subassuntos cadastrados.
                </p>
              ) : (
                <div className="gerar-ia-modulos-assuntos">
                  {modulosDisponiveis.map((modulo) => (
                    <article key={modulo.id}>
                      <strong>{modulo.nome}</strong>
                      <div className="gerar-ia-assuntos-grid">
                        {modulo.assuntos.map((assunto) => {
                          const chave = `${modulo.id}::${assunto.id}`;
                          const marcado = assuntosSelecionados.includes(chave);

                          return (
                            <label
                              key={chave}
                              className={
                                marcado
                                  ? "gerar-ia-assunto-chip selecionado"
                                  : "gerar-ia-assunto-chip"
                              }
                            >
                              <input
                                type="checkbox"
                                checked={marcado}
                                onChange={() => alternarAssunto(chave)}
                                disabled={gerando}
                              />
                              <span>{assunto.nome}</span>
                            </label>
                          );
                        })}
                      </div>
                    </article>
                  ))}
                </div>
              )}

              <div className="gerar-ia-campo gerar-ia-assunto-personalizado">
                <label htmlFor="gerar-ia-assunto-livre">
                  Outro subassunto (opcional)
                </label>
                <input
                  id="gerar-ia-assunto-livre"
                  value={assuntoPersonalizado}
                  onChange={(evento) => setAssuntoPersonalizado(evento.target.value)}
                  disabled={gerando || !materiaSelecionada}
                  placeholder="Digite um tópico que ainda não está cadastrado"
                />
              </div>

              {assuntosParaGerar.length > 0 && (
                <div
                  className={
                    validacaoMultiAssunto.valida
                      ? "gerar-ia-resumo-multi"
                      : "gerar-ia-resumo-multi invalido"
                  }
                  role="status"
                >
                  <strong>
                    {assuntosParaGerar.length} subassunto(s) × {quantidade} questões
                  </strong>
                  <span>{validacaoMultiAssunto.total} questões no total</span>
                  {!validacaoMultiAssunto.valida && (
                    <small>{validacaoMultiAssunto.mensagem}</small>
                  )}
                </div>
              )}
            </section>
          </>
        ) : (
          <>
            <div className="gerar-ia-form-grid">
              <div className="gerar-ia-campo">
                <label htmlFor="gerar-ia-semana">Semana</label>
                <select
                  id="gerar-ia-semana"
                  value={semanaSelecionada}
                  onChange={(evento) =>
                    setSemanaSelecionada(Number(evento.target.value))
                  }
                  disabled={gerando}
                >
                  {semanas.map((semana) => (
                    <option key={semana.numero} value={semana.numero}>
                      {semana.nome}
                    </option>
                  ))}
                </select>
              </div>

              <div className="gerar-ia-campo">
                <label>Conteúdos encontrados</label>
                <div className="gerar-ia-contador">
                  <strong>{conteudosSemana.length}</strong>
                  <span>
                    conteúdo{conteudosSemana.length === 1 ? "" : "s"}
                  </span>
                </div>
              </div>
            </div>

            <div className="gerar-ia-conteudos-semana">
              <h2>Conteúdos da Semana {semanaSelecionada}</h2>
              {resumoPorMateria.length === 0 ? (
                <p>Nenhum conteúdo válido foi encontrado.</p>
              ) : (
                <div>
                  {resumoPorMateria.map(([materia, assuntos]) => (
                    <article key={materia}>
                      <strong>{materia}</strong>
                      <ul>
                        {assuntos.map((assunto) => (
                          <li key={assunto}>{assunto}</li>
                        ))}
                      </ul>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        <div className="gerar-ia-form-grid gerar-ia-opcoes">
          <div className="gerar-ia-campo">
            <label htmlFor="gerar-ia-banca">Banca</label>
            <input
              id="gerar-ia-banca"
              value={banca}
              onChange={(evento) => setBanca(evento.target.value)}
              disabled={gerando}
              placeholder="Ex.: AOCP"
            />
          </div>

          <div className="gerar-ia-campo">
            <label htmlFor="gerar-ia-dificuldade">Dificuldade</label>
            <select
              id="gerar-ia-dificuldade"
              value={dificuldade}
              onChange={(evento) =>
                setDificuldade(evento.target.value as DificuldadeIA)
              }
              disabled={gerando}
            >
              <option value="Fácil">Fácil</option>
              <option value="Média">Média</option>
              <option value="Difícil">Difícil</option>
              <option value="Mista">Mista</option>
            </select>
          </div>

          <div className="gerar-ia-campo">
            <label htmlFor="gerar-ia-quantidade">
              {origem === "assunto"
                ? "Questões por subassunto"
                : "Quantidade total"}
            </label>
            <select
              id="gerar-ia-quantidade"
              value={quantidade}
              onChange={(evento) => setQuantidade(Number(evento.target.value))}
              disabled={gerando}
            >
              {QUANTIDADES_DISPONIVEIS.filter(v=>!comIA||v>=5).map((valor) => {
                const total = calcularTotalQuestoesMultiAssunto(
                  assuntosParaGerar.length,
                  valor
                );
                const excede =
                  origem === "assunto" &&
                  assuntosParaGerar.length > 0 &&
                  total > LIMITE_QUESTOES_SESSAO;

                return (
                  <option key={valor} value={valor} disabled={excede}>
                    {valor} {origem === "assunto" ? "por subassunto" : "questões"}
                    {excede ? ` — ${total} no total` : ""}
                  </option>
                );
              })}
            </select>
            {origem === "assunto" && assuntosParaGerar.length > 0 && (
              <small className="gerar-ia-ajuda-campo">
                Total atual: {quantidadeTotalPrevista} de {LIMITE_QUESTOES_SESSAO}
              </small>
            )}
          </div>

          <div className="gerar-ia-campo">
            <label htmlFor="gerar-ia-reuso">Seleção do banco</label>
            <select
              id="gerar-ia-reuso"
              value={preferenciaReuso}
              onChange={(evento) =>
                {
                  if(evento.target.value==="completar" && quantidade<5) setQuantidade(5);
                  setPreferenciaReuso(evento.target.value as PreferenciaReusoIA);
                }
              }
              disabled={gerando}
            >
              <option value="banco">Somente banco · todas</option>
              <option value="nao_respondidas">Somente inéditas do banco</option>
              <option value="misturar">Misturar inéditas e já respondidas</option>
              <option value="completar">Banco primeiro · completar com IA</option>
            </select>
          </div>
        </div>

        {previaBanco}
        {comIA && <label className="gerar-ia-checkbox">
          <input
            type="checkbox"
            checked={salvarNoBanco}
            onChange={(evento) => setSalvarNoBanco(evento.target.checked)}
            disabled={gerando}
          />
          <span>Enviar as novas para curadoria do banco compartilhado</span>
        </label>}

        {gerando && (
          <div className="gerar-ia-carregando">
            <div className="gerar-ia-spinner" />
            <div>
              <strong>Gerando {quantidadeTotalPrevista} questões...</strong>
              <span>
                {origem === "assunto"
                  ? "Os subassuntos são montados separadamente e misturados no final."
                  : "Você pode navegar para outra área ou fechar o navegador. O servidor continua processando e a Central recupera o status quando você voltar."}
              </span>
            </div>
          </div>
        )}

        <div className="gerar-ia-acoes">
          <button
            type="button"
            className="gerar-ia-limpar"
            onClick={limparFormulario}
            disabled={gerando}
          >
            Limpar
          </button>

          <button
            type="button"
            className="gerar-ia-gerar"
            onClick={() => void gerarSimulado()}
            disabled={
              gerando || falhaBanco || carregandoResumoBanco || (!comIA && faltam > 0) ||
              (origem === "assunto" && !validacaoMultiAssunto.valida)
            }
          >
            {gerando
              ? "Montando..."
              : !comIA ? "Montar caderno" : origem === "assunto"
                ? `✨ Gerar ${quantidadeTotalPrevista || ""} questões`.trim()
                : "✨ Gerar simulado"}
          </button>
        </div>
      </div>

      {questoesGeradas.length > 0 && (
        <div className="gerar-ia-resultado">
          <div>
            <h2>{origem === "assunto" ? "Questões prontas" : "Simulado pronto"}</h2>
            <p>{questoesGeradas.length} questões foram salvas.</p>
          </div>
          <button type="button" onClick={resolverAgora}>
            Resolver agora →
          </button>
        </div>
      )}
    </section>
  );
}

function carregarGeracaoPendente(): GeracaoPendente | null {
  const salvo = localStorage.getItem(CHAVE_GERACAO_PENDENTE);
  if (!salvo) return null;

  try {
    const valor = JSON.parse(salvo) as Partial<GeracaoPendente>;
    if (
      typeof valor.id !== "string" ||
      (valor.origem !== "assunto" && valor.origem !== "semana") ||
      typeof valor.banca !== "string" ||
      !Number.isFinite(Number(valor.quantidade))
    ) {
      localStorage.removeItem(CHAVE_GERACAO_PENDENTE);
      return null;
    }

    return {
      id: valor.id,
      origemRevisao: valor.origemRevisao,
      criadaEm:
        typeof valor.criadaEm === "string"
          ? valor.criadaEm
          : new Date().toISOString(),
      origem: valor.origem,
      materiaSelecionada:
        typeof valor.materiaSelecionada === "string"
          ? valor.materiaSelecionada
          : "",
      assuntosSelecionados: Array.isArray(valor.assuntosSelecionados)
        ? valor.assuntosSelecionados.filter(
            (item): item is string => typeof item === "string"
          )
        : [],
      assuntoPersonalizado:
        typeof valor.assuntoPersonalizado === "string"
          ? valor.assuntoPersonalizado
          : "",
      semanaSelecionada: Math.max(1, Number(valor.semanaSelecionada) || 1),
      banca: valor.banca,
      dificuldade:
        valor.dificuldade === "Fácil" ||
        valor.dificuldade === "Média" ||
        valor.dificuldade === "Difícil" ||
        valor.dificuldade === "Mista"
          ? valor.dificuldade
          : "Mista",
      quantidade: Math.max(1, Number(valor.quantidade) || 5),
      salvarNoBanco: valor.salvarNoBanco !== false,
      preferenciaReuso:
        valor.preferenciaReuso === "misturar" || valor.preferenciaReuso === "banco" || valor.preferenciaReuso === "completar"
          ? valor.preferenciaReuso
          : "nao_respondidas",
    };
  } catch {
    localStorage.removeItem(CHAVE_GERACAO_PENDENTE);
    return null;
  }
}

function carregarBancoIA(): QuestaoIA[] {
  const salvo = localStorage.getItem(CHAVE_BANCO_IA);
  if (!salvo) return [];

  try {
    const valor: unknown = JSON.parse(salvo);
    return Array.isArray(valor) ? (valor as QuestaoIA[]) : [];
  } catch {
    return [];
  }
}

function salvarQuestoesNoBanco(novasQuestoes: QuestaoIA[]) {
  const atuais = carregarBancoIA();
  const mapa = new Map<string, QuestaoIA>();

  atuais.forEach((questao) => {
    mapa.set(gerarChaveQuestao(questao), questao);
  });

  novasQuestoes.forEach((questao) => {
    const chave = gerarChaveQuestao(questao);
    if (!mapa.has(chave)) mapa.set(chave, questao);
  });

  localStorage.setItem(
    CHAVE_BANCO_IA,
    JSON.stringify(Array.from(mapa.values()))
  );
}

function gerarChaveQuestao(questao: QuestaoIA) {
  return normalizarTexto(
    [questao.materia, questao.assunto, questao.enunciado].join("::")
  );
}

function normalizarTexto(valor: string) {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function mensagemAmigavelGeracao(erro: unknown) {
  const mensagem =
    erro instanceof Error
      ? erro.message
      : String(erro || "");

  if (
    /failed to fetch|fetch failed|networkerror|network error|load failed/i.test(
      mensagem
    )
  ) {
    return "Não foi possível conectar ao servidor de geração agora. Verifique sua internet e tente novamente em instantes.";
  }

  return mensagem || "Não foi possível concluir a geração agora.";
}
