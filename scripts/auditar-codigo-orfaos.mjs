import { readdirSync, readFileSync } from "node:fs";
import { basename, extname, join, relative, resolve } from "node:path";

/** Levantamento conservador: só propõe candidatos; não remove arquivos.
 * Inclui testes, scripts, docs, configurações, HTML, CSS e recursos públicos.
 * Imports dinâmicos e entradas implícitas exigem revisão humana. */
const raiz = resolve(process.cwd());
const ignorar = new Set([".git","node_modules","dist","coverage",".vercel","playwright-report","test-results",".cache"]);
const extensoes = new Set([".ts",".tsx",".js",".jsx",".mjs",".cjs",".css",".html",".json",".yml",".yaml",".md",".txt",".sql",".svg",".webmanifest",".sh",".toml",".mts",".cts"]);
function listar(dir) {
  return readdirSync(dir,{withFileTypes:true}).flatMap(e=>{
    if (ignorar.has(e.name) || e.name.startsWith(".env")) return [];
    const p=join(dir,e.name);
    if(e.isDirectory()) return listar(p);
    if(!e.isFile()) return [];
    return [relative(raiz,p).replaceAll("\\","/")];
  });
}
const caminhos=listar(raiz);
const fontes=caminhos.filter(p=>extensoes.has(extname(p)) && !p.endsWith("package-lock.json") && !p.endsWith(".tsbuildinfo")).map(p=>({p,conteudo:readFileSync(join(raiz,p),"utf8")}));
const candidatos=[];
for (const f of fontes) {
  if(!/^src\/.*\.(?:ts|tsx|css)$/.test(f.p)) continue;
  if(/(?:^|\/)(?:index|main|App|vite-env)\.(?:ts|tsx|css)$/.test(f.p)||/\.d\.ts$/.test(f.p))continue;
  const nome=basename(f.p,extname(f.p));
  // O nome de arquivo pode ser uma chave de importação dinâmica, inclusive sem extensão.
  // Só apontamos quando não há nenhuma menção em qualquer outro arquivo textual.
  const refs=fontes.filter(x=>x.p!==f.p && x.conteudo.includes(nome));
  if(refs.length===0)candidatos.push({path:f.p,bytes:Buffer.byteLength(f.conteudo)});
}
const assets=caminhos.filter(p=>p.startsWith("public/assets/") && !fontes.some(f=>f.p!==p&&f.conteudo.includes(basename(p))));
const pacote=JSON.parse(readFileSync(join(raiz,"package.json"),"utf8"));
const deps=Object.keys(pacote.dependencies??{}).filter(d=>!fontes.some(f=>f.p!=="package.json" && f.conteudo.includes(d)));
const dinamicos=fontes.filter(f=>/import\.meta\.glob\s*\(|require\.context\s*\(|import\s*\(\s*[`]/.test(f.conteudo)).map(f=>f.p);
console.log("AUDITORIA_ORFAOS "+JSON.stringify({arquivos:caminhos.length,fontes:fontes.length,candidatos,assets,dependencias:deps,importsDinamicos:dinamicos}));
