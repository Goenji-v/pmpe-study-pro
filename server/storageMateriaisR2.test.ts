import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { validarPdfPiloto, lerPdfVerificado, permitirUploadR2 } from "./storageMateriaisR2.ts";
const pdf=Buffer.from("%PDF-1.7\n%%EOF\n");
test("piloto aceita PDF canônico e recusa formatos/tamanhos inválidos",()=>{
  assert.deepEqual(validarPdfPiloto(pdf.toString("base64")),pdf);
  for(const v of [null,"", "abc!", Buffer.from("arquivo").toString("base64"),Buffer.alloc(5*1024*1024+1).toString("base64")]) assert.equal(validarPdfPiloto(v),null);
});
test("leitura confirma tamanho e SHA256",async()=>{
 const sha=createHash("sha256").update(pdf).digest("hex");
 const resposta=()=>new Response(new Uint8Array(pdf),{headers:{"content-length":String(pdf.length)}});
 assert.deepEqual(await lerPdfVerificado(resposta(),pdf.length,sha),pdf);
 await assert.rejects(lerPdfVerificado(resposta(),pdf.length,"0".repeat(64)));
 await assert.rejects(lerPdfVerificado(resposta(),pdf.length+1,sha));
});

test("piloto R2 oficial permite exclusivamente o UUID configurado",()=>{const u="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",v="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";const env={R2_PILOT_ENABLED:"true",R2_PILOT_USER_ID:u,R2_BACKUP_READY:"false",R2_UPLOAD_ENABLED:"false"};assert.equal(permitirUploadR2(env,u),true);assert.equal(permitirUploadR2(env,v),false);assert.equal(permitirUploadR2(env,""),false);assert.equal(permitirUploadR2({...env,R2_PILOT_ENABLED:"false"},u),false);});
