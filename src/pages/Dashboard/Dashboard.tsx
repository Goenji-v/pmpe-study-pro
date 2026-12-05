import { pendentesUnicasPorAssunto } from "../../utils/revisoesAssuntoPrincipal";
import { usePlanoAtivo } from "../../hooks/usePlanoAtivo";
import { armazenamentoSessaoDaConta as sessionStorage } from "../../services/armazenamentoConta";
import {
  useEffect,
  useMemo,
  useState,
} from "react";

import { useNavigate } from "react-router-dom";

import "./Dashboard.css";

import { useApp } from "../../context/AppContext";
import { useCronometro } from "../../context/CronometroContext";
import { calcularMetricasConsolidadas } from "../../utils/metricasConsolidadas";
import { calcularSequenciaAtividades } from "../../utils/sequenciaAtividades";
import { rotuloOrigemRevisaoSimulado, useNomesSimuladosDeRevisoes } from "../../utils/origemRevisaoSimulado";
import {
  calcularDesempenhoPorMateria,
  destacarMelhorEPior,
  selecionarMateriasParaCards,
  selecionarPontosDeAtencao,
} from "../../utils/desempenhoMaterias";
import DesempenhoGeralCards from "./DesempenhoGeralCards";
import "./DashboardLegibilidade.css";
import {
  listarAssuntosDaMateria,
  listarModulosDaMateria,
} from "../../services/conteudos/navegarConteudos";
import { localizarProximaAula } from "../../services/conteudos/localizarConteudo";
import { criarDadosSessaoDaMissao } from "../../services/conteudos/sincronizacaoCanonica";

import {
  calcularGamificacao,
} from "../../services/gamificacaoService";


import {
  getProgressoPlano,
  getProgressoSemana,
  getProximaMissao,
  getSemanaOperacional,
  getMissaoDoDiaOuProxima,
  getTotalConcluidas,
  getTotalMissoes,
  getTotalPendentes,
  type ProximaMissaoPlano,
} from "../../utils/planoUtils";
import { obterDiaAtualPlano } from "../../utils/planoCalendario";
import {
  obterConclusoesPlanoOperacional,
} from "../../utils/planoOperacional";

import type { RegistroQuestao, Revisao, SessaoEstudo, Simulado } from "../../types/index";


export default function Dashboard() {
  return <DashboardExperimental />;
}

