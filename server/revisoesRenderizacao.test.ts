import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import {createRequire} from "node:module";
import {runInThisContext} from "node:vm";
import {build} from "esbuild";
import {act, createElement} from "react";
import {createRoot} from "react-dom/client";
import {parseHTML} from "linkedom";
import type {Revisao} from "../src/types";

test("Revisões abre sem montar históricos ocultos e só recalcula as previsões quando a agenda muda", async () => {
  const referencia={materia:"Direito Constitucional",materiaId:"dc",modulo:"Geral",moduloId:"base"};
  const criar=(id:string,assunto:string,assuntoId:string):Revisao=>({...referencia,id,assunto,assuntoId,
    etapa:5,dataCriacao:"2026-01-01",dataPrevista:"2040-01-01",concluida:false});
  const vida=criar("vida-atual","Direito à vida","vida");
  const liberdade=criar("liberdade-atual","Direito à liberdade","liberdade");
  const antigas=Array.from({length:300},(_,i)=>({...vida,id:"anterior-"+i,concluida:true,
    dataConclusao:"2026-01-01",certas:8,erradas:2}));
  const globals:any=globalThis;
  const estado={revisoes:[vida,liberdade,...antigas],sessoes:[],questoes:[],configuracoes:{metaRevisoesDiaria:2},
    materias:[{id:"dc",nome:referencia.materia,assuntos:[],modulos:[{id:"base",nome:"Geral",ordem:0,
      assuntos:[vida,liberdade].map(r=>({id:r.assuntoId,nome:r.assunto,concluido:true,prioridade:"media"}))}]}],setRevisoes:()=>{}};
  globals.__revisoesRender={estado,historicos:0,previsoes:0};
  const bundle=await build({stdin:{contents:'import React from "react"; import {MemoryRouter} from "react-router-dom"; import Revisoes from "./src/pages/Revisoes/Revisoes"; export default function Tela(){return <MemoryRouter><Revisoes /></MemoryRouter>;}',resolveDir:process.cwd(),loader:"tsx"},
    bundle:true,write:false,platform:"node",format:"cjs",packages:"external",jsx:"automatic",loader:{".css":"empty"},define:{"import.meta.env":"{}"},
    plugins:[{name:"fronteiras-renderizacao",setup(b){
      b.onLoad({filter:/\/src\/context\/AppContext\.tsx$/},()=>({contents:"export const useApp=()=>globalThis.__revisoesRender.estado",loader:"ts"}));
      b.onLoad({filter:/\/src\/context\/AuthContext\.tsx$/},()=>({contents:"export const useAuth=()=>({usuario:null})",loader:"ts"}));
      b.onLoad({filter:/\/src\/context\/ToastContext\.tsx$/},()=>({contents:"export const useToast=()=>({showToast:()=>{}})",loader:"ts"}));
      b.onLoad({filter:/\/src\/lib\/supabase\.ts$/},()=>({contents:"export const supabase=null; export const SUPABASE_PUBLIC_URL=''; export const SUPABASE_PUBLIC_KEY='';",loader:"ts"}));
      b.onLoad({filter:/\/src\/utils\/historicoRevisoesIntegrado\.ts$/},args=>({contents:fs.readFileSync(args.path,"utf8")
        .replace("  const porId = new Map", "  globalThis.__revisoesRender.historicos++;\n  const porId = new Map"),loader:"ts"}));
      b.onLoad({filter:/\/src\/utils\/revisoes\.ts$/},args=>({contents:fs.readFileSync(args.path,"utf8")
        .replace("}): DetalhesPrevisaoRevisao | null {", "}): DetalhesPrevisaoRevisao | null {\n  globalThis.__revisoesRender.previsoes++;"),loader:"ts"}));
    }}]});
  const module={exports:{} as any};
  runInThisContext(`(function(require,module,exports){${bundle.outputFiles[0].text}\n})`)(createRequire(import.meta.url),module,module.exports);
  const {window,document}=parseHTML('<html><body><main id="root"></main></body></html>');
  const originais={window:globals.window,document:globals.document,Event:globals.Event,IS_REACT_ACT_ENVIRONMENT:globals.IS_REACT_ACT_ENVIRONMENT};
  Object.assign(globals,{window,document,Event:window.Event,IS_REACT_ACT_ENVIRONMENT:true});
  const root=createRoot(document.getElementById("root")!);
  const historicoDe=(nome:string)=>Array.from(document.querySelectorAll("article.revisao-card")).find(a=>a.querySelector("p")?.textContent===nome)!.querySelector(".revisao-historico-toggle")!;
  async function clicar(botao:Element){await act(async()=>{botao.dispatchEvent(new window.Event("click",{bubbles:true}));});}
  try {
    await act(async()=>{root.render(createElement(module.exports.default));});
    assert.equal(document.querySelectorAll("article.revisao-card").length,2);
    assert.equal(globals.__revisoesRender.historicos,0);
    const previsoesIniciais=globals.__revisoesRender.previsoes;
    assert.equal(previsoesIniciais,6);
    await clicar(historicoDe("Direito à vida"));
    assert.equal(globals.__revisoesRender.historicos,1);
    assert.equal(globals.__revisoesRender.previsoes,previsoesIniciais);
    assert.match(document.querySelector(".revisao-historico-assunto")!.textContent!,/301 registro\(s\)/);
    assert.match(document.querySelector(".revisao-historico-assunto")!.textContent!,/8\/10/);
    await clicar(historicoDe("Direito à liberdade"));
    assert.equal(globals.__revisoesRender.historicos,2);
    assert.equal(globals.__revisoesRender.previsoes,previsoesIniciais);
    assert.match(document.querySelector(".revisao-historico-assunto")!.textContent!,/1 registro\(s\)/);
    estado.revisoes=estado.revisoes.map(r=>r.id===liberdade.id?{...r,etapa:4}:r);
    await act(async()=>{root.render(createElement(module.exports.default));});
    assert.ok(globals.__revisoesRender.previsoes>previsoesIniciais);
    assert.match(document.querySelector(".revisao-historico-assunto")!.textContent!,/Etapa 4/);
    assert.equal(antigas[0].certas,8);
  } finally {
    await act(async()=>root.unmount());
    for(const [key,value] of Object.entries(originais)) {
      if(value===undefined) Reflect.deleteProperty(globals,key); else globals[key]=value;
    }
    Reflect.deleteProperty(globals,"__revisoesRender");
  }
});
