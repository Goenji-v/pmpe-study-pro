import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("autosave usa CAS atômico em vez de leitura + upsert", async () => {
  const codigo = await readFile("src/services/sincronizacaoService.ts", "utf8");
  const inicio = codigo.indexOf("export async function salvarEstadoComControleDeRevisao");
  const fim = codigo.indexOf("export function montarEstadoNuvem", inicio);
  const trecho = codigo.slice(inicio, fim);

  assert.match(trecho, /supabase\.rpc\(\s*"salvar_estado_app_cas"/);
  assert.doesNotMatch(trecho, /carregarEstadoDaNuvem\(/);
  assert.doesNotMatch(trecho, /salvarEstadoNaNuvem\(/);
  assert.match(trecho, /new ConflitoSincronizacaoError/);
});

test("alterações estruturais não fazem rollback por cima de conflito legítimo", async () => {
  const codigo = await readFile("src/services/sincronizacaoService.ts", "utf8");
  const inicio = codigo.indexOf("export async function salvarEstadoEstruturalComSeguranca");
  const fim = codigo.indexOf("export class ConflitoSincronizacaoError", inicio);
  const trecho = codigo.slice(inicio, fim);

  assert.match(trecho, /salvarEstadoComControleDeRevisao/);
  assert.match(
    trecho,
    /if \(erroSalvar instanceof ConflitoSincronizacaoError\)[\s\S]*throw erroSalvar/
  );
});

test("usar este aparelho também confirma a revisão com CAS", async () => {
  const codigo = await readFile("src/context/AppContext.tsx", "utf8");
  const inicio = codigo.indexOf("async function resolverConflitoSincronizacao");
  const fim = codigo.indexOf("async function aplicarEstadoEstruturalSeguro", inicio);
  const trecho = codigo.slice(inicio, fim);

  assert.match(trecho, /const localConfirmado =[\s\S]*salvarEstadoComControleDeRevisao/);
  assert.doesNotMatch(
    trecho,
    /await salvarEstadoNaNuvem\(\s*usuario\.id,\s*localParaSalvar/
  );
});

test("migração e abertura inicial não fazem upsert direto de estados", async () => {
  const [servico, contexto] = await Promise.all([
    readFile("src/services/sincronizacaoService.ts", "utf8"),
    readFile("src/context/AppContext.tsx", "utf8"),
  ]);
  assert.doesNotMatch(servico, /export (?:async )?function salvarEstadoNaNuvem/);
  assert.doesNotMatch(servico, /\.from\("configuracoes"\)[\s\S]{0,150}\.upsert\(/);
  assert.match(servico, /return await salvarEstadoComControleDeRevisao\(\s*userId,\s*estadoMigrado,\s*obterRevisaoSincronizacao\(estadoMigrado\)/);
  assert.match(contexto, /const inicialConfirmado = await salvarEstadoComControleDeRevisao\(\s*idDaConta,\s*estadoInicial,\s*0\s*\)/);
  assert.match(contexto, /: await salvarEstadoComControleDeRevisao\(usuario\.id, restaurado, 0\)/);
});

test("erro estrutural ambíguo não escreve rollback e o chamador usa o estado confirmado", async () => {
  const [servico, contexto] = await Promise.all([
    readFile("src/services/sincronizacaoService.ts", "utf8"),
    readFile("src/context/AppContext.tsx", "utf8"),
  ]);
  const trecho = servico.slice(servico.indexOf("export async function salvarEstadoEstruturalComSeguranca"), servico.indexOf("export class ConflitoSincronizacaoError"));
  assert.match(trecho, /await preservarBackupAutomatico\(\s*userId,\s*estadoAnterior,\s*motivo\s*\)[\s\S]*return await salvarEstadoComControleDeRevisao/);
  assert.match(servico, /return garantirBackupAutomatico\([\s\S]*salvarNaNuvem:[\s\S]*!data\?\.id/);
  assert.match(trecho, /return await salvarEstadoComControleDeRevisao/);
  assert.match(trecho, /A nuvem não foi revertida automaticamente/);
  assert.equal((trecho.match(/salvarEstadoComControleDeRevisao\(/g) ?? []).length, 1);
  assert.doesNotMatch(trecho, /\.upsert\(|salvarEstadoNaNuvem\(/);
  assert.match(contexto, /estadoFinal = await salvarEstadoEstruturalComSeguranca/);
});