export function DashboardLegado() {
  const navigate = useNavigate();
  const { sessaoAtiva, segundosDecorridos, cronometroAtivo, pausar, continuar } = useCronometro();

  const {
    materias,
    questoes,
    sessoes,
    revisoes,
    simulados,
    configuracoes,
    missoesConcluidas,
  } = useApp();
  const nomesSimulados = useNomesSimuladosDeRevisoes(revisoes);

  const [
    atualizacaoPlano,
    setAtualizacaoPlano,
  ] = useState(0);

  const planoCalendario = usePlanoAtivo();

  const concluidasPlano = useMemo(
    () =>
      obterConclusoesPlanoOperacional(
        materias,
        missoesConcluidas,
        planoCalendario
      ),
    [materias, missoesConcluidas, planoCalendario]
  );

  useEffect(() => {
    function atualizarPlano() {
      setAtualizacaoPlano(
        (valor) => valor + 1
      );
    }

    window.addEventListener(
      "pmpe-plano-atualizado",
      atualizarPlano
    );

    window.addEventListener(
      "storage",
      atualizarPlano
    );

    window.addEventListener(
      "focus",
      atualizarPlano
    );

    window.addEventListener(
      "pmpe-sessoes-atualizadas",
      atualizarPlano
    );

    window.addEventListener(
      "pmpe-dashboard-atualizado",
      atualizarPlano
    );

    window.addEventListener(
      "pmpe-simulado-ia-finalizado",
      atualizarPlano
    );

    return () => {
      window.removeEventListener(
        "pmpe-plano-atualizado",
        atualizarPlano
      );

      window.removeEventListener(
        "storage",
        atualizarPlano
      );

      window.removeEventListener(
        "focus",
        atualizarPlano
      );

      window.removeEventListener(
        "pmpe-sessoes-atualizadas",
        atualizarPlano
      );

      window.removeEventListener(
        "pmpe-dashboard-atualizado",
        atualizarPlano
      );

      window.removeEventListener(
        "pmpe-simulado-ia-finalizado",
        atualizarPlano
      );
    };
  }, []);

  const dadosPlano = useMemo(() => {
    const semanaAtual =
      getSemanaOperacional(
        concluidasPlano,
        planoCalendario,
        configuracoes.semanaAtualPlano,
        configuracoes.dataInicioPlano
      );
    const diaAtual = obterDiaAtualPlano();
    const concluidasSet = new Set(concluidasPlano);
    const semanaDoCalendario = planoCalendario.find(
      (semana) => semana.numero === semanaAtual
    );
    const diaDoCalendario = semanaDoCalendario?.dias.find(
      (dia) => dia.numero === diaAtual
    );
    const missaoHoje = getMissaoDoDiaOuProxima(
      concluidasPlano,
      planoCalendario,
      semanaAtual,
      diaAtual
    );
    const hojeConcluido = Boolean(
      diaDoCalendario &&
      diaDoCalendario.missoes.length > 0 &&
      diaDoCalendario.missoes.every((missao) => concluidasSet.has(missao.id))
    );

    return {
      progresso:
        getProgressoPlano(concluidasPlano, planoCalendario),

      concluidas:
        getTotalConcluidas(concluidasPlano, planoCalendario),

      total:
        getTotalMissoes(planoCalendario),

      pendentes:
        getTotalPendentes(concluidasPlano, planoCalendario),

      proxima:
        getProximaMissao(
          concluidasPlano,
          planoCalendario,
          semanaAtual
        ),

      missaoHoje,
      hojeConcluido,
      diaAtual,
      semanaAtual,

      progressoSemana:
        getProgressoSemana(
          semanaAtual,
          concluidasPlano,
          planoCalendario
        ),
    };
    // atualizacaoPlano é um token explícito disparado por eventos externos do Dashboard.
    /* oxlint-disable react-hooks/exhaustive-deps */
  }, [atualizacaoPlano, concluidasPlano, planoCalendario, configuracoes.semanaAtualPlano, configuracoes.dataInicioPlano]);
  /* oxlint-enable react-hooks/exhaustive-deps */

  const hoje = obterDataLocal();

  // Fonte canônica para os indicadores globais. A mesma regra é usada pela
  // Inteligência e pelo Desempenho: remove espelhos de Simulado IA, separa
  // anuladas/em branco e calcula o aproveitamento de forma ponderada.
  const metricasTotais = useMemo(
    () =>
      calcularMetricasConsolidadas({
        questoes,
        sessoes,
        revisoes,
        simulados,
      }),
    [questoes, sessoes, revisoes, simulados]
  );

  const totalQuestoes = metricasTotais.questoes;
  const totalCertas = metricasTotais.certas;
  const aproveitamento = metricasTotais.aproveitamento;
  const minutosTotais = metricasTotais.minutos;

  // Mantido para visões que precisam tratar simulados sem o espelho por assunto.
  const simuladosContabilizaveis = useMemo(
    () => filtrarSimuladosSemEspelhoQuestoes(simulados, questoes),
    [simulados, questoes]
  );

  const { assuntosTotais, assuntosConcluidos } = useMemo(() => {
    let assuntosTotais = 0;
    let assuntosConcluidos = 0;
    for (const materia of materias) {
      const assuntos = listarAssuntosDaMateria(materia);
      assuntosTotais += assuntos.length;
      assuntosConcluidos += assuntos.filter((assunto) => assunto.concluido).length;
    }
    return { assuntosTotais, assuntosConcluidos };
  }, [materias]);

  const trilhaPortugues = useMemo(() => {
    const materia = materias.find(
      (item) => normalizarTextoDashboard(item.nome) === "portugues"
    );

    if (!materia) return null;

    const modulos = listarModulosDaMateria(materia);
    const assuntos = modulos.flatMap((modulo) =>
      modulo.assuntos.map((assunto) => ({ modulo, assunto }))
    );
    const concluidos = assuntos.filter(({ assunto }) => assunto.concluido).length;
    const importados = assuntos.filter(
      ({ assunto }) => assunto.concluido && assunto.conclusaoOrigem === "importado"
    ).length;
    const proximo = assuntos.find(({ assunto }) => !assunto.concluido) ?? null;

    return {
      materia,
      total: assuntos.length,
      concluidos,
      importados,
      percentual: assuntos.length === 0 ? 0 : Math.round((concluidos / assuntos.length) * 100),
      proximo,
    };
  }, [materias]);

  // O cronômetro atualiza o Dashboard continuamente. Evita recalcular
  // todo o histórico de questões a cada segundo ou mudança visual.
  const metricasHoje = useMemo(() => {
    const inicioHojeMetricas = new Date(`${hoje}T00:00:00`);
    const fimHojeMetricas = new Date(`${hoje}T23:59:59.999`);
    return calcularMetricasConsolidadas({
      questoes,
      sessoes,
      revisoes,
      simulados,
      inicio: inicioHojeMetricas,
      fim: fimHojeMetricas,
    });
  }, [questoes, sessoes, revisoes, simulados, hoje]);
  const questoesHoje = metricasHoje.questoes;
  const minutosHoje = metricasHoje.minutos;

  const revisoesConcluidasHoje =
    revisoes.filter(
      (revisao) =>
        revisao.concluida &&
        revisao.dataConclusao &&
        obterDataLocal(
          new Date(
            revisao.dataConclusao
          )
        ) === hoje
    ).length;

  const revisoesPendentes = useMemo(() => pendentesUnicasPorAssunto(revisoes), [revisoes]);
  const revisoesAtrasadas =
    revisoesPendentes.filter(
      (revisao) =>
        !revisao.concluida &&
        inicioDoDia(
          new Date(
            revisao.dataPrevista
          )
        ).getTime() <
          inicioDoDia(
            new Date()
          ).getTime()
    );

  const progressoTempoHoje =
    calcularPercentualMeta(
      minutosHoje,
      configuracoes.metaMinutosDiaria
    );

  const sequencia = calcularSequenciaAtividades({
    questoes,
    sessoes,
    revisoes,
    simulados,
  }).atual;

  // Fonte única para cards, "Visão rápida", IA Coach e Taxa de acertos:
  // nomes equivalentes são unificados e melhor/pior exigem amostra mínima.
  const desempenhoMaterias = useMemo(
    () => calcularDesempenhoPorMateria(questoes),
    [questoes]
  );

  const { melhor: melhorMateria, pior: piorMateria } = useMemo(
    () => destacarMelhorEPior(desempenhoMaterias),
    [desempenhoMaterias]
  );

  const pontosAtencaoMaterias = useMemo(
    () => selecionarPontosDeAtencao(desempenhoMaterias, aproveitamento),
    [desempenhoMaterias, aproveitamento]
  );

  const materiasDosCards = useMemo(
    () => selecionarMateriasParaCards(desempenhoMaterias, 6, [melhorMateria, piorMateria]),
    [desempenhoMaterias, melhorMateria, piorMateria]
  );

  const gamificacao = useMemo(
    () =>
      calcularGamificacao({
        sessoes,
        questoes,
        revisoes,
        simulados,
      }),
    [sessoes, questoes, revisoes, simulados]
  );

  const xpNoNivel =
    gamificacao.xpTotal % 250;

  const xpParaProximoNivel =
    250;

  const progressoNivel =
    Math.round(
      (xpNoNivel / xpParaProximoNivel) * 100
    );

  const ouro =
    Math.floor(gamificacao.xpTotal / 5);

  const conquistas =
    calcularConquistasDashboard({
      minutosTotais,
      totalQuestoes,
      totalCertas,
      simulados: simulados.length,
      sequencia,
      assuntosConcluidos,
      assuntosTotais,
    });

  const conquistasDetalhadas = montarConquistasDashboard({
    minutosTotais, totalQuestoes, totalCertas, simulados: simulados.length,
    sequencia, assuntosConcluidos, assuntosTotais,
  });

  const estatisticasPeriodos = montarEstatisticasPeriodos(
    questoes,
    sessoes,
    simuladosContabilizaveis
  );
  const desempenhoSemanal = montarDesempenhoSemanal(
    questoes,
    sessoes,
    simuladosContabilizaveis
  );
  const revisoesDashboard = montarRevisoesDashboard(revisoesPendentes);

  const recomendacaoCoach = montarRecomendacaoCoach({
    revisoesAtrasadas: revisoesAtrasadas.length,
    piorMateria: piorMateria?.materia,
    piorPercentual: piorMateria?.percentual,
    questoesHoje,
    minutosHoje,
    metaQuestoes: configuracoes.metaQuestoesDiaria,
    metaMinutos: configuracoes.metaMinutosDiaria,
  });
function iniciarProximaAulaPortugues() {
    if (!trilhaPortugues?.proximo) return;

    const { materia, proximo } = trilhaPortugues;
    const prefillSessao = {
      materia: materia.nome,
      materiaId: materia.id,
      modulo: proximo.modulo.nome,
      moduloId: proximo.modulo.id,
      assunto: proximo.assunto.nome,
      assuntoId: proximo.assunto.id,
      tipo: "aula" as const,
      objetivo: "Avançar na trilha oficial de Português",
      urlAula: localizarProximaAula(proximo.assunto, configuracoes)?.url ?? proximo.assunto.aula,
      urlQuestoes: proximo.assunto.questoes,
    };

    sessionStorage.setItem(
      "pmpe:central-estudos:prefill",
      JSON.stringify(prefillSessao)
    );

    navigate("/central-estudos");
  }

  function iniciarProximaMissao() {
    if (!dadosPlano.missaoHoje) {
      return;
    }

    const { semana, dia, missao } = dadosPlano.missaoHoje;

    if (dia === 7 || missao.tipo === "redacao" || missao.tipo === "simulado") {
      navigate("/plano", { state: { semana, dia } });
      return;
    }

    // Se já existe uma sessão rodando, o botão funciona como atalho para ela.
    // Não substitui silenciosamente uma sessão que o usuário já iniciou.
    if (cronometroAtivo) {
      navigate("/central-estudos");
      return;
    }

    const dadosSessao = criarDadosSessaoDaMissao(
      materias,
      missao,
      semana,
      dia
    );

    sessionStorage.setItem(
      "pmpe:central-estudos:prefill",
      JSON.stringify(dadosSessao)
    );

    navigate("/central-estudos", {
      state: {
        origem: "dashboard",
        prefillSessao: dadosSessao,
      },
    });
  }

  void trilhaPortugues;
  void conquistasDetalhadas;
  void xpNoNivel;
  void xpParaProximoNivel;
  void progressoNivel;
  void ouro;
  void conquistas;
  void iniciarProximaAulaPortugues;

  const saudacao = obterSaudacaoDashboard();
  const nomeCurto = (configuracoes.nomeUsuario || "Estudante").trim().split(/\s+/)[0];
  const minutosSemanaAtual = estatisticasPeriodos.find((item) => item.rotulo === "Semana")?.minutos ?? 0;

  return (
    <section className="dashboard-container dashboard-pro-v3">
      <header className="dashboard-pro-header">
        <div>
          <h1>{saudacao}, {nomeCurto}</h1>
          <p>Vamos avançar na missão de hoje.</p>
        </div>
      </header>

      <section className="dashboard-pro-hero">
        <article className="dashboard-pro-mission">
          <span className="dashboard-pro-kicker">◎ MISSÃO DE HOJE</span>
          {dadosPlano.missaoHoje ? (
            <>
              <h2>{dadosPlano.missaoHoje.missao.materia} — {dadosPlano.missaoHoje.missao.assunto}</h2>
              <span className="dashboard-pro-badge">{configuracoes.concurso || "PMPE"}</span>
              <div className="dashboard-pro-progress-row"><div className="dashboard-pro-progress"><div style={{width:`${dadosPlano.progressoSemana}%`}} /></div><strong>{dadosPlano.progressoSemana}%</strong></div>
              <div className="dashboard-pro-mission-meta"><span>▣ {dadosPlano.missaoHoje.missao.tipo || "Aula"}</span><b>•</b><span>◉ {questoesHoje} questões hoje</span><b>•</b><span>↻ {revisoesConcluidasHoje} {revisoesConcluidasHoje === 1 ? "revisão" : "revisões"}</span></div>
              <div className="dashboard-pro-actions">
                <button type="button" className="primary" onClick={iniciarProximaMissao}>
                  ▶ {dadosPlano.missaoHoje.dia === 7 || dadosPlano.missaoHoje.missao.tipo === "redacao" || dadosPlano.missaoHoje.missao.tipo === "simulado"
                    ? "Abrir domingo"
                    : cronometroAtivo
                      ? "Ir para estudo"
                      : "Iniciar estudo"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const { semana, dia, missao } = dadosPlano.missaoHoje!;
                    if (dia === 7 || missao.tipo === "redacao" || missao.tipo === "simulado") {
                      navigate("/plano", { state: { semana, dia } });
                      return;
                    }
                    navigate("/estudos");
                  }}
                >
                  {dadosPlano.missaoHoje.dia === 7 || dadosPlano.missaoHoje.missao.tipo === "redacao" || dadosPlano.missaoHoje.missao.tipo === "simulado"
                    ? "Ver plano"
                    : "Ver conteúdo"}
                </button>
              </div>
            </>
          ) : dadosPlano.hojeConcluido ? (
            <div className="dashboard-pro-empty">
              <h2>Plano de hoje concluído</h2>
              <p>Não há tarefa obrigatória pendente hoje. A Inteligência pode continuar mostrando sugestões complementares, sem reabrir o plano.</p>
              <div className="dashboard-pro-actions">
                <button type="button" onClick={() => navigate("/plano", { state: { semana: dadosPlano.semanaAtual, dia: dadosPlano.diaAtual } })}>Ver dia de hoje</button>
              </div>
            </div>
          ) : (
            <div className="dashboard-pro-empty">
              <h2>{planoCalendario.length ? "Plano concluído" : "Seu plano ainda não foi configurado"}</h2>
              <p>{planoCalendario.length ? "Não há missão programada para hoje." : "Importe seu edital ou curso para começar. Nenhum assunto é adicionado automaticamente."}</p>
              {!planoCalendario.length && <button type="button" onClick={() => navigate("/meu-edital")}>Configurar meus estudos</button>}
            </div>
          )}
        </article>

        <article className="dashboard-pro-session">
          <div className={["dashboard-pro-timer", cronometroAtivo ? "active" : ""].join(" ")}><strong>{formatarSegundosDashboard(segundosDecorridos)}</strong></div>
          <div className="dashboard-pro-session-info">
            <span className="dashboard-pro-kicker">{cronometroAtivo ? "SESSÃO EM ANDAMENTO" : "CRONÔMETRO"}</span>
            <h2>{cronometroAtivo ? sessaoAtiva.materia : "Pronto para estudar"}</h2>
            <hr />
            <p>▱ {cronometroAtivo
              ? sessaoAtiva.assunto
              : dadosPlano.missaoHoje
                ? `${dadosPlano.missaoHoje.missao.materia} — ${dadosPlano.missaoHoje.missao.assunto}`
                : dadosPlano.hojeConcluido
                  ? "Missão de hoje concluída"
                  : "Nenhuma missão programada para hoje"}</p>
            <div className="dashboard-pro-actions">
              {cronometroAtivo && sessaoAtiva.status === "rodando" && <button type="button" onClick={pausar}>Ⅱ Pausar</button>}
              {cronometroAtivo && sessaoAtiva.status === "pausado" && <button type="button" onClick={continuar}>▶ Continuar</button>}
              <button
                type="button"
                className="outline"
                onClick={() => {
                  if (cronometroAtivo) {
                    navigate("/central-estudos");
                    return;
                  }

                  if (dadosPlano.missaoHoje) {
                    iniciarProximaMissao();
                    return;
                  }

                  if (dadosPlano.hojeConcluido) {
                    navigate("/plano", {
                      state: {
                        semana: dadosPlano.semanaAtual,
                        dia: dadosPlano.diaAtual,
                      },
                    });
                    return;
                  }

                  navigate("/central-estudos");
                }}
              >
                {cronometroAtivo
                  ? "Finalizar"
                  : dadosPlano.missaoHoje
                    ? dadosPlano.missaoHoje.dia === 7 || dadosPlano.missaoHoje.missao.tipo === "redacao" || dadosPlano.missaoHoje.missao.tipo === "simulado"
                      ? "Abrir domingo"
                      : "▶ Iniciar missão"
                    : dadosPlano.hojeConcluido
                      ? "Ver dia de hoje"
                      : "Abrir Central"}
              </button>
            </div>
          </div>
        </article>
      </section>

      <section className="dashboard-pro-stats dashboard-pro-stats-art">
        <ProStat tone="azul" icon="⏱" valor={formatarMinutos(minutosHoje)} label="Tempo estudado hoje" detalhe={`${formatarMinutos(minutosSemanaAtual)} esta semana`} onClick={() => navigate("/historico-sessoes")} />
        <ProStat tone="roxo" icon="📝" valor={String(questoesHoje)} label="Questões hoje" detalhe={`${totalQuestoes} no total`} onClick={() => navigate("/historico")} />
        <ProStat tone="verde" icon="🎯" valor={`${aproveitamento}%`} label="Taxa de acertos" detalhe={melhorMateria ? `${melhorMateria.materia}: ${melhorMateria.percentual}%` : totalQuestoes > 0 ? "Poucas questões por matéria" : "Comece resolvendo questões"} onClick={() => navigate("/estatisticas")} />
        <StreakStat sequencia={sequencia} dados={desempenhoSemanal} onClick={() => navigate("/historico-sessoes", { state: { periodo: "semana" } })} />
      </section>

      <section className="dashboard-pro-middle">
        <article className="dashboard-pro-panel dashboard-pro-performance dashboard-pro-performance-donut-ready">
          <DesempenhoGeralCards
            aproveitamento={aproveitamento}
            totalQuestoes={totalQuestoes}
            materias={materiasDosCards}
            pontosAtencao={pontosAtencaoMaterias}
            onDetalhes={() => navigate("/desempenho")}
            onResumo={() => navigate("/resumo-semanal")}
          />
        </article>

        <article className="dashboard-pro-panel dashboard-pro-reviews">
          <div className="dashboard-pro-panel-title"><div><span className="dashboard-pro-kicker">REVISÕES</span><h2>Fila de revisão</h2></div><button type="button" onClick={() => navigate("/revisoes")}>Ver todas →</button></div>
          <div className="dashboard-pro-review-counts"><div><strong className="red">{revisoesAtrasadas.length}</strong><span>atrasadas</span></div><div><strong className="orange">{revisoesPendentes.filter(r => obterDataLocal(new Date(r.dataPrevista)) === hoje).length}</strong><span>para hoje</span></div><div><strong>{revisoesPendentes.filter(r => obterDataLocal(new Date(r.dataPrevista)) === obterDataLocal(adicionarDias(new Date(), 1))).length}</strong><span>amanhã</span></div></div>
          <div className="dashboard-pro-review-list">
            {revisoesDashboard.length > 0 ? revisoesDashboard.map(({ revisao, status }) => (
              <button type="button" key={revisao.id} onClick={() => navigate("/revisoes")}>
                <span className="dashboard-pro-review-calendar" aria-hidden="true">▣</span>
                <small className={`dashboard-pro-review-status ${status.classe}`}>{status.texto}</small>
                <b className="dashboard-pro-review-title">{revisao.assunto}</b>
                {rotuloOrigemRevisaoSimulado(revisao, nomesSimulados) && (
                  <small className="dashboard-pro-review-origin">
                    {rotuloOrigemRevisaoSimulado(revisao, nomesSimulados)}
                  </small>
                )}
                <em aria-hidden="true">›</em>
              </button>
            )) : <div className="dashboard-pro-review-empty">Nenhuma revisão atrasada, para hoje ou amanhã.</div>}
          </div>
        </article>
      </section>

      <section className="dashboard-pro-weekly">
        <div><span className="dashboard-pro-kicker">META DO DIA</span><h2>{formatarMinutos(minutosHoje)} / {formatarMinutos(configuracoes.metaMinutosDiaria)}</h2></div>
        <div className="dashboard-pro-weekly-progress"><div style={{width:`${progressoTempoHoje}%`}} /></div>
        <strong>{progressoTempoHoje}%</strong>
      </section>

      <section className="dashboard-pro-footer-grid">
        <article className="dashboard-pro-panel dashboard-pro-diagnostic"><span className="dashboard-pro-kicker">DIAGNÓSTICO</span><h2>Visão rápida</h2><LinhaDiagnostico titulo="Melhor matéria" valor={melhorMateria ? `${melhorMateria.materia} · ${melhorMateria.percentual}%` : "Poucos dados"} classe="dashboard-positivo" /><LinhaDiagnostico titulo="Ponto de atenção" valor={piorMateria ? `${piorMateria.materia} · ${piorMateria.percentual}%` : "Poucos dados"} classe="dashboard-negativo" /></article>
        <article className="dashboard-pro-panel dashboard-pro-coach"><span className="dashboard-pro-kicker">IA COACH</span><h2>{recomendacaoCoach.titulo}</h2><p>{recomendacaoCoach.texto}</p><button type="button" onClick={() => navigate(recomendacaoCoach.rota)}>Começar agora →</button></article>
      </section>
    </section>
  );
}

