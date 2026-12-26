import { setTimeout as esperar } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const URL_SAUDE = "https://pmpe-study-pro-api.onrender.com/api/saude";
const transitorios = new Set([408, 425, 429, 500, 502, 503, 504]);

function pausaSolicitada(valor, agora) {
  if (!valor) return 0;
  if (/^\d+$/.test(valor)) return Number(valor) * 1000;
  const data = Date.parse(valor);
  return Number.isFinite(data) ? Math.max(0, data - agora) : 0;
}

export async function verificarSaude({
  requisitar = fetch, aguardar = esperar, agora = Date.now, avisar = console.warn,
} = {}) {
  const fim = agora() + 150_000;
  let motivo = "sem resposta";
  for (let rodada = 0; rodada < 4; rodada++) {
    const restante = fim - agora();
    if (restante <= 0) break;
    let resposta;
    try {
      resposta = await requisitar(URL_SAUDE, {
        signal: AbortSignal.timeout(Math.min(45_000, restante)),
        redirect: "error", headers: { Accept: "application/json" },
      });
      if (resposta.ok) {
        const corpo = await resposta.json();
        if (corpo?.ok === true) return rodada + 1;
        motivo = "resposta sem confirmação de saúde";
      } else {
        motivo = "HTTP " + resposta.status;
        await resposta.body?.cancel();
      }
    } catch {
      motivo = resposta?.ok ? "resposta incompleta ou inválida" : "falha de rede ou tempo esgotado";
    }
    if (resposta && !resposta.ok && !transitorios.has(resposta.status)) break;
    if (rodada === 3) break;
    const pausa = Math.max(10_000 * 2 ** rodada, pausaSolicitada(resposta?.headers.get("Retry-After"), agora()));
    if (agora() + pausa >= fim) break;
    avisar("Tentativa " + (rodada + 1) + " com " + motivo + ". Nova consulta em " + Math.ceil(pausa / 1000) + " s.");
    await aguardar(pausa);
  }
  throw new Error("API sem confirmação de saúde (" + motivo + ").");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const tentativas = await verificarSaude();
  console.log("Saúde da API confirmada na tentativa " + tentativas + ".");
}
