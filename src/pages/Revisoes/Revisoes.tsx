import { armazenamentoSessaoDaConta as sessionStorage } from "../../services/armazenamentoConta";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import "./Revisoes.css";
import "../Dashboard/Dashboard.css";

import { useApp } from "../../context/AppContext";
import { useToast } from "../../context/ToastContext";
import {
  calcularDiasDiferenca,
  concluirRevisaoNaLista,
  formatarDataRevisao,
  preverDetalhesProximaRevisaoPorDesempenho,
  statusDaRevisao,
  redistribuirRevisoesPendentes,
  reagendarRevisao,
} from "../../utils/revisoes";
import type { Revisao, SessaoEstudo } from "../../types";
import { localizarReferenciaCanonica } from "../../services/conteudos/sincronizacaoCanonica";
import { materiasEquivalentes } from "../../utils/uniaoGradeEstudos";
import { planejarRevisaoPendente } from "../../utils/revisaoAdaptativa";
import { montarHistoricoRevisaoIntegrado, type ItemHistoricoRevisao } from "../../utils/historicoRevisoesIntegrado";
import {
  pendentesUnicasPorAssunto,
  revisoesDoMesmoAssunto,
  tituloAssuntoPrincipal,
} from "../../utils/revisoesAssuntoPrincipal";
import { rotuloOrigemRevisaoSimulado, useNomesSimuladosDeRevisoes } from "../../utils/origemRevisaoSimulado";

type DesempenhoRevisao = "facil" | "media" | "dificil";

const CHAVE_ORIGEM_REVISAO_QUESTOES = "pmpe:questoes-ia:origem-revisao";

