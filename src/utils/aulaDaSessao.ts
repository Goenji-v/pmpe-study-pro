import type { AulaAssunto } from "../types";
import { idAulaAtual } from "./blocosConteudo";

// A Central recebe tanto IDs do curso antigo quanto links vindos do plano.
// Uma URL compartilhada por várias aulas não permite escolher uma delas.
export function resolverAulaDaSessao(
  aulas: readonly AulaAssunto[], id?: string, url?: string
) {
  const porId = id && (aulas.find(a => a.id === id) ?? aulas.find(a => a.id === idAulaAtual(id)));
  if (porId) return porId;
  const peloLink = url ? aulas.filter(a => a.url === url) : [];
  if (peloLink.length === 1) return peloLink[0];
  if (!id && aulas.length === 1) return aulas[0];
  return undefined;
}

export function tituloDaAula(aula: AulaAssunto, indice: number) {
  const numero = String(indice + 1).padStart(2, "0");
  const nome = aula.nome.trim().replace(/^aula\s*\d+\s*[-–—:.]\s*/i, "");
  return /^aula\s*\d*$/i.test(nome) || !nome ? "Aula " + numero : "Aula " + numero + " · " + nome;
}

// O aluno pode ter terminado a sessão de teoria sem encerrar o assunto.
// A seleção para revisar e o desempenho em questões não alteram este indicador.
export function aulaVista(aula: AulaAssunto) {
  return aula.concluida || aula.progresso?.status === "concluida";
}
