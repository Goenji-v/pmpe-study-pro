import { lazy, Suspense, useEffect, useState } from "react";

const QuestaoIABridge = lazy(
  () => import("../QuestaoIABridge/QuestaoIABridge")
);
const EconomiaGamificacaoBridge = lazy(
  () => import("../EconomiaGamificacaoBridge/EconomiaGamificacaoBridge")
);
const BetaFeedback = lazy(
  () => import("../BetaFeedback/BetaFeedback")
);
const NotificationCenter = lazy(
  () => import("../NotificationCenter/NotificationCenter")
);
type JanelaComIdle = Window & {
  requestIdleCallback?: (
    callback: () => void,
    options?: { timeout: number }
  ) => number;
  cancelIdleCallback?: (id: number) => void;
};

export default function DeferredAppExtras() {
  const [ativo, setAtivo] = useState(false);
  const [aberto, setAberto] = useState(false);

  // Preserve o primeiro toque no sino, mesmo enquanto o painel ainda está baixando.
  useEffect(() => {
    const abrir = () => setAberto(true);
    const receber = (evento: MessageEvent) => {
      if (evento.data === "study-pro:abrir-central") abrir();
    };
    window.addEventListener("pmpe:notificacoes:abrir", abrir);
    navigator.serviceWorker?.addEventListener("message", receber);
    return () => {
      window.removeEventListener("pmpe:notificacoes:abrir", abrir);
      navigator.serviceWorker?.removeEventListener("message", receber);
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const janela = window as JanelaComIdle;

    if (janela.requestIdleCallback) {
      const id = janela.requestIdleCallback(
        () => setAtivo(true),
        { timeout: 1000 }
      );

      return () => janela.cancelIdleCallback?.(id);
    }

    const timer = window.setTimeout(() => setAtivo(true), 350);
    return () => window.clearTimeout(timer);
  }, []);

  if (!ativo && !aberto) return null;

  return (
    <Suspense fallback={null}>
      <QuestaoIABridge />
      <EconomiaGamificacaoBridge />
      <BetaFeedback />
      <NotificationCenter aberto={aberto} setAberto={setAberto} />
    </Suspense>
  );
}
