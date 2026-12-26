import { useState } from "react";
import { BookOpen, IdCard, Plus, RotateCcw } from "lucide-react";
import type { Assunto, Materia } from "../../types";
import { novoAssuntoManual } from "../../utils/materiaPessoal";
import PainelAssunto from "../../components/PerfilAssunto/PainelAssunto";
import CartaoAssunto from "../Estudos/CartaoAssunto";
import NovaMateria from "../Estudos/NovaMateria";
import CartaoAluno from "../Perfil/CartaoAluno";
import { FormularioAnexo, ItemAnexo, type AnexoAmostra } from "./AnexosAmostra";
import "../../styles/identity-preview.css";
import "./AmostraConteudos.css";

const exemplo: Assunto = {
  id: "teoria", nome: "Teoria geral dos Direitos Humanos", prioridade: "media", concluido: false,
  aulas: [{ id: "aula", nome: "Conceito e características dos direitos humanos", concluida: false, ordem: 1 }],
};
const disciplina: Materia = { id:"direitos", nome:"Direitos Humanos", assuntos:[exemplo] };
const dadosExemplo = {
  minutos: 193, questoes: 111, certas: 54, erradas: 38, emBranco: 19,
  aproveitamento: 49, revisoesConcluidas: 6, revisoesPendentes: 1,
};
const iniciais = {
  minutos: 0, questoes: 0, certas: 0, erradas: 0, emBranco: 0,
  aproveitamento: 0, revisoesConcluidas: 0, revisoesPendentes: 0,
};
type Modo = "aula" | "notas" | "ia" | "excluir" | "estudar";

export default function AmostraConteudos() {
  const [aluno, setAluno] = useState(false);
  const [criar, setCriar] = useState(false);
  const [lista, setLista] = useState([disciplina]);
  return <main className="amostra-sp">
    <div className="amostra-conteudo">
      <div className="amostra-marca">
        <img src="/assets/study-pro-sp-v8.svg" alt="Study Pro"/><span>Prévia interativa</span>
      </div>
      <nav aria-label="Telas da amostra">
        <button type="button" aria-pressed={!aluno} onClick={() => setAluno(false)}><BookOpen/>Conteúdos</button>
        <button type="button" aria-pressed={aluno} onClick={() => setAluno(true)}><IdCard/>Meu perfil</button>
      </nav>
      <div className="amostra-titulo">
        <h1>{aluno ? "Meu perfil" : "Conteúdos"}</h1>
        <button className="sp-criar" type="button" aria-expanded={criar} onClick={() => setCriar(!criar)}>
          <Plus size={18}/>Adicionar matéria
        </button>
      </div>
      {criar && <NovaMateria nomes={lista.map(item => item.nome)} cancelar={() => setCriar(false)} aoCriar={nova => {
        setLista([nova,...lista]);
        setAluno(false);
        setCriar(false);
      }}/>}
      <p className="amostra-aviso">Amostra sem login. Matérias e anexos ficam só nesta tela até você recarregar.</p>
      {aluno && <div className="id-preview">
        <CartaoAluno nome="Alex Andrade" email="alex@example.com" matricula="SP-8C14-5E92-A7D3"
          ingresso="14/11/2026" titulo="Aluno" nivel={4} xpTotal={808} questoes={111} moedas={240} conquistas={8}/>
      </div>}
      <div hidden={aluno}>
        {lista.map(m => <DisciplinaAmostra key={m.id} materia={m}/>)}
      </div>
    </div>
  </main>;
}

