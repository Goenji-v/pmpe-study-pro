import { Coins, ListChecks, ShieldCheck, Trophy, Zap } from "lucide-react";
import type { ReactNode } from "react";
import { classeFundoPerfil } from "../../services/fundosPerfil";
import { patenteAluno } from "../../utils/identidadeAluno";
import "./IdentidadePreview.css";

type Props = {
  nome: string;
  email?: string;
  matricula: string;
  ingresso: string;
  foto?: string;
  fundo?: string;
  titulo: string;
  nivel: number;
  xpTotal: number;
  questoes: number;
  moedas: number;
  conquistas: number;
  controlesFoto?: ReactNode;
};

export default function CartaoAluno(p: Props) {
  const iniciais = p.nome.split(" ").filter(Boolean).slice(0,2).map(parte => parte[0]).join("").toUpperCase();
  const { atual, proxima } = patenteAluno(p.nivel);
  const xpNivel = p.xpTotal % 250;
  const estatisticas = [
    { nome: "Questões feitas", icone: ListChecks, valor: p.questoes },
    { nome: "XP acumulados", icone: Zap, valor: p.xpTotal },
    { nome: "Moedas", icone: Coins, valor: p.moedas },
    { nome: "Conquistas", icone: Trophy, valor: p.conquistas },
  ];
  return <>
    <section className="id-card" aria-label="Identidade Study Pro">
      <div className={"id-card-brand " + (p.fundo ? classeFundoPerfil(p.fundo) : "")}>
        <img src="/assets/study-pro-sp-v8.svg" alt=""/><strong>STUDY PRO</strong><span>IDENTIDADE DO ESTUDANTE</span>
      </div>
      <div className="id-card-body">
        <div className="id-photo-column">
          <div className="id-photo">{p.foto ? <img src={p.foto} alt={"Foto de " + p.nome}/> : <span>{iniciais}</span>}</div>
          {p.controlesFoto}
        </div>
        <div className="id-information">
          <h2>{p.nome}</h2>
          <p className="id-rank">Nível {p.nivel} <span>•</span> {p.titulo}</p>
          <dl>
            <div><dt>Patente</dt><dd className="id-patente"><ShieldCheck size={20}/>{atual.nome}</dd></div>
            <div><dt>Matrícula</dt><dd className="id-account-code">{p.matricula}</dd></div>
            <div><dt>E-mail</dt><dd>{p.email || "Não informado"}</dd></div>
            <div><dt>No Study Pro desde</dt><dd>{p.ingresso}</dd></div>
          </dl>
        </div>
      </div>
      <div className="id-progress">
        <div><strong>Rumo ao nível {p.nivel + 1}</strong><span>Faltam {250 - xpNivel} XP</span></div>
        <progress aria-label="Progresso até o próximo nível" max={250} value={xpNivel}/>
        <small>{proxima ? "Próxima patente · " + proxima.nome + " no nível " + proxima.nivel : "Patente máxima alcançada"}</small>
      </div>
    </section>
    <div className="id-stats">
      {estatisticas.map(({ nome, valor, icone: Icone }) =>
        <article key={nome}><span><Icone size={17}/>{nome}</span><strong>{valor.toLocaleString("pt-BR")}</strong></article>)}
    </div>
  </>;
}
