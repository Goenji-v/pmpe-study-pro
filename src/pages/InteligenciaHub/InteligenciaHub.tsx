import Termometro from "./Termometro";
import { lazy, Suspense, useState } from "react";
import { useSearchParams } from "react-router-dom";

import "./InteligenciaHub.css";

const CentralInteligencia = lazy(
  () => import("../CentralInteligencia/CentralInteligencia")
);
const RelatorioInteligente = lazy(
  () => import("../RelatorioInteligente/RelatorioInteligente")
);
const IACoach = lazy(
  () => import("../IACoach/IACoach")
);

type AbaInteligencia = "visao-geral" | "central" | "relatorio" | "coach";

const ABAS: Array<{
  id: AbaInteligencia;
  titulo: string;
  descricao: string;
}> = [
  {
    id: "visao-geral",
    titulo: "Visão geral",
    descricao: "Evolução e erros",
  },
  {
    id: "central",
    titulo: "Central Inteligente",
    descricao: "Bancas e desempenho",
  },
  {
    id: "relatorio",
    titulo: "Relatórios",
    descricao: "Evolução e histórico",
  },
  {
    id: "coach",
    titulo: "IA Coach",
    descricao: "Consulta opcional",
  },
];

export default function InteligenciaHub() {
  const [parametros, setParametros] = useSearchParams();
  const valorAba = parametros.get("aba");
  const abaAtiva: AbaInteligencia =
    valorAba === "central" || valorAba === "relatorio" || valorAba === "coach"
      ? valorAba
      : "visao-geral";

  function selecionarAba(aba: AbaInteligencia) {
    if (aba === "visao-geral") {
      setParametros({ aba: "visao-geral" });
      return;
    }

    setParametros({ aba });
  }

  return (
    <section className="inteligencia-hub">
      <nav className="inteligencia-hub-abas" aria-label="Áreas da inteligência">
        {ABAS.map((aba) => (
          <button
            key={aba.id}
            type="button"
            className={abaAtiva === aba.id ? "ativo" : ""}
            aria-current={abaAtiva === aba.id ? "page" : undefined}
            onClick={() => selecionarAba(aba.id)}
          >
            <strong>{aba.titulo}</strong>
            <span>{aba.descricao}</span>
          </button>
        ))}
      </nav>

      <div className="inteligencia-hub-conteudo">
        <Suspense fallback={<div className="inteligencia-hub-carregando">Carregando análise...</div>}>
          {abaAtiva === "visao-geral" && <Termometro />}
          {abaAtiva === "central" && <CentralInteligencia />}
          {abaAtiva === "relatorio" && <RelatorioInteligente />}
          {abaAtiva === "coach" && <IACoach />}
        </Suspense>
      </div>
    </section>
  );
}
