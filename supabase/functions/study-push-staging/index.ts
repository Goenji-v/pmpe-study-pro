import { createClient } from "npm:@supabase/supabase-js@2.112.4";
import webpush from "npm:web-push@3.6.7";
import { Buffer } from "node:buffer";

const url = Deno.env.get("SUPABASE_URL") ?? "";
const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
if (url !== "https://isjzyyoqvftrltkctanw.supabase.co" || !secret) throw new Error("Staging obrigatório");
const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const deviceTable = "study_push_devices";
const configTable = "study_push_config";
const subject = "https://pmpe-study-pro-two.vercel.app";
type Device = {
  categorias: Record<string,boolean>; test_due: string | null; checked_at: string;
  central_sent: string | null; questoes_sent: string | null;
  id: string; user_id: string; session_id: string; endpoint: string; timezone: string;
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } };
  timer_id: string | null; timer_due: string | null; timer_sent: string | null;
  reviews_sent: string | null; study_sent: string | null;
};
type Config = { public_key: string | null; private_key: string | null };

function headers(req: Request) {
  const origin = req.headers.get("origin") ?? "";
  const allowed = /^https:\/\/pmpe-study-[a-z0-9-]+-pmpe-study-pro\.vercel\.app$/.test(origin);
  return { "Content-Type": "application/json", "Access-Control-Allow-Origin": allowed ? origin : "null",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin", "Cache-Control": "no-store" };
}
function response(req: Request, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: headers(req) });
}
function endpointAllowed(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 3000) return false;
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.port && !u.username && !u.password && !u.hash &&
      (u.hostname === "fcm.googleapis.com" || u.hostname === "updates.push.services.mozilla.com" ||
       u.hostname.endsWith(".push.apple.com") || u.hostname.endsWith(".notify.windows.com"));
  } catch { return false; }
}
function subscriptionValid(s: any) {
  return endpointAllowed(s?.endpoint) && typeof s.keys?.p256dh === "string" &&
    /^[\w-]{87}$/.test(s.keys.p256dh) && typeof s.keys?.auth === "string" && /^[\w-]{22}$/.test(s.keys.auth);
}
function zone(value: unknown) {
  if (typeof value !== "string" || value.length > 80) return "America/Recife";
  try { new Intl.DateTimeFormat("en-US",{timeZone:value}).format(); return value; }
  catch { return "America/Recife"; }
}
function sessionId(token: string) {
  try {
    const data = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
    return uuid.test(data.session_id) ? data.session_id as string : null;
  } catch { return null; }
}
async function config(): Promise<Config> {
  const { data, error } = await db.from(configTable).select("public_key,private_key").eq("id",true).single();
  if(error || !data) throw new Error("configuração indisponível");
  if(!data.public_key || !data.private_key) {
    const keys = webpush.generateVAPIDKeys();
    const result = await db.from(configTable).update({ public_key:keys.publicKey, private_key:keys.privateKey }).eq("id",true).is("public_key",null);
    if(result.error) throw new Error("configuração VAPID indisponível");
    return config();
  }
  return data;
}
function dateParts(date: Date, timezone: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {timeZone:timezone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hourCycle:"h23"}).formatToParts(date).map(x=>[x.type,x.value]));
  return {day:p.year+"-"+p.month+"-"+p.day, hour:Number(p.hour)};
}
function dayOf(value: unknown, timezone: string) {
  if(typeof value!=="string") return "";
  if(/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const d=new Date(value);
  return Number.isFinite(d.getTime())?dateParts(d,timezone).day:"";
}
function isManual(value: unknown) {
  return /redacao|producao textual/.test(String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase());
}
function daily(state: any, d: Device, now: Date) {
  const {day,hour}=dateParts(now,d.timezone);
  const reviews=Array.isArray(state?.revisoes)&&state.revisoes.some((r:any)=>!r.concluida&&!r.integradaEmId&&!isManual(r.materia)&&dayOf(r.dataPrevista,d.timezone)!==""&&(dayOf(r.dataPrevista,d.timezone)===day ? d.categorias.revisoes : dayOf(r.dataPrevista,d.timezone)<day && d.categorias.atrasadas));
  const studied=Array.isArray(state?.sessoes)&&state.sessoes.some((s:any)=>Number(s.minutos)>0&&dayOf(s.finalizadaEm??s.data,d.timezone)===day);
  return {day,reviews:reviews && hour>=8,study:d.categorias.plano && hour>=19&&!studied&&!d.timer_id};
}
async function send(d: Device,c: Config,kind: string,id: string,title: string,body: string,rota: string) {
  if(!/^[a-zA-Z0-9:_.-]{1,100}$/.test(id)) return false;
  if(!endpointAllowed(d.endpoint)||d.subscription.endpoint!==d.endpoint) return false;
  const field = kind+"_sent";
  if(!["timer","reviews","study","test","central","questoes"].includes(kind)) return false;
  // Claim before sending: at most one attempt per device and reminder period.
  let query=db.from(deviceTable).update({[field]:id}).eq("id",d.id).eq("user_id",d.user_id).eq("session_id",d.session_id).eq("endpoint",d.endpoint).gt("expires_at",new Date().toISOString()).or(field+".is.null,"+field+".neq."+id);
  if(kind==="timer") query=query.eq("timer_id",id).lte("timer_due",new Date().toISOString());
  if(kind==="test") query=query.eq("test_due",d.test_due);
  const claim=await query.select("id");
  if(claim.error||!claim.data?.length) return false;
  try {
    const details=webpush.generateRequestDetails(d.subscription, JSON.stringify({title,body,rota,tag:"pmpe:"+d.user_id+":lembretes:"+(kind==="timer"?"cronometro":kind==="reviews"?"revisoes":kind==="study"?"estudo":kind)+":"+id}), {TTL:300,urgency:"normal",vapidDetails:{subject,publicKey:c.public_key!,privateKey:c.private_key!}});
    const res=await fetch(details.endpoint,{method:"POST",headers:details.headers as HeadersInit,body:details.body as BodyInit,redirect:"error",signal:AbortSignal.timeout(8000)});
    if(res.status===404||res.status===410) await db.from(deviceTable).delete().eq("id",d.id).eq("endpoint",d.endpoint);
    return res.ok;
  } catch { return false; }
}
async function dispatch(c: Config) {
  const now=new Date();
  const {data,error}=await db.from(deviceTable).select("*").gt("expires_at",now.toISOString()).order("checked_at",{ascending:true}).limit(20);
  if(error) throw new Error("consulta indisponível");
  const counts=await Promise.all(((data??[]) as Device[]).map(async(d)=>{
    let sent=0;
    if(d.test_due && Date.parse(d.test_due)<=now.getTime()){
      const testId=String(Date.parse(d.test_due));
      sent+=Number(await send(d,c,"test",testId,"Study Pro · Teste","Os avisos em segundo plano estão funcionando.","/configuracoes#config-notificacoes"));
      await db.from(deviceTable).update({test_due:null}).eq("id",d.id).eq("test_due",d.test_due);
    }
    // Apenas eventos posteriores à inscrição. Não envie títulos ou dados da conta.
    if(d.categorias.central){
      const r=await db.from("notificacoes").select("id").eq("user_id",d.user_id).eq("lida",false).gt("created_at",d.checked_at).order("created_at",{ascending:false}).limit(1);
      if(r.data?.length) sent+=Number(await send(d,c,"central",String(r.data[0].id),"Study Pro","Há um aviso novo na central.","/"));
    }
    if(d.categorias.questoes){
      const r=await db.from("geracoes_ia_jobs").select("id").eq("user_id",d.user_id).eq("status","concluida").gt("concluida_em",d.checked_at).order("concluida_em",{ascending:false}).limit(1);
      if(r.data?.length) sent+=Number(await send(d,c,"questoes",String(r.data[0].id),"Study Pro","Seu treino está pronto.","/questoes"));
    }
    const state=await db.from("configuracoes").select("dados").eq("user_id",d.user_id).maybeSingle();
    if(state.error) return sent;
    const routine=daily(state.data?.dados?.appState,d,now);
    if(d.timer_id&&d.timer_due&&Date.parse(d.timer_due)<=now.getTime()&&d.timer_sent!==d.timer_id)
      sent+=Number(await send(d,c,"timer",d.timer_id,"Study Pro · 1 hora de estudo","Seu cronômetro pode continuar ativo. Confira se deseja pausar ou finalizar.","/central-estudos"));
    if(routine.reviews&&d.reviews_sent!==routine.day)
      sent+=Number(await send(d,c,"reviews",routine.day,"Study Pro · Revisões","Você tem revisões pendentes. Confira sua agenda.","/revisoes"));
    if(state.data?.dados?.appState && routine.study&&d.study_sent!==routine.day)
      sent+=Number(await send(d,c,"study",routine.day,"Study Pro · Lembrete de estudo","Você ainda não registrou estudo hoje. Que tal uma sessão?","/central-estudos"));
    await db.from(deviceTable).update({checked_at:now.toISOString()}).eq("id",d.id);
    return sent;
  }));
  return {checked:data?.length??0,sent:counts.reduce((a,b)=>a+b,0)};
}

Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS") return new Response(null,{status:204,headers:headers(req)});
  if(req.method!=="POST") return response(req,{error:"Método inválido"},405);
  try {
    const raw=await req.text();
    if(raw.length>12000) return response(req,{error:"Pedido muito grande"},413);
    const input=JSON.parse(raw);
    if(input.action==="dispatch") {
      const nonce=req.headers.get("x-study-cron")??"";
      if(!/^[a-f0-9-]{72}$/.test(nonce)) return response(req,{error:"Não autorizado"},401);
      const gate=await db.from(configTable).update({dispatch_nonce:null,dispatch_until:null}).eq("id",true).eq("dispatch_nonce",nonce).gt("dispatch_until",new Date().toISOString()).select("id");
      if(gate.error||!gate.data?.length) return response(req,{error:"Não autorizado"},401);
      return response(req,await dispatch(await config()));
    }
    const token=(req.headers.get("authorization")??"").replace(/^Bearer /i,"");
    if(!token) return response(req,{error:"Não autorizado"},401);
    const {data:{user},error}=await db.auth.getUser(token);
    const sid=sessionId(token);
    if(error||!user||!sid) return response(req,{error:"Sessão inválida"},401);
    if(input.action==="key") return response(req,{publicKey:(await config()).public_key});
    if(typeof input.deviceId!=="string"||!uuid.test(input.deviceId)) return response(req,{error:"Dispositivo inválido"},400);
    const id=input.deviceId;
    if(input.action==="disable") {
      const result=await db.from(deviceTable).delete().eq("id",id).eq("user_id",user.id);
      return response(req,{ok:!result.error},result.error?500:200);
    }
    if(input.action==="test") {
      const due=new Date(Date.now()+30000).toISOString();
      const result=await db.from(deviceTable).update({test_due:due}).eq("id",id).eq("user_id",user.id).eq("session_id",sid).gt("expires_at",new Date().toISOString()).is("test_due",null).select("id");
      if(result.error||!result.data?.length) return response(req,{error:"Teste pendente ou dispositivo inativo"},409);
      return response(req,{ok:true});
    }
    if(input.action==="register") {
      if(!subscriptionValid(input.subscription)) return response(req,{error:"Assinatura inválida"},400);
      const existing=await db.from(deviceTable).select("user_id").eq("id",id).maybeSingle();
      if(existing.error||existing.data&&existing.data.user_id!==user.id) return response(req,{error:"Dispositivo indisponível"},409);
      const categorias=Object.fromEntries(["revisoes","atrasadas","questoes","central","plano"].map(k=>[k,input.categorias?.[k]===true]));
      const row={id,categorias,user_id:user.id,session_id:sid,endpoint:input.subscription.endpoint,subscription:input.subscription,timezone:zone(input.timezone),expires_at:new Date(Date.now()+30*86400000).toISOString()};
      const result=existing.data ? await db.from(deviceTable).update(row).eq("id",id).eq("user_id",user.id) : await db.from(deviceTable).insert(row);
      return response(req,{ok:!result.error},result.error?409:200);
    }
    if(input.action==="timer") {
      const timerId=input.timerId;
      const remaining=Number(input.remaining);
      if(timerId!==null&&(typeof timerId!=="string"||!/^[\w:.-]{1,100}$/.test(timerId))) return response(req,{error:"Sessão inválida"},400);
      if(timerId!==null&&(!Number.isFinite(remaining)||remaining<0||remaining>3600)) return response(req,{error:"Tempo inválido"},400);
      const result=await db.from(deviceTable).update({timer_id:timerId,timer_due:timerId===null||input.paused===true?null:new Date(Date.now()+remaining*1000).toISOString()}).eq("id",id).eq("user_id",user.id).eq("session_id",sid).select("id");
      return response(req,{ok:!result.error&&!!result.data?.length},result.error||!result.data?.length?409:200);
    }
    return response(req,{error:"Ação inválida"},400);
  } catch { return response(req,{error:"Serviço de lembretes indisponível"},500); }
});
