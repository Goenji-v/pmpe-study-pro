import { useSituacaoBackup } from "../../hooks/useSituacaoBackup";
import { agendarBackup } from "../../services/seguranca/filaBackup";
import { Link } from "react-router-dom";
import { prepararBackup } from "../rotasConta";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  useApp,
} from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import { AlertTriangle, CloudAlert, CloudCheck, CloudOff, CloudUpload, RefreshCw } from "lucide-react";
import { listarBackupsAutomaticosLocais } from "../../services/seguranca/backupAutomaticoService";

import { consultarUltimoBackupNuvem } from "../../services/seguranca/backupHistoricoService";
import { lerTextoLocalProtegido } from "../../services/seguranca/protecaoSincronizacaoService";
import "./CloudStatus.css";

const CHAVE_ULTIMO_BACKUP_MANUAL = "pmpe_ultimo_backup_schema18";

function formatarDataHora(data: string | null) {
  if (!data) return "Ainda não registrado";

  const valor = new Date(data);
  if (Number.isNaN(valor.getTime())) return "Data indisponível";

  return valor.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function CloudStatus() {
  const {
    statusNuvem,
    erroNuvem,
    alteracoesPendentes,
    ultimaSincronizacao,
    sincronizarAgora,
    resolverConflitoSincronizacao,
  } = useApp();
  const { usuario } = useAuth();
  const usuarioId = usuario?.id;
  const copia = useSituacaoBackup();
  const retomada = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!usuarioId || statusNuvem !== "sincronizado" || !ultimaSincronizacao) return;
    if (retomada.current !== usuarioId) {
      retomada.current = usuarioId;
      agendarBackup(usuarioId);
    }
    const aoConectar = () => agendarBackup(usuarioId);
    window.addEventListener("online", aoConectar);
    return () => window.removeEventListener("online", aoConectar);
  }, [usuarioId, statusNuvem, ultimaSincronizacao]);

  const [executando, setExecutando] = useState(false);
  const [painelAberto, setPainelAberto] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!painelAberto) return;
    function fecharFora(evento: Event) {
      if (evento.target instanceof Node && !container.current?.contains(evento.target)) setPainelAberto(false);
    }
    function fecharTeclado(evento: KeyboardEvent) {
      if (evento.key !== "Escape") return;
      setPainelAberto(false);
      container.current?.querySelector("button")?.focus();
    }
    document.addEventListener("pointerdown", fecharFora);
    document.addEventListener("focusin", fecharFora);
    document.addEventListener("keydown", fecharTeclado);
    return () => {
      document.removeEventListener("pointerdown", fecharFora);
      document.removeEventListener("focusin", fecharFora);
      document.removeEventListener("keydown", fecharTeclado);
    };
  }, [painelAberto]);

  const [versaoBackup, setVersaoBackup] = useState(0);

  useEffect(() => {
    const atualizar = () => setVersaoBackup((valor) => valor + 1);
    window.addEventListener("pmpe-backup-atualizado", atualizar);
    return () => window.removeEventListener("pmpe-backup-atualizado", atualizar);
  }, []);

  const [backupNuvem, setBackupNuvem] = useState<{ usuarioId: string; data: string | null; status: "carregando" | "ok" | "erro" } | null>(null);
  useEffect(() => {
    if (!painelAberto || !usuarioId || copia === "copiando") return;
    let ativo = true;
    setBackupNuvem({ usuarioId, data: null, status: "carregando" });
    void consultarUltimoBackupNuvem(usuarioId).then(data => {
      if (ativo) setBackupNuvem({ usuarioId, data, status: "ok" });
    }).catch(() => {
      if (ativo) setBackupNuvem({ usuarioId, data: null, status: "erro" });
    });
    return () => { ativo = false; };
    // A abertura do painel, a sincronização e o evento de backup atualizam a consulta.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [painelAberto, usuarioId, ultimaSincronizacao, versaoBackup, copia]);

  const backupLocal = useMemo(() => {
    if (!painelAberto || !usuarioId) return { manual: null, automatico: null };
    const manual = lerTextoLocalProtegido(`${CHAVE_ULTIMO_BACKUP_MANUAL}:${usuarioId}`);
    const automatico = usuarioId
      ? listarBackupsAutomaticosLocais(usuarioId)[0]?.criadoEm ?? null
      : null;

    return { manual, automatico };
    // versaoBackup e statusNuvem são gatilhos explícitos para reler o localStorage.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [painelAberto, usuarioId, versaoBackup, statusNuvem]);

  async function sincronizar() {
    if (executando) return;

    try {
      setExecutando(true);
      await sincronizarAgora();
    } catch {
      // O estado visual e a mensagem já são controlados pelo AppContext.
    } finally {
      setExecutando(false);
    }
  }

  async function resolver(preferencia: "nuvem" | "local") {
    if (executando) return;

    const texto = preferencia === "nuvem"
      ? "Usar a versão da nuvem? Isso substituirá o estado atual deste aparelho. Antes da troca, o Study Pro preservará as duas versões no Supabase e tentará manter também uma cópia local."
      : "Usar a versão deste aparelho? Isso substituirá o estado atual da nuvem. Antes da troca, o Study Pro preservará as duas versões no Supabase e tentará manter também uma cópia local.";

    if (!window.confirm(texto)) return;

    try {
      setExecutando(true);
      await resolverConflitoSincronizacao(preferencia);
    } catch {
      // O erro permanece disponível no AppContext/console.
    } finally {
      setExecutando(false);
    }
  }

  const confirmado = statusNuvem === "sincronizado" && alteracoesPendentes === 0 && Boolean(ultimaSincronizacao);
  const statusVisual = statusNuvem === "sincronizado" && !confirmado
    ? (alteracoesPendentes ? "salvando" : "verificando") : statusNuvem;
  const alertaCopia = confirmado && copia === "pendente";
  const curto = alertaCopia ? "Backup!" : {
    sincronizado: "Salvo", salvando: "Salvando", verificando: "Conferindo",
    carregando: "Abrindo", erro: "Erro", offline: "Offline", conflito: "Conflito",
  }[statusVisual];

  const texto =
    statusVisual === "carregando"
      ? "Carregando nuvem"
      : statusVisual === "verificando"
        ? "Verificando nuvem"
        : statusVisual === "salvando"
        ? "Salvando"
        : statusVisual === "offline"
          ? alteracoesPendentes > 0
            ? `Offline · ${alteracoesPendentes} pendente${alteracoesPendentes > 1 ? "s" : ""}`
            : "Offline"
          : statusVisual === "conflito"
            ? "Conflito de dados"
            : statusVisual === "erro"
              ? "Erro na nuvem"
              : alertaCopia ? "Backup pendente" : "Salvo na nuvem";

  const IconeStatus = alertaCopia ? CloudAlert : {
    sincronizado: CloudCheck,
    salvando: CloudUpload,
    carregando: RefreshCw,
    verificando: RefreshCw,
    erro: CloudAlert,
    offline: CloudOff,
    conflito: AlertTriangle,
  }[statusVisual];

  const detalheStatus =
    erroNuvem ||
    (alertaCopia && "Seus dados estão salvos na nuvem. Não foi possível confirmar a cópia de segurança.") ||
    (confirmado && copia === "copiando" && "Dados salvos. Criando a cópia de segurança…") ||
    (statusVisual === "sincronizado"
      ? `Último salvamento confirmado em ${formatarDataHora(ultimaSincronizacao)}.`
      : statusVisual === "verificando"
        ? "Consultando a nuvem. Aguarde a confirmação dos dados."
        : statusVisual === "salvando"
          ? "Aguardando confirmação da nuvem. Mantenha esta página aberta."
          : statusVisual === "offline"
            ? "Sem conexão. Confira a sincronização quando a internet voltar."
            : "Aguardando a confirmação dos seus dados.");

  return (
    <div ref={container} className="cloud-status-wrap">
      <button
        type="button"
        className={`cloud-status cloud-status-${statusVisual}${alertaCopia ? " cloud-backup-pendente" : ""}`}
        onClick={() => setPainelAberto((aberto) => !aberto)}
        aria-expanded={painelAberto}
        title={`${texto} — ${detalheStatus}`}
        aria-label={`Segurança dos dados: ${texto}`}
      >
        <IconeStatus className="cloud-status-icon" size={20} strokeWidth={2} aria-hidden="true" />
        <strong>{texto}</strong>
        <span className="cloud-status-curto" aria-hidden="true">{curto}</span>
        <span className="cloud-status-chevron" aria-hidden="true">⌄</span>
      </button>
      <span className="cloud-status-anuncio" role="status" aria-live="polite" aria-atomic="true">{texto}</span>

      {painelAberto && (
        <div className="cloud-status-painel">
          <div className="cloud-status-painel-cabecalho">
            <div>
              <span>SEGURANÇA DOS DADOS</span>
              <strong>{texto}</strong>
            </div>
            <button type="button" className="cloud-status-badge" onClick={() => setPainelAberto(false)}>
              Fechar
            </button>
          </div>

          <div className="cloud-status-metricas">
            <div>
              <span>Última sincronização</span>
              <strong>{formatarDataHora(ultimaSincronizacao)}</strong>
            </div>
            <div>
              <span>Último backup na nuvem</span>
              <strong>{backupNuvem?.usuarioId !== usuarioId || backupNuvem?.status === "carregando" ? "Consultando..." : backupNuvem?.status === "erro" ? "Consulta indisponível" : formatarDataHora(backupNuvem?.data ?? null)}</strong>
            </div>
            <div>
              <span>Última cópia automática local</span>
              <strong>{formatarDataHora(backupLocal.automatico)}</strong>
            </div>
            <div>
              <span>Última solicitação de download</span>
              <strong>{formatarDataHora(backupLocal.manual)}</strong>
            </div>
            <div>
              <span>Alterações pendentes</span>
              <strong>{alteracoesPendentes}</strong>
            </div>
          </div>

          <p className="cloud-status-mensagem">{detalheStatus}</p>

          <div className="cloud-status-painel-acoes">
            {alertaCopia && usuarioId && (
              <button type="button" onClick={() => agendarBackup(usuarioId)}>Tentar backup novamente</button>
            )}
            {(statusNuvem === "erro" || statusNuvem === "offline") && (
              <button
                type="button"
                onClick={() => void sincronizar()}
                disabled={executando || statusNuvem === "offline"}
              >
                Sincronizar agora
              </button>
            )}

            {statusNuvem === "conflito" && (
              <>
                <p className="cloud-status-mensagem">
                  As versões são realmente diferentes. Escolher uma versão substitui a outra; o Study Pro preservará as duas versões no Supabase antes da troca.
                </p>
                <button
                  type="button"
                  onClick={() => void resolver("nuvem")}
                  disabled={executando}
                >
                  Usar nuvem
                </button>
                <button
                  type="button"
                  onClick={() => void resolver("local")}
                  disabled={executando}
                >
                  Usar este aparelho
                </button>
              </>
            )}

            <Link to="/backup" onPointerEnter={prepararBackup} onFocus={prepararBackup}
              onClick={() => setPainelAberto(false)}>Ver backups e segurança</Link>
          </div>
        </div>
      )}
    </div>
  );
}