type DesempenhoDia = {
  chave: string;
  rotulo: string;
  minutos: number;
  percentual: number;
};

function ProStat({ icon, valor, label, detalhe, tone, onClick }: { icon: string; valor: string; label: string; detalhe: string; tone: "azul" | "roxo" | "verde"; onClick: () => void }) {
  return (
    <article
      className={`dashboard-pro-stat dashboard-pro-stat-art dashboard-pro-stat-clickable ${tone}`}
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onClick();
        }
      }}
    >
      <span className="dashboard-pro-stat-icon"><i>{icon}</i></span>
      <div className="dashboard-pro-stat-copy">
        <strong>{valor}</strong>
        <b>{label}</b>
        <small>↗ {detalhe}</small>
      </div>
      <span className="dashboard-pro-stat-arrow">›</span>
    </article>
  );
}

function StreakStat({ sequencia, dados, onClick }: { sequencia: number; dados: DesempenhoDia[]; onClick: () => void }) {
  const hoje = new Date();
  const indiceHoje = hoje.getDay() === 0 ? 6 : hoje.getDay() - 1;

  return (
    <article
      className="dashboard-pro-stat dashboard-pro-stat-art dashboard-pro-stat-clickable laranja dashboard-pro-stat-streak"
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onClick();
        }
      }}
    >
      <div className="dashboard-pro-streak-top">
        <span className="dashboard-pro-stat-icon"><i>🔥</i></span>

        <div className="dashboard-pro-stat-copy">
          <strong>{sequencia} dias</strong>
          <b>Sequência atual</b>
        </div>
      </div>

      <div className="dashboard-pro-streak-week" aria-label="Dias estudados nesta semana">
        {dados.map((item, indice) => {
          const estudou = item.minutos >= 30;
          const hojeDia = indice === indiceHoje;
          const futuro = indice > indiceHoje;

          return (
            <div
              key={item.chave}
              className={[
                estudou ? "feito" : "",
                hojeDia ? "hoje" : "",
                futuro ? "futuro" : "",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              <span>{item.rotulo.toUpperCase()}</span>
              <i>{estudou ? "✓" : ""}</i>
            </div>
          );
        })}
      </div>
    </article>
  );
}

