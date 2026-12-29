import { useEffect, useMemo, useState } from "react";
import { useApp } from "../../context/AppContext";
import { useToast } from "../../context/ToastContext";
import { listarAssuntosUnificadosComModulo } from "../../services/conteudos/navegarConteudos";
import { listarMateriais, type MaterialEstudo } from "../../services/materiaisService";
import { chaveAssociacaoConteudo } from "../../utils/identidadeConteudo";
import { acrescentarAssuntos, recursosDoAssunto, criarDestino } from "../../utils/distribuirMateriais";
import { correspondeAoAssunto } from "../../utils/metricasAssunto";
import { normalizarTexto } from "../../utils/materiaPessoal";
import type { Assunto, Materia, Modulo } from "../../types";
import "./AssociacoesConteudo.css";

type Entrada={materia:Materia;modulo:Modulo;assunto:Assunto};
const chaveDe=({materia,assunto}:Entrada)=>chaveAssociacaoConteudo(materia.nome,assunto.nomesAlternativos?.[0]??assunto.nome);
const alternar=(lista:string[],id:string)=>lista.includes(id)?lista.filter(i=>i!==id):[...lista,id];
const modos={unir:"Associar a um assunto existente",separar:"Manter como assunto separado",
  dividir:"Dividir em vários assuntos",vincular:"Vincular material a vários assuntos"};

export default function AssociacoesConteudo({materiaId}:{materiaId?:string}) {
  const {materias,configuracoes,setConfiguracoes} = useApp();
  const [chave,setChave]=useState("");
  const entradas = useMemo(() => materias.filter(m => !materiaId || m.id === materiaId)
    .flatMap(materia => listarAssuntosUnificadosComModulo(materia).map(e => ({materia,...e}))),[materias,materiaId]);
  const salvas = Object.entries(configuracoes.associacoesConteudo ?? {}).filter(([chave,valor]) =>
    entradas.some(({materia,assunto}) => valor.materiaId===materia.id || [assunto.nome,...(assunto.nomesAlternativos ?? [])]
      .some(nome => chaveAssociacaoConteudo(materia.nome,nome) === chave)));
  const livres=entradas.filter(e=>!salvas.some(([k])=>k===chaveDe(e)));
  const pendentes = livres.filter(({assunto}) => assunto.identidadeConteudo?.status === "revisar");
  const selecionada=livres.find(e=>chaveDe(e)===chave);
  if(!entradas.length) return null;
  return <aside className="associacoes-conteudo" aria-label="Associações de assuntos">
    <details>
      <summary>{pendentes.length ? pendentes.length + (pendentes.length === 1 ? " assunto separado" : " assuntos separados") + " · conferir vínculos" : "Organizar assuntos e vincular materiais"}</summary>
      <p>O Study Pro reúne nomes equivalentes na mesma matéria. Você pode estudar os demais assuntos separadamente ou ajustar os vínculos aqui.</p>
      <div className="associacao-conteudo-item"><label>Qual conteúdo você quer organizar?
        <select value={selecionada?chave:""} onChange={e=>setChave(e.target.value)}>
          <option value="">Escolha a origem</option>
          {[...pendentes,...livres.filter(e=>!pendentes.includes(e))].map(e=>
            <option value={chaveDe(e)} key={e.materia.id+e.assunto.id}>{pendentes.includes(e)?"Separado · ":""}{e.materia.nome} → {e.assunto.nome}</option>)}
        </select>
      </label></div>
      {selecionada && <Editor key={chave} entrada={selecionada} entradas={entradas} fechar={()=>setChave("")}/>}
    </details>
    {salvas.length > 0 && <details><summary>Associações salvas ({salvas.length})</summary>
      {salvas.map(([k,valor]) => <div className="associacao-conteudo-item" key={k}>
        <span>{valor.origemNome??k.slice(k.indexOf(":")+1)} → {valor.distribuicao?.map(d=>d.nome).join(" · ")??valor.destinoNome}</span>
        <button type="button" onClick={() => {
          setConfiguracoes(antes => {
            const associacoesConteudo = {...antes.associacoesConteudo}; delete associacoesConteudo[k];
            return {...antes,associacoesConteudo};
          });
          setChave(k);
        }}>Desfazer associação</button>
      </div>)}
      <p>Desfazer remove os vínculos e mantém os assuntos criados e seus históricos.</p>
    </details>}
  </aside>;
}

