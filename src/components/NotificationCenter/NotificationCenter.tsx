import { acompanharGeracao } from "../../utils/consultaGeracao";
import { pendentesUnicasPorAssunto } from "../../utils/revisoesAssuntoPrincipal";
import { usePlanoAtivo } from "../../hooks/usePlanoAtivo";
import { armazenamentoLocalDaConta as localStorage, armazenamentoSessaoDaConta as sessionStorage } from "../../services/armazenamentoConta";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { useApp } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import { useAdminStatus } from "../../hooks/useAdminStatus";
import {
  listarFeedbackBeta,
  type FeedbackBeta,
} from "../../services/betaService";
import {
  listarNotificacoes,
  marcarNotificacaoLida,
  marcarTodasNotificacoesLidas,
  type NotificacaoInterna,
} from "../../services/notificacoesService";
import {
  carregarAtividadeGeracaoIA,
  EVENTO_ATIVIDADE_GERACAO_IA,
  salvarAtividadeGeracaoIA,
  type AtividadeGeracaoIA,
} from "../../services/geracaoIAAtividadeService";
import {
  listarJobsGeracaoIA,
  type JobGeracaoIAPublico,
} from "../../services/gemini";
import {
  obterDiaAtualPlano,
} from "../../utils/planoCalendario";
import {
  getMissaoDoDiaOuProxima,
  getSemanaOperacional,
} from "../../utils/planoUtils";
import {
  obterConclusoesPlanoOperacional,
} from "../../utils/planoOperacional";
import { statusDaRevisao } from "../../utils/revisoes";

import { dataLocalIso } from "../../utils/dataLocalIso";
import { inscrito, registrarPush } from "../../services/avisosSegundoPlano";
import { avisosAtivos, avisarUmaVez, enviarAviso, tipoAtivo } from "../../services/notificacoesDispositivo";
import PermissaoNotificacoes from "./PermissaoNotificacoes";
import "./NotificationCenter.css";

type AvisoRapido = {
  titulo: string;
  mensagem: string;
  rota?: string;
};

