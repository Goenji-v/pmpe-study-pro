import { createHash, timingSafeEqual } from "node:crypto";
import express from "express";

type Env = Record<string, string | undefined>;
const origin = "https://isjzyyoqvftrltkctanw.supabase.co";
const ref = "isjzyyoqvftrltkctanw";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const hex = /^[a-f0-9]{64}$/;
const maxBytes = 50 * 1024 * 1024;
const digest = (s: string | Buffer) => createHash("sha256").update(s).digest("hex");

export function backupConfig(env: Env, url: string) {
  if (env.BACKUP_AGENT_ENABLED !== "true" || url !== origin ||
      env.RENDER_SERVICE_ID !== "srv-damnctou01pc7389opcg" ||
      env.RENDER_GIT_BRANCH !== "preview/fsrs-revisoes-20261123") return null;
  const hash = env.BACKUP_AGENT_TOKEN_SHA256 ?? "";
  const key = env.BACKUP_SUPABASE_SERVICE_KEY ?? "";
  if (!hex.test(hash)) return null;
  try {
    const parts = key.split(".");
    if (parts.length !== 3) return null;
    const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    if (claims.ref !== ref || claims.role !== "service_role" || !Number.isFinite(claims.exp) || claims.exp <= Date.now()/1000) return null;
  } catch { return null; }
  // O JWT ainda precisa ser aceito pelo Supabase. Nunca enviado ao agente.
  return { hash, key };
}

// Piloto com no máximo duas contas autorizadas explicitamente. Nunca abre todos os alunos.
export function donoPilotoAutorizado(env: Env, owner: string) {
  const primary=env.BACKUP_AGENT_PILOT_OWNER ?? "";
  const secondary=env.BACKUP_AGENT_PILOT_OWNER_SECONDARY ?? "";
  if (!uuid.test(primary) || !uuid.test(owner)) return false;
  if (secondary && (!uuid.test(secondary) || secondary===primary)) return false;
  return owner===primary || (secondary!=="" && owner===secondary);
}

// A expansão exige opção explícita e o serviço staging correto.
 // A autenticação do agente e a validação transacional de material/proprietário
 // continuam obrigatórias. Não autoriza acesso de sessões de estudantes.
export function donoBackupAutorizado(env: Env, owner: string) {
  if (!uuid.test(owner)) return false;
  if (env.BACKUP_AGENT_GENERAL_ENABLED === "true") {
    return env.RENDER_SERVICE_ID === "srv-damnctou01pc7389opcg" &&
      env.RENDER_GIT_BRANCH === "preview/fsrs-revisoes-20261123" &&
      env.BACKUP_AGENT_ENABLED === "true";
  }
  return donoPilotoAutorizado(env,owner);
}

export function agenteAutorizado(auth: string, hash: string) {
  if (!hex.test(hash) || !/^Bearer [a-f0-9]{64}$/.test(auth)) return false;
  return timingSafeEqual(Buffer.from(digest(auth.slice(7)), "hex"), Buffer.from(hash, "hex"));
}

export function caminhoStorage(owner: string, key: unknown) {
  if (!uuid.test(owner) || typeof key !== "string" || key.length > 1024 ||
      !key.startsWith(owner + "/") || /[\x00-\x1f\x7f\\%]/.test(key)) return null;
  const parts = key.split("/");
  if (parts.some(p => !p || p === "." || p === "..")) return null;
  return parts.map(p => encodeURIComponent(p)).join("/");
}

