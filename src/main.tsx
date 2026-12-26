import React from "react";
import ReactDOM from "react-dom/client";

import App from "./App";
import { ativarMaiusculas } from "./utils/maiusculas";
import { AppErrorBoundary } from "./components/AppErrorBoundary";
import { capturarErroFrontend } from "./lib/sentry";
import {
  ehErroChunkDinamico,
  limparMarcadorRecuperacaoChunkDaUrl,
  tentarRecarregarChunkObsoletoUmaVez,
} from "./utils/erroChunkDinamico";

import { deveAdiarAtualizacaoAutomatica } from "./utils/atualizacaoSegura";

import "./global.css";
import "./estilos/telas-study-pro.css";

declare const __APP_VERSION__: string;

limparMarcadorRecuperacaoChunkDaUrl();

const CHAVE_RECARGA_VERSAO = "study-pro:version-reload";
const INTERVALO_VERIFICACAO_VERSAO_MS = 60_000;
let verificandoVersao = false;
let ultimaVerificacaoVersao = 0;

async function verificarNovaVersao() {
  if (!import.meta.env.PROD || __APP_VERSION__ === "local") return;
  if (verificandoVersao || Date.now() - ultimaVerificacaoVersao < 15_000) return;
  verificandoVersao = true;
  ultimaVerificacaoVersao = Date.now();

  try {
    const resposta = await fetch(
      `/version.json?t=${Date.now()}`,
      {
        cache: "no-store",
        headers: {
          "Cache-Control": "no-cache",
        },
      }
    );

    if (!resposta.ok) return;

    const dados = (await resposta.json()) as {
      version?: unknown;
    };
    const publicada =
      typeof dados.version === "string"
        ? dados.version
        : "";

    if (!publicada || publicada === __APP_VERSION__) {
      sessionStorage.removeItem(CHAVE_RECARGA_VERSAO);
      return;
    }

    if (deveAdiarAtualizacaoAutomatica(window.location.pathname)) {
      // Não recarregue prova ou redação durante a atividade.
      return;
    }

    const assinatura =
      `${__APP_VERSION__}->${publicada}`;
    if (
      sessionStorage.getItem(CHAVE_RECARGA_VERSAO) ===
      assinatura
    ) {
      return;
    }

    sessionStorage.setItem(
      CHAVE_RECARGA_VERSAO,
      assinatura
    );
    // Não derrubar uma sessão aberta por uma atualização rotineira.
    // A próxima abertura normal da página recebe a versão publicada.
    window.dispatchEvent(new CustomEvent("study-pro:nova-versao-disponivel", { detail: { version: publicada } }));
  } catch {
    // Sem conexão ou endpoint indisponível: mantém a versão atual.
  } finally {
    verificandoVersao = false;
  }
}

function tentarRecuperarAssetAntigo(valor: unknown) {
  return ehErroChunkDinamico(valor) &&
    !deveAdiarAtualizacaoAutomatica(window.location.pathname) &&
    tentarRecarregarChunkObsoletoUmaVez();
}

window.addEventListener(
  "error",
  (evento) => {
    const erro = evento instanceof ErrorEvent
      ? evento.error || evento.message || evento.filename
      : evento;
    if (tentarRecuperarAssetAntigo(erro)) {
      evento.preventDefault();
      return;
    }

    capturarErroFrontend(erro, {
      area: "window-error",
    });
  },
  true
);

window.addEventListener("unhandledrejection", (evento) => {
  if (tentarRecuperarAssetAntigo(evento.reason)) {
    evento.preventDefault();
    return;
  }

  capturarErroFrontend(evento.reason, {
    area: "unhandled-rejection",
  });
});

if (import.meta.env.PROD) {
  window.addEventListener("load", () => {
    void verificarNovaVersao();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      void verificarNovaVersao();
    }
  });

  window.setInterval(() => {
    if (document.visibilityState === "visible") {
      void verificarNovaVersao();
    }
  }, INTERVALO_VERIFICACAO_VERSAO_MS);
}

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/service-worker.js", { scope: "/" })
      .catch((erro) => {
        console.warn("Não foi possível registrar o modo aplicativo do Studio Pro.", erro);
      });
  });
}

ativarMaiusculas();

ReactDOM.createRoot(
  document.getElementById("root")!
).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </React.StrictMode>
);
import "./styles/identity-preview.css";
