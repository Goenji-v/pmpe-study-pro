import { createHash, createHmac, randomUUID } from "node:crypto";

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

function prepararRequisicaoR2(env: Env, method: "HEAD" | "PUT" | "GET" | "DELETE", key: string | null, body: Uint8Array | undefined, agora = new Date()) {
  // Fail closed: exact production service, branch, project and bucket.
  const official = env.RENDER_SERVICE_ID === "srv-d9k7cpjm8hqs73brak60" &&
      env.RENDER_GIT_BRANCH === "main" && env.R2_OFFICIAL_ENABLED === "true" &&
      env.SUPABASE_URL === "https://kibnmdwabpiwyprkrhvq.supabase.co";
  const staging = env.RENDER_SERVICE_ID === "srv-damnctou01pc7389opcg" &&
      env.RENDER_GIT_BRANCH === "preview/fsrs-revisoes-20261123";
  if (!official && !staging) return null;
  const bucket = official ? "estude-pro-oficial" : "estude-pro-staging";
  const endpoint = env.R2_ENDPOINT?.trim() ?? "";
  const access = env.R2_ACCESS_KEY_ID?.trim() ?? "";
  const secret = env.R2_SECRET_ACCESS_KEY?.trim() ?? "";
  if (!/^https:\/\/[a-f0-9]{32}\.r2\.cloudflarestorage\.com\/?$/.test(endpoint) ||
      !/^[a-f0-9]{32}$/i.test(access) || !/^[a-f0-9]{64}$/i.test(secret) ||
      env.R2_BUCKET !== bucket) return null;
  if (key !== null && !/^(?:materiais\/[a-f0-9-]{36}\/[a-f0-9-]{36}|__diagnostico\/[a-f0-9-]{36})$/.test(key)) return null;
  if (key === null && method !== "HEAD") return null;
  if (method === "PUT" && (!body || !body.byteLength || body.byteLength > LIMITE_ARQUIVO_BYTES)) return null;
  const url = new URL("/" + bucket + (key === null ? "" : "/" + key), endpoint);
  const date = agora.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const day = date.slice(0, 8);
  const scope = `${day}/auto/s3/aws4_request`;
  const hash = body ? createHash("sha256").update(body).digest("hex") : SHA_EMPTY;
  const headers: Record<string, string> = {"host":url.host,"x-amz-content-sha256":hash,"x-amz-date":date};
  if (method === "PUT") { headers["content-type"] = "application/octet-stream"; headers["if-none-match"] = "*"; }
  const names = Object.keys(headers).sort();
  const signed = names.join(";");
  const canonical = [method, url.pathname, "", names.map(name => `${name}:${headers[name]}\n`).join(""), signed, hash].join("\n");
  const digest = createHash("sha256").update(canonical).digest("hex");
  const stringToSign = ["AWS4-HMAC-SHA256", date, scope, digest].join("\n");
  const hmac = (key: string | Buffer, value: string) => createHmac("sha256", key).update(value).digest();
  const signingKey = hmac(hmac(hmac(hmac("AWS4" + secret, day), "auto"), "s3"), "aws4_request");
  const signature = hmac(signingKey, stringToSign).toString("hex");
  return { url: url.href, headers: {
    ...Object.fromEntries(Object.entries(headers).filter(([name]) => name !== "host")),
    Authorization: `AWS4-HMAC-SHA256 Credential=${access}/${scope}, SignedHeaders=${signed}, Signature=${signature}`,
  }};
}

export function prepararDiagnosticoR2(env: Env, agora = new Date()) {
  return prepararRequisicaoR2(env, "HEAD", null, undefined, agora);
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

type ResultadoPiloto = "desativado" | "nao_configurado" | "validado" | "falha" | "limpeza_pendente";

// Exercita o transporte real sem tocar em documentos de estudantes.
// Só usa uma chave inédita por execução. Não apaga se o PUT não foi
// reconhecido como nosso; em caso ambíguo sinaliza para reconciliação.
export async function validarCicloR2(env: Env, enviar: typeof fetch = fetch): Promise<ResultadoPiloto> {
  if (env.R2_SMOKE_TEST !== "true") return "desativado";
  if (!prepararDiagnosticoR2(env)) return "nao_configurado";
  const key = "__diagnostico/" + randomUUID();
  const bytes = Buffer.from("Estude Pro: teste sintético " + randomUUID(), "utf8");
  const executar = async (method: "PUT" | "GET" | "HEAD" | "DELETE") => {
    const payload = method === "PUT" ? bytes : undefined;
    const req = prepararRequisicaoR2(env, method, key, payload);
    if (!req) throw new Error("Configuração R2 inválida");
    return enviar(req.url, { method, headers: req.headers, body: payload ? new Uint8Array(payload) : undefined, redirect: "error", signal: AbortSignal.timeout(8000) });
  };
  let uploaded = false;
  let valid = false;
  try {
    const put = await executar("PUT");
    if (!put.ok) return put.status >= 500 ? "limpeza_pendente" : "falha";
    uploaded = true;
    const get = await executar("GET");
    if (get.ok && get.headers.get("content-length") === String(bytes.length)) {
      const received = Buffer.from(await get.arrayBuffer());
      valid = received.equals(bytes);
    } else if (get.body) {
      await get.body.cancel();
    }
  } catch {
    if (!uploaded) return "limpeza_pendente";
  }
  if (!uploaded) return "falha";
  try {
    const del = await executar("DELETE");
    if (!del.ok) return "limpeza_pendente";
    const check = await executar("HEAD");
    if (check.status !== 404) return "limpeza_pendente";
  } catch {
    return "limpeza_pendente";
  }
  return valid ? "validado" : "falha";
}

export async function requisicaoMaterialR2(env: Env, method: "PUT" | "GET" | "HEAD" | "DELETE", userId: string, id: string, bytes?: Uint8Array, enviar: typeof fetch = fetch) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  if (!uuid.test(userId) || !uuid.test(id)) throw new Error("Identificador R2 inválido");
  const req = prepararRequisicaoR2(env, method, "materiais/" + userId + "/" + id, bytes);
  if (!req) throw new Error("Configuração R2 indisponível");
  return enviar(req.url, { method, headers: req.headers, body: bytes ? new Uint8Array(bytes) : undefined, redirect: "error", signal: AbortSignal.timeout(20000) });
}