function formatarSegundosDashboard(segundos: number) {
  const h = Math.floor(segundos / 3600);
  const m = Math.floor((segundos % 3600) / 60);
  const s = segundos % 60;
  return h > 0 ? `${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}` : `${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`;
}

function obterSaudacaoDashboard() {
  const h = new Date().getHours();
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}


type ProximaMissaoCardProps = {
  proxima:
    | ProximaMissaoPlano
    | null;

  onIniciar: () => void;

  onAbrirPlano: () => void;
};

function ProximaMissaoCard({
  proxima,
  onIniciar,
  onAbrirPlano,
}: ProximaMissaoCardProps) {
  return (
    <div className="dashboard-painel dashboard-proxima-missao">
      <h2>
        🎯 Próxima missão
      </h2>

      {proxima ? (
        <>
          <div className="dashboard-missao-local">
            <span>
              Semana{" "}
              {proxima.semana}
            </span>

            <span>
              Dia {proxima.dia}
            </span>

            <span>
              Missão{" "}
              {
                proxima.missao
                  .numero
              }
            </span>
          </div>

          <h3>
            {
              proxima.missao
                .materia
            }
          </h3>

          <p>
            {
              proxima.missao
                .assunto
            }
          </p>

          <div className="dashboard-missao-botoes">
            <button
              type="button"
              className="dashboard-iniciar-missao"
              onClick={onIniciar}
            >
              ▶ Iniciar missão
            </button>

            <button
              type="button"
              className="dashboard-ver-plano"
              onClick={
                onAbrirPlano
              }
            >
              Ver plano
            </button>
          </div>
        </>
      ) : (
        <div className="dashboard-plano-concluido">
          <strong>
            Plano concluído
          </strong>

          <p>
            Todas as missões foram
            realizadas.
          </p>
        </div>
      )}
    </div>
  );
}

