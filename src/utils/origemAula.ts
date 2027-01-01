import type { AulaAssunto } from "../types";

// A conta pode manter os links antigos mesmo depois de trocar de curso.
// Nunca inferir a origem a partir da disciplina ou do curso ativo.
export function origemDaAula(aula: Pick<AulaAssunto, "url" | "origemCurso">) {
  let host = "";
  if (aula.url) {
    try { host = new URL(aula.url).hostname; }
    catch { /* Um link incompleto ainda pode ter metadados de importação. */ }
  }
  if (host === "rotapolicial.curseduca.pro") return "Rota do Policial";
  if (host === "resumodoconcurseiro.com.br" || host.endsWith(".resumodoconcurseiro.com.br") ||
      aula.origemCurso?.cursoId === "rdc-pmpe-g4uvgyi") return "RDC";
  return aula.origemCurso?.cursoNome?.trim() || undefined;
}
