import { useEffect, useState } from "react";
import { X } from "lucide-react";
import "./PWAInstallPrompt.css";

type ResultadoInstalacao = {
  outcome: "accepted" | "dismissed";
  platform: string;
};

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<ResultadoInstalacao>;
};

const CHAVE_DISPENSADO = "studio-pro:pwa-prompt-dispensado";
const SETE_DIAS = 7 * 24 * 60 * 60 * 1000;
const ATRASO_EXIBICAO_MS = 12_000;

function estaEmModoAplicativo() {
  const navegador = navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    navegador.standalone === true
  );
}

function foiDispensadoRecentemente() {
  try {
    const quando = Number(localStorage.getItem(CHAVE_DISPENSADO));
    return quando > 0 && Date.now() - quando < SETE_DIAS;
  } catch {
    return false;
  }
}

export default function PWAInstallPrompt() {
  const [eventoInstalacao, setEventoInstalacao] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [mostrarIOS, setMostrarIOS] = useState(false);
  const [mostrarAjudaIOS, setMostrarAjudaIOS] = useState(false);
  const [prontoParaMostrar, setProntoParaMostrar] = useState(false);
  const [dispensado, setDispensado] = useState(foiDispensadoRecentemente);

  useEffect(() => {
    const timer = window.setTimeout(
      () => setProntoParaMostrar(true),
      ATRASO_EXIBICAO_MS
    );

    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (estaEmModoAplicativo()) return;

    const ehIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (ehIOS) {
      if (dispensado) return;
      const timer = window.setTimeout(() => setMostrarIOS(true), 1800);
      return () => window.clearTimeout(timer);
    }

    function aoPoderInstalar(evento: Event) {
      evento.preventDefault();
      if (!dispensado) setEventoInstalacao(evento as BeforeInstallPromptEvent);
    }

    function aoInstalar() {
      setEventoInstalacao(null);
      setMostrarIOS(false);
      try {
        localStorage.removeItem(CHAVE_DISPENSADO);
      } catch {
        // O navegador pode bloquear o armazenamento local.
      }
    }

    window.addEventListener("beforeinstallprompt", aoPoderInstalar);
    window.addEventListener("appinstalled", aoInstalar);

    return () => {
      window.removeEventListener("beforeinstallprompt", aoPoderInstalar);
      window.removeEventListener("appinstalled", aoInstalar);
    };
  }, [dispensado]);

  function dispensar() {
    setDispensado(true);
    setEventoInstalacao(null);
    setMostrarIOS(false);
    try {
      localStorage.setItem(CHAVE_DISPENSADO, String(Date.now()));
    } catch {
      // Ainda é possível fechar o aviso nesta página sem armazenamento.
    }
  }

  async function instalar() {
    if (!eventoInstalacao) return;

    await eventoInstalacao.prompt();
    const escolha = await eventoInstalacao.userChoice;

    if (escolha.outcome === "accepted") {
      setEventoInstalacao(null);
      return;
    }

    dispensar();
  }

  if (
    dispensado || !prontoParaMostrar ||
    (!eventoInstalacao && !mostrarIOS)
  ) {
    return null;
  }

  return (
    <aside className="pwa-install" role="dialog" aria-label="Instalar Studio Pro">
      <img
        src="/assets/study-pro-sp-v7.png"
        alt=""
        aria-hidden="true"
        className="pwa-install-logo"
      />

      <div className="pwa-install-conteudo">
        <strong>Instalar Studio Pro</strong>

        {mostrarIOS ? (
          <>
            <span>Use o Studio Pro como um aplicativo na tela inicial.</span>
            {mostrarAjudaIOS && (
              <small>
                No Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”.
              </small>
            )}
          </>
        ) : (
          <span>Abra mais rápido pelo ícone do aplicativo no seu dispositivo.</span>
        )}
      </div>

      {mostrarIOS ? (
        <button
          type="button"
          className="pwa-install-acao"
          onClick={() => setMostrarAjudaIOS((atual) => !atual)}
        >
          {mostrarAjudaIOS ? "Entendi" : "Como instalar"}
        </button>
      ) : (
        <button
          type="button"
          className="pwa-install-acao"
          onClick={() => void instalar()}
        >
          Instalar
        </button>
      )}
      <button
        type="button"
        className="pwa-install-fechar"
        aria-label="Fechar aviso de instalação"
        title="Fechar aviso de instalação"
        onClick={dispensar}
      >
        <X size={24} strokeWidth={2.25} aria-hidden="true" />
      </button>
    </aside>
  );
}
