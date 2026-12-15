import { FAMILIAS_CATALOGO, identificarConteudoCatalogo } from "./catalogoAssuntosCentral";
import { chaveDaMateria } from "./desempenhoMaterias";

/** Identidade usada somente nas projeções de desempenho, nunca nos registros. */
export function assuntoCanonicoEstatisticas(materia: string, assunto: string) {
  const direto = identificarConteudoCatalogo(materia, assunto);
  const identificado = direto.disciplinaId
    ? direto
    : identificarConteudoCatalogo(chaveDaMateria(materia), assunto);

  if (identificado.confianca !== "alta" || identificado.tipo !== "subassunto" ||
      identificado.idsSubassuntos.length !== 1) return null;

  const familia = FAMILIAS_CATALOGO.find((item) => item.id === identificado.familiaId);
  const sub = familia?.subassuntos.find((item) => item.id === identificado.idsSubassuntos[0]);
  if (!sub || sub.tipo === "material") return null;

  return {
    chave: `catalogo::${identificado.disciplinaId}::${sub.id}`,
    nome: sub.nome,
  };
}
