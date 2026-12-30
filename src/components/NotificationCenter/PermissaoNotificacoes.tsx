import { useEffect, useState, useSyncExternalStore } from "react";
import { Bell } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import {
  definirTipo, tiposAviso, tipoAtivo, type TipoAviso,
  dispositivoMovel, enviarAviso, eventoPreferencia, permissaoDispositivo, preferenciaDispositivo, salvarPreferencia,
} from "../../services/notificacoesDispositivo";
import { desligarPush, eventoPush, inscrito, permitePush, registrarPush, testarPush } from "../../services/avisosSegundoPlano";
import "./PermissaoNotificacoes.css";

function acompanhar(atualizar: () => void) {
  const eventos = [eventoPreferencia, eventoPush, "focus", "pageshow", "storage"];
  for (const evento of eventos) window.addEventListener(evento, atualizar);
  document.addEventListener("visibilitychange", atualizar);
  return () => {
    for (const evento of eventos) window.removeEventListener(evento, atualizar);
    document.removeEventListener("visibilitychange", atualizar);
  };
}

function TipoNotificacao({ id, tipo }: { id: string; tipo: TipoAviso }) {
  const ativo = useSyncExternalStore(acompanhar, () => tipoAtivo(id, tipo));
  const [erro, setErro] = useState(false);
  return <label className="configuracoes-checkbox">
    <input type="checkbox" checked={ativo} onChange={e => {
      try { definirTipo(id, tipo, e.target.checked); setErro(false); }
      catch { setErro(true); }
    }} />
    {tiposAviso[tipo]}
    {erro && <span role="alert">Não foi possível salvar neste navegador.</span>}
  </label>;
}

export function PreferenciasAvisos() {
  const { usuario } = useAuth();
  if (!usuario?.id) return null;
  return <div className="configuracoes-card">
    <PermissaoNotificacoes />
    <h2>O que você quer receber?</h2>
    <p className="configuracoes-ajuda">O resumo diário reúne os avisos de estudo escolhidos. Mensagens e questões prontas são avisadas quando chegam. O sino mantém a lista completa.</p>
    {(Object.keys(tiposAviso) as TipoAviso[]).map(tipo => <TipoNotificacao key={tipo} id={usuario.id} tipo={tipo} />)}
    <p className="configuracoes-ajuda" role="status">Suas escolhas são salvas automaticamente neste navegador. O envio de teste é opcional.</p>
  </div>;
}