function BarraProgresso({
  percentual,
}: {
  percentual: number;
}) {
  return (
    <div className="dashboard-barra">
      <div
        style={{
          width: `${Math.min(
            100,
            Math.max(
              0,
              percentual
            )
          )}%`,
        }}
      />
    </div>
  );
}

function LinhaDiagnostico({
  titulo,
  valor,
  classe = "",
}: {
  titulo: string;
  valor: string;
  classe?: string;
}) {
  return (
    <div className="dashboard-diagnostico-linha">
      <span>
        {titulo}
      </span>

      <strong
        className={classe}
      >
        {valor}
      </strong>
    </div>
  );
}

function calcularConquistasDashboard({
  minutosTotais,
  totalQuestoes,
  totalCertas,
  simulados,
  sequencia,
  assuntosConcluidos,
  assuntosTotais,
}: {
  minutosTotais: number;
  totalQuestoes: number;
  totalCertas: number;
  simulados: number;
  sequencia: number;
  assuntosConcluidos: number;
  assuntosTotais: number;
}) {
  const metas = [
    minutosTotais >= 60,
    minutosTotais >= 600,
    minutosTotais >= 3000,
    totalQuestoes >= 100,
    totalQuestoes >= 500,
    totalQuestoes >= 1000,
    totalCertas >= 500,
    simulados >= 1,
    simulados >= 10,
    sequencia >= 3,
    sequencia >= 7,
    sequencia >= 30,
    assuntosConcluidos >= 10,
    assuntosTotais > 0 &&
      assuntosConcluidos === assuntosTotais,
  ];

  return metas.filter(Boolean).length;
}

function calcularPercentualMeta(
  atual: number,
  meta: number
): number {
  if (meta <= 0) {
    return 100;
  }

  return Math.min(
    100,
    Math.round(
      (atual / meta) *
        100
    )
  );
}

function formatarMinutos(
  minutosTotais: number
): string {
  const horas =
    Math.floor(
      minutosTotais / 60
    );

  const minutos =
    minutosTotais % 60;

  if (horas === 0) {
    return `${minutos}min`;
  }

  return `${horas}h ${minutos}min`;
}

function formatarData(
  data: string
): string {
  return new Date(
    data
  ).toLocaleDateString(
    "pt-BR"
  );
}

