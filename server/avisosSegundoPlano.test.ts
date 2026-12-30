import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import assert from "node:assert/strict";
import test from "node:test";

const codigo = readFileSync(new URL("../public/service-worker.js", import.meta.url), "utf8");

function aparelho() {
  const eventos: Record<string, (evento: unknown) => void> = {};
  const abertas: string[] = [];
  const exibidas: Array<{ title: string; data: {rota: string} }> = [];
  const self = {
    location: {origin:"https://estudo-local.invalid"},
    addEventListener: (nome: string, fn: (evento: unknown) => void) => { eventos[nome] = fn; },
    registration: {
      showNotification: async (title: string, opcoes: {data: {rota: string}}) => {
        exibidas.push({title,data:opcoes.data});
      },
    },
    clients: {
      matchAll: async () => [],
      openWindow: async (endereco: string) => { abertas.push(endereco); },
    },
  };
  runInNewContext(codigo, { self, URL });
  async function emitir(nome: string, props: object) {
    const tarefas: Promise<unknown>[] = [];
    eventos[nome]({...props,waitUntil:(p:Promise<unknown>)=>tarefas.push(p)});
    await Promise.all(tarefas);
  }
  return {abertas,exibidas,emitir};
}

test("aviso de revisão abre a agenda mesmo sem uma aba aberta",async()=>{
  const {abertas,exibidas,emitir}=aparelho();
  const aviso={title:"Revisão",tag:"pmpe:aluno:lembretes:revisoes:hoje",rota:"/revisoes"};
  await emitir("push",{data:{json:()=>aviso}});
  assert.equal(exibidas[0].title,aviso.title);
  await emitir("notificationclick",{notification:{...exibidas[0],close(){}}});
  assert.deepEqual(abertas,["https://estudo-local.invalid/revisoes"]);
});

test("o serviço ignora formato inválido e restringe o destino ao aplicativo",async()=>{
  const {exibidas,emitir}=aparelho();
  await emitir("push",{data:{json:()=>null}});
  await emitir("push",{data:{json:()=>{throw new Error("formato");}}});
  assert.equal(exibidas.length,0);
  await emitir("push",{data:{json:()=>({tag:"pmpe:aluno:lembretes:teste",rota:"https://externo.invalid"})}});
  assert.equal(exibidas[0].data.rota,"/");
});
