import { dataLocalIso } from "../../utils/dataLocalIso";
import { useNavigate } from "react-router-dom";
import { useApp } from "../../context/AppContext";
import type { ConfiguracoesComEdital } from "../../types/editalInteligente";
import { cursosDisponiveis, fonteEstudoAtiva } from "../../utils/fonteEstudo";
import "./FonteEstudo.css";

export default function FonteEstudoSelector() {
  const { configuracoes, setConfiguracoes } = useApp();
  const navigate = useNavigate();
  const edital = (configuracoes as ConfiguracoesComEdital).editalAtivo;
  const cursos = cursosDisponiveis(configuracoes);
  const atual = fonteEstudoAtiva(configuracoes);
  const valor = atual?.tipo === "curso" ? "curso:" + atual.cursoId : atual?.tipo ?? "";
  return <section className="fonte-estudo" aria-label="Fonte principal de estudo">
    <div><small>ORGANIZAÇÃO DO ESTUDO</small><h2>Escolha sua fonte principal</h2>
      <p>Edite o edital e adicione seus links manualmente, ou siga as aulas do curso importado. O histórico fica guardado ao trocar.</p></div>
    <label>Fonte do plano e calendário
      <select value={valor} onChange={e => {
        const escolha = e.target.value;
        setConfiguracoes(c => ({...c, dataInicioPlano: c.dataInicioPlano || (escolha ? dataLocalIso() : undefined), fonteEstudo: escolha === "edital" ? {tipo:"edital"} : escolha.startsWith("curso:") ? {tipo:"curso",cursoId:escolha.slice(6)} : undefined}));
      }}>
        <option value="">Estrutura anterior (sem alteração)</option>
        <option value="edital" disabled={!edital?.analise}>Estudar pelo edital</option>
        {cursos.map(c => <option key={c.id} value={"curso:" + c.id}>Curso · {c.nome}</option>)}
      </select>
    </label>
    <div className="fonte-estudo-acoes">
      <button type="button" onClick={() => navigate("/meu-edital")}>Meu edital</button>
      <button type="button" onClick={() => navigate("/cursos")}>Meus cursos</button>
    </div>
    {configuracoes.fonteEstudo && !atual && <p role="status">A fonte escolhida não está disponível. Ative o curso ou importe o edital novamente; a estrutura anterior foi mantida.</p>}
    {atual?.tipo === "edital" && <p>Use Conteúdos → Notas para cadastrar seus materiais e links.</p>}
    {atual?.tipo === "curso" && <p>O plano usa apenas o curso escolhido e os links realmente importados.</p>}
  </section>;
}
