import { useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { criarMateriaPessoal, normalizarTexto } from "../../utils/materiaPessoal";
import type { Materia, Modulo, Prioridade } from "../../types";
import "./NovaMateria.css";

type Props = {
  nomes: string[];
  aoCriar: (materia: Materia, modulo: Modulo) => void;
  cancelar?: () => void;
};

export default function NovaMateria({ nomes, aoCriar, cancelar }: Props) {
  const [nome, setNome] = useState("");
  const [primeiro, setPrimeiro] = useState("");
  const [prioridade, setPrioridade] = useState<Prioridade>("media");
  const [erro, setErro] = useState("");
  function criar(e: FormEvent) {
    e.preventDefault();
    const chave = normalizarTexto(nome);
    if (!chave) return setErro("Informe o nome da matéria.");
    if (nomes.some(n => normalizarTexto(n) === chave)) return setErro("Essa matéria já existe.");
    if (chave === "portugues" && primeiro.trim()) {
      return setErro("Português usa a trilha oficial. Deixe o primeiro assunto em branco.");
    }
    const { materia, modulo } = criarMateriaPessoal(nome, primeiro, prioridade);
    aoCriar(materia, modulo);
    setNome("");
    setPrimeiro("");
    setPrioridade("media");
    setErro("");
  }
  return <form className="sp-nova-materia" onSubmit={criar} onChange={() => setErro("")}>
    <label>Nome da matéria
      <input id="nova-materia" value={nome} onChange={e => setNome(e.target.value)}
        aria-label="Nome da nova matéria" placeholder="Ex.: Direito Administrativo" aria-required="true"/>
    </label>
    <label>Primeiro assunto (opcional)
      <input value={primeiro} onChange={e => setPrimeiro(e.target.value)} placeholder="Ex.: Atos administrativos"/>
    </label>
    {primeiro.trim() && <label>Prioridade
      <select value={prioridade} onChange={e => setPrioridade(e.target.value as Prioridade)}>
        <option value="baixa">Baixa</option><option value="media">Média</option><option value="alta">Alta</option>
      </select>
    </label>}
    <p>Crie um assunto para anexar um arquivo ou link.</p>
    {erro && <p className="conteudos-aviso" role="alert">{erro}</p>}
    <div>
      <button type="submit"><Plus size={18} aria-hidden="true"/>Adicionar</button>
      {cancelar && <button type="button" onClick={cancelar}>Cancelar</button>}
    </div>
  </form>;
}