export default function PermissaoNotificacoes({ convite = false }: { convite?: boolean }) {
  const { usuario } = useAuth();
  const id = usuario?.id ?? "";
  const permissao = useSyncExternalStore(acompanhar, permissaoDispositivo);
  const escolha = useSyncExternalStore(acompanhar, () => preferenciaDispositivo(id));
  const [ocupado, setOcupado] = useState(false);
  const [ajudaTeste, setAjudaTeste] = useState(false);
  const [mensagem, setMensagem] = useState("");
  const segundoPlano = useSyncExternalStore(acompanhar, () => inscrito(id));
  const ativo = permissao === "granted" && escolha === "ativo";
  const podeAtivar = permissao === "default" || permissao === "granted";

  useEffect(() => {
    const limpar = () => { setMensagem(""); setAjudaTeste(false); };
    window.addEventListener(eventoPreferencia, limpar);
    window.addEventListener("storage", limpar);
    return () => {
      window.removeEventListener(eventoPreferencia, limpar);
      window.removeEventListener("storage", limpar);
    };
  }, []);

  useEffect(() => {
    if (convite || !segundoPlano) return;
    const atualizar = () => {
      const operacao = ativo ? registrarPush(id) : desligarPush(id);
      void operacao.catch(() => setMensagem("Falha ao sincronizar os avisos em segundo plano. Confira a conexão e tente novamente."));
    };
    window.addEventListener(eventoPreferencia, atualizar);
    window.addEventListener("online", atualizar);
    return () => {
      window.removeEventListener(eventoPreferencia, atualizar);
      window.removeEventListener("online", atualizar);
    };
  }, [id, ativo, convite, segundoPlano]);

  if (!id || (convite && !mensagem && !ocupado &&
    (escolha === "pausado" || ativo || (!podeAtivar && permissao !== "instalar")))) return null;

  async function ativar() {
    setOcupado(true);
    setMensagem("");
    try {
      // O pedido nativo precisa começar no próprio clique, inclusive no celular.
      const resultado = permissaoDispositivo() === "granted" ? "granted" : await Notification.requestPermission();
      salvarPreferencia(id, resultado === "granted" ? "ativo" : "pausado");
      if (resultado === "default") setMensagem("Pedido fechado. Você pode tentar de novo pelo sino.");
      else if (resultado === "granted") {
        setMensagem("Notificações ativadas neste aparelho.");
        if (permitePush) {
          try {
            await registrarPush(id, true);
            setMensagem("Notificações ativadas, inclusive com a aba fechada.");
          } catch {
            setMensagem("Avisos ativos com o site aberto. Tente ativar o segundo plano em Configurações.");
          }
        }
      }
      else setMensagem("O navegador bloqueou as notificações.");
    } catch {
      setMensagem("Não foi possível ativar. Confira as permissões e o armazenamento do navegador.");
    } finally {
      setOcupado(false);
    }
  }

  async function configurarPush(acao: "ativar" | "testar" | "pausar") {
    setOcupado(true);
    try {
      if (acao === "testar") {
        await testarPush(id);
        setMensagem("Teste agendado. Minimize o navegador ou feche a aba e aguarde até dois minutos.");
      } else if (acao === "pausar") {
        await desligarPush(id);
        setMensagem("Avisos em segundo plano desativados.");
      } else {
        await registrarPush(id, true);
        setMensagem("Avisos em segundo plano ativados.");
      }
    } catch {
      setMensagem(acao === "testar" ? "Já pode haver um teste pendente. Confira a conexão e tente novamente em dois minutos."
        : "Não foi possível alterar os avisos em segundo plano. Confira a conexão e a permissão do navegador.");
    } finally { setOcupado(false); }
  }

  async function pausar() {
    try {
      if (segundoPlano) await desligarPush(id);
      salvarPreferencia(id, "pausado");
      setMensagem("");
    } catch {
      setMensagem("O navegador não conseguiu salvar sua escolha.");
    }
  }

  async function testar(alternativo = false, adiar = false) {
    setOcupado(true);
    setMensagem("Aguardando o navegador…");
    setAjudaTeste(false);
    try {
      if (adiar) {
        setMensagem("Minimize o navegador agora. O teste será enviado em 10 segundos. Deixe a aba aberta.");
        await new Promise(resolve => window.setTimeout(resolve, 10000));
      }
      const resultado = await enviarAviso(id, true, alternativo);
      const mensagens = {
        exibido: "O navegador informou que exibiu o aviso.",
        aceito: "O navegador aceitou o teste. Confira a central de notificações do aparelho.",
        "sem-confirmacao": "O navegador não confirmou a exibição do aviso.",
        inativo: "As notificações estão desativadas neste aparelho.",
      };
      setMensagem(mensagens[resultado]);
    } catch {
      setMensagem("O navegador não conseguiu enviar o aviso. Confira a permissão deste site.");
    } finally {
      setAjudaTeste(true);
      setOcupado(false);
    }
  }

  const descricao = permissao === "instalar"
    ? "No Safari, toque em Compartilhar e em Adicionar à Tela de Início. Abra o Study Pro pelo ícone e toque em Ativar notificações."
    : permissao === "denied"
    ? "Nas permissões deste site, permita notificações e volte aqui. Confira também as notificações do aparelho."
    : permissao === "inseguro"
    ? "Abra o Study Pro em uma conexão HTTPS para ativar notificações."
    : permissao === "indisponivel"
    ? "Este navegador não oferece notificações. Os avisos continuam disponíveis no sino."
    : ativo && segundoPlano
    ? "Avisos também com a aba fechada. O navegador e o sistema precisam permitir atividades em segundo plano."
    : ativo
    ? "Os avisos escolhidos chegam automaticamente enquanto o Study Pro estiver aberto."
    : "Receba novos avisos da central neste aparelho enquanto o Study Pro estiver aberto.";

  return (
    <section className="permissao-avisos" aria-label="Notificações do aparelho">
      <div>
        <strong><Bell size={17} aria-hidden="true" />{ativo ? "Notificações ativas" : "Notificações neste aparelho"}</strong>
        <p>{descricao}</p>
        {mensagem && <p role="status">{mensagem}</p>}
        {ativo && ajudaTeste && (
          <details className="permissao-ajuda">
            <summary>O aviso não apareceu?</summary>
            <p>{/Windows/i.test(navigator.userAgent)
              ? "No Windows, abra Configurações → Sistema → Notificações. Selecione o navegador, ative os banners e confira se o modo Não incomodar está desligado."
              : "Confira se o aparelho permite alertas do navegador e se o modo Não incomodar está desligado."}</p>
            {!dispositivoMovel() && navigator.serviceWorker && (
              <button type="button" onClick={() => testar(true)}>Testar pelo serviço do navegador</button>
            )}
          </details>
        )}
      </div>
      <div className="permissao-acoes">
        {ativo ? <>
          <button type="button" disabled={ocupado} onClick={() => testar()}>{ocupado ? "Testando…" : "Enviar teste"}</button>
          {!convite && !dispositivoMovel() && <button type="button" disabled={ocupado} onClick={() => testar(Boolean(navigator.serviceWorker?.controller), true)}>Testar minimizado em 10 s</button>}
          {permitePush && !convite && <>
            {segundoPlano && <button type="button" disabled={ocupado} onClick={() => configurarPush("testar")}>Agendar teste com a aba fechada</button>}
            <button type="button" disabled={ocupado} onClick={() => configurarPush(segundoPlano ? "pausar" : "ativar")}>
              {segundoPlano ? "Pausar segundo plano" : "Ativar segundo plano"}
            </button>
          </>}
          <button type="button" disabled={ocupado} onClick={pausar}>Desativar</button>
        </> : <>
          {podeAtivar && <button type="button" disabled={ocupado} onClick={ativar}>Ativar notificações</button>}
          {convite && <button type="button" disabled={ocupado} onClick={pausar}>{mensagem ? "Fechar aviso" : "Agora não"}</button>}
        </>}
      </div>
    </section>
  );
}
