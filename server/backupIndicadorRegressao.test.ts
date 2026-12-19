import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
test("status de backup distingue nuvem, cópia local e solicitação manual",()=>{
 const topo=readFileSync("src/components/CloudStatus/CloudStatus.tsx","utf8");
 const servico=readFileSync("src/services/seguranca/backupHistoricoService.ts","utf8");
 assert.match(topo,/Último backup na nuvem/);
 assert.match(topo,/Última cópia automática local/);
 assert.match(topo,/Última solicitação de download/);
 assert.match(topo,/Consulta indisponível/);
 assert.match(topo,/consultarUltimoBackupNuvem\(usuarioId\)/);
 const trecho=servico.split("function consultarUltimoBackupNuvem")[1]?.split("export async function listarBackupsHistoricoNuvem")[0]??"";
 assert.match(trecho,/\.eq\("user_id", usuarioId\)/);
 assert.match(trecho,/\.limit\(1\)/);
 assert.doesNotMatch(trecho,/\.select\("id,nome,dados/);
});
