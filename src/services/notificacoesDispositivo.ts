import { armazenamentoLocalDaConta as local } from "./armazenamentoConta";

export const eventoPreferencia = "study-pro:preferencia-notificacoes";
const chave = (id: string) => `pmpe:${id}:avisos-dispositivo`;

export function permissaoDispositivo() {
  if (!window.isSecureContext) return "inseguro";
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (ios && !(navigator as Navigator & { standalone?: boolean }).standalone &&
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

// Apenas avisos genéricos na tela bloqueada. Os detalhes ficam na área autenticada.
export async function enviarAviso(id: string, teste = false) {
  if (!avisosAtivos(id)) return false;
  const opcoes = {
    body: teste ? "Teste de notificações concluído." : "Você tem novos avisos na central de notificações.",
    icon: "/assets/study-pro-192-v7.png",
    tag: teste ? "study-pro-teste" : "study-pro-central",
  };
  const registro = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
  if (!avisosAtivos(id)) return false;
  if (registro?.active && typeof registro.showNotification === "function") {
    await registro.showNotification("Study Pro", opcoes);
  } else {
    // Navegadores de computador sem registro ativo.
    const aviso = new Notification("Study Pro", opcoes);
    aviso.onclick = () => {
      aviso.close();
      window.focus();
      window.dispatchEvent(new Event("pmpe:notificacoes:abrir"));
    };
  }
  return true;
}
