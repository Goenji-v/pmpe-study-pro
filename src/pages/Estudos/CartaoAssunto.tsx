import type { ReactNode } from "react";
import { ArrowUpRight, ChevronDown, Flag, NotebookPen, Paperclip, Play, RotateCcw, Sparkles, Trash2, Video } from "lucide-react";
import { conteudoConcluido } from "../../services/conteudos/navegarConteudos";
import type { Assunto } from "../../types";
import ResumoAssunto, { type MetricasAssunto } from "../../components/PerfilAssunto/ResumoAssunto";
import "./CartaoAssunto.css";

type Acao = () => void;
type Props = {
  assunto: Assunto;
  dados: MetricasAssunto;
  expandido: boolean;
  subassuntos?: boolean;
  abrirPerfil: Acao;
  adicionarMaterial: Acao;
  concluir: Acao;
  alternar: Acao;
  estudar: Acao;
  proximaAula?: Acao;
  notas?: Acao;
  abrirIA: Acao;
  excluir?: Acao;
  children?: ReactNode;
};

export default function CartaoAssunto(p: Props) {
  const { assunto, dados } = p;
  const concluido = conteudoConcluido(assunto);
  const total = assunto.aulas?.length ?? 0;
  const feitas = assunto.aulas?.filter(a => a.concluida).length ?? 0;
  const tarefas = assunto.tarefas?.length ?? 0;
  const percentual = total ? Math.round(100 * feitas / total) : 0;
  const pendentes = dados.revisoesPendentes;
  const etapas = [
    total ? total + (p.subassuntos ? " subassunto" : " aula") + (total === 1 ? "" : "s") : "",
    tarefas ? tarefas + (tarefas === 1 ? " tarefa" : " tarefas") : "",
  ].filter(Boolean).join(" e ");

  return <div className="sp-cartao">
    <div className="sp-cabecalho">
      <label className="sp-estado">
        <input type="checkbox" checked={concluido} onChange={p.concluir}
          aria-label={(concluido ? "Reabrir " : "Concluir ") + assunto.nome} />
        {concluido ? "Concluído" : feitas ? "Em andamento" : "Pendente"}
      </label>
      <span className="sp-prioridade"><Flag size={16}/>Prioridade {assunto.prioridade === "media" ? "média" : assunto.prioridade}</span>
      {pendentes > 0 && <span className="sp-pendente"><RotateCcw size={16}/>{pendentes} {pendentes === 1 ? "revisão pendente" : "revisões pendentes"}</span>}
      {p.children}
    </div>
    <h3><button className="sp-nome" type="button" onClick={p.abrirPerfil}>{assunto.nome}</button></h3>
    <ResumoAssunto dados={dados}/>
    {etapas && <div className="sp-etapas">
      <button type="button" className="sp-acao" onClick={p.alternar} aria-expanded={p.expandido}>
        <ChevronDown/>{p.expandido ? "Ocultar etapas" : "Ver " + etapas}
      </button>
      {total > 0 && <div className="sp-andamento">
        <span>{feitas} de {total} {total === 1 ? "aula" : "aulas"}</span>
        <progress aria-label="Progresso das aulas" value={feitas} max={total}/>
        <strong>{percentual}%</strong>
      </div>}
    </div>}
    <div className="sp-comandos">
      <button className="sp-acao sp-principal" type="button" onClick={p.estudar}><Play/>Estudar</button>
      <button className="sp-acao" type="button" onClick={p.abrirPerfil}>Ver perfil<ArrowUpRight/></button>
      <button className="sp-acao" type="button" onClick={p.adicionarMaterial}><Paperclip/>Adicionar material</button>
      {p.proximaAula && <button className="sp-acao" type="button" onClick={p.proximaAula}><Video/>Próxima aula</button>}
      {p.notas && <button className="sp-acao" type="button" onClick={p.notas}><NotebookPen/>Notas</button>}
      <button className="sp-acao" type="button" onClick={p.abrirIA}><Sparkles/>IA</button>
      {p.excluir && <button className="sp-acao sp-excluir" type="button" aria-label={"Excluir " + assunto.nome} onClick={p.excluir}><Trash2/>Excluir</button>}
    </div>
  </div>;
}
