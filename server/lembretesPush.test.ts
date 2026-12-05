import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

test("service worker aceita avisos conhecidos e não abre rotas externas", async () => {
  const listeners = new Map<string,(event:any)=>void>();
  const avisos: unknown[]=[];
  const urls: string[]=[];
  runInNewContext(readFileSync("public/service-worker.js","utf8"),{
    URL,
    self:{
      location:{origin:"https://preview.example"},
      addEventListener:(tipo:string,fn:(event:any)=>void)=>listeners.set(tipo,fn),
      registration:{showNotification:async (...args:unknown[])=>{avisos.push(args);}},
      clients:{matchAll:async()=>[],openWindow:async (url:string)=>{urls.push(url);}},
    },
  });
  const push=listeners.get("push")!;
  let promessa:Promise<unknown>|undefined;
  const entregar=(payload:unknown)=>push({data:{json:()=>payload},waitUntil:(p:Promise<unknown>)=>{promessa=p;}});
  entregar({title:"Study Pro · Revisões",body:"Aviso de teste",rota:"/revisoes",tag:"teste"});
  await promessa;
  assert.equal(avisos.length,1);
  entregar({title:"Study Pro · Revisões",body:"Aviso",rota:"https://example.com",tag:"x"});
  entregar({title:"Título desconhecido",body:"Aviso",rota:"/revisoes",tag:"x"});
  assert.equal(avisos.length,1);
  const click=listeners.get("notificationclick")!;
  click({notification:{close(){},data:{rota:"https://example.com"}},waitUntil:(p:Promise<unknown>)=>{promessa=p;}});
  assert.equal(urls.length,0);
  click({notification:{close(){},data:{rota:"/central-estudos"}},waitUntil:(p:Promise<unknown>)=>{promessa=p;}});
  await promessa;
  assert.deepEqual(urls,["https://preview.example/central-estudos"]);
});

test("Web Push fica bloqueado fora da prévia isolada e inscrição é vinculada à conta",()=>{
  const service=readFileSync("src/services/lembretesPushService.ts","utf8");
  const auth=readFileSync("src/context/AuthContext.tsx","utf8");
  const edge=readFileSync("supabase/functions/study-push-staging/index.ts","utf8");
  assert.match(service,/FLAG && STAGING/);
  assert.match(service,/data\.session\?\.user\.id!==uid/);
  assert.match(auth,/desativarPush\(uid\)/);
  assert.match(edge,/db\.auth\.getUser\(token\)/);
  assert.match(edge,/eq\("user_id",user\.id\)/);
  assert.match(edge,/redirect:"error"/);
});
