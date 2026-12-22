import type { InformarProgresso } from "./progressoMaterial";
import { supabase, SUPABASE_PUBLIC_URL } from "../lib/supabase";
import { criarUrlApi } from "../config/api";

export const R2_OFICIAL = SUPABASE_PUBLIC_URL === "https://kibnmdwabpiwyprkrhvq.supabase.co";
export const R2_LIMITE_PDF = 5 * 1024 * 1024;
export async function requisitarR2(rota: string, init: RequestInit = {}) {
  if (!R2_OFICIAL) throw new Error("R2 não disponível neste ambiente.");
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) throw new Error("Entre novamente para acessar o material.");
  const headers = new Headers(init.headers);
  headers.set("Authorization", "Bearer " + data.session.access_token);
  const resposta=await fetch(criarUrlApi("/api/storage-r2"+rota),{...init,headers,cache:"no-store",redirect:"error"});
  if (!resposta.ok) {
    const erro = await resposta.json().catch(() => null) as {erro?:unknown}|null;
    throw new Error(typeof erro?.erro === "string" ? erro.erro : "Armazenamento R2 indisponível.");
  }
  return resposta;
}
export async function consultarUploadR2() {
  if (!R2_OFICIAL) return false;
  try {const r=await requisitarR2("/status", {signal:AbortSignal.timeout(12_000)});const dados=await r.json() as {uploadAtivo?:boolean};return dados.uploadAtivo===true;} catch {return false;}
}
export async function enviarPdfR2(arquivo: File, meta: Record<string,unknown>, informar?: InformarProgresso): Promise<unknown> {
  if (arquivo.size>R2_LIMITE_PDF || !/\.pdf$/i.test(arquivo.name)) throw new Error("R2: somente PDF de até 5 MiB.");
  const base64 = await new Promise<string>((resolve,reject)=>{
    const leitor=new FileReader();
    leitor.onprogress = ({loaded, total}) => {
      if (total > 0) informar?.({ percentual: 10 + Math.floor(15 * loaded / total), etapa: "Lendo PDF…" });
    };
    leitor.onerror=()=>reject(new Error("Não foi possível ler o PDF."));
    leitor.onload=()=>{const s=String(leitor.result); const i=s.indexOf(","); if(i<0)reject(new Error("PDF inválido."));else resolve(s.slice(i+1));};
    leitor.readAsDataURL(arquivo);
  });
  // O R2 envia e verifica o PDF em uma operação única. O servidor não
  // expõe progresso intermediário. Não simular bytes nem repetir o POST.
  informar?.({ percentual: 25, etapa: "Enviando e verificando PDF…" });
  const resposta = await requisitarR2("/arquivos", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({base64,meta:{...meta,nomeArquivo:arquivo.name}}),
    signal: AbortSignal.timeout(180_000),
  });
  informar?.({ percentual: 90, etapa: "Conferindo o registro na biblioteca…" });
  const dados=await resposta.json() as {material?:unknown};
  if(!dados.material)throw new Error("Envio não confirmado. Atualize a lista de materiais.");
  return dados.material;
}
export async function baixarPdfR2(id: string) {
  const resposta=await requisitarR2("/arquivos/"+encodeURIComponent(id));
  return resposta.blob();
}
export async function excluirPdfR2(id: string) {await requisitarR2("/arquivos/"+encodeURIComponent(id),{method:"DELETE"});}
