import { deveAdiarAtualizacaoAutomatica } from "./atualizacaoSegura";

const PADROES_CHUNK_DINAMICO = [
  "failed to fetch dynamically imported module",
  "importing a module script failed",
  "error loading dynamically imported module",
  "failed to load module script",
  "chunkloaderror",
  "loading chunk",
  "unable to preload css for",
  "failed to preload css",
  "failed to load stylesheet",
  "loading css chunk",
  "css chunk load failed",
];

const CHAVE_RELOAD_CHUNK = "study-pro:reload-chunk-dinamico";
const PARAMETRO_RELOAD_CHUNK = "__sp_refresh";
const JANELA_RELOAD_CHUNK_MS = 30_000;

export function ehErroChunkDinamico(erro: unknown) {
  const mensagem =
    erro instanceof Error
      ? `${erro.name} ${erro.message}`
      : typeof erro === "string"
        ? erro
        : erro && typeof erro === "object" && "message" in erro
          ? String((erro as { message?: unknown }).message || "")
          : "";

  const normalizada = mensagem.toLowerCase();
  return PADROES_CHUNK_DINAMICO.some((padrao) => normalizada.includes(padrao));
}

export function limparMarcadorRecuperacaoChunkDaUrl() {
  if (typeof window === "undefined") return;

  try {
    const atual = new URL(window.location.href);
    if (!atual.searchParams.has(PARAMETRO_RELOAD_CHUNK)) return;

    atual.searchParams.delete(PARAMETRO_RELOAD_CHUNK);
    const limpa = `${atual.pathname}${atual.search}${atual.hash}`;
    window.history.replaceState(window.history.state, "", limpa);
  } catch {
    // O marcador é apenas técnico; falhar ao limpá-lo não bloqueia o app.
  }
}

/** Navegação pedida pelo aluno: busca o documento atual, sem apagar armazenamento.
 * O limite de recargas automáticas não deve bloquear os botões de recuperação.
 * Rotas protegidas continuam bloqueadas apenas para a recuperação automática.
 */
export function navegarComVersaoAtual(rota?: "/login"): boolean {
  if (typeof window === "undefined") return false;
  try {
    const destino = new URL(rota ?? window.location.href, window.location.href);
    destino.searchParams.set(PARAMETRO_RELOAD_CHUNK, String(Date.now()));
    window.location.replace(destino.toString());
    return true;
  } catch {
    return false;
  }
}

export function tentarRecarregarChunkObsoletoUmaVez() {
  if (typeof window === "undefined" ||
      deveAdiarAtualizacaoAutomatica(window.location.pathname)) return false;

  try {
    const agora = Date.now();
    const ultimaTentativa = Number(
      window.sessionStorage.getItem(CHAVE_RELOAD_CHUNK) || "0"
    );

    if (
      Number.isFinite(ultimaTentativa) &&
      ultimaTentativa > 0 &&
      agora - ultimaTentativa < JANELA_RELOAD_CHUNK_MS
    ) {
      return false;
    }

    window.sessionStorage.setItem(CHAVE_RELOAD_CHUNK, String(agora));

    // Um endereço único evita repetir a árvore antiga de chunks.
    return navegarComVersaoAtual();
  } catch {
    return false;
  }
}
