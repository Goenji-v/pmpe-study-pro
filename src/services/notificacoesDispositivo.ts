import { armazenamentoLocalDaConta as local } from "./armazenamentoConta";

export const eventoPreferencia = "study-pro:preferencia-notificacoes";
const chave = (id: string) => `pmpe:${id}:avisos-dispositivo`;

function dispositivoAppleMovel() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export function dispositivoMovel() {
  return dispositivoAppleMovel() || /Android|Mobi/i.test(navigator.userAgent);
}

export function permissaoDispositivo() {
  if (!window.isSecureContext) return "inseguro";
  if (dispositivoAppleMovel() && !(navigator as Navigator & { standalone?: boolean }).standalone &&
      !window.matchMedia("(display-mode: standalone)").matches) return "instalar";
  if (typeof Notification === "undefined" || typeof Notification.requestPermission !== "function")
    return "indisponivel";
  return Notification.permission;
}

export function preferenciaDispositivo(id: string) {
  return local.getItem(chave(id));
}

export function salvarPreferencia(id: string, valor: "ativo" | "pausado") {
  local.setItem(chave(id), valor);
  if (preferenciaDispositivo(id) !== valor) throw new Error("Preferência indisponível");
  window.dispatchEvent(new Event(eventoPreferencia));
}

export function avisosAtivos(id: string) {
  return permissaoDispositivo() === "granted" && preferenciaDispositivo(id) === "ativo";
}

type ResultadoAviso = "exibido" | "aceito" | "sem-confirmacao" | "inativo";

function peloNavegador(opcoes: NotificationOptions): Promise<ResultadoAviso> {
  return new Promise((resolve, reject) => {
    const aviso = new Notification("Study Pro", opcoes);
    const limite = window.setTimeout(() => concluir("sem-confirmacao"), 4000);
    function concluir(resultado: "exibido" | "sem-confirmacao" | "erro") {
      window.clearTimeout(limite);
      aviso.onshow = null;
      aviso.onerror = null;
      if (resultado === "erro") reject(new Error("O navegador recusou o aviso."));
      else resolve(resultado);
    }
    aviso.onshow = () => concluir("exibido");
    aviso.onerror = () => concluir("erro");
    aviso.onclick = () => {
      aviso.close();
      window.focus();
      window.dispatchEvent(new Event("pmpe:notificacoes:abrir"));
    };
  });
}

async function peloServico(id: string, opcoes: NotificationOptions): Promise<ResultadoAviso> {
  const servico = navigator.serviceWorker;
  if (!servico) throw new Error("Serviço de notificações indisponível.");
  let expirou = false;
  let timer: number | undefined;
  const limite = new Promise<ResultadoAviso>(resolve => {
    timer = window.setTimeout(() => {
      expirou = true;
      resolve("sem-confirmacao");
    }, 5000);
  });
  async function mostrar(): Promise<ResultadoAviso> {
    const atual = await servico.getRegistration();
    const registro = atual?.active ? atual : await servico.ready;
    if (expirou || !avisosAtivos(id)) return "inativo";
    await registro.showNotification("Study Pro", opcoes);
    return "aceito";
  }
  try {
    return await Promise.race([mostrar(), limite]);
  } finally {
    window.clearTimeout(timer);
  }
}

// Cada teste precisa de um novo alerta. Apenas os avisos da central são agrupados.
export async function enviarAviso(id: string, teste = false, alternativo = false): Promise<ResultadoAviso> {
  if (!avisosAtivos(id)) return "inativo";
  const opcoes = {
    body: teste ? "Teste de notificações do Study Pro." : "Você tem novos avisos na central de notificações.",
    icon: "/assets/study-pro-192-v7.png",
    ...(teste ? {} : { tag: "study-pro-central", renotify: true }),
  };
  if (dispositivoMovel() || alternativo) return peloServico(id, opcoes);
  try {
    // No computador, o pedido começa no clique, mesmo com um service worker ativo.
    return await peloNavegador(opcoes);
  } catch {
    // Erro explícito permite outra tentativa. Silêncio pode ser o modo Não incomodar.
    return peloServico(id, opcoes);
  }
}