function DisciplinaAmostra({ materia }: { materia: Materia }) {
  const [perfil, setPerfil] = useState(false);
  const [modo, setModo] = useState<Modo>();
  const [feito, setFeito] = useState(false);
  const [excluido, setExcluido] = useState(false);
  const [notas, setNotas] = useState("");
  const [adicionar, setAdicionar] = useState(false);
  const [materiais, setMateriais] = useState<AnexoAmostra[]>([]);
  const [original, setOriginal] = useState<Assunto | undefined>(materia.assuntos[0]);
  const modulo = materia.modulos?.[0]?.nome ?? "Geral";
  const assunto = original && { ...original, concluido: feito, aulas: original.aulas?.map(a => ({ ...a, concluida: feito })) };
  const dados = materia === disciplina ? dadosExemplo : iniciais;
  function alternar(acao: Modo) { setModo(modo === acao ? undefined : acao); }
  function fechar() { setPerfil(false); setAdicionar(false); }

  return <section className="amostra-disciplina" aria-label={materia.nome}>
    <div className="amostra-titulo"><h2>{materia.nome}</h2></div>
    {!assunto ? <form className="amostra-acao" onSubmit={e => {
      e.preventDefault();
      const nome = String(new FormData(e.currentTarget).get("assunto") ?? "").trim();
      if (nome) setOriginal(novoAssuntoManual(materia.nome,modulo,nome,"media"));
    }}>
      <label>Nome do novo assunto<input name="assunto" required pattern=".*\S.*" placeholder="Ex.: Atos administrativos"/></label>
      <button type="submit">Adicionar primeiro assunto</button>
    </form> : excluido ? <div className="amostra-acao">Assunto removido da amostra.
      <button type="button" onClick={() => setExcluido(false)}><RotateCcw/>Desfazer</button>
    </div> : <div className="sp-assunto">
      <CartaoAssunto assunto={assunto} dados={dados} expandido={modo === "aula"}
        adicionarMaterial={() => {setPerfil(true);setAdicionar(true);}}
        abrirPerfil={() => setPerfil(true)} concluir={() => setFeito(!feito)}
        alternar={() => alternar("aula")} estudar={() => alternar("estudar")}
        proximaAula={assunto.aulas?.length ? () => alternar("aula") : undefined} notas={() => alternar("notas")}
        abrirIA={() => alternar("ia")} excluir={() => alternar("excluir")}/>
      {modo && <div className="amostra-acao">
        {modo === "excluir" && <>Excluir o assunto desta amostra?
          <button type="button" onClick={() => setModo(undefined)}>Cancelar</button>
          <button type="button" onClick={() => {setExcluido(true);setModo(undefined);}}>Confirmar exclusão</button>
        </>}
        {modo === "notas" && <label>Minhas notas<textarea value={notas} onChange={e => setNotas(e.target.value)} placeholder="Escreva uma nota de exemplo"/></label>}
        {modo === "ia" && <p>Exemplo de pergunta para revisão · O que você lembra sobre {assunto.nome}?</p>}
        {(modo === "aula" || modo === "estudar") && <>
          <p>{assunto.aulas?.[0]?.nome ?? assunto.nome}</p>
          <button type="button" onClick={() => setFeito(!feito)}>{feito ? "Reabrir" : "Concluir"} {assunto.aulas?.length ? "aula" : "assunto"}</button>
        </>}
      </div>}
      {perfil && <PainelAssunto materia={materia.nome} modulo={modulo} nome={assunto.nome} dados={dados} fechar={fechar}
        adicionarMaterial={adicionar ? undefined : () => setAdicionar(true)} materiais={<>
          {adicionar && <FormularioAnexo cancelar={() => setAdicionar(false)} adicionar={item => {
            setMateriais([item,...materiais]);
            setAdicionar(false);
          }}/>}
          {materiais.length > 0 && <p role="status">{materiais.length === 1 ? "1 material na amostra" : materiais.length + " materiais na amostra"}</p>}
          {!materiais.length && !adicionar && <p>Adicione um arquivo ou link para este assunto.</p>}
          {materiais.map((item,i) => <ItemAnexo key={materiais.length-i} item={item}/>)}
        </>}>
        {notas && <section><h3>Suas anotações</h3><p>{notas}</p></section>}
        <section><h3>Sessões recentes</h3>
          {materia === disciplina ? <>
            <div className="perfil-assunto-sessao"><span>Questões</span><strong>53 min</strong></div>
            <div className="perfil-assunto-sessao"><span>Teoria</span><strong>2h 20min</strong></div>
          </> : <p>Nenhuma sessão registrada ainda.</p>}
        </section>
      </PainelAssunto>}
    </div>}
  </section>;
}
