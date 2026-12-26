import { CircleCheck, Clock3, ListChecks, Target } from "lucide-react";
import type { calcularMetricasDoAssunto } from "../../utils/metricasAssunto";
import "./ResumoAssunto.css";

export type MetricasAssunto = Pick<ReturnType<typeof calcularMetricasDoAssunto>,
  "minutos" | "questoes" | "certas" | "erradas" | "emBranco" | "aproveitamento" |
  "revisoesConcluidas" | "revisoesPendentes">;

export function tempoEstudado(minutos: number) {
  const total = Math.round(minutos);
  const horas = Math.floor(total / 60);
  if (!horas) return total + " min";
  return horas + "h" + (total % 60 ? " " + total % 60 + "min" : "");
}

export default function ResumoAssunto({ dados }: { dados: MetricasAssunto }) {
  return <dl className="sp-resumo">
    <div><dt><Clock3 />Tempo estudado</dt><dd>{tempoEstudado(dados.minutos)}</dd></div>
    <div><dt><ListChecks />Questões</dt><dd>{dados.questoes.toLocaleString("pt-BR")}</dd></div>
    <div><dt><Target />Taxa de acertos</dt><dd>{dados.questoes ? dados.aproveitamento + "%" : "—"}</dd></div>
    <div><dt><CircleCheck />Revisões feitas</dt><dd>{dados.revisoesConcluidas}</dd></div>
  </dl>;
}
