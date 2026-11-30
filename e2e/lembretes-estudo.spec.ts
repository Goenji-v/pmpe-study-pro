import { expect, test, type Page } from "@playwright/test";
import { build } from "esbuild";
import { readFile } from "node:fs/promises";

let js: string;
let css: string;
test.use({ timezoneId: "America/Recife" });
test.beforeAll(async () => {
  const result = await build({
    stdin: { resolveDir: process.cwd(), loader: "tsx", contents: `
      import React, { useState } from "react";
      import { createRoot } from "react-dom/client";
      import LembretesEstudo from "./src/components/LembretesEstudo/LembretesEstudo";
      import { FixtureProvider } from "./src/context/AuthContext";
      function Fixture() {
        const [id, setId] = useState("aluno-a");
        const [segundos, setSegundos] = useState(0);
        const [status, setStatus] = useState("parado");
        return <>
          <button onClick={() => {setSegundos(3599);setStatus("rodando")}}>Iniciar teste</button>
          <button onClick={() => setSegundos(3600)}>Completar 1 hora</button>
          <button onClick={() => setSegundos(7200)}>Completar 2 horas</button>
          <button onClick={() => {setId("aluno-b");setSegundos(0);setStatus("parado")}}>Trocar aluno</button>
          <button onClick={() => window.dispatchEvent(new Event("pmpe:lembretes:configurar"))}>Abrir preferências</button>
          <FixtureProvider value={{id,segundos,status}}><LembretesEstudo/></FixtureProvider>
        </>;
      }
      createRoot(document.getElementById("root")).render(<Fixture/>);
    ` },
    bundle: true, write: false, platform: "browser", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env": "{}" },
    loader: { ".css": "empty" },
    plugins: [{name:"fixture",setup(b) {
      const mock = (filter: RegExp, contents: string) => b.onLoad({filter},()=>({contents,loader:"tsx"}));
      mock(/\/context\/AuthContext\.tsx$/, `import React,{createContext,useContext} from "react";
        export const FixtureContext=createContext(null);
        export const FixtureProvider=FixtureContext.Provider;
        export const useAuth=()=>({usuario:{id:useContext(FixtureContext).id}});`);
      mock(/\/context\/AppContext\.tsx$/, `const revisoes=[{id:"r",materia:"Português",materiaId:"m",assunto:"Verbos",assuntoId:"a",etapa:3,dataPrevista:new Date(2026,10,29,12).toISOString(),concluida:false}]; const sessoes=[]; export const useApp=()=>({revisoes,sessoes});`);
      mock(/\/context\/CronometroContext\.tsx$/, `import {useContext} from "react"; import {FixtureContext} from "./AuthContext";
        export function useCronometro(){const {id,segundos,status}=useContext(FixtureContext);return {segundosDecorridos:segundos,cronometroAtivo:status!=="parado",sessaoAtiva:{sessaoId:"sessao-"+id,iniciadoEm:"2026-11-29T21:00:00Z",status}};}`);
      mock(/\/context\/ToastContext\.tsx$/, `const showToast=(mensagem)=>window.__toasts.push(mensagem);export const useToast=()=>({showToast});`);
    }}]
  });
  js = result.outputFiles[0].text;
  css = await readFile("src/components/LembretesEstudo/LembretesEstudo.css", "utf8");
});

async function abrir(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __avisos: string[]; __toasts: string[]; __pedidos: number };
    w.__avisos = []; w.__toasts = []; w.__pedidos = 0;
    class NotificacaoTeste {
      static permission: NotificationPermission = "default";
      static async requestPermission() {
        w.__pedidos++;
        NotificacaoTeste.permission = "granted";
        return "granted";
      }
      constructor(titulo: string) { w.__avisos.push(titulo); }
      close() {}
    }
    Object.defineProperty(window, "Notification", { value: NotificacaoTeste, configurable: true });
    Object.defineProperty(navigator, "serviceWorker", { value: {
      getRegistration: async () => ({
        active: true,
        showNotification: async (titulo: string) => { w.__avisos.push(titulo); },
      }),
    }, configurable: true });
  });
  await page.route("https://lembretes.fixture.test/**", r=>r.fulfill({contentType:"text/html",body:'<html><body><div id="root"></div></body></html>'}));
  await page.clock.install({time: new Date("2026-11-29T22:00:00Z")});
  await page.goto("https://lembretes.fixture.test/");
  await page.addStyleTag({content:css});
  await page.addScriptTag({content:js});
  await page.clock.fastForward(1700);
}
const avisos = (page: Page) => page.evaluate(() => (window as unknown as {__avisos:string[]}).__avisos);
const pedidos = (page: Page) => page.evaluate(() => (window as unknown as {__pedidos:number}).__pedidos);

test("consentimento voluntário, lembretes diários e cronômetro sem repetição", async ({page}) => {
  await abrir(page);
  const painel = page.getByRole("region",{name:"Configurar lembretes de estudo"});
  await expect(painel).toBeVisible();
  expect(await pedidos(page)).toBe(0);
  expect(await avisos(page)).toEqual([]);
  expect(await painel.evaluate(el=>el.getBoundingClientRect().right<=innerWidth)).toBe(true);
  await page.getByRole("button",{name:"Ativar lembretes"}).click();
  await expect(painel).toHaveCount(0);
  expect(await pedidos(page)).toBe(1);
  await expect.poll(()=>avisos(page)).toEqual(expect.arrayContaining(["Study Pro · Revisões","Study Pro · Lembrete de estudo"]));
  await page.getByRole("button",{name:"Iniciar teste"}).click();
  expect((await avisos(page)).filter(s=>s.includes("1 hora"))).toHaveLength(0);
  await page.getByRole("button",{name:"Completar 1 hora"}).click();
  await expect.poll(async()=> (await avisos(page)).filter(s=>s.includes("1 hora")).length).toBe(1);
  await page.getByRole("button",{name:"Completar 2 horas"}).click();
  await page.clock.fastForward(120000);
  expect((await avisos(page)).sort()).toEqual(["Study Pro · 1 hora de estudo","Study Pro · Lembrete de estudo","Study Pro · Revisões"].sort());
  await page.getByRole("button",{name:"Trocar aluno"}).click();
  await page.clock.fastForward(1700);
  await expect(painel).toBeVisible();
  expect(await pedidos(page)).toBe(1);
  expect(await page.evaluate(()=>localStorage.getItem("pmpe:aluno-b:lembretes:preferencia"))).toBeNull();
});

test("recusa não solicita permissão e permite mudar de ideia", async ({page})=>{
  await abrir(page);
  await page.getByRole("button",{name:"Agora não"}).click();
  expect(await pedidos(page)).toBe(0);
  expect(await avisos(page)).toEqual([]);
  await page.getByRole("button",{name:"Abrir preferências"}).click();
  await page.getByRole("button",{name:"Ativar lembretes"}).click();
  await expect.poll(()=>pedidos(page)).toBe(1);
  await expect.poll(async()=> (await avisos(page)).length).toBe(2);
  await page.getByRole("button",{name:"Abrir preferências"}).click();
  await page.getByRole("button",{name:"Desativar"}).click();
  await page.getByRole("button",{name:"Iniciar teste"}).click();
  await page.getByRole("button",{name:"Completar 1 hora"}).click();
  await page.clock.fastForward(120000);
  expect(await avisos(page)).toHaveLength(2);
  expect(await page.evaluate(()=>(window as unknown as {__toasts:string[]}).__toasts.some(m=>m.includes("1 hora")))).toBe(true);
});
