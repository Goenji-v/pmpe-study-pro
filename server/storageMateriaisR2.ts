import { createHash, randomUUID } from "node:crypto";
import express, { type Request, type Response } from "express";
import { prepararDiagnosticoR2, requisicaoMaterialR2 } from "./storageEngine.ts";

type Env = Record<string, string | undefined>;
type Gateway = { status: string; bytes?: number; sha256?: string; material?: unknown };
const LIMITE = 5 * 1024 * 1024;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const hash = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

export function validarPdfPiloto(base64: unknown): Buffer | null {
  if (typeof base64 !== "string" || !base64.length || base64.length > Math.ceil(LIMITE/3)*4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64) || base64.length % 4) return null;
  const bytes = Buffer.from(base64, "base64");
  if (bytes.length < 8 || bytes.length > LIMITE || bytes.toString("base64") !== base64 || bytes.subarray(0,5).toString("ascii") !== "%PDF-") return null;
  return bytes;
}
export async function lerPdfVerificado(resposta: globalThis.Response, tamanho: number, digest: string): Promise<Buffer> {
  if (!resposta.ok || !Number.isSafeInteger(tamanho) || tamanho <= 0 || tamanho > LIMITE || !/^[a-f0-9]{64}$/.test(digest) || resposta.headers.get("content-length") !== String(tamanho) || !resposta.body) {
    await resposta.body?.cancel();
    throw new Error("Arquivo indisponível ou tamanho divergente");
  }
  const leitor = resposta.body.getReader();
  const partes: Buffer[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await leitor.read();
      if (done) break;
      total += value.byteLength;
      if (total > tamanho) throw new Error("Tamanho divergente");
      partes.push(Buffer.from(value));
    }
    const bytes = Buffer.concat(partes,total);
    if (total !== tamanho || hash(bytes) !== digest || bytes.subarray(0,5).toString("ascii") !== "%PDF-") throw new Error("Integridade divergente");
    return bytes;
  } finally {
    await leitor.cancel().catch(() => {});
    leitor.releaseLock();
  }
}

// Pilot does not declare the full backup ready. Restrict by verified JWT subject.
export function permitirUploadR2(env: Env, userId: string) {
  if (!uuid.test(userId)) return false;
  if (env.R2_BACKUP_READY === "true" && env.R2_UPLOAD_ENABLED === "true") return true;
  return env.R2_PILOT_ENABLED === "true" && uuid.test(env.R2_PILOT_USER_ID ?? "") && userId === env.R2_PILOT_USER_ID;
}

