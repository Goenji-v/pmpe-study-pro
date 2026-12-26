import { useEffect, useRef, type ReactNode } from "react";
import { Plus, X } from "lucide-react";
import ResumoAssunto, { type MetricasAssunto } from "./ResumoAssunto";
import "./PerfilAssunto.css";

type Props = {
  materia: string;
  modulo: string;
  nome: string;
  dados: MetricasAssunto;
  fechar: () => void;
  adicionarMaterial?: () => void;
  materiais: ReactNode;
  children: ReactNode;
};

export default function PainelAssunto({ materia, modulo, nome, dados, fechar, adicionarMaterial, materiais, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const painel = dialog.current;
    painel?.showModal();
    return () => painel?.close();
  }, []);
  const resultados = [
    { nome: "Acertos", valor: dados.certas, cor: "var(--verde)" },
    { nome: "Erros", valor: dados.erradas, cor: "var(--vermelho)" },
    { nome: "Em branco", valor: dados.emBranco, cor: "var(--apoio)" },
  ];
  return <dialog ref={dialog} className="perfil-assunto" onCancel={fechar} aria-labelledby="perfil-assunto-titulo">
    <header>
      <span>Perfil do assunto</span>
      <button className="sp-acao" type="button" onClick={fechar} aria-label="Fechar perfil do assunto">Fechar<X/></button>
    </header>
    <div className="pa-corpo">
      <div>
        <p>{materia} / {modulo}</p>
        <h2 id="perfil-assunto-titulo">{nome}</h2>
      </div>
      <ResumoAssunto dados={dados}/>
      <section>
        <div className="pa-linha">
          <h3>Resultado das questões</h3>
          <span>{dados.revisoesPendentes === 1 ? "1 revisão pendente" : dados.revisoesPendentes + " revisões pendentes"}</span>
        </div>
        {dados.questoes > 0 ? <>
          <div className="pa-barra" aria-hidden="true">
            {resultados.map(r => <span key={r.nome} style={{ flex: r.valor, background: r.cor }}/>)}
          </div>
          <dl className="pa-legenda">
            {resultados.map(r => <div key={r.nome}><dt>{r.nome}</dt><dd style={{ color: r.cor }}>{r.valor}</dd></div>)}
          </dl>
        </> : <p>Você ainda não registrou questões neste assunto.</p>}
      </section>
      <section>
        <div className="pa-linha">
          <h3>PDFs, aulas e links</h3>
          {adicionarMaterial && <button type="button" className="sp-acao sp-principal" onClick={adicionarMaterial}><Plus/>Adicionar material</button>}
        </div>
        {materiais}
      </section>
      {children}
    </div>
  </dialog>;
}
