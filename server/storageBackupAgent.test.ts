import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { agenteAutorizado, backupConfig, caminhoStorage, lerBackup, donoPilotoAutorizado } from "./storageBackupAgent.ts";

const owner="11111111-1111-1111-1111-111111111111";
const token="a".repeat(64);
const hash=createHash("sha256").update(token).digest("hex");
const origin="https://isjzyyoqvftrltkctanw.supabase.co";
const jwt=(ref:string,role:string)=>"header."+Buffer.from(JSON.stringify({ref,role,exp:4102444800})).toString("base64url")+".fake";
const env={BACKUP_AGENT_ENABLED:"true",BACKUP_AGENT_TOKEN_SHA256:hash,BACKUP_SUPABASE_SERVICE_KEY:jwt("isjzyyoqvftrltkctanw","service_role"),RENDER_SERVICE_ID:"srv-damnctou01pc7389opcg",RENDER_GIT_BRANCH:"preview/fsrs-revisoes-20261123"};

test("backup desativado por padrão e restrito à prévia",()=>{
  assert.equal(backupConfig({},origin),null);
  assert.ok(backupConfig(env,origin));
  assert.equal(backupConfig({...env,BACKUP_AGENT_ENABLED:"false"},origin),null);
  assert.equal(backupConfig({...env,RENDER_GIT_BRANCH:"main"},origin),null);
  assert.equal(backupConfig(env,"https://kibnmdwabpiwyprkrhvq.supabase.co"),null);
  assert.equal(backupConfig({...env,BACKUP_SUPABASE_SERVICE_KEY:jwt("kibnmdwabpiwyprkrhvq","service_role")},origin),null);
  assert.equal(backupConfig({...env,BACKUP_SUPABASE_SERVICE_KEY:jwt("isjzyyoqvftrltkctanw","anon")},origin),null);
});

test("token exclusivo, sem aceitar sessão comum ou hash como token",()=>{
  assert.equal(agenteAutorizado("Bearer "+token,hash),true);
  assert.equal(agenteAutorizado("Bearer "+hash,hash),false);
  assert.equal(agenteAutorizado("Bearer "+ "b".repeat(64),hash),false);
  assert.equal(agenteAutorizado("Bearer jwt.token.value",hash),false);
  assert.equal(agenteAutorizado("",hash),false);
});

test("caminho confinado ao proprietário",()=>{
  assert.equal(caminhoStorage(owner,owner+"/a b.pdf"),owner+"/a%20b.pdf");
  for(const key of [owner+"/../outro",owner+"/%2e%2e/a",owner+"/a\\b",owner+"//a",owner+"/", "outro/a"]) assert.equal(caminhoStorage(owner,key),null);
});

test("conteúdo limitado e digest calculado",async()=>{
  const result=await lerBackup(new Response("abc"),3);
  assert.equal(result.bytes.toString(),"abc");
  assert.equal(result.sha256,createHash("sha256").update("abc").digest("hex"));
  await assert.rejects(lerBackup(new Response("abcd"),3));
  await assert.rejects(lerBackup(new Response("ab"),3));
  await assert.rejects(lerBackup(new Response("abc",{status:404}),3));
  await assert.rejects(lerBackup(new Response("abc"),50*1024*1024+1));
});

test("piloto permite somente dois proprietarios configurados, sem abertura global",()=>{
  const segundo="22222222-2222-2222-2222-222222222222";
  const terceiro="33333333-3333-3333-3333-333333333333";
  assert.equal(donoPilotoAutorizado({},owner),false);
  assert.equal(donoPilotoAutorizado({BACKUP_AGENT_PILOT_OWNER:owner},owner),true);
  assert.equal(donoPilotoAutorizado({BACKUP_AGENT_PILOT_OWNER:owner},segundo),false);
  const dois={BACKUP_AGENT_PILOT_OWNER:owner,BACKUP_AGENT_PILOT_OWNER_SECONDARY:segundo};
  assert.equal(donoPilotoAutorizado(dois,owner),true);
  assert.equal(donoPilotoAutorizado(dois,segundo),true);
  assert.equal(donoPilotoAutorizado(dois,terceiro),false);
  assert.equal(donoPilotoAutorizado({...dois,BACKUP_AGENT_PILOT_OWNER_SECONDARY:"*"},owner),false);
  assert.equal(donoPilotoAutorizado({...dois,BACKUP_AGENT_PILOT_OWNER_SECONDARY:owner},owner),false);
});