export function criarRouterMateriaisR2(env: Env, supabaseUrl: string, anonKey: string) {
  const router = express.Router();
  let ativos = 0;
  const ambienteOficial = supabaseUrl === "https://kibnmdwabpiwyprkrhvq.supabase.co" &&
    env.RENDER_SERVICE_ID === "srv-d9k7cpjm8hqs73brak60" && env.RENDER_GIT_BRANCH === "main";
  const pronto = () => ambienteOficial && Boolean(prepararDiagnosticoR2(env)) && /^[a-f0-9]{64}$/.test(env.R2_GATEWAY_SECRET ?? "");
  const uploadAtivo = (userId: string) => pronto() && permitirUploadR2(env,userId);
  const responder = (res: Response, status: number, erro: string) => res.status(status).json({ erro });
  const user = (res: Response) => String(res.locals.userId ?? "");
  async function gateway(req: Request, acao: string, id: string, bytes: number|null = null, sha: string|null = null, meta: Record<string, unknown>|null = null): Promise<Gateway> {
    const resposta = await fetch(supabaseUrl + "/rest/v1/rpc/storage_engine_gateway", {
      method:"POST",
      headers:{ apikey:anonKey, Authorization:req.get("authorization") ?? "", "Content-Type":"application/json" },
      body:JSON.stringify({p_secret:env.R2_GATEWAY_SECRET,p_acao:acao,p_id:id,p_bytes:bytes,p_sha:sha,p_meta:meta}),
      redirect:"error",signal:AbortSignal.timeout(12000)
    });
    if (!resposta.ok) { await resposta.body?.cancel(); throw new Error("Controle de armazenamento indisponível"); }
    const retorno: unknown = await resposta.json();
    if (!retorno || typeof retorno !== "object" || typeof (retorno as Gateway).status !== "string") throw new Error("Resposta de armazenamento inválida");
    return retorno as Gateway;
  }
  router.get("/status",(_req,res)=>{res.json({uploadAtivo:uploadAtivo(user(res)),limiteBytes:LIMITE});});
  router.use("/arquivos",(req,res,next)=>{
    if (!pronto() || (req.method === "POST" && !uploadAtivo(user(res)))) { responder(res,503,"Armazenamento R2 não liberado."); return; }
    if (!uuid.test(user(res))) { responder(res,401,"Sessão inválida."); return; }
    if (ativos >= 2) { responder(res,429,"Servidor ocupado. Tente novamente."); return; }
    ativos++;
    let liberado = false;
    const liberar = () => { if (!liberado) { liberado=true; ativos--; } };
    res.once("finish",liberar); res.once("close",liberar);
    next();
  });
  router.post("/arquivos",express.json({limit:"8mb"}),async (req,res)=>{
    const bytes=validarPdfPiloto(req.body?.base64);
    const entrada: unknown=req.body?.meta;
    if (!bytes || !entrada || typeof entrada !== "object" || Array.isArray(entrada)) {responder(res,400,"Envie um PDF válido de até 5 MiB.");return;}
    const campos=entrada as Record<string,unknown>;
    const meta: Record<string,unknown> = {};
    for(const campo of ["nome","materia","assunto","nomeArquivo","observacao","materiaId","modulo","moduloId","assuntoId"]) {
      const valor=campos[campo]; if(typeof valor === "string") meta[campo]=valor.trim().slice(0,campo==="observacao"?4000:220);
    }
    if (!meta.nome || !meta.materia || !meta.assunto || typeof meta.nomeArquivo !== "string" || !/\.pdf$/i.test(meta.nomeArquivo)) {responder(res,400,"Dados do material inválidos.");return;}
    const id=randomUUID(); const u=user(res); const sha=hash(bytes);
    try {
      const reserva=await gateway(req,"reservar",id,bytes.length);
      if (reserva.status!=="reservado") {responder(res,409,"Limite de armazenamento atingido ou reserva indisponível.");return;}
      const put=await requisicaoMaterialR2(env,"PUT",u,id,bytes);
      if (!put.ok) {await put.body?.cancel();throw new Error("Envio indisponível");}
      await put.body?.cancel();
      await lerPdfVerificado(await requisicaoMaterialR2(env,"GET",u,id),bytes.length,sha);
      const confirmado=await gateway(req,"confirmar",id,bytes.length,sha,meta);
      if (confirmado.status!=="confirmado" || !confirmado.material) throw new Error("Confirmação indisponível");
      res.status(201).json({material:confirmado.material});
    } catch {
      // Nunca repetir PUT automaticamente ou liberar bytes de uma operação ambígua.
      console.warn("[storage-engine] upload R2 não confirmado; revisar reserva " + id);
      responder(res,503,"Não foi possível confirmar o envio R2. Consulte os materiais antes de tentar novamente.");
    }
  });
  router.get("/arquivos/:id",async(req,res)=>{
    const id=String(req.params.id);
    if (!uuid.test(id)) {responder(res,400,"Material inválido.");return;}
    try {
      const acesso=await gateway(req,"ler",id);
      if(acesso.status!=="permitido"){responder(res,acesso.status==="limite_operacoes"?429:404,"Material indisponível.");return;}
      const bytes=await lerPdfVerificado(await requisicaoMaterialR2(env,"GET",user(res),id),Number(acesso.bytes),String(acesso.sha256));
      res.setHeader("Content-Type","application/pdf");
      res.setHeader("Content-Disposition",'attachment; filename="material.pdf"');
      res.setHeader("Content-Security-Policy","default-src 'none'; sandbox");
      res.send(bytes);
    } catch {responder(res,503,"Não foi possível verificar o PDF.");}
  });
  router.delete("/arquivos/:id",async(req,res)=>{
    if (env.R2_DELETE_ENABLED !== "true") {responder(res,403,"Exclusão R2 ainda não liberada.");return;}
    const id=String(req.params.id);
    if(!uuid.test(id)){responder(res,400,"Material inválido.");return;}
    try {
      const acesso=await gateway(req,"excluir",id);
      if(acesso.status!=="permitido"){responder(res,acesso.status==="limite_operacoes"?429:404,"Material indisponível.");return;}
      const del=await requisicaoMaterialR2(env,"DELETE",user(res),id);
      if(!del.ok){await del.body?.cancel();throw new Error("Exclusão não confirmada");}
      await del.body?.cancel();
      const check=await requisicaoMaterialR2(env,"HEAD",user(res),id);
      if(check.status!==404)throw new Error("Objeto ainda não confirmado como ausente");
      const fim=await gateway(req,"finalizar_exclusao",id);
      if(fim.status!=="liberado")throw new Error("Liberação não confirmada");
      res.status(204).end();
    } catch {responder(res,503,"Exclusão não confirmada. O espaço permanece reservado.");}
  });
  router.use((erro: unknown,_req: Request,res: Response,next: express.NextFunction)=>{
    if(res.headersSent){next(erro);return;}
    responder(res,400,"Requisição de arquivo inválida ou acima do limite.");
  });
  return router;
}