export default function NotificationCenter({ aberto, setAberto }: {
  aberto: boolean;
  setAberto: (valor: boolean) => void;
}) {
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const { administrador } = useAdminStatus();
  const { materias, configuracoes, missoesConcluidas, revisoes } = useApp();

  const ultimaConsulta = useRef({ numero: 0 });
  const anteriores = useRef<{ conta: string; itens: NotificacaoInterna[] } | null>(null);
  const [itens, setNotificacoes] = useState<NotificacaoInterna[]>([]);
  const notificacoes = itens.filter(item => item.user_id === usuario?.id);
  const [consultaSino, setConsultaSino] = useState<{ conta: string; estado: "carregando" | "ok" | "erro" }>();
  const estadoSino = consultaSino && consultaSino.conta === usuario?.id ? consultaSino.estado : "carregando";
  const [feedbacksPendentes, setFeedbacksPendentes] = useState<FeedbackBeta[]>([]);
  const [aviso, setAviso] = useState<AvisoRapido | null>(null);
  const [sumindo, setSumindo] = useState(false);
  const [atividadeGeracao, setAtividadeGeracao] = useState<AtividadeGeracaoIA | null>(
    carregarAtividadeGeracaoIA
  );
  const [jobsGeracao, setJobsGeracao] = useState<JobGeracaoIAPublico[]>([]);

  const plano = usePlanoAtivo();

  const concluidasPlano = useMemo(
    () =>
      obterConclusoesPlanoOperacional(
        materias,
        missoesConcluidas,
        plano
      ),
    [materias, missoesConcluidas, plano]
  );

  const [dia, setDia] = useState(() => dataLocalIso());
  const hoje = useMemo(() => new Date(dia + "T12:00:00"), [dia]);
  const missaoHoje = useMemo(() => {
    const semana = getSemanaOperacional(
      concluidasPlano,
      plano,
      configuracoes.semanaAtualPlano,
      configuracoes.dataInicioPlano
    );
    return getMissaoDoDiaOuProxima(
      concluidasPlano,
      plano,
      semana,
      obterDiaAtualPlano(hoje)
    );
  }, [
    configuracoes.semanaAtualPlano,
    configuracoes.dataInicioPlano,
    hoje,
    concluidasPlano,
    plano,
  ]);

  const revisoesPendentes = useMemo(
    () => pendentesUnicasPorAssunto(revisoes),
    [revisoes]
  );

  const revisoesAtrasadas = useMemo(
    () =>
      revisoesPendentes
        .filter((revisao) => statusDaRevisao(revisao.dataPrevista, hoje) === "atrasada")
        .sort((a, b) => new Date(a.dataPrevista).getTime() - new Date(b.dataPrevista).getTime()),
    [revisoesPendentes, hoje]
  );

  const revisoesHoje = useMemo(
    () =>
      revisoesPendentes
        .filter((revisao) => statusDaRevisao(revisao.dataPrevista, hoje) === "hoje")
        .sort((a, b) => a.materia.localeCompare(b.materia, "pt-BR")),
    [revisoesPendentes, hoje]
  );

  useEffect(() => {
    if (usuario?.id && inscrito(usuario.id) && avisosAtivos(usuario.id)) {
      void registrarPush(usuario.id).catch(() => {});
    }
  }, [usuario?.id]);

  const carregar = useCallback(async () => {
    if (!usuario?.id) return;

    const consulta = ++ultimaConsulta.current.numero;
    setConsultaSino({ conta: usuario.id, estado: "carregando" });
    try {
      const novas = (await listarNotificacoes(50)).filter(item => item.user_id === usuario.id);
      if (consulta !== ultimaConsulta.current.numero) return;
      const antes = anteriores.current;
      anteriores.current = { conta: usuario.id, itens: novas };
      setNotificacoes(novas);
      setConsultaSino({ conta: usuario.id, estado: "ok" });

      // A primeira leitura é a referência. Nunca disparar o histórico ao entrar.
      if (!inscrito(usuario.id) && antes?.conta === usuario.id && novas.some(item =>
        (!antes.itens.length || item.created_at >= antes.itens[0].created_at) &&
        !antes.itens.some(antiga => antiga.id === item.id)
      )) {
        void enviarAviso(usuario.id).catch(() => {
          // O aviso continua disponível no sino se o sistema recusar a entrega.
        });
      }

    } catch {
      if (consulta === ultimaConsulta.current.numero) setConsultaSino({ conta: usuario.id, estado: "erro" });
      return;
    }
    if (!administrador) {
      setFeedbacksPendentes([]);
      return;
    }
    try {
      const feedbacks = await listarFeedbackBeta(100);
      if (consulta === ultimaConsulta.current.numero) {
        setFeedbacksPendentes(feedbacks.filter(item => item.status === "em_analise"));
      }
    } catch {
      // Uma falha no painel administrativo não invalida os avisos do aluno.
      if (consulta === ultimaConsulta.current.numero) setFeedbacksPendentes([]);
    }
  }, [administrador, usuario?.id]);

  useEffect(() => {
    const atualizarAtividade = () => setAtividadeGeracao(carregarAtividadeGeracaoIA());
    window.addEventListener(EVENTO_ATIVIDADE_GERACAO_IA, atualizarAtividade);
    window.addEventListener("storage", atualizarAtividade);
    return () => {
      window.removeEventListener(EVENTO_ATIVIDADE_GERACAO_IA, atualizarAtividade);
      window.removeEventListener("storage", atualizarAtividade);
    };
  }, []);

  const idGeracao = atividadeGeracao?.id;
  const finalizada = atividadeGeracao?.etapa === "concluida" || atividadeGeracao?.etapa === "erro";
  useEffect(() => {
    setJobsGeracao([]);
    if (!idGeracao || finalizada) return;
    return acompanharGeracao(
      () => listarJobsGeracaoIA(idGeracao),
      setJobsGeracao,
      () => !document.hidden && navigator.onLine !== false,
    );
  }, [idGeracao, finalizada]);

  useEffect(() => {
    void carregar();
    const controle = ultimaConsulta.current;
    const intervalo = window.setInterval(() => {
      setDia(dataLocalIso());
      if (navigator.onLine !== false && (!document.hidden || (usuario?.id && avisosAtivos(usuario.id)))) void carregar();
    }, 60000);
    const aoFocar = () => { setDia(dataLocalIso()); void carregar(); };
    window.addEventListener("focus", aoFocar);
    window.addEventListener("online", aoFocar);
    return () => {
      controle.numero++;
      window.clearInterval(intervalo);
      window.removeEventListener("focus", aoFocar);
      window.removeEventListener("online", aoFocar);
    };
  }, [carregar, usuario?.id]);

  useEffect(() => {
    if (aberto) void carregar();
  }, [aberto, carregar]);

  useEffect(() => {
    if (!usuario?.id) return;

    const chaveSessao = `pmpe:${usuario.id}:aviso-entrada`;
    if (sessionStorage.getItem(chaveSessao)) return;



    const timer = window.setTimeout(() => {
      sessionStorage.setItem(chaveSessao, "1");
      if (revisoesAtrasadas.length > 0 && tipoAtivo(usuario.id,"atrasadas")) {
        const primeira = revisoesAtrasadas[0];
        mostrarAviso({
          titulo: "Atenção, revisão atrasada",
          mensagem:
            revisoesAtrasadas.length === 1
              ? `${primeira.materia} — ${primeira.assunto}`
              : `Você tem ${revisoesAtrasadas.length} revisões atrasadas. Comece por ${primeira.materia} — ${primeira.assunto}.`,
          rota: "/revisoes",
        });
        return;
      }

      if (revisoesHoje.length > 0 && tipoAtivo(usuario.id,"revisoes")) {
        const primeira = revisoesHoje[0];
        mostrarAviso({
          titulo: "Revisões para hoje",
          mensagem:
            revisoesHoje.length === 1
              ? `${primeira.materia} — ${primeira.assunto}`
              : `Você tem ${revisoesHoje.length} revisões programadas para hoje.`,
          rota: "/revisoes",
        });
        return;
      }

      if (missaoHoje && tipoAtivo(usuario.id,"plano")) {
        mostrarAviso({
          titulo: "Tarefa do plano de hoje",
          mensagem: `${missaoHoje.missao.materia} — ${missaoHoje.missao.assunto}`,
          rota: "/plano",
        });
      }
    }, 900);

    return () => window.clearTimeout(timer);
  }, [missaoHoje, revisoesAtrasadas, revisoesHoje, usuario?.id]);

  useEffect(() => {
    if (!administrador || !usuario?.id || feedbacksPendentes.length === 0) return;

    const maisNovo = feedbacksPendentes[0];
    const chave = `pmpe:${usuario.id}:ultimo-feedback-admin-visto`;
    if (localStorage.getItem(chave) === maisNovo.id) return;

    localStorage.setItem(chave, maisNovo.id);
    mostrarAviso({
      titulo: "Novo feedback no beta",
      mensagem: `Você tem ${feedbacksPendentes.length} feedback${feedbacksPendentes.length === 1 ? "" : "s"} em análise.`,
      rota: "/admin",
    });
  }, [administrador, usuario?.id, feedbacksPendentes]);

  function mostrarAviso(novoAviso: AvisoRapido) {
    setSumindo(false);
    setAviso(novoAviso);
    window.setTimeout(() => setSumindo(true), 8000);
    window.setTimeout(() => {
      setAviso((atual) => (atual === novoAviso ? null : atual));
      setSumindo(false);
    }, 10000);
  }

  async function abrirNotificacao(item: NotificacaoInterna) {
    try {
      if (!item.lida) {
        await marcarNotificacaoLida(item.id);
        setNotificacoes((atuais) =>
          atuais.filter((notificacao) => notificacao.id !== item.id)
        );
      }
    } catch (error) {
      console.warn("Falha ao marcar notificação como lida:", error);
    }

    setAberto(false);
    if (item.rota) navigate(item.rota);
  }

  async function marcarTodas() {
    try {
      await marcarTodasNotificacoesLidas();
      setNotificacoes([]);
    } catch (error) {
      console.warn("Falha ao marcar notificações como lidas:", error);
      mostrarAviso({ titulo: "Avisos não atualizados", mensagem: "Não foi possível marcar os avisos como lidos. Tente novamente." });
    }
  }

  const estadoGeracao = useMemo(
    () => resumirGeracao(jobsGeracao, atividadeGeracao),
    [jobsGeracao, atividadeGeracao]
  );

  // Uma única mensagem diária, sem exibir dados do conteúdo na tela bloqueada.
  useEffect(() => {
    const id = usuario?.id;
    if (!id || !avisosAtivos(id) || inscrito(id)) return;
    const mensagens = [];
    if (revisoesHoje.length && tipoAtivo(id, "revisoes")) mensagens.push("Revisões de hoje: " + revisoesHoje.length);
    if (revisoesAtrasadas.length && tipoAtivo(id, "atrasadas")) mensagens.push("Atrasadas: " + revisoesAtrasadas.length);
    if (missaoHoje && tipoAtivo(id, "plano")) mensagens.push("Missão disponível no plano");
    if (mensagens.length) void avisarUmaVez(id, "resumo", dia, mensagens.join(" · "));
  }, [usuario?.id, dia, revisoesHoje.length, revisoesAtrasadas.length, missaoHoje]);

  const emGeracao = useRef<string | null>(null);
  useEffect(() => {
    const id = usuario?.id;
    const chave = id && idGeracao ? id + ":" + idGeracao : null;
    if (id && !inscrito(id) && idGeracao && emGeracao.current === chave && (estadoGeracao.concluida || estadoGeracao.prontaServidor) &&
        tipoAtivo(id, "questoes")) {
      void avisarUmaVez(id, "questoes", idGeracao, "Suas questões estão prontas para treinar.");
    }
    emGeracao.current = estadoGeracao.ativa ? chave : null;
  }, [usuario?.id, idGeracao, estadoGeracao.ativa, estadoGeracao.concluida, estadoGeracao.prontaServidor]);

  function abrirGeracaoPeloCard() {
    setAberto(false);
    navigate(estadoGeracao.concluida ? "/resolver-simulado-ia" : "/gerar-simulado-ia");
  }

  const naoLidas = notificacoes.length;
  const alertasRotina =
    (missaoHoje ? 1 : 0) +
    (revisoesHoje.length > 0 ? 1 : 0) +
    (revisoesAtrasadas.length > 0 ? 1 : 0);
  const totalPendencias =
    naoLidas +
    alertasRotina +
    (administrador ? feedbacksPendentes.length : 0) +
    (estadoGeracao.visivel ? 1 : 0);

  useEffect(() => {
    function clicarNoSino(evento: MouseEvent) {
      const alvo = evento.target as Element | null;
      const botao = alvo?.closest?.('.dashboard-pro-icon[aria-label="Notificações"]');
      if (!botao) return;
      evento.preventDefault();
      setAberto(true);
    }

    document.addEventListener("click", clicarNoSino);
    return () => document.removeEventListener("click", clicarNoSino);
  }, [setAberto]);

  useEffect(() => {
    const botoes = Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        '.dashboard-pro-icon[aria-label="Notificações"], .header-notification-button[aria-label="Notificações"]'
      )
    );

    botoes.forEach((botao) => {
      botao.dataset.notificacoes = totalPendencias > 99 ? "99+" : String(totalPendencias);
      botao.classList.toggle("tem-notificacoes", totalPendencias > 0);
      botao.classList.toggle("geracao-ativa", estadoGeracao.ativa);
    });
  }, [estadoGeracao.ativa, totalPendencias]);

  return (
    <>
      {aviso && !aberto && (
        <button
          type="button"
          className={`notificacao-toast ${sumindo ? "sumindo" : ""}`}
          onClick={() => {
            setAviso(null);
            if (aviso.rota) navigate(aviso.rota);
          }}
        >
          <span className="notificacao-toast-icone">🔔</span>
          <span>
            <strong>{aviso.titulo}</strong>
            <small>{aviso.mensagem}</small>
          </span>
        </button>
      )}

      {aberto && (
        <div className="notificacoes-overlay" role="presentation" onMouseDown={() => setAberto(false)}>
          <aside className="notificacoes-painel" onMouseDown={(evento) => evento.stopPropagation()}>
            <header>
              <div>
                <span>CENTRAL</span>
                <h2>Notificações</h2>
              </div>
              <button type="button" onClick={() => setAberto(false)} aria-label="Fechar">×</button>
            </header>

            <PermissaoNotificacoes />

            {estadoGeracao.visivel && (
              <section
                className="notificacoes-geracao notificacoes-geracao-clicavel"
                aria-label="Abrir geração de questões"
                role="button"
                tabIndex={0}
                onClick={abrirGeracaoPeloCard}
                onKeyDown={(evento) => {
                  if (evento.target !== evento.currentTarget) return;
                  if (evento.key === "Enter" || evento.key === " ") {
                    evento.preventDefault();
                    abrirGeracaoPeloCard();
                  }
                }}
              >
                <div className="notificacoes-geracao-topo">
                  <div>
                    <span>EM ANDAMENTO</span>
                    <strong>{atividadeGeracao?.titulo || "Geração de questões"}</strong>
                  </div>
                  <b>{estadoGeracao.rotulo}</b>
                </div>
                <p>
                  {atividadeGeracao?.quantidade || 0} {(atividadeGeracao?.quantidade || 0) === 1 ? "questão" : "questões"}
                  {" · "}
                  {estadoGeracao.descricao}
                </p>

                {estadoGeracao.ativa && (
                  <>
                    <div className="notificacoes-geracao-progresso-linha">
                      <span>{estadoGeracao.textoEtapa}</span>
                      <strong>{estadoGeracao.progresso}%</strong>
                    </div>
                    <div
                      className="notificacoes-geracao-barra"
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={estadoGeracao.progresso}
                    >
                      <span style={{ width: `${estadoGeracao.progresso}%` }} />
                    </div>
                  </>
                )}

                {estadoGeracao.erro && (
                  <small className="notificacoes-geracao-erro">{estadoGeracao.erro}</small>
                )}

                <div className="notificacoes-geracao-acoes">
                  {estadoGeracao.concluida && (
                    <button type="button" onClick={(evento) => { evento.stopPropagation(); setAberto(false); navigate("/resolver-simulado-ia"); }}>
                      Abrir questões
                    </button>
                  )}
                  {estadoGeracao.prontaServidor && (
                    <button type="button" onClick={(evento) => { evento.stopPropagation(); setAberto(false); navigate("/gerar-simulado-ia"); }}>
                      Finalizar caderno
                    </button>
                  )}
                  {estadoGeracao.erro && (
                    <button type="button" onClick={(evento) => { evento.stopPropagation(); setAberto(false); navigate("/gerar-simulado-ia"); }}>
                      Tentar novamente
                    </button>
                  )}
                  {!estadoGeracao.ativa && (
                    <button
                      type="button"
                      className="secundario"
                      onClick={(evento) => {
                        evento.stopPropagation();
                        salvarAtividadeGeracaoIA(null);
                        setAtividadeGeracao(null);
                        setJobsGeracao([]);
                      }}
                    >
                      Dispensar
                    </button>
                  )}
                </div>
              </section>
            )}

            {revisoesAtrasadas.length > 0 && (
              <button className="notificacao-item revisao-atrasada" type="button" onClick={() => { setAberto(false); navigate("/revisoes"); }}>
                <strong>⚠️ Atenção, revisão atrasada</strong>
                <span>
                  Você tem {revisoesAtrasadas.length} {revisoesAtrasadas.length === 1 ? "revisão" : "revisões"} atrasada{revisoesAtrasadas.length === 1 ? "" : "s"}.
                </span>
                <small>{revisoesAtrasadas[0].materia} — {revisoesAtrasadas[0].assunto}</small>
              </button>
            )}

            {revisoesHoje.length > 0 && (
              <button className="notificacao-item revisao-hoje" type="button" onClick={() => { setAberto(false); navigate("/revisoes"); }}>
                <strong>Revisões para hoje</strong>
                <span>
                  {revisoesHoje.length} {revisoesHoje.length === 1 ? "revisão" : "revisões"} programada{revisoesHoje.length === 1 ? "" : "s"} para hoje.
                </span>
                <small>{revisoesHoje[0].materia} — {revisoesHoje[0].assunto}</small>
              </button>
            )}

            {missaoHoje && (
              <button className="notificacao-item destaque" type="button" onClick={() => { setAberto(false); navigate("/plano"); }}>
                <strong>Tarefa do plano de hoje</strong>
                <span>{missaoHoje.missao.materia} — {missaoHoje.missao.assunto}</span>
                <small>Semana {missaoHoje.semana}</small>
              </button>
            )}

            {administrador && feedbacksPendentes.length > 0 && (
              <button className="notificacao-item admin" type="button" onClick={() => { setAberto(false); navigate("/admin"); }}>
                <strong>Feedbacks aguardando análise</strong>
                <span>{feedbacksPendentes.length} solicitação{feedbacksPendentes.length === 1 ? "" : "ões"} pendente{feedbacksPendentes.length === 1 ? "" : "s"}.</span>
                <small>Abrir Administração</small>
              </button>
            )}

            <div className="notificacoes-lista">
              {estadoSino === "erro" && (
                <div className="notificacoes-falha" role="alert">
                  Não foi possível atualizar os avisos.{notificacoes.length > 0 && " Exibindo os últimos avisos recebidos."}
                  <button type="button" onClick={() => void carregar()}>Tentar novamente</button>
                </div>
              )}
              {notificacoes.length === 0 && estadoSino !== "erro" && (
                <div className="notificacoes-vazio" role="status">
                  {estadoSino === "carregando" ? "Consultando avisos…" : "Nenhuma outra notificação pendente."}
                </div>
              )}
              {notificacoes.length > 0 && (
                notificacoes.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    className="notificacao-item nao-lida"
                    onClick={() => void abrirNotificacao(item)}
                  >
                    <strong>{item.titulo}</strong>
                    <span>{item.mensagem}</span>
                    <small>{formatarData(item.created_at)}</small>
                  </button>
                ))
              )}
            </div>

            {naoLidas > 0 && (
              <footer>
                <button type="button" onClick={() => void marcarTodas()}>Marcar todas como lidas</button>
              </footer>
            )}
          </aside>
        </div>
      )}
    </>
  );
}