function Editor({entrada,entradas,fechar}:{entrada:Entrada;entradas:Entrada[];fechar:()=>void}) {
  const {materia,modulo,assunto}=entrada;
  const {configuracoes,setConfiguracoes,setMaterias}=useApp();
  const {showToast}=useToast();
  const [modo,setModo]=useState<keyof typeof modos>("separar");
  const [nuvem,setNuvem]=useState<MaterialEstudo[]>();
  const [erro,setErro]=useState(false);
  const [alvos,setAlvos]=useState<string[]>([]);
  const [novos,setNovos]=useState<Assunto[]>([]);
  const [nome,setNome]=useState("");
  const [itens,setItens]=useState<Record<string,string[]>>({});
  const [unico,setUnico]=useState("");
  useEffect(()=>{
    let ativo=true;
    listarMateriais().then(m=>{if(ativo)setNuvem(m);}).catch(()=>{if(ativo)setErro(true);});
    return ()=>{ativo=false;};
  },[]);
  const recursos=[
    ...recursosDoAssunto(assunto).map(m=>({id:"link:"+m.id,nome:m.nome})),
    ...(nuvem??[]).filter(m=>!configuracoes.lixeira?.some(i=>i.tipo==="Material"&&i.dado.id===m.id)
      && correspondeAoAssunto(m,materia,modulo,assunto)).map(m=>({id:"nuvem:"+m.id,nome:m.nome}))
  ];
  const opcoes=entradas.filter(e=>e.materia.id===materia.id && e.assunto.id!==assunto.id && e.assunto.identidadeConteudo?.status!=="revisar").map(e=>e.assunto);
  const destino=opcoes.find(o=>o.id===unico);
  const multi=modo==="vincular"||modo==="dividir";
  const titulo=nome.trim().toLocaleUpperCase("pt-BR");
  const duplicado=titulo && [assunto,...opcoes,...novos].some(a=>normalizarTexto(a.nome)===normalizarTexto(titulo));
  const selecionados=[...opcoes.filter(a=>alvos.includes(a.id)),...novos];
  const distribuir=(id:string)=>recursos.filter(r=>itens[modo==="vincular"?"todos":id]?.includes(r.id));
  const distribuicao=selecionados.map(a=>({id:a.id,nome:a.nome,recursos:distribuir(a.id).map(r=>r.id)}));
  const valido=modo==="separar" || (modo==="unir" && destino?.identidadeConteudo && destino.identidadeConteudo.status!=="revisar") ||
    (multi && !titulo && selecionados.length>=(modo==="dividir"?2:1) && (modo==="dividir" || !!distribuir("todos").length));
  function salvar() {
    if(!valido) return;
    if(multi && novos.length) setMaterias(ms=>ms.map(m=>m.id===materia.id?acrescentarAssuntos(m,novos):m));
    const preservar=multi && assunto.identidadeConteudo?.status==="identificado";
    const decisao={
      destinoId:(modo==="unir"?destino?.identidadeConteudo?.id:preservar?assunto.identidadeConteudo?.id:undefined)??"proprio",
      destinoNome:modo==="unir"?destino!.nome:assunto.nome,
      origemNome:assunto.nome, origemId:assunto.id,materiaId:materia.id,decididoEm:new Date().toISOString(),
      ...(multi?{modo,distribuicao}:{})
    };
    setConfiguracoes(c=>({...c,associacoesConteudo:{...c.associacoesConteudo,[chaveDe(entrada)]:decisao}}));
    showToast("Organização salva. Você pode desfazer em Associações salvas.","success");
    fechar();
  }
  const marcar=(id:string)=><div className="associacao-lista">{recursos.map(r=><label key={r.id}>
    <input type="checkbox" checked={!!itens[id]?.includes(r.id)} onChange={()=>setItens(i=>({...i,[id]:alternar(i[id]??[],r.id)}))}/>{r.nome}
  </label>)}</div>;
  return <div className="associacao-conteudo-item associacao-editor">
    <strong>{assunto.nome}</strong>
    <label>Como organizar?<select value={modo} onChange={e=>setModo(e.target.value as keyof typeof modos)}>
      {Object.entries(modos).map(([id,n])=><option key={id} value={id}>{n}</option>)}
    </select></label>
    {modo==="unir" && <label>Destino<select value={unico} onChange={e=>setUnico(e.target.value)}>
      <option value="">Escolha um assunto</option>
      {opcoes.filter(a=>a.identidadeConteudo && a.identidadeConteudo.status!=="revisar").map(a=><option key={a.id} value={a.id}>{a.nome}</option>)}
    </select></label>}
    {multi && <>
      <p>Escolha um assunto já organizado ou inclua um novo para separar seu progresso.</p>
      <strong>Destinos {modo==="dividir"?"· escolha pelo menos dois":""}</strong>
      <div className="associacao-lista">{opcoes.map(o=><label key={o.id}>
        <input type="checkbox" checked={alvos.includes(o.id)} onChange={()=>setAlvos(a=>alternar(a,o.id))}/>{o.nome}
      </label>)}</div>
      <label>Novo assunto<input value={nome} maxLength={180} placeholder="Ex. INFERÊNCIAS" onChange={e=>setNome(e.target.value)}/></label>
      <button type="button" disabled={!titulo||!!duplicado} onClick={()=>{
        setNovos([...novos,criarDestino(materia.nome,titulo)]);setNome("");
      }}>Incluir na prévia</button>
      {duplicado && <p>Esse assunto já existe. Selecione-o na lista de destinos.</p>}
      {novos.map(a=><button type="button" key={a.id} onClick={()=>setNovos(novos.filter(o=>o.id!==a.id))}>{a.nome} ×</button>)}
      {modo==="vincular"?<><strong>Compartilhar com todos os destinos</strong>{marcar("todos")}</>:selecionados.map(a=>
        <fieldset key={a.id}><legend>Materiais para {a.nome}</legend>{marcar(a.id)}</fieldset>)}
    </>}
    <div className="associacao-previa" aria-live="polite"><strong>Prévia · {assunto.nome}</strong>
      {erro?<p role="alert">Não foi possível consultar a nuvem. Reabra o assunto para tentar de novo.</p>:!nuvem?<p>Consultando a nuvem…</p>:
        <p>{recursos.length} material(is) na origem{recursos.length?" · "+recursos.map(r=>r.nome).join(", "):""}</p>}
      {modo==="unir"?<p>{destino?"Em "+destino.nome+", aulas, materiais e indicadores aparecerão juntos. Os registros originais serão mantidos.":"Escolha onde agrupar este conteúdo."}</p>:
        <p>O histórico e as revisões ficam no assunto original. Cada destino terá progresso próprio. Os arquivos continuam na origem, sem novas cópias.</p>}
      {multi && selecionados.map(a=><p key={a.id}>→ {a.nome}{novos.includes(a)?" (novo)":""} · {distribuir(a.id).map(r=>r.nome).join(", ")||"Sem material adicional"}</p>)}
    </div>
    <button type="button" onClick={fechar}>Cancelar</button>
    <button className="associacao-salvar" type="button" disabled={!valido || (!nuvem&&!erro)} onClick={salvar}>Salvar associação</button>
  </div>;
}
