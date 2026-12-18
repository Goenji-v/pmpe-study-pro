import { supabase } from "../lib/supabase";

const FLAG = import.meta.env.VITE_STUDY_PUSH === "1";
const STAGING = import.meta.env.VITE_STUDY_PRO_STAGING_GUARD === "1";
const OWNER = "pmpe:push:owner";
export const pushDisponivel = FLAG && STAGING;

function storageRead(chave: string) {
  try { return window.localStorage.getItem(chave); } catch { return null; }
}
function storageWrite(chave: string, valor: string) { window.localStorage.setItem(chave,valor); }
function idDevice(uid: string) {
  const key = "pmpe:"+uid+":push:device";
  const id = storageRead(key);
  if (id) return id;
  const novo = crypto.randomUUID();
  storageWrite(key,novo);
  return novo;
}
async function invoke(uid: string, body: Record<string,unknown>) {
  const {data} = await supabase.auth.getSession();
  if(data.session?.user.id!==uid) throw new Error("Conta alterada");
  const result=await supabase.functions.invoke("study-push-staging",{body,headers:{Authorization:"Bearer "+data.session.access_token}});
  if(result.error || result.data?.ok===false) throw new Error("Web Push indisponível");
  return result.data;
}
function keyBytes(value: string) {
  const decoded=atob(value.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(value.length/4)*4,"="));
  return Uint8Array.from(decoded,x=>x.charCodeAt(0));
}
async function registration() {
  if(!pushDisponivel || !("serviceWorker" in navigator) || !("PushManager" in window)) throw new Error("Web Push não suportado");
  const reg=await navigator.serviceWorker.getRegistration();
  if(!reg?.active) throw new Error("Abra novamente o aplicativo para ativar lembretes");
  return reg;
}
let fila: Promise<unknown> = Promise.resolve();
function serial<T>(work:()=>Promise<T>):Promise<T>{
  const next=fila.catch(()=>undefined).then(() => navigator.locks ? navigator.locks.request("study-pro-push-device",work) : work());
  fila=next;
  return next;
}
export function ativarPush(uid: string) {
  return serial(async()=>{
    const reg=await registration();
    const data=await invoke(uid,{action:"key"});
    if(typeof data?.publicKey!=="string") throw new Error("Chave indisponível");
    const previous=storageRead(OWNER);
    let sub=await reg.pushManager.getSubscription();
    if(sub && previous!==uid) { await sub.unsubscribe(); sub=null; }
    if(!sub) sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(data.publicKey)});
    try {
      await invoke(uid,{action:"register",deviceId:idDevice(uid),subscription:sub.toJSON(),timezone:Intl.DateTimeFormat().resolvedOptions().timeZone});
      storageWrite(OWNER,uid);
    } catch(erro) {
      await sub.unsubscribe().catch(()=>false);
      throw erro;
    }
    return true;
  });
}
export function atualizarCronometroPush(uid:string,timerId:string|null,remaining:number,paused:boolean){
  return serial(async()=>{
    if(storageRead(OWNER)!==uid) throw new Error("Dispositivo não inscrito");
    await invoke(uid,{action:"timer",deviceId:idDevice(uid),timerId,remaining,paused});
  });
}
export function desativarPush(uid:string){
  return serial(async()=>{
    if(!pushDisponivel || !uid) return;
    const owner=storageRead(OWNER);
    if(owner===uid) {
      try {
        const reg=await registration();
        const sub=await reg.pushManager.getSubscription();
        if(sub) await sub.unsubscribe();
      } catch { /* o servidor também revoga a inscrição */ }
    }
    const id=storageRead("pmpe:"+uid+":push:device");
    if(id) await invoke(uid,{action:"disable",deviceId:id});
    if(owner===uid) window.localStorage.removeItem(OWNER);
  });
}
