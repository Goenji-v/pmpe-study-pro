import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { runInThisContext } from "node:vm";
import { build } from "esbuild";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { parseHTML } from "linkedom";
import { criarDadosIniciaisDaConta } from "../src/utils/contaInicial";

test("Provider real cria vazio, troca conta sem herdar estado e descarta fila anterior ao reinício", async () => {
  // Apenas a fronteira de autenticação/rede é simulada. Hidratação, reconciliação,
  // hooks React e fila offline são exatamente os usados pelo aplicativo.
  const nuvem = new Map<string, any>();
  const ambiente: any = { usuario: { id: "conta-a", user_metadata: { nome: "Ana" } } };
  let perderRespostaAposCommit = false;
  let chamadasCas = 0;
  let antesDeResponder: (() => Promise<void>) | undefined;
  let antesDeLer: (() => Promise<void>) | undefined;
  const supabase = {
    rpc(nome: string, args: { p_expected_revision: number; p_estado: any }) {
      return { abortSignal: (signal: AbortSignal) => {
        signal.throwIfAborted();
        return this.executarCas(nome, args);
      } };
    },
    async executarCas(nome: string, args: { p_expected_revision: number; p_estado: any }) {
      assert.equal(nome, "salvar_estado_app_cas");
      chamadasCas++;
      const uid = ambiente.usuario.id;
      const revisaoAtual = nuvem.get(uid)?.syncRevision ?? 0;
      if (revisaoAtual !== args.p_expected_revision) return { data: { ok: false, revisao_atual: revisaoAtual }, error: null };
      const revisaoNova = revisaoAtual + 1;
      nuvem.set(uid, structuredClone({ ...args.p_estado, syncRevision: revisaoNova }));
      await antesDeResponder?.();
      if (perderRespostaAposCommit) {
        perderRespostaAposCommit = false;
        return { data: null, error: { message: "resposta perdida após commit" } };
      }
      return { data: { ok: true, revisao_atual: revisaoNova }, error: null };
    },
    from(tabela: string) {
      let uid = "";
      const query: any = {
        select() { return query; }, eq(_campo: string, valor: string) { uid = valor; return query; },
        in() { return query; }, order() { return query; }, limit() { return query; }, data: [], error: null,
        abortSignal() { return query; },
        async maybeSingle() {
          const data = nuvem.has(uid) ? { user_id: uid, dados: { appState: structuredClone(nuvem.get(uid)) } } : null;
          await antesDeLer?.();
          return { data, error: null };
        },
        insert() { assert.equal(tabela, "backups"); return query; },
        upsert() { assert.equal(tabela, "backups", "O cliente não deve fazer upsert de configuracoes"); return Promise.resolve({ error: null }); },
      };
      return query;
    },
  };
  const resultado = await build({
    stdin: { contents: 'export * from "./src/context/AppContext"; export * from "./src/services/seguranca/protecaoSincronizacaoService"; export * from "./src/services/sincronizacaoService";', resolveDir: process.cwd(), loader: "ts" },
    bundle: true, write: false, platform: "node", format: "cjs", packages: "external", jsx: "automatic",
    define: { "import.meta.env": "{}" },
    plugins: [{ name: "fronteira-teste", setup(builder) {
      builder.onLoad({ filter: /\/src\/lib\/supabase\.ts$/ }, () => ({ contents: "export const supabase = globalThis.__contaInicialTeste.supabase; export const SUPABASE_PUBLIC_URL = ''; export const SUPABASE_PUBLIC_KEY = '';", loader: "ts" }));
      builder.onLoad({ filter: /\/src\/context\/AuthContext\.tsx$/ }, () => ({ contents: "export function useAuth() { return globalThis.__contaInicialTeste.ambiente; }", loader: "tsx" }));
    } }],
  });
  const globals: any = globalThis;
  globals.__contaInicialTeste = { ambiente, supabase };
  const modulo = { exports: {} as any };
  runInThisContext(`(function(require,module,exports){${resultado.outputFiles[0].text}\n})`)(createRequire(import.meta.url), modulo, modulo.exports);
  const app = modulo.exports;
  const { window, document } = parseHTML('<html><body><main id="root"></main></body></html>');
  const eventoNativo = globals.Event;
  function storage() { const mapa = new Map(); return { getItem: (k: string) => mapa.get(k) ?? null, setItem: (k: string, v: string) => mapa.set(k, v), removeItem: (k: string) => mapa.delete(k) }; }
  const local = storage(); const sessao = storage();
  Object.assign(globals, { window, document, Event: window.Event, localStorage: local, sessionStorage: sessao, IS_REACT_ACT_ENVIRONMENT: true });
  Object.defineProperty(window, "localStorage", { configurable: true, value: local });
  Object.defineProperty(window, "sessionStorage", { configurable: true, value: sessao });
  local.setItem("pmpe_cadernos_simulados_ia", '[{"id":"de-outra-conta"}]');
  let atual: any;
  function Sonda() { atual = app.useApp(); return createElement("output", null, `${atual.configuracoes.nomeUsuario}:${atual.materias.length}`); }
  const root = createRoot(document.getElementById("root")!);
  async function render(chave: string) {
    await act(async () => { root.render(createElement(app.AppProvider, { key: chave }, createElement(Sonda))); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 5)); });
  }
  try {
    await render("primeiro");
    assert.equal(document.querySelector("output")?.textContent, "Ana:0");
    assert.equal(nuvem.get("conta-a").materias.length, 0);
    assert.equal(nuvem.get("conta-a").configuracoes.planoPadraoAtivo, false);
    // Um retorno atrasado não pode confirmar ou apagar a edição seguinte.
    const inicio = Promise.withResolvers<void>();
    const resposta = Promise.withResolvers<void>();
    antesDeResponder = () => { inicio.resolve(); return resposta.promise; };
    const editar = async (meta: number) => {
      await act(async () => {
        atual.setConfiguracoes({ ...atual.configuracoes, metaQuestoesDiaria: meta });
      });
    };
    const pendente = () => app.obterEstadoPendenteSincronizacao("conta-a");
    await editar(40);
    let entrega!: Promise<void>;
    await act(async () => { entrega = atual.sincronizarAgora(); await inicio.promise; });
    await editar(50);
    await act(async () => { resposta.resolve(); await entrega; });
    antesDeResponder = undefined;
    assert.equal(atual.statusNuvem, "salvando");
    assert.equal(atual.alteracoesPendentes, 1);
    assert.equal(pendente().estado.configuracoes.metaQuestoesDiaria, 50);
    assert.equal(pendente().baseRevision, nuvem.get("conta-a").syncRevision);
    await act(async () => { await atual.sincronizarAgora(); });
    assert.equal(atual.statusNuvem, "sincronizado");
    assert.equal(pendente(), null);
    assert.equal(nuvem.get("conta-a").configuracoes.metaQuestoesDiaria, 50);

    // Uma consulta de retomada não substitui o que foi digitado durante o GET.
    const leitura = Promise.withResolvers<void>();
    const liberar = Promise.withResolvers<void>();
    antesDeLer = () => { leitura.resolve(); return liberar.promise; };
    await act(async () => { entrega = atual.sincronizarAgora(); await leitura.promise; });
    await editar(60);
    await act(async () => { liberar.resolve(); await entrega; });
    antesDeLer = undefined;
    assert.equal(atual.configuracoes.metaQuestoesDiaria, 60);
    assert.equal(pendente().estado.configuracoes.metaQuestoesDiaria, 60);
    // Desfazer antes do temporizador deve atualizar também a fila.
    await editar(50);
    assert.equal(pendente().estado.configuracoes.metaQuestoesDiaria, 50);
    await act(async () => { await atual.sincronizarAgora(); });
    assert.equal(atual.alteracoesPendentes, 0);
    assert.equal(pendente(), null);
    // A fronteira de rede simula um commit que ocorreu antes da resposta perdida.
    // Exercita o serviço real, não apenas a implementação da RPC simulada.
    const antes = structuredClone(nuvem.get("conta-a"));
    const chamadasAntes = chamadasCas;
    const candidato = { ...antes, missoesConcluidas: ["confirmado-sem-resposta"] };
    perderRespostaAposCommit = true;
    await assert.rejects(
      app.salvarEstadoEstruturalComSeguranca("conta-a", antes, candidato),
      /A nuvem não foi revertida automaticamente/
    );
    assert.equal(chamadasCas, chamadasAntes + 1);
    assert.equal(nuvem.get("conta-a").syncRevision, antes.syncRevision + 1);
    assert.deepEqual(nuvem.get("conta-a").missoesConcluidas, ["confirmado-sem-resposta"]);
    await assert.rejects(
      app.salvarEstadoEstruturalComSeguranca("conta-a", antes, antes),
      /Conflito de sincronização/
    );
    assert.deepEqual(nuvem.get("conta-a").missoesConcluidas, ["confirmado-sem-resposta"]);
    const anterior = structuredClone(nuvem.get("conta-a"));
    anterior.materias = [{ id: "minha", nome: "Minha matéria", cor: "#123456", modulos: [{ id: "meu", nome: "Meu módulo", assuntos: [] }] }];
    nuvem.set("conta-a", anterior);
    await render("reabrir");
    assert.equal(atual.materias.length, 1);
    ambiente.usuario = { id: "conta-b", user_metadata: { nome: "Bruno" } };
    await render("reabrir");
    assert.equal(document.querySelector("output")?.textContent, "Bruno:0");
    const outraConta = JSON.stringify(nuvem.get("conta-b"));
    app.registrarEstadoPendenteSincronizacao("conta-a", anterior, anterior.syncRevision);
    const reiniciado = { ...anterior, ...criarDadosIniciaisDaConta("Ana"), syncRevision: anterior.syncRevision + 1 };
    reiniciado.configuracoes.dadosReiniciadosEm = "2026-09-03T18:00:00Z";
    nuvem.set("conta-a", reiniciado);
    ambiente.usuario = { id: "conta-a", user_metadata: { nome: "Ana" } };
    await render("reabrir");
    assert.equal(document.querySelector("output")?.textContent, "Ana:0");
    assert.equal(app.obterEstadoPendenteSincronizacao("conta-a"), null);
    assert.equal(nuvem.get("conta-a").materias.length, 0);
    assert.equal(JSON.stringify(nuvem.get("conta-b")), outraConta);
    assert.equal(local.getItem("pmpe_cadernos_simulados_ia"), '[{"id":"de-outra-conta"}]');
  } finally {
    await act(async () => root.unmount());
    for (const chave of ["window", "document", "localStorage", "sessionStorage", "IS_REACT_ACT_ENVIRONMENT", "__contaInicialTeste"]) Reflect.deleteProperty(globals, chave);
    globals.Event = eventoNativo;
  }
});
