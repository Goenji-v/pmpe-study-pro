import {useMemo, useState} from "react";
import { Info, X } from "lucide-react";
import {useApp} from "../../context/AppContext";
import {termometro} from "../../utils/termometro";

export default function Termometro(){
  const {materias,questoes,revisoes,configuracoes,setConfiguracoes}=useApp();
  const [consultando, consultar] = useState(false);
  const exibir = !configuracoes.ocultarExplicacaoTermometro || consultando;
  function alternarExplicacao() {
    consultar(!exibir);
    if (exibir && !configuracoes.ocultarExplicacaoTermometro) {
      setConfiguracoes(antes => ({...antes, ocultarExplicacaoTermometro: true}));
    }
  }
  const linhas=useMemo(()=>materias.map(m=>termometro(m,questoes,revisoes)).sort((a,b)=>(a.indice??101)-(b.indice??101)),
    [materias,questoes,revisoes]);
  return <section className="termometro-sp">
    <header>
      <div className="termometro-titulo">
        <h1>Termômetro por matéria</h1>
        <button type="button" aria-expanded={exibir} aria-controls="termometro-explicacao"
          aria-label={exibir ? "Ocultar explicação do índice" : "Como o índice é calculado?"}
          title={exibir ? "Ocultar explicação" : "Como o índice é calculado?"} onClick={alternarExplicacao}>
          {exibir ? <X aria-hidden="true" size={22}/> : <Info aria-hidden="true" size={22}/>}
        </button>
      </div>
      <div id="termometro-explicacao" hidden={!exibir}>
        <p>As matérias aparecem do menor índice para o maior. Consulte os detalhes sem mudar o plano de hoje.</p>
        <details open={consultando}>
          <summary>Como o índice é calculado?</summary>
          <p>Os acertos nas questões respondidas valem 50%, os assuntos concluídos do edital valem 30% e as revisões feitas valem 20%. Sem edital identificado, usamos os conteúdos cadastrados.</p>
          <p>Questões em branco e revisões futuras pendentes ficam de fora. Redistribuímos o peso dos indicadores sem dados. O índice mede progresso e não prevê aprovação.</p>
        </details>
      </div>
    </header>
    {!linhas.length&&<p>Adicione uma matéria em Conteúdos para começar.</p>}
    {linhas.map(l=><article key={l.id}>
      <div className="termometro-cab"><h2>{l.nome}</h2><strong>{l.indice===null?"Sem atividade":l.indice+"%"}</strong></div>
      <div className="termometro-faixas">{l.indicadores.map(i=><div key={i.nome}>
        <span>{i.nome} <b>{i.valor===null?"—":i.valor+"%"}</b></span>
        <div className="termometro-trilho"><div style={{width:(i.valor??0)+"%"}}/></div>
        <small>{i.total?i.parte+" de "+i.total:"Sem dados"}</small>
      </div>)}</div>
      <p>{l.geral.erros} erro(s) em {l.geral.total} questões respondidas · {l.evolucao===null?"Aguardando duas semanas com registros":
        (l.evolucao>0?"+":"")+l.evolucao+" p.p. nos últimos 7 dias"}</p>
      {l.pontoFraco&&<p className="termometro-atencao">Menor aproveitamento · {l.pontoFraco.nome} ({l.pontoFraco.taxa}%)</p>}
      <details><summary>Erros por assunto e evolução</summary>
        <p>Últimos 7 dias · {l.atual.certas} de {l.atual.total} acertos<br/>7 dias anteriores · {l.passada.certas} de {l.passada.total} acertos</p>
        {l.pontos.map(p=><p key={p.id}>{p.nome} · {p.erros} erro(s) em {p.total} questões · {p.taxa}% de acertos</p>)}
        {!l.pontos.length&&<p>Sem erros vinculados aos assuntos atuais.</p>}
        {l.pontoFraco&&<details><summary>Ver sugestão opcional</summary>
          <p>Na próxima revisão de {l.pontoFraco.nome}, comece pelas {l.pontoFraco.erros} questões que você errou. Nenhuma tarefa foi criada.</p></details>}
        <small>Destacamos o menor resultado abaixo de 70% quando há pelo menos 10 respostas no assunto.</small>
      </details>
    </article>)}
  </section>;
}
