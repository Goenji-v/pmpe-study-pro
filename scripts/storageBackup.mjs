import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const FONTES = Object.freeze({
  r2: Object.freeze({ remoto: "r2-staging:estude-pro-staging/materiais", limite: "500M" }),
  supabase: Object.freeze({ remoto: "supabase-staging:materiais", limite: "100M" }),
});
const ID = /^[0-9a-f-]{36}$/;
const RUN = /^[0-9]{8}T[0-9]{6}Z-[0-9a-f-]{36}$/;
const rootWindows = "D:\\EstudeProBackup";

export function fontesValidas(s) {
  const nomes = String(s).split(",");
  if (!nomes.length || nomes.some(n => !Object.hasOwn(FONTES,n)) || new Set(nomes).size !== nomes.length)
    throw new Error("Fontes permitidas: r2, supabase ou r2,supabase.");
  return nomes;
}
export function dataUtc(agora = new Date()) { return agora.toISOString().slice(0,10); }
export function idExecucao(agora = new Date()) {
  return agora.toISOString().slice(0,19).replace(/[-:]/g,"")+"Z-"+randomUUID();
}
export function plano(root, fonte, run, config) {
  if (!Object.hasOwn(FONTES,fonte) || !RUN.test(run) || !path.isAbsolute(root) || !path.isAbsolute(config))
    throw new Error("Plano de backup inválido.");
  const atual = path.join(root,"atuais",fonte);
  const versoes = path.join(root,"versoes",fonte,run);
  const log = path.join(root,"logs",fonte+"-"+run+".log");
  const base = ["--config",config,"--log-file",log,"--log-level","NOTICE","--retries","1","--low-level-retries","2","--checkers","2","--transfers","1","--tpslimit","2"];
  return {
    atual, versoes, log,
    copiar:["copy",FONTES[fonte].remoto,atual,"--backup-dir",versoes,"--max-transfer",FONTES[fonte].limite,"--cutoff-mode","CAUTIOUS","--max-duration","45m","--use-server-modtime",...base],
    checar:["check",FONTES[fonte].remoto,atual,"--one-way","--max-duration","45m",...base]
  };
}
async function diretorioSeguro(dir) {
  const stat = await fs.lstat(dir);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error("Diretório não seguro: "+dir);
}
async function listar(dir, prefixo="") {
  await diretorioSeguro(dir);
  const resultado = [];
  for (const item of await fs.readdir(dir,{withFileTypes:true})) {
    const relativo = prefixo ? prefixo+"/"+item.name : item.name;
    const completo = path.join(dir,item.name);
    const stat = await fs.lstat(completo);
    if (stat.isSymbolicLink()) throw new Error("Atalho ou junction encontrado: "+relativo);
    if (stat.isDirectory()) resultado.push(...await listar(completo,relativo));
    else if (stat.isFile()) resultado.push({relativo,completo});
    else throw new Error("Tipo de arquivo não suportado: "+relativo);
  }
  return resultado;
}
export async function hashArquivo(arquivo) {
  const antes=await fs.lstat(arquivo);
  if (!antes.isFile() || antes.isSymbolicLink()) throw new Error("Arquivo não regular.");
  const hash = createHash("sha256"); let tamanho=0;
  for await (const chunk of createReadStream(arquivo)) {hash.update(chunk);tamanho+=chunk.length;}
  const depois=await fs.lstat(arquivo);
  if (antes.size!==tamanho || depois.size!==tamanho || antes.mtimeMs!==depois.mtimeMs || depois.isSymbolicLink()) throw new Error("Arquivo alterado durante verificação.");
  return {bytes:tamanho,sha256:hash.digest("hex")};
}
export async function manifesto(dir) {
  const arquivos=[];
  for (const {relativo,completo} of await listar(dir)) arquivos.push({caminho:relativo,...await hashArquivo(completo)});
  return arquivos.sort((a,b)=>a.caminho.localeCompare(b.caminho,"en"));
}
export function caminhoRelativoSeguro(valor) {
  if (typeof valor !== "string" || !valor || valor.includes("\\") || valor.includes(":") || valor.includes("\0") || valor.split("/").some(p=>!p || p==="." || p===".."))
    throw new Error("Caminho relativo inválido.");
  return valor.split("/");
}
export async function verificarManifesto(dir, arquivos) {
  if (!Array.isArray(arquivos)) throw new Error("Manifesto inválido.");
  const atuais = await manifesto(dir);
  const mapa = new Map(atuais.map(x=>[x.caminho,x]));
  const falhas=[];
  for(const esperado of arquivos) {
    caminhoRelativoSeguro(esperado.caminho);
    const real=mapa.get(esperado.caminho);
    if (!real || real.bytes!==esperado.bytes || real.sha256!==esperado.sha256) falhas.push(esperado.caminho);
  }
  return falhas;
}
function executarRclone(args) {
  return new Promise((resolve,reject)=>{
    const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^RCLONE_/i.test(k) || k==="RCLONE_CONFIG_PASS"));
    const p=spawn("rclone",args,{stdio:"inherit",shell:false,windowsHide:true,env});
    p.once("error",reject);p.once("close",codigo=>resolve(codigo??1));
  });
}
async function lerJson(p) {return JSON.parse(await fs.readFile(p,"utf8"));}
async function gravarNovo(p,dados) {await fs.writeFile(p,JSON.stringify(dados,null,2)+"\n",{flag:"wx",mode:0o600});}
async function pastaNova(dir) {await fs.mkdir(dir,{recursive:true});await diretorioSeguro(dir);}
async function ultimoManifesto(root,fonte) {
  const dir=path.join(root,"manifestos");
  const nomes=(await fs.readdir(dir)).filter(n=>n.startsWith(fonte+"-")&&n.endsWith(".json")&&RUN.test(n.slice(fonte.length+1,-5))).sort();
  if(!nomes.length) throw new Error("Ainda não há backup verificado para "+fonte);
  return lerJson(path.join(dir,nomes.at(-1)));
}
async function inicializar(base, fontes) {
  await diretorioSeguro("D:\\");
  await pastaNova(base);
  const cfg=path.join(base,"settings.json");
  try {await fs.access(cfg);throw new Error("Configuração existente: não será substituída.");}
  catch(e){if(e.code!=="ENOENT") throw e;}
  await pastaNova(rootWindows);
  if((await fs.readdir(rootWindows)).length) throw new Error("Pasta de backup existente e não vazia: não será adotada automaticamente.");
  const id=randomUUID();
  await gravarNovo(path.join(rootWindows,".estudepro-volume.json"),{id});
  await gravarNovo(cfg,{id,fontes});
  console.log("Identificação do HD gravada. Configure os remotes no rclone antes de executar.");
}
async function main(args) {
  if(process.platform!=="win32" || !process.env.LOCALAPPDATA) throw new Error("Este instalador é destinado ao Windows. Nenhuma cópia foi iniciada.");
  const base=path.join(process.env.LOCALAPPDATA,"EstudeProBackup");
  const config=path.join(base,"rclone.conf");
  if(args[0]==="--init" && args.length===2) return inicializar(base,fontesValidas(args[1]));
  if(args.length!==1 || !["--run","--verify"].includes(args[0])) throw new Error("Uso: --init r2,supabase | --run | --verify");
  const settings=await lerJson(path.join(base,"settings.json"));
  if(!ID.test(settings.id)||!Array.isArray(settings.fontes))throw new Error("Configuração inválida.");
  const fontes=fontesValidas(settings.fontes.join(","));
  await diretorioSeguro(rootWindows);
  const marker=await lerJson(path.join(rootWindows,".estudepro-volume.json"));
  if(marker.id!==settings.id)throw new Error("O disco D: não é o HD de backup cadastrado.");
  for(const pasta of ["atuais","versoes","manifestos","logs","execucoes"]) await pastaNova(path.join(rootWindows,pasta));
  const lock=path.join(rootWindows,".em-execucao");
  const handle=await fs.open(lock,"wx",0o600);
  try {
    if(args[0]==="--verify"){
      for(const fonte of fontes){
        const m=await ultimoManifesto(rootWindows,fonte);
        const erros=await verificarManifesto(path.join(rootWindows,"atuais",fonte),m.arquivos);
        if(erros.length)throw new Error(fonte+": "+erros.length+" arquivos divergentes. Nenhum arquivo foi removido.");
        console.log(fonte+": manifesto local SHA-256 conferido.");
      }
      return;
    }
    await fs.access(config);
    const falhas=[];
    for(const fonte of fontes){
      const dia=dataUtc();const run=idExecucao();
      const tentativa=path.join(rootWindows,"execucoes",fonte+"-"+dia+".json");
      try {await gravarNovo(tentativa,{run,dia,fonte});}
      catch(e){if(e.code==="EEXIST"){console.log(fonte+": tentativa diária já registrada.");continue;}throw e;}
      try {
        const p=plano(rootWindows,fonte,run,config);
        await pastaNova(p.atual);
        await pastaNova(path.dirname(p.versoes));
        // Rejeitar atalhos na árvore existente antes de copiar.
        await listar(p.atual);
        await listar(path.dirname(p.versoes));
        const c=await executarRclone(p.copiar);
        if(c!==0) throw new Error("cópia não concluída (código "+c+").");
        const v=await executarRclone(p.checar);
        if(v!==0) throw new Error("comparação remota não concluída (código "+v+").");
        const arquivos=await manifesto(p.atual);
        await gravarNovo(path.join(rootWindows,"manifestos",fonte+"-"+run+".json"),{fonte,run,verificadoEm:new Date().toISOString(),comparacaoRemota:"rclone check: tamanho e hash comum, quando disponível",arquivos});
        console.log(fonte+": cópia concluída e manifesto SHA-256 registrado.");
      } catch(e) {falhas.push(fonte);console.error(fonte+": "+e.message);}
    }
    if(falhas.length)throw new Error("Backup incompleto: "+falhas.join(", ")+". Consulte os logs. Nenhum arquivo de origem foi removido.");
  } finally {await handle.close();await fs.unlink(lock);}
}
if(process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
  main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1;});
}
