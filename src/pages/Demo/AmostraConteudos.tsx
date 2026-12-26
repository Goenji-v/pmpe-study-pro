import { useState } from "react";
import { BookOpen, IdCard, Paperclip, RotateCcw } from "lucide-react";
import type { Assunto } from "../../types";
import PainelAssunto from "../../components/PerfilAssunto/PainelAssunto";
import CartaoAssunto from "../Estudos/CartaoAssunto";
import CartaoAluno from "../Perfil/CartaoAluno";
import "../../styles/identity-preview.css";
import "./AmostraConteudos.css";

const exemplo: Assunto = {
  id: "teoria", nome: "Teoria geral dos Direitos Humanos", prioridade: "media", concluido: false,
  aulas: [{ id: "aula", nome: "Conceito e características dos direitos humanos", concluida: false, ordem: 1 }],
};
const dados = {
  minutos: 193, questoes: 111, certas: 54, erradas: 38, emBranco: 19,
  aproveitamento: 49, revisoesConcluidas: 6, revisoesPendentes: 1,
};
type Modo = "aula" | "notas" | "ia" | "excluir" | "estudar";

export default function AmostraConteudos() {
  const [aluno, setAluno] = useState(false);
  const [perfil, setPerfil] = useState(false);
  const [modo, setModo] = useState<Modo>();
  const [feito, setFeito] = useState(false);
  const [excluido, setExcluido] = useState(false);
  const [notas, setNotas] = useState("");
  const [adicionar, setAdicionar] = useState(false);
  const [materiais, setMateriais] = useState(["Mapa mental"]);
  const assunto = { ...exemplo, concluido: feito, aulas: exemplo.aulas?.map(a => ({ ...a, concluida: feito })) };
  function alternar(acao: Modo) { setModo(modo === acao ? undefined : acao); }
  function fechar() { setPerfil(false); setAdicionar(false); }

  return <main className="amostra-sp">
    <div className="amostra-conteudo">
      <div className="amostra-marca">
        <img src="/assets/study-pro-sp-v8.svg" alt="Study Pro"/>
        <span>Prévia interativa</span>
      </div>
      <nav aria-label="Telas da amostra">
        <button type="button" aria-pressed={!aluno} onClick={() => setAluno(false)}><BookOpen/>Conteúdos</button>
        <button type="button" aria-pressed={aluno} onClick={() => setAluno(true)}><IdCard/>Meu perfil</button>
      </nav>
      {aluno ? <div className="id-preview">
        <div className="id-heading"><h1>Meu perfil</h1></div>
        <CartaoAluno nome="Alex Andrade" email="alex@example.com" matricula="SP-8C14-5E92-A7D3"
          ingresso="14/11/2026" titulo="Aluno" nivel={4} xpTotal={808} questoes={111} moedas={240} conquistas={8}/>
      </div> : <>
        <h1>Direitos Humanos</h1>
        {excluido ? <div className="amostra-acao">Assunto removido da amostra.
          <button type="button" onClick={() => setExcluido(false)}><RotateCcw/>Desfazer</button>
        </div> :
        <div className="sp-assunto">
          <CartaoAssunto assunto={assunto} dados={dados} expandido={modo === "aula"}
            adicionarMaterial={() => {setPerfil(true);setAdicionar(true);}}
            abrirPerfil={() => setPerfil(true)} concluir={() => setFeito(!feito)}
            alternar={() => alternar("aula")} estudar={() => alternar("estudar")}
            proximaAula={() => alternar("aula")} notas={() => alternar("notas")}
            abrirIA={() => alternar("ia")} excluir={() => alternar("excluir")}/>
          {modo && <div className="amostra-acao">
            {modo === "excluir" && <>Excluir o assunto desta amostra?
              <button type="button" onClick={() => setModo(undefined)}>Cancelar</button>
              <button type="button" onClick={() => {setExcluido(true);setModo(undefined);}}>Confirmar exclusão</button>
            </>}
            {modo === "notas" && <label>Minhas notas<textarea value={notas} onChange={e => setNotas(e.target.value)} placeholder="Escreva uma nota de exemplo"/></label>}
            {modo === "ia" && <p>Exemplo de pergunta para revisão · O que significa a universalidade dos direitos humanos?</p>}
            {(modo === "aula" || modo === "estudar") && <>
              <p>Aula 1 · {assunto.aulas?.[0].nome}</p>
              <button type="button" onClick={() => setFeito(!feito)}>{feito ? "Reabrir aula" : "Concluir aula"}</button>
            </>}
          </div>}
        </div>}
      </>}
      <p className="amostra-aviso">Dados de exemplo. As alterações ficam só nesta tela e somem ao recarregar.</p>
      {perfil && <PainelAssunto materia="Direitos Humanos" modulo="Geral" nome={assunto.nome} dados={dados} fechar={fechar}
        adicionarMaterial={() => setAdicionar(true)} materiais={<>
          {adicionar && <form className="amostra-acao" onSubmit={e => {
            e.preventDefault();
            const nome = String(new FormData(e.currentTarget).get("nome") ?? "").trim();
            if (nome) { setMateriais([...materiais,nome]);setAdicionar(false); }
          }}>
            <label>Nome do material<input name="nome" required pattern=".*\S.*" maxLength={100}/></label>
            <button type="submit">Adicionar à amostra</button>
          </form>}
          {materiais.map((nome,i) => <p className="amostra-arquivo" key={i}><Paperclip size={18}/>{nome}</p>)}
        </>}>
        {notas && <section><h3>Suas anotações</h3><p>{notas}</p></section>}
        <section><h3>Sessões recentes</h3>
          <div className="perfil-assunto-sessao"><span>Questões</span><strong>53 min</strong></div>
          <div className="perfil-assunto-sessao"><span>Teoria</span><strong>2h 20min</strong></div>
        </section>
      </PainelAssunto>}
    </div>
  </main>;
}
