import { armazenamentoLocalDaConta as local } from "./armazenamentoConta";
import { avisosAtivos, tipoAtivo, tiposAviso, type TipoAviso } from "./notificacoesDispositivo";

// Somente a base de homologação possui o serviço e as tabelas desta versão.
export const permitePush = import.meta.env?.VITE_SUPABASE_URL === "https://isjzyyoqvftrltkctanw.supabase.co" &&
  typeof window !== "undefined" && "PushManager" in window && "serviceWorker" in navigator;
export const eventoPush = "study-pro:segundo-plano";
const chave = (id: string) => "study-pro:push:" + id;
export const inscrito = (id: string) => permitePush && Boolean(local.getItem(chave(id)));
let fila = Promise.resolve();
function serializar(tarefa: () => Promise<void>) {
  const resultado = fila.then(tarefa);
  fila = resultado.catch(() => {});
  return resultado;
}

async function chamar(id: string, body: Record<string, unknown>) {
  const {supabase} = await import("../lib/supabase");
  const {data} = await supabase.auth.getSession();
  if (data.session?.user.id !== id) throw new Error("Sessão mudou");
  const resposta = await supabase.functions.invoke("study-push-staging", { body });
  if (resposta.error || !resposta.data || resposta.data.error) throw new Error("Falha nos avisos");
  return resposta.data;
}

async function registroAtivo() {
  const reg = await navigator.serviceWorker.getRegistration("/");
  if (!reg?.active || !reg.pushManager) throw new Error("Serviço ainda não iniciado");
  return reg;
}

export function registrarPush(id: string, criar = false) {
  return serializar(async () => {
    if (!permitePush || !avisosAtivos(id)) throw new Error("Sem permissão");
    const atual = local.getItem(chave(id));
    if (!atual && !criar) return;
    const reg = await registroAtivo();
    let sub = await reg.pushManager.getSubscription();
    if (sub && !atual) {
      // A assinatura é do navegador. Nunca vincule a de outra conta.
      if (!await sub.unsubscribe()) throw new Error("Assinatura em uso");
      sub = null;
    }
    if (!sub) {
      const { publicKey } = await chamar(id, { action: "key" });
      const bytes = atob(publicKey.replace(/-/g, "+").replace(/_/g, "/") + "=");
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true,
        applicationServerKey: Uint8Array.from(bytes, c => c.charCodeAt(0)) });
    }
    const deviceId = atual || crypto.randomUUID();
    const categorias = Object.fromEntries(Object.keys(tiposAviso).map(tipo => [tipo, tipoAtivo(id, tipo as TipoAviso)]));
    const resposta = await chamar(id, { action: "register", deviceId, categorias,
      subscription: sub.toJSON(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    if (!resposta.ok) throw new Error("Inscrição recusada");
    local.setItem(chave(id), deviceId);
    window.dispatchEvent(new Event(eventoPush));
  });
}

export function desligarPush(id: string) {
  if (!permitePush) return Promise.resolve();
  return serializar(async () => {
    const deviceId = local.getItem(chave(id));
    if (!deviceId) return;
    let removido = false;
    try {
      const sub = await (await registroAtivo()).pushManager.getSubscription();
      removido = !sub || await sub.unsubscribe();
    } catch { /* Remova no servidor se o navegador estiver indisponível. */ }
    try {
      await chamar(id, { action: "disable", deviceId });
    } catch (erro) {
      if (!removido) throw erro;
    }
    local.removeItem(chave(id));
    window.dispatchEvent(new Event(eventoPush));
  });
}

export async function testarPush(id: string) {
  const deviceId = local.getItem(chave(id));
  if (!deviceId || !avisosAtivos(id)) throw new Error("Sem inscrição");
  await chamar(id, {action:"test", deviceId});
}

export function atualizarTimerPush(id: string, timerId: string | null, paused: boolean, inicio: number, pausas: number) {
  return serializar(async () => {
    const deviceId = local.getItem(chave(id));
    if (!deviceId || !avisosAtivos(id)) return;
    const remaining = Math.max(0, Math.min(3600, 3600 + pausas - Math.floor((Date.now() - inicio) / 1000)));
    await chamar(id, {action:"timer", deviceId, timerId, paused, remaining});
  });
}