function normalizarTextoDashboard(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function obterDataLocal(
  data = new Date()
): string {
  const ano =
    data.getFullYear();

  const mes = String(
    data.getMonth() + 1
  ).padStart(2, "0");

  const dia = String(
    data.getDate()
  ).padStart(2, "0");

  return `${ano}-${mes}-${dia}`;
}

function inicioDoDia(
  data: Date
): Date {
  const copia =
    new Date(data);

  copia.setHours(
    0,
    0,
    0,
    0
  );

  return copia;
}

function obterDataLocalSeguro(
  valor: string
): string {
  /*
   * Datas simples como 2026-07-16
   * são tratadas diretamente para evitar
   * mudança de dia por causa do UTC.
   */
  const dataSimples =
    valor.match(
      /^(\d{4})-(\d{2})-(\d{2})$/
    );

  if (dataSimples) {
    return valor;
  }

  const data =
    new Date(valor);

  if (
    Number.isNaN(
      data.getTime()
    )
  ) {
    return obterDataLocal();
  }

  return obterDataLocal(data);
}

function filtrarSimuladosSemEspelhoQuestoes(
  simulados: Simulado[],
  questoes: RegistroQuestao[]
): Simulado[] {
  const tentativasJaContabilizadas = new Set(
    questoes
      .map((registro) => registro.tentativaId)
      .filter((id): id is string => typeof id === "string" && id.length > 0)
  );

  return simulados.filter(
    (simulado) =>
      !simulado.tentativaId ||
      !tentativasJaContabilizadas.has(simulado.tentativaId)
  );
}

function obterQuestoesRespondidasSimulado(simulado: Simulado): number {
  return (
    Math.max(0, Number(simulado.certas) || 0) +
    Math.max(0, Number(simulado.erradas) || 0)
  );
}

function adicionarDias(
  data: Date,
  quantidade: number
): Date {
  const copia =
    new Date(data);

  copia.setDate(
    copia.getDate() +
      quantidade
  );

  copia.setHours(
    0,
    0,
    0,
    0
  );

  return copia;
}

function montarConquistasDashboard(d: { minutosTotais:number; totalQuestoes:number; totalCertas:number; simulados:number; sequencia:number; assuntosConcluidos:number; assuntosTotais:number; }) {
  return [
    { icone:"🌱", titulo:"Primeiro passo", descricao:"Estude 60 minutos", desbloqueada:d.minutosTotais>=60 },
    { icone:"📝", titulo:"100 questões", descricao:"Resolva 100 questões", desbloqueada:d.totalQuestoes>=100 },
    { icone:"🎯", titulo:"500 acertos", descricao:"Acerte 500 questões", desbloqueada:d.totalCertas>=500 },
    { icone:"🔥", titulo:"3 dias", descricao:"Mantenha 3 dias de sequência", desbloqueada:d.sequencia>=3 },
    { icone:"⚡", titulo:"7 dias", descricao:"Mantenha 7 dias de sequência", desbloqueada:d.sequencia>=7 },
    { icone:"🏆", titulo:"Primeiro simulado", descricao:"Finalize um simulado", desbloqueada:d.simulados>=1 },
    { icone:"📚", titulo:"10 conteúdos", descricao:"Conclua 10 assuntos", desbloqueada:d.assuntosConcluidos>=10 },
    { icone:"👑", titulo:"Edital dominado", descricao:"Conclua todos os assuntos", desbloqueada:d.assuntosTotais>0 && d.assuntosConcluidos===d.assuntosTotais },
  ];
}

function montarEstatisticasPeriodos(
  questoes: RegistroQuestao[],
  sessoes: SessaoEstudo[],
  simulados: Simulado[]
) {
  const agora = new Date();
  const inicioHoje = inicioDoDia(agora).getTime();
  const diaSemana = (agora.getDay()+6)%7;
  const inicioSemana = inicioHoje - diaSemana*86400000;
  const inicioMes = new Date(agora.getFullYear(), agora.getMonth(), 1).getTime();
  const periodos = [
    { rotulo:"Hoje", inicio:inicioHoje }, { rotulo:"Semana", inicio:inicioSemana },
    { rotulo:"Mês", inicio:inicioMes }, { rotulo:"Total", inicio:0 },
  ];
  return periodos.map((p) => {
    const ss=sessoes.filter(x=>new Date(x.data).getTime()>=p.inicio);
    const qs=questoes.filter(x=>new Date(x.data).getTime()>=p.inicio);
    const sims=simulados.filter(x=>new Date(x.data).getTime()>=p.inicio);
    const minutosSessao=ss.reduce((t,x)=>t+x.minutos,0);
    const minutosQuestao=qs.reduce((t,x)=>{
      const dup=ss.some(se=>se.tipo==="questoes" && se.materia===x.materia && se.assunto===x.assunto && Math.abs(new Date(se.data).getTime()-new Date(x.data).getTime())<5000);
      return t+(dup?0:x.minutos);
    },0);
    const minutosSimulado=sims.reduce((t,x)=>t+Math.max(0,Number(x.minutos)||0),0);
    return {
      rotulo:p.rotulo,
      minutos:minutosSessao+minutosQuestao+minutosSimulado,
      questoes:qs.reduce((t,x)=>t+x.certas+x.erradas,0)+sims.reduce((t,x)=>t+obterQuestoesRespondidasSimulado(x),0),
    };
  });
}

function montarDesempenhoSemanal(
  questoes: RegistroQuestao[],
  sessoes: SessaoEstudo[],
  simulados: Simulado[]
): DesempenhoDia[] {
  const hoje = inicioDoDia(new Date());
  const diaSemana = hoje.getDay();
  const deslocamentoSegunda = diaSemana === 0 ? -6 : 1 - diaSemana;
  const segunda = adicionarDias(hoje, deslocamentoSegunda);
  const rotulos = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

  return rotulos.map((rotulo, indice) => {
    const data = adicionarDias(segunda, indice);
    const chave = obterDataLocal(data);
    const sessoesDia = sessoes.filter((sessao) => obterDataLocalSeguro(sessao.data) === chave);
    const questoesDia = questoes.filter((registro) => obterDataLocalSeguro(registro.data) === chave);
    const simuladosDia = simulados.filter((simulado) => obterDataLocalSeguro(simulado.data) === chave);

    const minutosSessoes = sessoesDia.reduce((total, sessao) => total + (Number(sessao.minutos) || 0), 0);
    const minutosQuestoes = questoesDia.reduce((total, registro) => {
      const duplicado = sessoesDia.some((sessao) =>
        sessao.tipo === "questoes" &&
        sessao.materia === registro.materia &&
        sessao.assunto === registro.assunto &&
        Math.abs(new Date(sessao.data).getTime() - new Date(registro.data).getTime()) < 5000
      );
      return total + (duplicado ? 0 : (Number(registro.minutos) || 0));
    }, 0);

    const minutosSimulados = simuladosDia.reduce(
      (total, simulado) => total + Math.max(0, Number(simulado.minutos) || 0),
      0
    );
    const certas =
      questoesDia.reduce((total, registro) => total + registro.certas, 0) +
      simuladosDia.reduce((total, simulado) => total + (Number(simulado.certas) || 0), 0);
    const totalQuestoesDia =
      questoesDia.reduce((total, registro) => total + registro.certas + registro.erradas, 0) +
      simuladosDia.reduce((total, simulado) => total + obterQuestoesRespondidasSimulado(simulado), 0);
    const percentual = totalQuestoesDia === 0 ? 0 : Math.round((certas / totalQuestoesDia) * 100);

    return {
      chave,
      rotulo,
      minutos: minutosSessoes + minutosQuestoes + minutosSimulados,
      percentual,
    };
  });
}

function montarRevisoesDashboard(revisoes: Revisao[]) {
  const hoje = inicioDoDia(new Date());
  const amanha = inicioDoDia(adicionarDias(hoje, 1));

  return revisoes
    .filter((revisao) => {
      if (revisao.concluida) return false;
      const data = inicioDoDia(new Date(revisao.dataPrevista));
      return data.getTime() <= amanha.getTime();
    })
    .sort((a, b) => new Date(a.dataPrevista).getTime() - new Date(b.dataPrevista).getTime())
    .slice(0, 3)
    .map((revisao) => ({ revisao, status: obterStatusRevisaoDashboard(revisao.dataPrevista) }));
}

function obterStatusRevisaoDashboard(dataPrevista: string) {
  const data = inicioDoDia(new Date(dataPrevista));
  const hoje = inicioDoDia(new Date());
  const amanha = inicioDoDia(adicionarDias(hoje, 1));

  if (data.getTime() < hoje.getTime()) return { texto: "Atrasada", classe: "atrasada" };
  if (data.getTime() === hoje.getTime()) return { texto: "▣ Hoje", classe: "hoje" };
  if (data.getTime() === amanha.getTime()) return { texto: "▣ Amanhã", classe: "amanha" };
  return { texto: formatarData(dataPrevista), classe: "futura" };
}

function montarRecomendacaoCoach(d:{ revisoesAtrasadas:number; piorMateria?:string; piorPercentual?:number; questoesHoje:number; minutosHoje:number; metaQuestoes:number; metaMinutos:number; }) {
  if(d.revisoesAtrasadas>0) return { titulo:`${d.revisoesAtrasadas} ${d.revisoesAtrasadas === 1 ? "revisão" : "revisões"} atrasada${d.revisoesAtrasadas>1?"s":""}`, texto:"Priorize o conteúdo vencido antes de avançar para matéria nova.", rota:"/revisoes" };
  if(d.piorMateria && (d.piorPercentual ?? 100)<70) return { titulo:`Reforce ${d.piorMateria}`, texto:`Seu aproveitamento nessa matéria está em ${d.piorPercentual}%. Um bloco de questões direcionadas tem maior retorno agora.`, rota:"/questoes" };
  if(d.minutosHoje<d.metaMinutos) return { titulo:"Complete sua meta de tempo", texto:`Faltam ${Math.max(0,d.metaMinutos-d.minutosHoje)} minutos para fechar a meta diária.`, rota:"/central-estudos" };
  if(d.questoesHoje<d.metaQuestoes) return { titulo:"Feche a meta de questões", texto:`Faltam ${Math.max(0,d.metaQuestoes-d.questoesHoje)} questões para a meta de hoje.`, rota:"/questoes" };
  return { titulo:"Meta diária em bom ritmo", texto:"Mantenha a consistência e avance para a próxima missão do plano.", rota:"/plano" };
}


// Compatibilidade: componentes/auxiliares mantidos para futuras variações da Dashboard.
void ProximaMissaoCard;
void BarraProgresso;
void calcularConquistasDashboard;
void montarConquistasDashboard;



function DashboardExperimental() {
  const { materias, sessoes, revisoes, questoes } = useApp();
  const navigate = useNavigate();
  const [materiaId, setMateriaId] = useState("");
  const [assuntoId, setAssuntoId] = useState("");
  const [busca, setBusca] = useState("");
  const [metas, setMetas] = useState<Record<string,string>>({});
  const [nomes,setNomes] = useState<Record<string,string>>({});
  const [materiais,setMateriais] = useState<Record<string,{nome:string;url:string;tipo:string}[]>>({});
  const [form,setForm] = useState(false);
  const [nome,setNome] = useState("");
  const [url,setUrl] = useState("");
  const [tipo,setTipo] = useState("Videoaula");
  const [erro,setErro] = useState("");
  const [inicio,setInicio] = useState<number|null>(null);
  const [tempo,setTempo] = useState(0);
  useEffect(()=>{if(inicio===null)return;const id=window.setInterval(()=>setTempo(Math.floor((Date.now()-inicio)/1000)),1000);return()=>window.clearInterval(id);},[inicio]);
  const normal = (v:string)=>v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/[.\s]+$/,"");
  const grupos = materias.map(materia=>{
    const map=new Map<string,{a:(typeof materia.assuntos)[number];m:{id:string;nome:string};ids:string[]}>();
    const modulos=materia.modulos?.length?materia.modulos:[{id:"",nome:"Geral",ordem:0,assuntos:materia.assuntos}];
    for(const m of modulos)for(const a of m.assuntos){
      const chave=normal(a.nome);
      const prev=map.get(chave);
      if(!prev){map.set(chave,{a,m,ids:[a.id]});continue;}
      prev.ids.push(a.id);
      const base=prev.a;const aulas=new Map((base.aulas??[]).map(x=>[x.url||x.id,x]));
      for(const x of a.aulas??[]){const k=x.url||x.id;const old=aulas.get(k);if(!old||(!old.concluida&&x.concluida))aulas.set(k,x);}
      const mats=new Map((base.materiais??[]).map(x=>[x.url,x]));for(const x of a.materiais??[])mats.set(x.url,x);
      prev.a={...base,concluido:base.concluido||a.concluido,aulas:[...aulas.values()],materiais:[...mats.values()]};
    }
    return {materia,unidades:[...map.values()]};
  });
  const grupo=grupos.find(g=>g.materia.id===materiaId);
  const selecionado=grupo?.unidades.find(u=>u.a.id===assuntoId);
  const chave=grupo&&selecionado?grupo.materia.id+":"+selecionado.a.id:"";
  const pendentes=pendentesUnicasPorAssunto(revisoes);
  const hoje=new Date().toDateString();
  const dia=(s:string)=>new Date(s).toDateString();
  const minutos=sessoes.filter(s=>dia(s.data)===hoje).reduce((n,s)=>n+s.minutos,0);
  const totalQ=questoes.filter(q=>dia(q.data)===hoje).reduce((n,q)=>n+q.certas+q.erradas,0);
  const certas=questoes.reduce((n,q)=>n+q.certas,0);
  const total=questoes.reduce((n,q)=>n+q.certas+q.erradas,0);
  const dias=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);return {nome:d.toLocaleDateString("pt-BR",{weekday:"short"}),min:sessoes.filter(s=>dia(s.data)===d.toDateString()).reduce((n,s)=>n+s.minutos,0)};});
  const max=Math.max(1,...dias.map(d=>d.min));
  const reset=()=>{setAssuntoId("");setBusca("");setForm(false);setInicio(null);setTempo(0);};
  const btn={padding:"8px 12px",border:"1px solid #64748b66",borderRadius:8,cursor:"pointer"};
  const panel={border:"1px solid #64748b55",borderRadius:12,padding:16};
  const safe=(u:string)=>/^https?:\/\//i.test(u);
  return <main className="sp-lab" style={{maxWidth:1260,margin:"0 auto",padding:"20px 12px",display:"grid",gap:16}}>
    <header><small>PMPE / SOLDADO</small><h1>{grupo?grupo.materia.nome:"Painel de estudos"}</h1><p>Sua preparação, organizada por matéria.</p></header>
    <div className="lab-stats">
      {[["Tempo hoje",minutos+" min"],["Questões hoje",totalQ],["Aproveitamento",total?Math.round(certas/total*100)+"%":"—"],["Revisões pendentes",pendentes.length]].map(([label,v])=><div key={label} className="lab-stat"><small>{label}</small><h2 style={{margin:"6px 0",color:"#d9a514"}}>{v}</h2></div>)}
    </div>
    <div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button style={btn} onClick={()=>{setMateriaId("");reset();}}>Todas as matérias</button><button className="lab-primary" style={btn} onClick={()=>navigate("/revisoes")}>Revisões</button><button style={btn} onClick={()=>navigate("/plano")}>Cronograma</button></div>
    <div className="lab-workspace">{!grupo?<section className="lab-panel"><h2>Matérias do edital</h2><div style={{display:"grid",gap:0}}>{grupos.map(g=>{const n=g.unidades.length;const c=g.unidades.filter(u=>u.a.concluido).length;const p=n?Math.round(c/n*100):0;return <button className="lab-subject" key={g.materia.id} onClick={()=>{setMateriaId(g.materia.id);reset();}} style={{...btn,display:"grid",gridTemplateColumns:"minmax(0,1fr) minmax(60px,25%) 46px",gap:10,alignItems:"center",textAlign:"left"}}><span>{g.materia.nome}<small style={{display:"block",opacity:.75}}>{c}/{n} assuntos</small></span><span style={{height:6,background:"#64748b44",borderRadius:4}}><span style={{display:"block",width:p+"%",height:6,background:"#39ad83",borderRadius:4}}/></span><strong>{p}%</strong></button>})}</div></section>:
    <section className="lab-panel"><h2>Assuntos</h2><input placeholder="Buscar assunto" aria-label="Buscar assunto" value={busca} onChange={e=>setBusca(e.target.value)} style={{width:"100%",padding:10,marginBottom:12}}/>
    {grupo.unidades.filter(u=>normal(u.a.nome).includes(normal(busca))).map(u=><div key={u.a.id} style={{borderBottom:"1px solid #64748b44"}}><button className="lab-subject" style={{...btn,width:"100%",textAlign:"left",border:0}} onClick={()=>{setAssuntoId(assuntoId===u.a.id?"":u.a.id);setForm(false);setInicio(null);setTempo(0);}}>{u.a.concluido?"✓":"○"} {nomes[grupo.materia.id+":"+u.a.id]||u.a.nome} <span style={{float:"right"}}>{assuntoId===u.a.id?"−":"+"}</span></button>
    {selecionado?.a.id===u.a.id&&<div className="lab-detail" style={{padding:12,display:"grid",gap:12}}>
      <label>Nome de exibição <input value={nomes[chave]??u.a.nome} onChange={e=>setNomes(p=>({...p,[chave]:e.target.value}))}/></label>
      <div style={{display:"flex",gap:12,flexWrap:"wrap",alignItems:"center"}}><small>Referência: 45 min</small><label>Meta individual <input type="number" min={1} max={600} value={metas[chave]??"45"} onChange={e=>setMetas(p=>({...p,[chave]:e.target.value}))} style={{width:75}}/> min</label></div>
      <div style={{...panel,display:"flex",alignItems:"center",gap:12,flexWrap:"wrap"}}><strong style={{fontSize:24,fontVariantNumeric:"tabular-nums"}}>{String(Math.floor(tempo/60)).padStart(2,"0")}:{String(tempo%60).padStart(2,"0")}</strong><button style={btn} onClick={()=>{if(inicio!==null){setTempo(Math.floor((Date.now()-inicio)/1000));setInicio(null);}else setInicio(Date.now()-tempo*1000);}}>{inicio===null?"▶ Iniciar":"Ⅱ Pausar"}</button><button style={btn} onClick={()=>{setInicio(null);setTempo(0);}}>Zerar</button><small>Tempo de teste, sem registro oficial.</small></div>
      <strong>Materiais e aulas</strong>
      {(u.a.aulas??[]).map(x=><div key={x.id}>{x.concluida?"✓":"○"} {x.url&&safe(x.url)?<a href={x.url} target="_blank" rel="noreferrer">{x.nome}</a>:x.nome}</div>)}
      {(u.a.materiais??[]).map(x=><div key={x.id}>{safe(x.url)?<a href={x.url} target="_blank" rel="noreferrer">{x.nome}</a>:x.nome} · {x.tipo}</div>)}
      {(materiais[chave]??[]).map((x,i)=><div key={i}><a href={x.url} target="_blank" rel="noreferrer">{x.nome}</a> · {x.tipo} <button style={btn} onClick={()=>setMateriais(p=>({...p,[chave]:p[chave].filter((_,j)=>j!==i)}))}>Remover</button></div>)}
      <button style={btn} onClick={()=>{setForm(!form);setErro("");}}>+ Adicionar material</button>
      {form&&<form style={{display:"grid",gap:8}} onSubmit={e=>{e.preventDefault();if(!nome.trim()||!safe(url.trim())){setErro("Informe nome e link HTTP ou HTTPS.");return;}setMateriais(p=>({...p,[chave]:[...(p[chave]??[]),{nome:nome.trim(),url:url.trim(),tipo}]}));setNome("");setUrl("");setForm(false);setErro("");}}><select value={tipo} onChange={e=>setTipo(e.target.value)}>{["Videoaula","PDF","Caderno","Questões","Flashcard","Outro"].map(t=><option key={t}>{t}</option>)}</select><input placeholder="Nome do material" value={nome} onChange={e=>setNome(e.target.value)}/><input placeholder="https://..." value={url} onChange={e=>setUrl(e.target.value)}/>{erro&&<small role="alert">{erro}</small>}<button style={btn} type="submit">Adicionar</button></form>}
      <strong>Próximas revisões</strong>{pendentes.filter(r=>u.ids.includes(r.assuntoId??"")||(r.materia===grupo.materia.nome&&normal(r.assunto)===normal(u.a.nome))).map(r=><div key={r.id}>{new Date(r.dataPrevista).toLocaleDateString("pt-BR")} · etapa {r.etapa}</div>)}<button style={btn} onClick={()=>navigate("/revisoes")}>Abrir calendário de revisões</button>
    </div>}</div>)}</section>}
    <section className="lab-panel"><h2>Atividade · últimos 7 dias</h2><div style={{display:"grid",gridTemplateColumns:"repeat(7,minmax(0,1fr))",gap:8,alignItems:"end"}}>{dias.map((d,i)=><div key={i} style={{textAlign:"center",fontSize:12}}><div>{d.min}m</div><div style={{height:Math.max(3,d.min/max*100),background:"#719c90",borderRadius:4,margin:"4px auto",width:"65%"}}/><small>{d.nome}</small></div>)}</div></section></div>
    <small>Prévia experimental · alterações de metas e materiais não são salvas.</small>
  </main>;
}
