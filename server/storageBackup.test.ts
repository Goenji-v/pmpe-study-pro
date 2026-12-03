import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fontesValidas, idExecucao, plano, manifesto, verificarManifesto, caminhoRelativoSeguro } from "../scripts/storageBackup.mjs";

test("backup usa origem staging, somente cópia local, preservação de versões e limite de transferência",()=>{
  const root=path.resolve("backup-teste"), cfg=path.resolve("rclone.conf");
  const run=idExecucao(new Date("2026-12-03T09:00:00Z"));
  const p=plano(root,"r2",run,cfg);
  assert.deepEqual(p.copiar.slice(0,3),["copy","r2-staging:estude-pro-staging/materiais",path.join(root,"atuais","r2")]);
  assert.equal(p.copiar[p.copiar.indexOf("--backup-dir")+1],path.join(root,"versoes","r2",run));
  assert.ok(p.copiar.includes("500M"));
  assert.equal(p.checar[0],"check");
  assert.ok(p.checar.includes("--one-way"));
  assert.ok(!p.checar.includes("--download"));
  assert.ok(plano(root,"supabase",run,cfg).copiar.includes("100M"));
  for(const f of ["producao","r2:","__proto__","r2,r2"]) assert.throws(()=>fontesValidas(f));
  assert.throws(()=>plano(root,"r2","../../",cfg));
});
test("manifesto SHA-256 detecta alteração local e rejeita caminhos inseguros",async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),"study-backup-"));
  try{
    await fs.mkdir(path.join(dir,"a"));
    await fs.writeFile(path.join(dir,"a","teste.pdf"),"abc");
    const m=await manifesto(dir);
    assert.equal(m[0].sha256,"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    assert.deepEqual(await verificarManifesto(dir,m),[]);
    await fs.writeFile(path.join(dir,"a","teste.pdf"),"abd");
    assert.deepEqual(await verificarManifesto(dir,m),["a/teste.pdf"]);
    for(const v of ["../x","/x","C:/x","a\\b","a//b"]) assert.throws(()=>caminhoRelativoSeguro(v));
  } finally {await fs.rm(dir,{recursive:true,force:true});}
});
