import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("reconciliação de questões IA não reinicia a cada autosave", async () => {
  const codigo = await readFile("src/context/AppContext.tsx", "utf8");

  assert.match(
    codigo,
    /importacaoInicialResultadosIARef\.current !== userId/
  );
  assert.match(
    codigo,
    /importacaoInicialResultadosIARef\.current = userId;\s*void importarTentativasIA\(\);/
  );
  assert.match(
    codigo,
    /importacaoInicialResultadosIARef\.current = null;/
  );
});


test("sincronização manual absorve migração estrutural remota com backup das duas versões", async () => {
  const codigo = await readFile("src/context/AppContext.tsx", "utf8");

  assert.match(
    codigo,
    /deveAplicarMigracaoEstruturalRemota\(\s*pendente\.estado,\s*estadoNuvem\s*\)/
  );
  assert.match(
    codigo,
    /registrarBackupConflitoNaNuvem\(\{\s*usuarioId: usuario\.id,\s*estadoLocal: pendente\.estado,\s*estadoNuvem,\s*\}\)/
  );
  assert.match(
    codigo,
    /aplicarEstadoDaNuvem\(estadoNuvem\);\s*confirmarSincronizacaoLocal\(usuario\.id, estadoNuvem\);/
  );
});


test("consulta sem pendências informa verificação, não gravação, e tem limite de espera da leitura", async () => {
  const [app, status, backup, service] = await Promise.all([
    readFile("src/context/AppContext.tsx", "utf8"),
    readFile("src/components/CloudStatus/CloudStatus.tsx", "utf8"),
    readFile("src/pages/Backup/Backup.tsx", "utf8"),
    readFile("src/services/sincronizacaoService.ts", "utf8"),
  ]);
  const manual = app.slice(app.indexOf("async function sincronizarAgora()"), app.indexOf("async function resolverConflitoSincronizacao("));
  assert.match(manual, /setStatusNuvem\("verificando"\)/);
  assert.match(manual, /setAlteracoesPendentes\(1\);\s*setStatusNuvem\("salvando"\);/);
  assert.match(manual, /carregarEstadoDaNuvem\(usuario\.id, AbortSignal\.timeout\(30_000\)\)/);
  assert.match(service, /sinal \? consulta\.abortSignal\(sinal\) : consulta/);
  assert.match(manual, /confirmarSincronizacaoLocal\(usuario\.id, estadoNuvem\);/);
  assert.match(status, /verificando: RefreshCw/);
  assert.match(status, /sincronizado: CloudCheck/);
  assert.match(status, /salvando: CloudUpload/);
  assert.match(status, /erro: CloudAlert/);
  assert.match(backup, /status === "verificando"\) return "Verificando nuvem/);
});
