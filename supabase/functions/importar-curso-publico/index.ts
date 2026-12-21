import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { parseHTML } from "npm:linkedom@0.18.13";
import { extrairEstruturaDocumento } from "./extrairEstrutura.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return resposta({ error: "Método não permitido." }, 405);

  try {
    const authorization = req.headers.get("Authorization") || "";
    if (!authorization) return resposta({ error: "Sessão não autenticada." }, 401);

    const autorizado = await podeGerenciarCurso(authorization);
    if (!autorizado) return resposta({ error: "Sua conta não tem acesso à gestão de cursos de parceiro." }, 403);

    const corpo = await req.json().catch(() => ({}));
    const urlTexto = typeof corpo?.url === "string" ? corpo.url.trim() : "";
    const inicial = validarUrlPublica(urlTexto);
    const { html, urlFinal } = await buscarHtmlSeguro(inicial);
    const rascunho = extrairEstrutura(html, urlFinal);
    return resposta({ rascunho });
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : "Não foi possível ler a página do curso.";
    return resposta({ error: mensagem }, 400);
  }
});

async function podeGerenciarCurso(authorization: string) {
  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  if (!supabaseUrl || !anonKey) return false;
  const retorno = await fetch(`${supabaseUrl}/rest/v1/rpc/painel_cursos_meu_parceiro`, {
    method: "POST",
    headers: {
      apikey: anonKey,
      Authorization: authorization,
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  if (!retorno.ok) return false;
  const dados = await retorno.json().catch(() => null);
  return !!dados?.parceiro_id;
}

function validarUrlPublica(valor: string) {
  let url: URL;
  try { url = new URL(valor); } catch { throw new Error("Informe um endereço HTTPS válido."); }
  if (url.protocol !== "https:") throw new Error("Por segurança, a importação automática aceita somente endereços HTTPS.");
  const permitidos = (Deno.env.get("COURSE_IMPORT_ALLOWED_HOSTS") || "")
    .split(",").map((host) => host.trim().toLowerCase()).filter(Boolean);
  if (url.username || url.password || (url.port && url.port !== "443")) {
    throw new Error("Use um endereço HTTPS sem credenciais e na porta padrão.");
  }
  // Exact, operator-controlled origins only. No wildcards or user-managed hosts.
  if (!permitidos.includes(url.hostname.toLowerCase())) {
    throw new Error("Este domínio não está autorizado para importação automática. Use a importação por arquivo ou o capturador.");
  }
  if (hostBloqueado(url.hostname)) throw new Error("Esse endereço não pode ser acessado pelo importador.");
  return url;
}

function hostBloqueado(host: string) {
  const h = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (h.includes(":")) return true; // Reject all IPv6 literals, including mapped IPv4.
  if (/^[0-9.]+$/.test(h)) return true; // Only trusted DNS names are supported.
  if (h === "localhost" || h.endsWith(".localhost") || h === "0.0.0.0" || h === "::1") return true;
  if (/^127\./.test(h) || /^10\./.test(h) || /^169\.254\./.test(h) || /^192\.168\./.test(h)) return true;
  const partes = h.split(".").map(Number);
  if (partes.length === 4 && partes.every(Number.isFinite)) {
    if (partes[0] === 172 && partes[1] >= 16 && partes[1] <= 31) return true;
    if (partes[0] === 100 && partes[1] >= 64 && partes[1] <= 127) return true;
  }
  if (h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80:")) return true;
  return false;
}

async function buscarHtmlSeguro(inicial: URL) {
  let atual = inicial;
  for (let salto = 0; salto < 5; salto += 1) {
    if (hostBloqueado(atual.hostname)) throw new Error("O endereço redirecionou para uma rede não permitida.");
    const controlador = new AbortController();
    const timeout = setTimeout(() => controlador.abort(), 12000);
    let retorno: Response;
    try {
      retorno = await fetch(atual, {
        redirect: "manual",
        signal: controlador.signal,
        headers: {
          "User-Agent": "StudyPro-CourseImporter/1.0",
          Accept: "text/html,application/xhtml+xml",
        },
      });
    } catch (erro) {
      clearTimeout(timeout);
      throw erro;
    }

    try {
    if ([301, 302, 303, 307, 308].includes(retorno.status)) {
      const local = retorno.headers.get("location");
      if (!local) throw new Error("A página redirecionou sem informar o destino.");
      atual = validarUrlPublica(new URL(local, atual).href);
      continue;
    }

    if (!retorno.ok) throw new Error(`A plataforma respondeu com erro ${retorno.status}. Se exigir login, use o script de captura.`);
    const tipo = (retorno.headers.get("content-type") || "").toLowerCase();
    if (tipo && !tipo.includes("text/html") && !tipo.includes("application/xhtml")) {
      throw new Error("O endereço não parece ser uma página HTML de curso.");
    }
    const tamanho = Number(retorno.headers.get("content-length") || 0);
    if (tamanho > 2_500_000) throw new Error("A página é grande demais para a importação automática. Use o script de captura.");
    const leitor = retorno.body?.getReader();
    if (!leitor) throw new Error("A página não retornou conteúdo.");
    const decoder = new TextDecoder();
    let bytes = 0;
    let texto = "";
    while (true) {
      const { done, value } = await leitor.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 2_500_000) {
        await leitor.cancel();
        throw new Error("A página é grande demais para a importação automática. Use o script de captura.");
      }
      texto += decoder.decode(value, { stream: true });
    }
    texto += decoder.decode();
    return { html: texto, urlFinal: atual };
    } finally {
      clearTimeout(timeout);
      controlador.abort();
    }
  }
  throw new Error("A página redirecionou muitas vezes.");
}

function extrairEstrutura(htmlOriginal: string, origem: URL) {
  const { document } = parseHTML(htmlOriginal);
  return extrairEstruturaDocumento(document, origem, hostBloqueado);
}

function resposta(corpo: unknown, status = 200) {
  return new Response(JSON.stringify(corpo), { status, headers: cors });
}
