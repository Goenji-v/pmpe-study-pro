import { OrigemAula } from "../OrigemAula";
import { useMemo } from 'react';
import type { Assunto, Materia, Modulo } from '../../types';
import { useApp } from '../../context/AppContext';
import { calcularMetricasDoAssunto } from '../../utils/metricasAssunto';
import { abrirPdfInterno, ehLinkPdf } from '../../services/leitorMaterial';
import MateriaisDoAssunto from '../MateriaisDoAssunto/MateriaisDoAssunto';
import PainelAssunto from "./PainelAssunto";
import { IconeRecurso } from "../StudyProIcons/IconeEstudo";
export default function PerfilAssunto({materia,modulo,assunto,fechar,adicionarMaterial}: {materia:Materia;modulo:Modulo;assunto:Assunto;fechar:()=>void;adicionarMaterial?:()=>void}) {
 const {questoes,sessoes,revisoes}=useApp();
 const metricas=calcularMetricasDoAssunto({materia,modulo,assunto,questoes,sessoes,revisoes});
 const ss=metricas.sessoesDoAssunto;
 const idsMateriais=useMemo(() => [
  ...(assunto.idsLegados??[]), ...(assunto.referenciasEdital??[])
 ],[assunto.idsLegados, assunto.referenciasEdital]);
 const aulas = assunto.aulas ?? [];
 const links=[...(assunto.materiais??[]),...(assunto.pdf?[{id:'pdf',nome:'PDF do assunto',url:assunto.pdf,tipo:'pdf'}]:[]),...(assunto.aula && !aulas.some(a => a.url === assunto.aula)?[{id:'aula',nome:'Aula',url:assunto.aula,tipo:'link'}]:[]),...(assunto.questoes?[{id:'questoes',nome:'Lista de questões',url:assunto.questoes,tipo:'link'}]:[]),...(assunto.aulas??[]).filter(a=>a.url).map(a=>({id:a.id,nome:a.nome,url:a.url!,tipo:'link'}))];
 const visiveis = links.filter(l => /^https?:\/\//i.test(l.url)).filter((l,i,a)=>a.findIndex(x=>x.url===l.url)===i);
 return <PainelAssunto materia={materia.nome} modulo={modulo.nome} nome={assunto.nome}
  dados={metricas} fechar={fechar} adicionarMaterial={adicionarMaterial} materiais={<>
   {visiveis.length > 0 && <div className="perfil-assunto-links">{visiveis.map(l => {
    const aula = aulas.find(a => a.url === l.url);
    return <a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer" onClick={e=>{
     if(l.tipo==='pdf'||ehLinkPdf(l.url)){
      e.preventDefault();
      abrirPdfInterno({id:[materia.id,assunto.id,l.id].join(":"),nome:l.nome,url:l.url});
     }
    }}><IconeRecurso recurso={{...l, categoriaLink: aula || l.url === assunto.aula ? "aula" : l.url === assunto.questoes ? "questoes" : undefined}} />
      <span>{aula?.nome || l.nome}{aula && <OrigemAula aula={aula}/>}</span></a>})}</div>}
   <MateriaisDoAssunto materia={materia.nome} materiaId={materia.id} modulo={modulo.nome} moduloId={modulo.id} assunto={assunto.nome} assuntoId={assunto.id} assuntoIdsLegados={idsMateriais} assuntoNomesAlternativos={assunto.nomesAlternativos} identidadeConteudoId={assunto.identidadeConteudo?.id} materiaIdsLegados={materia.idsLegados}/>
  </>}>
  {(assunto.anotacoes||assunto.resumo)&&<section><h3>Suas anotações</h3><p style={{whiteSpace:'pre-wrap'}}>{assunto.anotacoes||assunto.resumo}</p></section>}
  <section><h3>Sessões recentes</h3>{ss.length===0?<p>Nenhuma sessão registrada ainda.</p>:ss.slice().sort((a,b)=>Date.parse(b.data)-Date.parse(a.data)).slice(0,10).map(s=><div className="perfil-assunto-sessao" key={s.id}><span>{new Date(s.data).toLocaleDateString('pt-BR')} · {s.tipo}</span><strong>{s.minutos} min</strong></div>)}</section>
 </PainelAssunto>;
}