export async function lerBackup(response: globalThis.Response, expected: number) {
  if (!Number.isSafeInteger(expected) || expected < 1 || expected > maxBytes ||
      !response.ok || !response.body ||
      (response.headers.get("content-length") !== null && response.headers.get("content-length") !== String(expected))) {
    await response.body?.cancel();
    throw new Error("Resposta inválida");
  }
  const reader = response.body.getReader();
  const bytes = Buffer.alloc(expected);
  let offset = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.byteLength > expected) throw new Error("Tamanho divergente");
      bytes.set(value, offset);
      offset += value.byteLength;
    }
    if (offset !== expected) throw new Error("Tamanho divergente");
    return { bytes, sha256: digest(bytes) };
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export function criarRouterBackupAgent(env: Env, supabaseUrl: string, enviar: typeof fetch = fetch) {
  const router = express.Router();
  let ativo = false;
  let janela = 0;
  let consultas = 0;
  router.use((req,res,next) => {
    const config = backupConfig(env,supabaseUrl);
    res.setHeader("Cache-Control","no-store");
    if (!config) { res.status(404).end(); return; }
    if (!agenteAutorizado(req.get("authorization") ?? "",config.hash)) { res.status(401).end(); return; }
    if (req.method !== "GET" && !(req.method === "POST" && req.path === "/recibo")) { res.status(405).end(); return; }
    const agora = Date.now();
    if (agora - janela >= 60000) { janela=agora; consultas=0; }
    if (ativo || consultas >= 30) { res.status(429).end(); return; }
    consultas++;
    ativo=true;
    let liberado=false;
    const liberar=()=>{ if(!liberado){ liberado=true; ativo=false; } };
    // Mantém o slot até concluir o trabalho e liberar a resposta.
    res.once("finish",liberar);
    res.once("close",()=>{ if(!res.locals.backupInFlight)liberar(); });
    res.locals.backupConfig=config;
    res.locals.backupLiberar=liberar;
    next();
  });

  async function rpc(key: string, name: string, body: object): Promise<unknown> {
    const inicio=Date.now();
    try {
      const response = await enviar(origin+"/rest/v1/rpc/"+name,{
        method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},
        body:JSON.stringify(body),redirect:"error",signal:AbortSignal.timeout(12000)
      });
      console.info("[backup-agent] rpc",name,"http",response.status,"ms",Date.now()-inicio);
      if (!response.ok) { await response.body?.cancel(); throw new Error("Controle indisponível"); }
      return await response.json();
    } catch (err) {
      const tipo=err instanceof Error && ["TimeoutError","AbortError","TypeError","SyntaxError"].includes(err.name)?err.name:"Error";
      console.warn("[backup-agent] rpc failure",name,tipo,"ms",Date.now()-inicio);
      throw err;
    }
  }

  router.get("/catalogo",async(req,res)=>{
    res.locals.backupInFlight=true;
    res.setHeader("X-Backup-Diagnostic","agent-catalog-v1");
    console.info("[backup-agent] catalog request authorized");
    try {
      const after=req.query.after;
      if (after !== undefined && (typeof after!=="string" || !uuid.test(after))) {res.status(400).end();return;}
      const rows=await rpc(res.locals.backupConfig.key,"storage_backup_catalogo",{p_after:after??null,p_limit:50});
      if (!Array.isArray(rows) || rows.length>50) throw new Error("Catálogo inválido");
      const materiais=rows.map(row=>{
        if (!row || !uuid.test(row.material_id) || !uuid.test(row.owner_id) ||
            !["supabase","r2"].includes(row.origem) || !Number.isSafeInteger(row.bytes) || row.bytes<1 ||
            typeof row.atualizado_em!=="string" ||
            (row.origem==="r2" && !hex.test(row.sha256))) throw new Error("Registro inválido");
        // Não devolve e-mail, nome, caminho de Storage ou credencial.
        return {id:row.material_id,ownerId:row.owner_id,origem:row.origem,bytes:row.bytes,sha256:row.sha256,atualizadoEm:row.atualizado_em};
      });
      res.json({materiais,proximo:materiais.length===50?materiais[49].id:null});
    } catch { console.warn("[backup-agent] catalog unavailable"); if(!res.headersSent)res.status(503).end(); }
    finally { res.locals.backupInFlight=false; if(res.destroyed)res.locals.backupLiberar(); }
  });

  // Apenas Supabase. R2 permanece no canal rclone já validado.
  router.get("/arquivos/:owner/:id",async(req,res)=>{
    res.locals.backupInFlight=true;
    try {
      // Primeiro validar catálogo e autenticação, sem liberar leitura de conteúdo.
      if(env.BACKUP_AGENT_DOWNLOAD_ENABLED!=="true"){res.status(403).end();return;}
      const owner=String(req.params.owner),id=String(req.params.id);
      if (!uuid.test(owner)||!uuid.test(id)){res.status(400).end();return;}
      // Piloto por padrão; expansão explícita somente na prévia.
      if (!donoBackupAutorizado(env,owner)){res.status(403).end();return;}
      const key:string=res.locals.backupConfig.key;
      const reserva=await rpc(key,"storage_backup_reservar_leitura",{p_material:id,p_owner:owner}) as Record<string,unknown>;
      if (reserva?.status==="limite"){res.status(429).end();return;}
      if (reserva?.status!=="reservado"||reserva.owner_id!==owner||reserva.material_id!==id){res.status(404).end();return;}
      const path=caminhoStorage(owner,reserva.object_key);
      if (!path || typeof reserva.bytes!=="number" || !Number.isSafeInteger(reserva.bytes) ||
          reserva.bytes<1 || reserva.bytes>maxBytes) throw new Error("Reserva inválida");
      if(res.destroyed)return;
      const response=await enviar(origin+"/storage/v1/object/authenticated/materiais/"+path,{
        method:"GET",headers:{apikey:key,Authorization:"Bearer "+key,"Accept-Encoding":"identity"},
        redirect:"error",signal:AbortSignal.timeout(60000)
      });
      const arquivo=await lerBackup(response,reserva.bytes);
      if(res.destroyed)return;
      res.setHeader("Content-Type","application/octet-stream");
      res.setHeader("Content-Disposition",'attachment; filename="material.bin"');
      res.setHeader("Content-Security-Policy","default-src 'none'; sandbox");
      res.setHeader("X-Backup-SHA256",arquivo.sha256);
      res.send(arquivo.bytes);
    } catch { if(!res.headersSent)res.status(503).end(); }
    finally { res.locals.backupInFlight=false; if(res.destroyed)res.locals.backupLiberar(); }
  });

  // Apenas recibo de sucesso do piloto; não permite alteração de materiais.
  router.post("/recibo",express.json({limit:"4kb"}),async(req,res)=>{
    res.locals.backupInFlight=true;
    try {
      if(env.BACKUP_AGENT_REPORT_ENABLED!=="true"){res.status(403).end();return;}
      const body=req.body;
      if(!body || typeof body!=="object" || Array.isArray(body) ||
         typeof body.ownerId!=="string" || !uuid.test(body.ownerId) ||
         typeof body.id!=="string" || !uuid.test(body.id) ||
         typeof body.sha256!=="string" || !hex.test(body.sha256) ||
         !Number.isSafeInteger(body.bytes) || body.bytes<1 || body.bytes>10485760 ||
         typeof body.atualizadoEm!=="string" || body.atualizadoEm.length>40 ||
         !Number.isFinite(Date.parse(body.atualizadoEm))){res.status(400).end();return;}
      if(!donoBackupAutorizado(env,body.ownerId)){res.status(403).end();return;}
      const retorno=await rpc(res.locals.backupConfig.key,"storage_backup_registrar_piloto",{
        p_owner:body.ownerId,p_material:body.id,p_bytes:body.bytes,p_sha:body.sha256,p_atualizado:body.atualizadoEm
      }) as Record<string,unknown>;
      if(retorno?.status==="limite"){res.status(429).end();return;}
      if(retorno?.status!=="registrado" && retorno?.status!=="ja_registrado"){res.status(409).end();return;}
      res.json({status:retorno.status});
    } catch { if(!res.headersSent)res.status(503).end(); }
    finally { res.locals.backupInFlight=false; if(res.destroyed)res.locals.backupLiberar(); }
  });

  router.use((_req,res)=>{res.status(404).end();});
  router.use((err: unknown,_req: express.Request,res: express.Response,next: express.NextFunction)=>{
    if(res.headersSent){next(err);return;}
    res.status(400).end();
  });
  return router;
}