function formatarData(valor: string) {
  const data = new Date(valor);
  return Number.isNaN(data.getTime())
    ? "—"
    : data.toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
}


type EstadoGeracaoNotificacao = {
  visivel: boolean;
  ativa: boolean;
  concluida: boolean;
  prontaServidor: boolean;
  erro: string | null;
  progresso: number;
  rotulo: string;
  descricao: string;
  textoEtapa: string;
};

function resumirGeracao(
  jobs: JobGeracaoIAPublico[],
  atividade: AtividadeGeracaoIA | null
): EstadoGeracaoNotificacao {
  if (!atividade) {
    return {
      visivel: false,
      ativa: false,
      concluida: false,
      prontaServidor: false,
      erro: null,
      progresso: 0,
      rotulo: "",
      descricao: "",
      textoEtapa: "",
    };
  }

  const jobErro = jobs.find((job) => job.status === "erro");
  const jobAtual = jobs.find((job) => job.status === "fila" || job.status === "processando");
  const prontaServidor = jobs.length > 0 && !jobErro && jobs.every((job) => job.status === "concluida");
  const concluida = atividade.etapa === "concluida";
  const erro = atividade.etapa === "erro" ? atividade.erro || "A geração precisa de atenção." : jobErro?.erro || null;
  const ativa = !concluida && !prontaServidor && !erro;

  const progresso = jobs.length > 0
    ? Math.round(
        jobs.reduce(
          (total, job) => total + (job.status === "concluida" ? 100 : Math.max(0, Math.min(100, job.progresso || 0))),
          0
        ) / jobs.length
      )
    : atividade.etapa === "salvando"
      ? 92
      : atividade.etapa === "concluida"
        ? 100
        : atividade.etapa === "revisando"
          ? 68
          : atividade.etapa === "corrigindo"
            ? 82
            : atividade.etapa === "gerando"
              ? 36
              : 12;

  const etapa = jobAtual?.etapa || atividade.etapa;
  const rotulo =
    concluida || prontaServidor
      ? "Concluída"
      : erro
        ? "Atenção"
        : etapa === "fila"
          ? "Na fila"
          : etapa === "gerando"
            ? "Gerando"
            : etapa === "revisando"
              ? "Revisando"
              : etapa === "corrigindo"
                ? "Corrigindo"
                : etapa === "salvando"
                  ? "Finalizando"
                  : "Preparando";

  const textoEtapa =
    etapa === "fila"
      ? "Aguardando a vez no servidor"
      : etapa === "gerando"
        ? "Criando as questões"
        : etapa === "revisando"
          ? "Revisando a qualidade"
          : etapa === "corrigindo"
            ? "Corrigindo uma revisão"
            : etapa === "salvando"
              ? "Salvando o caderno"
              : concluida || prontaServidor
                ? "Geração finalizada"
                : "Preparando o pedido";

  return {
    visivel: true,
    ativa,
    concluida,
    prontaServidor: prontaServidor && !concluida,
    erro,
    progresso: Math.max(0, Math.min(100, progresso)),
    rotulo,
    descricao: jobAtual?.descricao || atividade.descricao,
    textoEtapa,
  };
}
