import { createHash, createHmac } from "node:crypto";

type Env = Record<string, string | undefined>;
const SHA_EMPTY = createHash("sha256").update("").digest("hex");
export const LIMITE_ALUNO_BYTES = 1_000_000_000;
export const LIMITE_R2_BYTES = 9_000_000_000;
export const LIMITE_ARQUIVO_BYTES = 50 * 1024 * 1024;

// Política inicial, ainda não vinculada ao upload. A reserva de espaço
// deverá ser transacional no banco antes de habilitar escritas.
export function avaliarCota(aluno: number, total: number, arquivo: number) {
  if (![aluno, total, arquivo].every(n => Number.isSafeInteger(n) && n >= 0) ||
      arquivo === 0 || arquivo > LIMITE_ARQUIVO_BYTES) return "arquivo_invalido";
  if (aluno > LIMITE_ALUNO_BYTES - arquivo) return "cota_aluno";
  if (total > LIMITE_R2_BYTES - arquivo) return "cota_global";
  return "permitido";
}

export function prepararDiagnosticoR2(env: Env, agora = new Date()) {
  // Fail closed: somente o serviço e o bucket exclusivos da prévia.
  if (env.RENDER_SERVICE_ID !== "srv-damnctou01pc7389opcg" ||
      env.RENDER_GIT_BRANCH !== "preview/fsrs-revisoes-20261123") return null;
  const endpoint = env.R2_ENDPOINT?.trim() ?? "";
  const access = env.R2_ACCESS_KEY_ID?.trim() ?? "";
  const secret = env.R2_SECRET_ACCESS_KEY?.trim() ?? "";
  if (!/^https:\/\/[a-f0-9]{32}\.r2\.cloudflarestorage\.com\/?$/.test(endpoint) ||
      !/^[a-f0-9]{32}$/i.test(access) || !/^[a-f0-9]{64}$/i.test(secret) ||
      env.R2_BUCKET !== "estude-pro-staging") return null;
  const url = new URL("/estude-pro-staging", endpoint);
  const date = agora.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const day = date.slice(0, 8);
  const scope = `${day}/auto/s3/aws4_request`;
  const signed = "host;x-amz-content-sha256;x-amz-date";
  const canonical = ["HEAD", url.pathname, "", `host:${url.host}\nx-amz-content-sha256:${SHA_EMPTY}\nx-amz-date:${date}\n`, signed, SHA_EMPTY].join("\n");
  const digest = createHash("sha256").update(canonical).digest("hex");
  const stringToSign = ["AWS4-HMAC-SHA256", date, scope, digest].join("\n");
  const hmac = (key: string | Buffer, value: string) => createHmac("sha256", key).update(value).digest();
  const signingKey = hmac(hmac(hmac(hmac("AWS4" + secret, day), "auto"), "s3"), "aws4_request");
  const signature = hmac(signingKey, stringToSign).toString("hex");
  return { url: url.href, headers: {
    "x-amz-content-sha256": SHA_EMPTY,
    "x-amz-date": date,
    Authorization: `AWS4-HMAC-SHA256 Credential=${access}/${scope}, SignedHeaders=${signed}, Signature=${signature}`,
  }};
}

export async function diagnosticarR2(env: Env, enviar: typeof fetch = fetch): Promise<"nao_configurado" | "conectado" | "indisponivel"> {
  const req = prepararDiagnosticoR2(env);
  if (!req) return "nao_configurado";
  try {
    const resposta = await enviar(req.url, { method: "HEAD", headers: req.headers, redirect: "error", signal: AbortSignal.timeout(8000) });
    return resposta.ok ? "conectado" : "indisponivel";
  } catch {
    return "indisponivel";
  }
}
