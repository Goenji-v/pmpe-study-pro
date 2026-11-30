import { useEffect, useState, useCallback, useRef } from "react";
import { useApp } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import { useCronometro } from "../../context/CronometroContext";
import { useToast } from "../../context/ToastContext";
import { chaveAlertaCronometro, lembretesDoDia } from "../../utils/lembretesEstudo";
import "./LembretesEstudo.css";

const PUSH_PREVIA = import.meta.env.VITE_STUDY_PUSH === "1" && import.meta.env.VITE_STUDY_PRO_STAGING_GUARD === "1";
const EVENTO = "pmpe:lembretes:configurar";
const memoria = new Map<string, string>();
function ler(chave: string) {
  try { return window.localStorage.getItem(chave) ?? memoria.get(chave) ?? null; }
  catch { return memoria.get(chave) ?? null; }
}
function gravar(chave: string, valor: string) {
  memoria.set(chave, valor);
  try { window.localStorage.setItem(chave, valor); } catch { /* fallback da sessão */ }
}
function suportado() {
  return typeof Notification !== "undefined" && window.isSecureContext;
}
async function entregar(titulo: string, corpo: string, rota: string, tag: string, permitido: () => boolean) {
  if (!suportado() || Notification.permission !== "granted") return false;
  try {
    const registro = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    if (!permitido()) return false;
    if (registro?.active) {
      await registro.showNotification(titulo, {
        body: corpo, tag, icon: "/assets/study-pro-favicon-v8.svg", data: { rota },
      });
    } else {
      const n = new Notification(titulo, { body: corpo, tag });
      n.onclick = () => { window.focus(); window.location.assign(rota); n.close(); };
    }
    return true;
  } catch { return false; }
}
export default function LembretesEstudo() {
  const { usuario } = useAuth();
  const { revisoes, sessoes } = useApp();
  const { sessaoAtiva, segundosDecorridos, cronometroAtivo } = useCronometro();
  const { showToast } = useToast();
  const prefixo = usuario?.id ? "pmpe:" + usuario.id + ":lembretes:" : "";
  const [preferencia, setPreferencia] = useState("pendente");
  const [painel, setPainel] = useState(false);
  const [pronto, setPronto] = useState(false);
  const [remoto, setRemoto] = useState(false);
  const [pushFalhou, setPushFalhou] = useState(false);
  const [tentativaPush, setTentativaPush] = useState(0);
  const [timerRemoto, setTimerRemoto] = useState(false);
  const segundosRef = useRef(segundosDecorridos);
  useEffect(() => { segundosRef.current = segundosDecorridos; }, [segundosDecorridos]);
  const contaAtual = useRef(prefixo);
  useEffect(() => {
    contaAtual.current = prefixo;
    setPronto(false);
    setRemoto(false);
    setPushFalhou(false);
    setTimerRemoto(false);
    if (!prefixo) return;
    setPreferencia(ler(prefixo + "preferencia") ?? "pendente");
    setPainel(false);
    const t = window.setTimeout(() => setPronto(true), 1500);
    return () => {
      window.clearTimeout(t);
      if (contaAtual.current === prefixo) contaAtual.current = "";
    };
  }, [prefixo]);
  useEffect(() => {
    const abrir = () => setPainel(true);
    const atualizarPreferencia = (evento: StorageEvent) => {
      if (prefixo && evento.key === prefixo + "preferencia") {
        setPreferencia(evento.newValue ?? "pendente");
        if (evento.newValue !== "ativado") { setRemoto(false); setTimerRemoto(false); }
      }
      if (PUSH_PREVIA && prefixo && evento.key === prefixo + "push-consent") setTentativaPush(v => v + 1);
    };
    window.addEventListener(EVENTO, abrir);
    window.addEventListener("storage", atualizarPreferencia);
    return () => {
      window.removeEventListener(EVENTO, abrir);
      window.removeEventListener("storage", atualizarPreferencia);
    };
  }, [prefixo]);
  const escolher = useCallback(async (ativar: boolean) => {
    if (!prefixo) return;
    let valor = "desativado";
    if (ativar && suportado()) {
      try { valor = await Notification.requestPermission() === "granted" ? "ativado" : "desativado"; }
      catch { valor = "desativado"; }
    }
    gravar(prefixo + "preferencia", valor);
    if (PUSH_PREVIA) {
      gravar(prefixo + "push-consent", valor === "ativado" ? "1" : "0");
      setPushFalhou(false);
      if (valor === "ativado") setTentativaPush(v => v + 1);
    }
    if (PUSH_PREVIA && !ativar && usuario?.id) {
      setRemoto(false);
      setTimerRemoto(false);
      void import("../../services/lembretesPushService").then(m => m.desativarPush(usuario.id)).catch(() => undefined);
    }
    if (contaAtual.current === prefixo) {
      setPreferencia(valor);
      setPainel(false);
      if (ativar) showToast(valor === "ativado" ? "Lembretes ativados neste dispositivo." : "Notificações não autorizadas pelo navegador.", valor === "ativado" ? "success" : "info");
    }
  }, [prefixo, showToast, usuario?.id]);
  useEffect(() => {
    if (!PUSH_PREVIA || !pronto || !usuario?.id || preferencia !== "ativado" || ler(prefixo + "push-consent") !== "1") return;
    let ativo = true;
    const uid = usuario.id;
    void import("../../services/lembretesPushService").then(m => m.ativarPush(uid)).then(() => {
      if (ativo) setRemoto(true);
    }).catch(() => {
      if (ativo) { setRemoto(false); setPushFalhou(true); showToast("Lembretes locais ativos; envio com site fechado indisponível neste dispositivo.", "info"); }
    });
    return () => { ativo = false; };
  }, [pronto, usuario?.id, preferencia, prefixo, showToast, tentativaPush]);
  useEffect(() => {
    if (!PUSH_PREVIA || !prefixo || preferencia !== "ativado") return;
    const reconectar = () => { setPushFalhou(false); setTentativaPush(v => v + 1); };
    window.addEventListener("online", reconectar);
    return () => window.removeEventListener("online", reconectar);
  }, [prefixo, preferencia]);
  const idTimer = sessaoAtiva.status === "parado" ? null : (sessaoAtiva.sessaoId ?? sessaoAtiva.iniciadoEm);
  const pausado = sessaoAtiva.status === "pausado";
  useEffect(() => {
    if (!remoto || !usuario?.id || preferencia !== "ativado") return;
    let ativo = true;
    setTimerRemoto(false);
    const uid = usuario.id;
    void import("../../services/lembretesPushService").then(m => m.atualizarCronometroPush(uid, idTimer, Math.max(0, 3600 - segundosRef.current), pausado)).then(() => {
      if (ativo) setTimerRemoto(true);
    }).catch(() => {
      if (ativo) setTimerRemoto(false);
    });
    return () => { ativo = false; };
  }, [remoto, usuario?.id, preferencia, idTimer, pausado, tentativaPush]);
  const notificar = useCallback(async (tipo: string, id: string, titulo: string, corpo: string, rota: string) => {
    if (!prefixo || contaAtual.current !== prefixo) return;
    const chave = prefixo + tipo;
    const executar = async () => {
      const permitido = () => contaAtual.current === prefixo && ler(chave) !== id && ler(prefixo + "preferencia") === "ativado";
      if (!permitido()) return;
      if (await entregar(titulo, corpo, rota, prefixo + tipo + ":" + id, permitido)) gravar(chave, id);
    };
    try {
      if (navigator.locks) await navigator.locks.request(chave, executar);
      else await executar();
    } catch { /* uma falha de entrega não interrompe o estudo */ }
  }, [prefixo]);
  const aguardandoPush = PUSH_PREVIA && preferencia === "ativado" && ler(prefixo + "push-consent") === "1" && !remoto && !pushFalhou;
  const alerta = chaveAlertaCronometro(sessaoAtiva, segundosDecorridos);
  useEffect(() => {
    if (!alerta || !prefixo || !pronto) return;
    const chave = prefixo + "cronometro-interno";
    if (ler(chave) !== alerta) {
      gravar(chave, alerta);
      showToast("Seu cronômetro já está há 1 hora em atividade. Confira se ainda está estudando.", "warning");
    }
    if (preferencia !== "ativado" || aguardandoPush || (remoto && timerRemoto)) return;
    const verificar = () => {
      if (ler(prefixo + "cronometro") !== alerta) void notificar("cronometro", alerta, "Study Pro · 1 hora de estudo", "Seu cronômetro continua ativo. Confira se deseja pausar ou finalizar.", "/central-estudos");
    };
    verificar();
    const timer = window.setInterval(verificar, 30000);
    window.addEventListener("focus", verificar);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", verificar);
    };
  }, [alerta, prefixo, pronto, preferencia, notificar, showToast, remoto, timerRemoto, aguardandoPush]);
  useEffect(() => {
    if (!pronto || preferencia !== "ativado" || !prefixo || remoto || aguardandoPush) return;
    const verificar = () => {
      const rotina = lembretesDoDia(revisoes, sessoes, new Date(), cronometroAtivo);
      if (rotina.revisoes > 0) void notificar("revisoes", rotina.dia, "Study Pro · Revisões", "Você tem revisões pendentes. Confira sua agenda.", "/revisoes");
      if (rotina.lembrarEstudo) void notificar("estudo", rotina.dia, "Study Pro · Lembrete de estudo", "Você ainda não registrou estudo hoje. Que tal uma sessão?", "/central-estudos");
    };
    verificar();
    const timer = window.setInterval(verificar, 60000);
    window.addEventListener("focus", verificar);
    document.addEventListener("visibilitychange", verificar);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", verificar);
      document.removeEventListener("visibilitychange", verificar);
    };
  }, [pronto, preferencia, prefixo, revisoes, sessoes, cronometroAtivo, notificar, remoto, aguardandoPush]);
  if (!prefixo || !pronto || (!painel && (preferencia !== "pendente" || (suportado() && Notification.permission === "denied")))) return null;
  return <section className="lembretes-estudo" aria-label="Configurar lembretes de estudo">
    <strong>Lembretes do Study Pro</strong>
    <p>Receba avisos de revisões, rotina de estudo e cronômetro neste dispositivo.</p>
    <small>{!suportado() ? "Este navegador não oferece notificações. No iPhone, adicione o site à tela de início e abra o aplicativo." : PUSH_PREVIA ? "Ao ativar, você autoriza também o envio pelo servidor mesmo com o site fechado, quando suportado. A entrega depende do navegador e da sincronização." : "Nesta versão, os avisos dependem do site aberto em segundo plano. Você pode alterar a escolha no sino."}</small>
    <div>
      {PUSH_PREVIA && <p role="status">{remoto ? "Envio com site fechado ativo." : "Envio remoto ainda não confirmado."}</p>}
      <button type="button" disabled={!suportado() || Notification.permission === "denied"} onClick={() => void escolher(true)}>Ativar lembretes</button>
      <button type="button" onClick={() => void escolher(false)}>{preferencia === "ativado" ? "Desativar" : "Agora não"}</button>
    </div>
  </section>;
}
