import { useMemo, useState } from "react";
import { useApp } from "../../context/AppContext";
import { useToast } from "../../context/ToastContext";
import { listarAssuntosUnificadosComModulo } from "../../services/conteudos/navegarConteudos";
import { chaveAssociacaoConteudo } from "../../utils/identidadeConteudo";
import "./AssociacoesConteudo.css";

export default function AssociacoesConteudo({materiaId}:{materiaId?:string}) {
  const {materias,configuracoes,setConfiguracoes} = useApp();
  const {showToast} = useToast();
  const [destinos,setDestinos] = useState<Record<string,string>>({});
  const entradas = useMemo(() => materias.filter(m => !materiaId || m.id === materiaId)
    .flatMap(materia => listarAssuntosUnificadosComModulo(materia).map(({assunto}) => ({materia,assunto}))),[materias,materiaId]);
  const pendentes = entradas.filter(({assunto}) => assunto.identidadeConteudo?.status === "revisar");
  const salvas = Object.entries(configuracoes.associacoesConteudo ?? {}).filter(([chave]) =>
    entradas.some(({materia,assunto}) => [assunto.nome,...(assunto.nomesAlternativos ?? [])]
      .some(nome => chaveAssociacaoConteudo(materia.nome,nome) === chave)));
  if (!pendentes.length && !salvas.length) return null;

  function salvar(chave: string,id: string,nome: string) {
    setConfiguracoes(antes => ({...antes,associacoesConteudo:{...antes.associacoesConteudo,
      [chave]:{destinoId:id,destinoNome:nome,decididoEm:new Date().toISOString()}}}));
    showToast("Associação salva. As aulas e os materiais aparecem juntos; o histórico foi preservado.","success");
  }

  return <aside className="associacoes-conteudo" aria-label="Associações de assuntos">
    {pendentes.length > 0 && <details>
      <summary>{pendentes.length} nome(s) precisam de associação</summary>
      <p>Títulos com vários assuntos ficam aqui até você escolher a pasta. As aulas, os materiais e o histórico permanecem guardados.</p>
      {pendentes.map(({materia,assunto}) => {
        const chave = chaveAssociacaoConteudo(materia.nome,assunto.nome);
        const opcoes = [...new Map([
          ...entradas.filter(e => e.materia.id === materia.id && e.assunto.identidadeConteudo?.status !== "revisar")
            .map(e => ({id:e.assunto.identidadeConteudo!.id,nome:e.assunto.nome})),
          ...(assunto.identidadeConteudo?.candidatos ?? []),
        ].map(opcao => [opcao.id,opcao])).values()];
        const destino = destinos[chave] ?? "";
        return <div className="associacao-conteudo-item" key={materia.id+":"+assunto.id}>
          <strong>{materia.nome} → {assunto.nome}</strong>
          <label>Onde colocar este conteúdo?
            <select value={destino} onChange={e => setDestinos(antes => ({...antes,[chave]:e.target.value}))}>
              <option value="">Escolha o assunto</option>
              {opcoes.map(opcao => <option key={opcao.id} value={opcao.id}>{opcao.nome}</option>)}
              <option value="proprio">Manter como assunto separado</option>
            </select>
          </label>
          <button type="button" disabled={!destino} onClick={() => salvar(chave,destino,
            destino === "proprio" ? assunto.nome : opcoes.find(opcao => opcao.id === destino)!.nome)}>Salvar associação</button>
        </div>;
      })}
    </details>}
    {salvas.length > 0 && <details><summary>Associações salvas ({salvas.length})</summary>
      {salvas.map(([chave,valor]) => <div className="associacao-conteudo-item" key={chave}>
        <span>{chave.slice(chave.indexOf(":")+1)} → {valor.destinoNome}</span>
        <button type="button" onClick={() => setConfiguracoes(antes => {
          const associacoesConteudo = {...antes.associacoesConteudo}; delete associacoesConteudo[chave];
          return {...antes,associacoesConteudo};
        })}>Rever associação</button>
      </div>)}
    </details>}
  </aside>;
}
