import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { ehErroChunkDinamico, navegarComVersaoAtual, tentarRecarregarChunkObsoletoUmaVez } from "../src/utils/erroChunkDinamico.ts";

test("detecta falha de importação dinâmica do navegador", () => {
  assert.equal(
    ehErroChunkDinamico(
      new TypeError(
        "Failed to fetch dynamically imported module: https://app.test/assets/CentralInteligencia-antigo.js"
      )
    ),
    true
  );
});

test("detecta ChunkLoadError e falha de module script", () => {
  assert.equal(ehErroChunkDinamico(new Error("ChunkLoadError: Loading chunk 12 failed")), true);
  assert.equal(ehErroChunkDinamico(new Error("Failed to load module script")), true);
});

test("detecta falha de CSS versionado após deploy", () => {
  assert.equal(
    ehErroChunkDinamico(
      new Error("Unable to preload CSS for https://app.test/assets/ParceiroCursos-antigo.css")
    ),
    true
  );
  assert.equal(ehErroChunkDinamico("CSS chunk load failed: styles-antigo.css"), true);
});

test("não trata erro comum da aplicação como chunk obsoleto", () => {
  assert.equal(ehErroChunkDinamico(new Error("Falha ao salvar revisão")), false);
});


test("recuperação de chunk usa navegação com cache-busting, não reload simples", async () => {
  const codigo = await readFile("src/utils/erroChunkDinamico.ts", "utf8");

  assert.match(codigo, /__sp_refresh/);
  assert.match(codigo, /window\.location\.replace/);
  assert.doesNotMatch(
    codigo,
    /window\.location\.reload\(\)/,
    "Chunk antigo não deve repetir a mesma navegação/cache após deploy"
  );
  assert.match(codigo, /replaceState/);
});

test("main usa a mesma recuperação de chunk do ErrorBoundary", async () => {
  const codigo = await readFile("src/main.tsx", "utf8");

  assert.match(codigo, /ehErroChunkDinamico/);
  assert.match(codigo, /tentarRecarregarChunkObsoletoUmaVez/);
  assert.match(codigo, /limparMarcadorRecuperacaoChunkDaUrl/);
  assert.doesNotMatch(codigo, /study-pro:asset-reload/);
});


test("ErrorBoundary recupera rejeição do React.lazy, não apenas eventos globais", async () => {
  const codigo = await readFile("src/components/AppErrorBoundary.tsx", "utf8");
  const captura = codigo.slice(codigo.indexOf("componentDidCatch"), codigo.indexOf("private recarregar"));
  assert.match(captura, /ehErroChunkDinamico\(erro\)/);
  assert.match(captura, /tentarRecarregarChunkObsoletoUmaVez\(\)/);
  assert.match(captura, /if \(recuperando\) return/);
});

test("recuperação mantém dados locais e sessão e evita recargas repetidas", () => {
  const estado = new Map([["sessao", "token-teste"], ["historico", "progresso-teste"]]);
  const navegacoes: string[] = [];
  const anterior = Object.getOwnPropertyDescriptor(globalThis, "window");
  const janela = {
    sessionStorage: {
      getItem: (chave: string) => estado.get(chave) ?? null,
      setItem: (chave: string, valor: string) => estado.set(chave, valor),
    },
    location: {
      pathname: "/",
      href: "https://app.test/?filtro=hoje#missao",
      replace: (url: string) => navegacoes.push(url),
    },
  };
  Object.defineProperty(globalThis, "window", { configurable: true, value: janela });
  try {
    assert.equal(tentarRecarregarChunkObsoletoUmaVez(), true);
    assert.equal(tentarRecarregarChunkObsoletoUmaVez(), false);
    assert.equal(navegacoes.length, 1);
    const url = new URL(navegacoes[0]);
    assert.ok(url.searchParams.has("__sp_refresh"));
    assert.equal(url.searchParams.get("filtro"), "hoje");
    assert.equal(url.hash, "#missao");
    assert.equal(estado.get("sessao"), "token-teste");
    assert.equal(estado.get("historico"), "progresso-teste");
    for (const rota of ["/simulado-pdf", "/resolver-simulado-ia/prova", "/central-estudos", "/inteligencia"]) {
      estado.delete("study-pro:reload-chunk-dinamico");
      janela.location.pathname = rota;
      assert.equal(tentarRecarregarChunkObsoletoUmaVez(), false);
    }
    assert.equal(navegacoes.length, 1);
    // A escolha manual não depende da janela de recarga automática.
    assert.equal(navegarComVersaoAtual(), true);
    assert.equal(navegarComVersaoAtual("/login"), true);
    assert.equal(navegacoes.length, 3);
    const login = new URL(navegacoes[2]);
    assert.equal(login.origin, "https://app.test");
    assert.equal(login.pathname, "/login");
    assert.ok(login.searchParams.has("__sp_refresh"));
    assert.equal(login.searchParams.has("filtro"), false);
    assert.equal(estado.get("sessao"), "token-teste");
    assert.equal(estado.get("historico"), "progresso-teste");
  } finally {
    if (anterior) Object.defineProperty(globalThis, "window", anterior);
    else Reflect.deleteProperty(globalThis, "window");
  }
});


test("os dois botões da tela de erro pedem a versão atual, mesmo após uma tentativa automática", async () => {
  const codigo = await readFile("src/components/AppErrorBoundary.tsx", "utf8");
  assert.match(codigo, /private recarregar = \(\) => \{\s*if \(!navegarComVersaoAtual\(\)\)/);
  assert.match(codigo, /private voltarAoLogin = \(\) => \{\s*if \(!navegarComVersaoAtual\("\/login"\)\)/);
});