export default function Revisoes() {
  const { materias, revisoes, setRevisoes, configuracoes, sessoes } = useApp();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const revisaoAbertaRef = useRef<string | null>(null);
  const nomesSimulados = useNomesSimuladosDeRevisoes(revisoes);
  const [revisaoParaVincular, setRevisaoParaVincular] = useState<string | null>(null);
  const [destinoRevisao, setDestinoRevisao] = useState("");
  const destinosRevisao = useMemo(() => materias.flatMap((materia) =>
    (materia.modulos ?? []).flatMap((modulo) => modulo.assuntos.map((assunto) => ({
      materia, modulo, assunto,
    })))
  ), [materias]);
  const revisoesSemVinculo = useMemo(() => pendentesUnicasPorAssunto(revisoes).filter((revisao) =>
    !revisao.escopoGrupo &&
    !revisao.origemSimulado && !localizarReferenciaCanonica(materias, revisao)
  ), [materias, revisoes]);

  const revisoesComModulo = useMemo(
    () =>
      revisoes.map((revisao) => {
        if (revisao.escopoGrupo || revisao.modulo || revisao.moduloId) return revisao;

        const materia = materias.find(
          (item) => item.id === revisao.materiaId || item.nome === revisao.materia
        );
        const modulo = materia?.modulos?.find((item) =>
          item.assuntos.some(
            (assunto) => assunto.id === revisao.assuntoId || assunto.nome === revisao.assunto
          )
        );

        return modulo
          ? { ...revisao, modulo: modulo.nome, moduloId: modulo.id }
          : { ...revisao, modulo: "⚠ Vínculo pendente" };
      }),
    [materias, revisoes]
  );

  const revisoesPendentes = useMemo(
    () => pendentesUnicasPorAssunto(revisoesComModulo),
    [revisoesComModulo]
  );
  const revisoesIntegradas = useMemo(
    () => revisoesComModulo.filter((revisao) => Boolean(revisao.integradaEmId)),
    [revisoesComModulo]
  );

  const revisoesConcluidas = useMemo(
    () =>
      revisoesComModulo
        .filter((revisao) => revisao.concluida)
        .sort(
          (a, b) =>
            new Date(b.dataConclusao || b.dataPrevista).getTime() -
            new Date(a.dataConclusao || a.dataPrevista).getTime()
        ),
    [revisoesComModulo]
  );

  const atrasadas = useMemo(
    () => revisoesPendentes.filter((revisao) => statusDaRevisao(revisao.dataPrevista) === "atrasada"),
    [revisoesPendentes]
  );
  const paraHoje = useMemo(
    () => revisoesPendentes.filter((revisao) => statusDaRevisao(revisao.dataPrevista) === "hoje"),
    [revisoesPendentes]
  );
  const futuras = useMemo(
    () => revisoesPendentes.filter((revisao) => statusDaRevisao(revisao.dataPrevista) === "futura"),
    [revisoesPendentes]
  );

  function obterDadosCanonicos(revisao: Revisao) {
    if (revisao.escopoGrupo) {
      return {
        materia: revisao.materia, materiaId: revisao.materiaId,
        modulo: revisao.modulo, moduloId: revisao.moduloId,
        assunto: revisao.assunto, assuntoId: revisao.assuntoId,
      };
    }
    const referencia = localizarReferenciaCanonica(materias, {
      materia: revisao.materia,
      materiaId: revisao.materiaId,
      assunto: revisao.assunto,
      assuntoId: revisao.assuntoId,
      modulo: revisao.modulo,
      moduloId: revisao.moduloId,
    });

    const materiaCanonica =
      referencia?.materia ??
      materias.find(
        (item) =>
          item.id === revisao.materiaId ||
          item.idsLegados?.includes(revisao.materiaId) ||
          normalizar(item.nome) === normalizar(revisao.materia) ||
          materiasEquivalentes(item.nome, revisao.materia)
      );

    const materiaMudou =
      Boolean(materiaCanonica) &&
      materiaCanonica?.id !== revisao.materiaId;

    return {
      materia: referencia?.materia.nome ?? materiaCanonica?.nome ?? revisao.materia,
      materiaId: referencia?.materia.id ?? materiaCanonica?.id ?? revisao.materiaId,
      modulo:
        referencia?.modulo.nome ??
        (!materiaMudou && revisao.modulo && revisao.modulo !== "Geral"
          ? revisao.modulo
          : undefined),
      moduloId:
        referencia?.modulo.id ??
        (!materiaMudou ? revisao.moduloId : undefined),
      assunto: referencia?.assunto.nome ?? revisao.assunto,
      assuntoId:
        referencia?.assunto.id ??
        (!materiaMudou ? revisao.assuntoId : undefined),
    };
  }

  /* oxlint-disable react-hooks/exhaustive-deps -- abertura por navegação é protegida por revisaoAbertaRef */
  useEffect(() => {
    const id = (location.state as {revisaoId?: string} | null)?.revisaoId;
    if (!id || revisaoAbertaRef.current === id) return;
    const revisao = revisoesComModulo.find(r => r.id === id);
    if (!revisao) return;
    revisaoAbertaRef.current = id;
    if (revisao.concluida) {showToast('Esta revisão já foi concluída.', 'info'); return;}
    abrirRevisao(revisao);
  }, [location.state, revisoesComModulo]);
  /* oxlint-enable react-hooks/exhaustive-deps */

  function abrirRevisao(revisao: Revisao) {
    // Todas as revisões usam a mesma tela de sessão do Centro de Estudos.
    // Questões IA é uma ação secundária explícita, nunca o destino de Resolver.
    const dados = obterDadosCanonicos(revisao);
    const plano = planejarRevisaoPendente(revisao);

    if (!localizarReferenciaCanonica(materias, revisao) && !revisao.escopoGrupo) {
      showToast(
        "Esta revisão ainda não tem uma aula localizada. A sessão será aberta sem associar materiais de outro assunto.",
        "warning"
      );
    }

    sessionStorage.setItem(
      "pmpe:central-estudos:prefill",
      JSON.stringify({
        ...dados,
        revisaoId: revisao.id,
        tipo: "revisao",
        formatoRevisao: plano.formatoInicial,
        objetivo: `Revisar ${dados.assunto}`,
        observacao: `Revisão etapa ${revisao.etapa} · ${plano.titulo}`,
      })
    );

    navigate("/central-estudos");
  }

  function abrirQuestoesIA(revisao: Revisao) {
    const dados = obterDadosCanonicos(revisao);
    const plano = planejarRevisaoPendente(revisao);
    const quantidade = Math.max(5, plano.quantidadeQuestoes || 10);

    sessionStorage.setItem("pmpe:gerar-ia:modo", "questoes");
    sessionStorage.setItem(
      "pmpe:gerar-ia:prefill",
      JSON.stringify({
        materia: dados.materia,
        modulo: dados.modulo,
        assunto: tituloAssuntoPrincipal(revisao),
        quantidade,
      })
    );
    sessionStorage.setItem(
      CHAVE_ORIGEM_REVISAO_QUESTOES,
      JSON.stringify({
        ...dados,
        revisaoId: revisao.id,
        etapa: revisao.etapa,
        criadoEm: new Date().toISOString(),
      })
    );

    navigate("/gerar-simulado-ia");
  }

  function concluirRevisao(revisao: Revisao, desempenho: DesempenhoRevisao) {
    const relacionadas = revisoesDoMesmoAssunto(revisoes, revisao);
    const etapaEfetiva = Math.min(revisao.etapa, ...relacionadas.map((item) => item.etapa));
    if (relacionadas.length > 1 && !window.confirm(
      "Concluir a revisão única de " + tituloAssuntoPrincipal(revisao) +
      "? Os " + relacionadas.length + " registros pendentes serão vinculados ao mesmo ciclo " +
      "sem apagar datas, etapas ou registros anteriores. Será agendado apenas um próximo retorno."
    )) return;
    const agora = new Date();
    const proximaId = crypto.randomUUID();
    setRevisoes((anteriores) => concluirRevisaoNaLista({
      revisoes: anteriores, revisaoId: revisao.id, desempenho,
      limiteDiario: configuracoes.metaRevisoesDiaria, agora, proximaId,
    }));

    showToast(
      (desempenho !== "facil" || etapaEfetiva < 5)
        ? "Revisão concluída. Próxima revisão agendada conforme seu desempenho."
        : "Ciclo de revisões finalizado.",
      "success"
    );
  }

  function reagendar(revisao: Revisao, dias: number) {
    setRevisoes((anteriores) =>
      anteriores.map((item) => (item.id === revisao.id ? reagendarRevisao(item, dias) : item))
    );
    showToast(`Revisão reagendada para daqui a ${dias} dia(s).`, "success");
  }

  function excluirRevisao(revisaoExcluida: Revisao) {
    if (!window.confirm("Deseja excluir esta revisão?")) return;

    setRevisoes((anteriores) =>
      anteriores.filter((revisao) => revisao.id !== revisaoExcluida.id)
    );

    showToast("Revisão excluída.", "info");
  }

  function corrigirVinculo(revisaoId: string) {
    const destino = destinosRevisao[Number(destinoRevisao)];
    if (!destino || !revisoes.some((revisao) => revisao.id === revisaoId && !revisao.concluida)) {
      showToast("Selecione um assunto válido para corrigir o vínculo.", "warning");
      return;
    }
    // Somente a referência da pendência é alterada. Histórico, etapa, data
    // e resultados continuam exatamente como antes.
    setRevisoes((anteriores) => anteriores.map((revisao) => revisao.id !== revisaoId
      ? revisao
      : {
          ...revisao,
          materiaId: destino.materia.id, materia: destino.materia.nome,
          moduloId: destino.modulo.id, modulo: destino.modulo.nome,
          assuntoId: destino.assunto.id, assunto: destino.assunto.nome,
        }
    ));
    setRevisaoParaVincular(null);
    setDestinoRevisao("");
    showToast("Revisão vinculada ao assunto selecionado. Seu histórico foi preservado.", "success");
  }

  function reorganizarAgenda() {
    const limite = configuracoes.metaRevisoesDiaria;
    if (limite <= 0) {
      showToast(
        "Defina uma meta de revisões por dia maior que zero nas Configurações.",
        "warning"
      );
      return;
    }

    const reorganizadas = redistribuirRevisoesPendentes(revisoes, limite);
    const datasAnteriores = new Map(
      revisoes.map((revisao) => [revisao.id, dataCalendario(revisao.dataPrevista)])
    );
    const alteradas = reorganizadas.filter(
      (revisao) =>
        !revisao.concluida &&
        datasAnteriores.get(revisao.id) !== dataCalendario(revisao.dataPrevista)
    ).length;

    if (alteradas === 0) {
      showToast(
        `Nenhuma mudança necessária: a agenda já respeita o limite de ${limite} revisões por dia.`,
        "info"
      );
      return;
    }

    setRevisoes(reorganizadas);
    showToast(
      `${alteradas} ${alteradas === 1 ? "revisão foi reorganizada" : "revisões foram reorganizadas"}. Conclusões foram preservadas e nenhuma revisão futura foi antecipada.`,
      "success"
    );
  }

  const propsGrupo = {
    abrirRevisao,
    abrirQuestoesIA,
    concluirRevisao,
    reagendarRevisao: reagendar,
    excluirRevisao,
    revisoesBase: revisoesComModulo,
    limiteDiario: configuracoes.metaRevisoesDiaria,
    nomesSimulados,
    sessoes,
  };

  return (
    <main className="revisoes-container sp-lab" style={{maxWidth:1200,display:"grid",gap:16}}>
      <header><small>PMPE / RETENÇÃO</small><h1>Agenda de revisões</h1><p>Planeje os retornos e acompanhe seu progresso por assunto.</p></header>
      <AgendaExperimental revisoes={revisoesPendentes} concluidas={revisoesConcluidas} abrir={abrirRevisao} />
      <LaboratorioCiclos revisoes={revisoesPendentes} />
      <details className="revisoes-historico-integracao">
        <summary>Gerenciamento completo e histórico original</summary>
        {renderLegado()}
      </details>
    </main>
  );

  function renderLegado() {
  return (
    <section className="revisoes-container">
      <h1 className="revisoes-title">🔁 Revisões</h1>
      <p className="revisoes-subtitle">
        Uma única revisão por assunto principal, mesmo quando as aulas têm nomes diferentes. Os registros anteriores são preservados e o próximo retorno segue um ciclo único.
      </p>

      {revisoesSemVinculo.length > 0 && (
        <section className="revisoes-reparo-vinculos" aria-label="Revisões com vínculo pendente">
          <h2>⚠ Revisões sem aula localizada ({revisoesSemVinculo.length})</h2>
          <p>Essas revisões não foram apagadas. Elas podem ser de cursos antigos, como Fonologia e Sílaba. Associe ao assunto correto, sem perder datas ou tentativas. Não atribuímos outro conteúdo automaticamente.</p>
          {revisoesSemVinculo.map((revisao) => (
            <div key={revisao.id} className="revisoes-reparo-item">
              <strong>{revisao.materia} → {revisao.assunto}</strong>
              {revisaoParaVincular === revisao.id ? (
                <div className="revisoes-reparo-campos">
                  <label>Assunto correspondente
                    <select value={destinoRevisao} onChange={(e) => setDestinoRevisao(e.target.value)}>
                      <option value="">Selecione</option>
                      {destinosRevisao.map((destino, indice) => (
                        <option value={indice} key={destino.materia.id + ":" + destino.modulo.id + ":" + destino.assunto.id}>
                          {destino.materia.nome} → {destino.modulo.nome} → {destino.assunto.nome}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button type="button" disabled={!destinoRevisao} onClick={() => corrigirVinculo(revisao.id)}>Salvar vínculo</button>
                  <button type="button" onClick={() => { setRevisaoParaVincular(null); setDestinoRevisao(""); }}>Cancelar</button>
                </div>
              ) : (
                <button type="button" onClick={() => { setRevisaoParaVincular(revisao.id); setDestinoRevisao(""); }}>Associar ao assunto correto</button>
              )}
            </div>
          ))}
          <button type="button" onClick={() => navigate("/cursos")}>Ver cursos importados</button>
        </section>
      )}
      <div className="revisoes-toolbar">
        <span>
          Limite atual: <strong>{configuracoes.metaRevisoesDiaria || "sem limite"}</strong> revisão(ões)/dia
        </span>
        <button type="button" onClick={reorganizarAgenda} title="Redistribui atrasos e excesso diário sem antecipar revisões futuras nem alterar conclusões.">Reorganizar agenda</button>
      </div>

      <p className="revisoes-blocos-explicacao">
        A agenda agora conta <strong>um único compromisso por assunto principal</strong>. As aulas continuam no plano; não existe checklist ou agenda paralela.
      </p>
      <div className="revisoes-resumo">
        <ResumoCard titulo="Atrasadas" valor={atrasadas.length} classe="resumo-atrasado" />
        <ResumoCard titulo="Hoje" valor={paraHoje.length} classe="resumo-hoje" />
        <ResumoCard titulo="Futuras" valor={futuras.length} classe="resumo-futuro" />
        <ResumoCard titulo="Concluídas" valor={revisoesConcluidas.length} classe="resumo-concluido" />
      </div>

      {revisoesPendentes.length === 0 ? (
        <div className="revisoes-vazio">
          <h2>Nenhuma revisão pendente</h2>
          <p>Revisões de simulados não são adicionadas a esta agenda. Consulte os erros no diagnóstico do simulado e treine com IA se desejar.</p>
        </div>
      ) : (
        <>
          {atrasadas.length > 0 && (
            <GrupoRevisoes titulo="🔴 Revisões atrasadas" revisoes={atrasadas} {...propsGrupo} />
          )}
          {paraHoje.length > 0 && (
            <GrupoRevisoes titulo="🟡 Revisões de hoje" revisoes={paraHoje} {...propsGrupo} />
          )}
          {futuras.length > 0 && (
            <GrupoRevisoes titulo="🟢 Próximas revisões" revisoes={futuras} {...propsGrupo} />
          )}
        </>
      )}

      {revisoesIntegradas.length > 0 && (
        <details className="revisoes-historico-integracao">
          <summary>Registros anteriores vinculados ({revisoesIntegradas.length}) — histórico preservado</summary>
          <p>Essas pendências foram reunidas ao ciclo do assunto principal após a conclusão confirmada. As datas, etapas e IDs originais permanecem guardados.</p>
          <div className="revisoes-historico-integracao-lista">
            {revisoesIntegradas.slice(0, 30).map((item) => (
              <div key={item.id}>
                <strong>{item.materia} · {item.assunto}</strong>
                <span>Etapa {item.etapa} · data original {formatarDataRevisao(item.dataPrevista)}</span>
              </div>
            ))}
          </div>
        </details>
      )}
      {revisoesConcluidas.length > 0 && (
        <div className="revisoes-grupo">
          <h2>✅ Histórico de revisões</h2>
          <div className="revisoes-lista">
            {revisoesConcluidas.slice(0, 10).map((revisao) => (
              <div key={revisao.id} className="revisao-card revisao-concluida">
                <div>
                  <strong>{revisao.materia}</strong>
                  {revisao.modulo && <small className="revisao-caminho">{revisao.modulo}</small>}
                  <p>{revisao.assunto}</p>
                  {rotuloOrigemRevisaoSimulado(revisao, nomesSimulados) && (
                    <small className="revisao-origem-simulado">{rotuloOrigemRevisaoSimulado(revisao, nomesSimulados)}</small>
                  )}
                  <span>
                    Etapa {revisao.etapa} concluída em {formatarDataRevisao(revisao.dataConclusao || revisao.dataPrevista)}
                  </span>
                  {revisao.desempenho && (
                    <small className={`revisao-resultado resultado-${revisao.desempenho}`}>
                      Desempenho: {formatarDesempenho(revisao.desempenho)}
                    </small>
                  )}
                  {typeof revisao.certas === "number" && typeof revisao.erradas === "number" && (
                    <small>{revisao.certas} acerto(s) · {revisao.erradas} erro(s)</small>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
  }
}

type ResumoCardProps = { titulo: string; valor: number; classe: string };

function ResumoCard({ titulo, valor, classe }: ResumoCardProps) {
  return (
    <div className={`revisao-resumo-card ${classe}`}>
      <span>{titulo}</span>
      <strong>{valor}</strong>
    </div>
  );
}

type GrupoRevisoesProps = {
  titulo: string;
  revisoes: Revisao[];
  abrirRevisao: (revisao: Revisao) => void;
  abrirQuestoesIA: (revisao: Revisao) => void;
  concluirRevisao: (revisao: Revisao, desempenho: DesempenhoRevisao) => void;
  reagendarRevisao: (revisao: Revisao, dias: number) => void;
  excluirRevisao: (revisao: Revisao) => void;
  revisoesBase: Revisao[];
  limiteDiario: number;
  nomesSimulados: Record<string, string>;
  sessoes: SessaoEstudo[];
};

function GrupoRevisoes({
  titulo,
  revisoes,
  abrirRevisao,
  abrirQuestoesIA,
  concluirRevisao,
  reagendarRevisao,
  excluirRevisao,
  revisoesBase,
  limiteDiario,
  nomesSimulados,
  sessoes,
}: GrupoRevisoesProps) {
  const [avaliandoId, setAvaliandoId] = useState<string | null>(null);
  const [opcoesId, setOpcoesId] = useState<string | null>(null);
  const [historicoId, setHistoricoId] = useState<string | null>(null);


  function alternarAvaliacao(id: string) {
    setAvaliandoId((atual) => (atual === id ? null : id));
    setOpcoesId(null);
  }

  function alternarOpcoes(id: string) {
    setOpcoesId((atual) => (atual === id ? null : id));
    setAvaliandoId(null);
    setHistoricoId(null);
  }

  function alternarHistorico(id: string) {
    setHistoricoId((atual) => (atual === id ? null : id));
    setAvaliandoId(null);
    setOpcoesId(null);
  }

  return (
    <div className="revisoes-grupo">
      <h2>{titulo}</h2>
      <div className="revisoes-lista">
        {revisoes.map((revisao) => {
          const diferenca = calcularDiasDiferenca(revisao.dataPrevista);
          const avaliando = avaliandoId === revisao.id;
          const mostrandoOpcoes = opcoesId === revisao.id;
          const plano = planejarRevisaoPendente(revisao);
          const relacionadas = revisoesDoMesmoAssunto(revisoesBase, revisao);
          const assuntoPrincipal = tituloAssuntoPrincipal(revisao);
          const etapaEfetiva = Math.min(revisao.etapa, ...relacionadas.map((item) => item.etapa));
          const idsRelacionados = new Set(relacionadas.map((item) => item.id));
          const revisoesParaPrevisao = relacionadas.length > 1
            ? revisoesBase.filter((item) => !idsRelacionados.has(item.id) || item.id === revisao.id)
            : revisoesBase;
          const revisaoParaPrevisao = etapaEfetiva !== revisao.etapa
            ? { ...revisao, etapa: etapaEfetiva as Revisao["etapa"] }
            : revisao;
          const quando =
            diferenca < 0
              ? `Atrasada há ${Math.abs(diferenca)} dia(s)`
              : diferenca === 0
                ? "Hoje"
                : diferenca === 1
                  ? "Amanhã"
                  : `Daqui a ${diferenca} dias`;
          const previsaoDificil = preverDetalhesProximaRevisaoPorDesempenho({
            revisao: revisaoParaPrevisao,
            desempenho: "dificil",
            revisoesExistentes: revisoesParaPrevisao,
            limiteDiario,
          });
          const previsaoMedia = preverDetalhesProximaRevisaoPorDesempenho({
            revisao: revisaoParaPrevisao,
            desempenho: "media",
            revisoesExistentes: revisoesParaPrevisao,
            limiteDiario,
          });
          const previsaoFacil = preverDetalhesProximaRevisaoPorDesempenho({
            revisao: revisaoParaPrevisao,
            desempenho: "facil",
            revisoesExistentes: revisoesParaPrevisao,
            limiteDiario,
          });

          const mostrandoHistorico = historicoId === revisao.id;
          const historico = montarHistoricoRevisaoIntegrado(
            revisao,
            revisoesBase,
            sessoes
          );

          return (
            <article key={revisao.id} className="revisao-card">
              <div className="revisao-conteudo">
                <strong>{revisao.materia}</strong>
                {revisao.modulo && <small className="revisao-caminho">{revisao.modulo}</small>}
                <p>{assuntoPrincipal}</p>
                {relacionadas.length > 1 && (
                  <small className="revisao-assunto-principal-nota">
                    {relacionadas.length} registros do mesmo assunto · uma revisão e um próximo retorno
                  </small>
                )}
                {rotuloOrigemRevisaoSimulado(revisao, nomesSimulados) && (
                  <small className="revisao-origem-simulado">{rotuloOrigemRevisaoSimulado(revisao, nomesSimulados)}</small>
                )}
                <span>Etapa {etapaEfetiva} • {formatarDataRevisao(revisao.dataPrevista)}{relacionadas.length > 1 ? " · ciclo unificado" : ""}</span>
                <small>
                  {diferenca < 0
                    ? `Atrasada há ${Math.abs(diferenca)} dia(s)`
                    : diferenca === 0
                      ? "Vence hoje"
                      : `Daqui a ${diferenca} dia(s)`}
                </small>

                <div className={`revisao-orientacao revisao-orientacao-${plano.modo}`}>
                  <div className="revisao-orientacao-topo">
                    <strong>{quando} · {plano.titulo}</strong>
                    {typeof plano.percentual === "number" && typeof plano.total === "number" ? (
                      <span>
                        Último resultado: {revisao.certas} acerto(s) de {plano.total} ({plano.percentual}%)
                      </span>
                    ) : (
                      <span>Sem nota medida ainda</span>
                    )}
                  </div>
                  <p>{plano.descricao}</p>
                  <div className="revisao-proximos-retornos">
                    <PrevisaoRetorno
                      rotulo="Difícil"
                      previsao={previsaoDificil}
                    />
                    <PrevisaoRetorno
                      rotulo="Médio"
                      previsao={previsaoMedia}
                    />
                    <PrevisaoRetorno
                      rotulo="Fácil"
                      previsao={previsaoFacil}
                    />
                  </div>
                </div>
              </div>

              <div className="revisao-lateral">
                <div className="revisao-acoes-compactas">
                  <button
                    type="button"
                    className="revisao-iniciar"
                    onClick={() => abrirRevisao(revisao)}
                  >
                    📚 Resolver revisão
                  </button>
                  <button
                    type="button"
                    className="revisao-questoes-ia"
                    onClick={() => abrirQuestoesIA(revisao)}
                    title={`Abrir Questões IA com ${revisao.materia} → ${revisao.assunto} já preenchidos`}
                  >
                    ✨ Questões IA
                  </button>
                  <button
                    type="button"
                    className={`revisao-historico-toggle ${mostrandoHistorico ? "ativo" : ""}`}
                    onClick={() => alternarHistorico(revisao.id)}
                    aria-expanded={mostrandoHistorico}
                  >
                    📋 Histórico
                  </button>
                  <button
                    type="button"
                    className={`revisao-concluir-toggle ${avaliando ? "ativo" : ""}`}
                    onClick={() => alternarAvaliacao(revisao.id)}
                    aria-expanded={avaliando}
                  >
                    ✓ Concluir
                  </button>
                  <button
                    type="button"
                    className={`revisao-opcoes-toggle ${mostrandoOpcoes ? "ativo" : ""}`}
                    onClick={() => alternarOpcoes(revisao.id)}
                    aria-expanded={mostrandoOpcoes}
                    aria-label="Mais opções da revisão"
                    title="Mais opções"
                  >
                    •••
                  </button>
                </div>

                {avaliando && (
                  <div className="revisao-painel-compacto revisao-painel-avaliacao">
                    <span>Como foi a revisão?</span>
                    <button
                      type="button"
                      className="avaliacao-dificil"
                      onClick={() => {
                        concluirRevisao(revisao, "dificil");
                        setAvaliandoId(null);
                      }}
                    >
                      Difícil
                    </button>
                    <button
                      type="button"
                      className="avaliacao-media"
                      onClick={() => {
                        concluirRevisao(revisao, "media");
                        setAvaliandoId(null);
                      }}
                    >
                      Médio
                    </button>
                    <button
                      type="button"
                      className="avaliacao-facil"
                      onClick={() => {
                        concluirRevisao(revisao, "facil");
                        setAvaliandoId(null);
                      }}
                    >
                      Fácil
                    </button>
                  </div>
                )}

                {mostrandoOpcoes && (
                  <div className="revisao-painel-compacto revisao-painel-opcoes">
                    <span>Reagendar:</span>
                    {[1, 3, 7].map((dias) => (
                      <button
                        type="button"
                        key={dias}
                        onClick={() => {
                          reagendarRevisao(revisao, dias);
                          setOpcoesId(null);
                        }}
                      >
                        +{dias}d
                      </button>
                    ))}
                    <button
                      type="button"
                      className="revisao-excluir"
                      onClick={() => {
                        excluirRevisao(revisao);
                        setOpcoesId(null);
                      }}
                    >
                      Excluir
                    </button>
                  </div>
                )}
              </div>

              {mostrandoHistorico && (
                <HistoricoRevisao
                  revisaoAtual={revisao}
                  itens={historico}
                />
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}

function formatarDesempenho(desempenho: DesempenhoRevisao) {
  if (desempenho === "facil") return "Fácil";
  if (desempenho === "media") return "Médio";
  return "Difícil";
}

function dataCalendario(data: string) {
  const valor = new Date(data);
  return `${valor.getFullYear()}-${valor.getMonth() + 1}-${valor.getDate()}`;
}

function normalizar(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}


type DetalhesPrevisao = ReturnType<
  typeof preverDetalhesProximaRevisaoPorDesempenho
>;

function PrevisaoRetorno({
  rotulo,
  previsao,
}: {
  rotulo: string;
  previsao: DetalhesPrevisao;
}) {
  if (!previsao) {
    return (
      <span>
        <b>{rotulo}</b> → encerra o ciclo
      </span>
    );
  }

  const etapa = previsao.proxima.etapa;
  if (!previsao.adiadaPorCapacidade) {
    return (
      <span>
        <b>{rotulo}</b> → {formatarDataRevisao(previsao.dataAgendada)}
        {" · "}Etapa {etapa}
      </span>
    );
  }

  return (
    <span>
      <b>{rotulo}</b> → ideal {formatarDataRevisao(previsao.dataIdeal)}
      {" · "}agenda cheia → {formatarDataRevisao(previsao.dataAgendada)}
      {" · "}Etapa {etapa}
    </span>
  );
}

function HistoricoRevisao({
  revisaoAtual,
  itens,
}: {
  revisaoAtual: Revisao;
  itens: ItemHistoricoRevisao[];
}) {
  return (
    <div className="revisao-historico-assunto">
      <div className="revisao-historico-cabecalho">
        <div>
          <strong>📋 Histórico integrado deste assunto</strong>
          <span>{tituloAssuntoPrincipal(revisaoAtual)}</span>
        </div>
        <small>
          {itens.length} registro(s) · {itens.filter((item) => item.revisao.concluida).length} concluída(s)
          {" · "}{itens.filter((item) => !item.revisao.concluida && !item.revisao.integradaEmId).length} pendente(s)
        </small>
      </div>

      <div className="revisao-historico-linha">
        {itens.map(({ revisao, sessao }, indice) => {
          const concluida = revisao.concluida;
          const data = concluida
            ? revisao.dataConclusao ?? revisao.dataPrevista
            : revisao.dataPrevista;
          const total =
            typeof revisao.certas === "number" &&
            typeof revisao.erradas === "number"
              ? revisao.certas + revisao.erradas
              : undefined;
          // Nunca inferir "próxima etapa" de outro subassunto agregado:
          // a trilha mostra as datas originais de cada registro.
          const proxima = itens
            .slice(indice + 1)
            .find((item) => item.revisao.materiaId === revisao.materiaId &&
              item.revisao.assuntoId === revisao.assuntoId &&
              item.revisao.etapa > revisao.etapa)?.revisao;

          return (
            <div
              key={revisao.id}
              className={`revisao-historico-item ${
                concluida ? "concluido" : "pendente"
              }`}
            >
              <div className="revisao-historico-marcador" />
              <div>
                <strong>
                  Etapa {revisao.etapa}
                  {concluida ? " · concluída"
                    : revisao.integradaEmId ? " · vinculada ao ciclo (não concluída)"
                      : " · pendente"}
                </strong>
                <span>{formatarDataRevisao(data)}</span>
                <small>Origem: {revisao.assunto} · {revisao.materia}</small>
                <small>{rotuloAtividadeHistorico(revisao, sessao)}</small>

                {typeof total === "number" && total > 0 && (
                  <small>
                    Resultado: {revisao.certas}/{total}
                    {" · "}
                    {Math.round(((revisao.certas ?? 0) / total) * 100)}%
                    {revisao.desempenho
                      ? ` · ${formatarDesempenho(revisao.desempenho)}`
                      : ""}
                  </small>
                )}

                {typeof total !== "number" && revisao.desempenho && (
                  <small>
                    Resultado: {formatarDesempenho(revisao.desempenho)}
                  </small>
                )}

                {concluida && proxima && (
                  <small>
                    Próxima: Etapa {proxima.etapa} · agendada para{" "}
                    {formatarDataRevisao(proxima.dataPrevista)}
                  </small>
                )}

                {!concluida && !revisao.integradaEmId && (
                  <small>
                    Status atual · {planejarRevisaoPendente(revisao).titulo}
                  </small>
                )}
                {revisao.integradaEmId && !concluida && (
                  <small>Registro original preservado; ciclo vinculado em {revisao.integradaEm?.slice(0,10) ?? "data não informada"}.</small>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function rotuloAtividadeHistorico(
  revisao: Revisao,
  sessao?: SessaoEstudo
) {
  if (revisao.motivoAdaptativo === "baixo_desempenho" && !revisao.concluida) {
    return "📝 Reforço gerado por resultado de questões";
  }
  if (sessao?.formatoRevisao === "teoria") {
    return "📖 Revisão de teoria";
  }
  if (
    sessao?.formatoRevisao === "questoes" ||
    typeof revisao.certas === "number"
  ) {
    return "🧩 Revisão por questões";
  }
  return "✓ Revisão registrada";
}



// Experimento somente de previsão: não altera agenda, histórico ou banco.
function LaboratorioCiclos({ revisoes }: { revisoes: Revisao[] }) {
  const [selecionada, selecionar] = useState("");
  const [ritmo, definirRitmo] = useState("padrao");
  const [personalizado, definirPersonalizado] = useState("1, 3, 7, 15");
  const alvo = revisoes.find(r => r.id === selecionada) ?? revisoes[0];
  const intervalos = ritmo === "padrao" ? [1, 7, 14, 28, 45, 60, 90, 120]
    : ritmo === "intenso" ? [1, 3, 7, 15]
    : ritmo === "atual" ? [1, 5, 7, 14, 30]
    : ritmo === "hoje" ? [0]
    : personalizado.split(",").filter(v => v.trim()).map(v => Number(v.trim()));
  const valido = intervalos.length > 0 && intervalos.length <= 20 && intervalos.every(v => Number.isInteger(v) && v >= 0 && v <= 365);
  const formatar = (d: Date) => d.toLocaleDateString("pt-BR");
  let acumulado = 0;
  return (
    <details className="revisoes-historico-integracao" style={{marginBottom: 16}}>
      <summary>Experimentação · Planejador de ciclos de revisão</summary>
      <p>Simule um novo ciclo a partir de hoje. Esta previsão não altera revisões reais, nem o histórico.</p>
      <div style={{display:"flex", flexWrap:"wrap", gap:12, alignItems:"end"}}>
        <label style={{display:"grid",gap:4,flex:"1 1 220px"}}>Assunto de referência
          <select value={alvo?.id ?? ""} onChange={e => selecionar(e.target.value)}>
            {!revisoes.length && <option value="">Exemplo sem assunto cadastrado</option>}
            {revisoes.map(r => <option key={r.id} value={r.id}>{r.materia} — {tituloAssuntoPrincipal(r)}</option>)}
          </select>
        </label>
        <label style={{display:"grid",gap:4,flex:"1 1 180px"}}>Ritmo de espaçamento
          <select value={ritmo} onChange={e => definirRitmo(e.target.value)}>
            <option value="padrao">Estendido · 8 etapas</option>
            <option value="intenso">Intensivo · 4 etapas</option>
            <option value="atual">Atual · 5 etapas</option>
            <option value="hoje">Somente hoje</option>
            <option value="personalizado">Personalizado</option>
          </select>
        </label>
      </div>
      {ritmo === "personalizado" && <label style={{display:"grid",gap:4,marginTop:12}}>Intervalos em dias, separados por vírgula
        <input value={personalizado} onChange={e => definirPersonalizado(e.target.value)} />
      </label>}
      {!valido ? <p role="alert">Informe de 1 a 20 intervalos inteiros entre 0 e 365 dias.</p> : (
        <div style={{marginTop:12,display:"grid",gap:6}}>
          <strong>Cronograma previsto · intervalos após a etapa anterior</strong>
          {intervalos.map((dias,i) => {
            acumulado += dias;
            const data = new Date();
            data.setDate(data.getDate()+acumulado);
            return <div key={i} style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap",padding:"8px 0",borderBottom:"1px solid currentColor"}}>
              <span>Etapa {i+1} · {i<2?"Teoria":"Questões"} · +{dias}d</span><strong>{formatar(data)}</strong>
            </div>;
          })}
          <small>Total: {acumulado} dias. Datas ilustrativas, sem considerar desempenho, atrasos ou limite diário.</small>
        </div>
      )}
    </details>
  );
}


function AgendaExperimental({revisoes,concluidas,abrir}:{revisoes:Revisao[];concluidas:Revisao[];abrir:(r:Revisao)=>void}) {
  const [filtro,setFiltro]=useState("urgentes");
  const [materia,setMateria]=useState("");
  const [busca,setBusca]=useState("");
  const [mes,setMes]=useState(()=>new Date(new Date().getFullYear(),new Date().getMonth(),1));
  const [dia,setDia]=useState("");
  const lista=revisoes.filter(r=>!materia||r.materia===materia);
  const chave=(d:Date)=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
  const data=(s:string)=>chave(new Date(s));
  const hoje=chave(new Date());
  const grupos=[{id:"urgentes",nome:"Atrasadas e hoje",total:lista.filter(r=>data(r.dataPrevista)<=hoje).length},{id:"futuras",nome:"Futuras",total:lista.filter(r=>data(r.dataPrevista)>hoje).length},{id:"todas",nome:"Todas pendentes",total:lista.length},{id:"historico",nome:"Concluídas",total:concluidas.filter(r=>!materia||r.materia===materia).length}];
  const visiveis=(filtro==="historico"?concluidas.filter(r=>!materia||r.materia===materia):lista.filter(r=>filtro==="todas"||(filtro==="urgentes"?data(r.dataPrevista)<=hoje:data(r.dataPrevista)>hoje))).filter(r=>(r.materia+" "+tituloAssuntoPrincipal(r)).toLowerCase().includes(busca.toLowerCase())&&(!dia||data(r.dataPrevista)===dia)).sort((a,b)=>a.dataPrevista.localeCompare(b.dataPrevista));
  const dias=new Date(mes.getFullYear(),mes.getMonth()+1,0).getDate();
  const contagem=new Map<string,number>();
  lista.forEach(r=>{const k=data(r.dataPrevista);contagem.set(k,(contagem.get(k)??0)+1);});
  return <section style={{display:"grid",gap:14}}>
    <div className="lab-stats">{grupos.map(g=><button className="lab-stat" aria-pressed={filtro===g.id} key={g.id} onClick={()=>{setFiltro(g.id);setDia("");}} style={{padding:14,borderRadius:10,border:filtro===g.id?"2px solid #d9a514":"1px solid #64748b66",textAlign:"left"}}><small>{g.nome}</small><div style={{fontSize:24,fontWeight:700,marginTop:5}}>{g.total}</div></button>)}</div>
    <div className="lab-workspace"><details className="lab-calendar" open>
      <summary>Calendário de retornos</summary>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",margin:"12px 0"}}><button aria-label="Mês anterior" onClick={()=>setMes(new Date(mes.getFullYear(),mes.getMonth()-1,1))}>‹</button><strong>{mes.toLocaleDateString("pt-BR",{month:"long",year:"numeric"})}</strong><button aria-label="Próximo mês" onClick={()=>setMes(new Date(mes.getFullYear(),mes.getMonth()+1,1))}>›</button></div>
      <div className="lab-calendar-grid" style={{display:"grid",gridTemplateColumns:"repeat(7,minmax(0,1fr))",gap:4}}>
        {["D","S","T","Q","Q","S","S"].map((d,i)=><small key={i} style={{textAlign:"center"}}>{d}</small>)}
        {Array.from({length:mes.getDay()},(_,i)=><span key={"v"+i}/>)}
        {Array.from({length:dias},(_,i)=>{const k=chave(new Date(mes.getFullYear(),mes.getMonth(),i+1));const n=contagem.get(k)??0;return <button className="lab-day" data-count={n>0} data-today={k===hoje} aria-pressed={dia===k} key={k} onClick={()=>{setDia(dia===k?"":k);setFiltro("todas");}} style={{minHeight:40,padding:3,borderRadius:6,border:dia===k?"2px solid #d9a514":"1px solid #64748b44",fontWeight:k===hoje?800:400}}>{i+1}{n>0&&<small style={{display:"block",color:k<hoje?"#ef7777":"#d9a514"}}>{n} rev.</small>}</button>})}
      </div>
    </details>
    <section className="lab-panel"><h2>Fila de revisões</h2><div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:12}}><input placeholder="Buscar assunto" aria-label="Buscar assunto" value={busca} onChange={e=>setBusca(e.target.value)}/><select aria-label="Filtrar matéria" value={materia} onChange={e=>setMateria(e.target.value)}><option value="">Todas as matérias</option>{Array.from(new Set([...revisoes,...concluidas].map(r=>r.materia))).sort().map(m=><option key={m}>{m}</option>)}</select>{dia&&<button onClick={()=>setDia("")}>Limpar dia {dia}</button>}</div>
    {visiveis.length===0&&<p>Nenhuma revisão neste filtro.</p>}
    {visiveis.map(r=>{const k=data(r.dataPrevista);const plano=planejarRevisaoPendente(r);return <article className="lab-review-row" key={r.id} style={{border:"1px solid #64748b66",borderLeft:"4px solid "+(r.concluida?"#46a779":k<hoje?"#ef7777":k===hoje?"#d9a514":"#729be0"),borderRadius:9,padding:12,display:"flex",gap:12,flexWrap:"wrap",alignItems:"center"}}><div style={{flex:"1 1 220px"}}><small>{r.materia} · {r.modulo??"Geral"}</small><h3 style={{margin:"4px 0"}}>{tituloAssuntoPrincipal(r)}</h3><small>Etapa {r.etapa} · {plano.titulo} · {formatarDataRevisao(r.dataPrevista)}</small></div><strong>{r.concluida?"Concluída":k<hoje?"Atrasada":k===hoje?"Hoje":"Prevista"}</strong>{!r.concluida&&<button className="lab-primary" type="button" onClick={()=>abrir(r)}>▶ Revisar</button>}</article>})}
  </section></div></section>;
}
