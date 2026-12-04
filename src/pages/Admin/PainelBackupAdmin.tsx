import { useEffect, useState } from "react";
import { supabase, SUPABASE_PUBLIC_URL } from "../../lib/supabase";

type Ultima = {status:"verificado"|"parcial"|"falha";concluido_em:string;arquivos_verificados:number;bytes_verificados:number};
type Resumo = {
  supabase_arquivos:number;supabase_bytes:number;r2_arquivos:number;r2_bytes:number;
  alunos:number;sem_tamanho:number;leitura_dia_bytes:number;leitura_mes_bytes:number;
  leitura_dia_operacoes:number;ultima_execucao:Ultima|null;
};
const campos = ["supabase_arquivos","supabase_bytes","r2_arquivos","r2_bytes","alunos","sem_tamanho","leitura_dia_bytes","leitura_mes_bytes","leitura_dia_operacoes"] as const;
const inteiro = (n:unknown) => typeof n==="number" && Number.isSafeInteger(n) && n>=0;
function resumoValido(value:unknown):value is Resumo {
  if(!value || typeof value!=="object")return false;
  const r=value as Partial<Resumo>;
  if(!campos.every(c=>inteiro(r[c])))return false;
  const u=r.ultima_execucao;
  return u===null || Boolean(u && ["verificado","parcial","falha"].includes(u.status) &&
    typeof u.concluido_em==="string" && !Number.isNaN(Date.parse(u.concluido_em)) &&
    inteiro(u.arquivos_verificados) && inteiro(u.bytes_verificados));
}
const mib=(n:number)=>(n/1048576).toLocaleString("pt-BR",{maximumFractionDigits:2})+" MiB";
function PainelPrevia() {
  const [resumo,setResumo]=useState<Resumo|null>(null);
  const [erro,setErro]=useState(false);
  const [carregando,setCarregando]=useState(true);
  const [versao,setVersao]=useState(0);
  useEffect(()=>{
    let ativo=true;
    setCarregando(true);setErro(false);setResumo(null);
    void (async()=>{
      try {
        const {data,error}=await supabase.rpc("storage_backup_resumo_admin");
        if(!ativo)return;
        if(error||!resumoValido(data)){setErro(true);return;}
        setResumo(data);
      }catch{if(ativo)setErro(true);}
      finally{if(ativo)setCarregando(false);}
    })();
    const {data:{subscription}}=supabase.auth.onAuthStateChange(event=>{
      if(event==="SIGNED_OUT"||event==="USER_UPDATED"){
        ativo=false;setResumo(null);setCarregando(false);setErro(true);
      }
    });
    return()=>{ativo=false;subscription.unsubscribe();};
  },[versao]);
  const ultima=resumo?.ultima_execucao;
  return <section className="admin-painel admin-backup-painel" aria-label="Monitoramento de backup">
    <div className="admin-painel-topo">
      <div><h2>Backup Engine — prévia</h2><p>Monitoramento do catálogo e do orçamento de leitura, sem acesso ao conteúdo dos materiais.</p></div>
      <button type="button" className="admin-backup-atualizar" disabled={carregando} onClick={()=>setVersao(v=>v+1)}>Atualizar</button>
    </div>
    {carregando?<p role="status">Consultando dados...</p>:erro||!resumo?<p role="alert">Monitoramento indisponível. Confira a permissão administrativa e tente novamente.</p>:<>
      <div className="admin-cards">
        <article className="admin-card"><span>Supabase · catálogo</span><strong>{resumo.supabase_arquivos}</strong><small>{mib(resumo.supabase_bytes)} cadastrados</small></article>
        <article className="admin-card"><span>R2 · catálogo</span><strong>{resumo.r2_arquivos}</strong><small>{mib(resumo.r2_bytes)} cadastrados</small></article>
        <article className="admin-card"><span>Alunos com arquivos</span><strong>{resumo.alunos}</strong><small>{resumo.sem_tamanho} arquivos sem tamanho válido</small></article>
      </div>
      <h3>Orçamento do novo serviço Supabase (UTC)</h3>
      <p>Hoje: {mib(resumo.leitura_dia_bytes)} de 100 MiB · {resumo.leitura_dia_operacoes} de 200 tentativas</p>
      <progress aria-label="Orçamento diário" value={Math.min(resumo.leitura_dia_bytes,104857600)} max={104857600}/>
      <p>Mês: {mib(resumo.leitura_mes_bytes)} de 1.024 MiB</p>
      <progress aria-label="Orçamento mensal" value={Math.min(resumo.leitura_mes_bytes,1073741824)} max={1073741824}/>
      <h3>Último relatório do agente</h3>
      {ultima?<p>{ultima.status==="verificado"?"Verificado pelo agente (piloto)":ultima.status==="parcial"?"Parcial":"Falha"} · {new Date(ultima.concluido_em).toLocaleString("pt-BR")} · {ultima.arquivos_verificados} arquivos · {mib(ultima.bytes_verificados)}</p>:<p role="status">Ainda não recebido do agente.</p>}
      <p className="admin-backup-nota">O catálogo não comprova cópia no HD. O recibo é declarado pelo agente do piloto, não uma verificação independente nem um backup geral. Os pilotos locais e demais serviços não estão incluídos neste orçamento. A disponibilidade do HD e a recuperação ainda não são monitoradas.</p>
    </>}
  </section>;
}
export default function PainelBackupAdmin(){
  return SUPABASE_PUBLIC_URL==="https://isjzyyoqvftrltkctanw.supabase.co"?<PainelPrevia/>:null;
}
