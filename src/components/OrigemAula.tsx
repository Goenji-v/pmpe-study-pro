import type { AulaAssunto } from "../types";
import { origemDaAula } from "../utils/origemAula";
import "./OrigemAula.css";

export function OrigemAula({aula}: {aula: AulaAssunto}) {
  const origem = origemDaAula(aula);
  return origem ? <span className="sp-origem-aula" data-rota={origem === "Rota do Policial" || undefined}>{origem}</span> : null;
}
