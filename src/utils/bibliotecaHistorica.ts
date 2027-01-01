import type { Materia } from "../types";
import { chaveDaMateria } from "./desempenhoMaterias";
import { materialPertenceAMateria, type ReferenciaAssuntoMaterial } from "./correspondenciaMateriais";
import { normalizarTexto } from "./materiaPessoal";

type Cadastro = Pick<ReferenciaAssuntoMaterial,"materia"|"materiaId"|"assunto"|"assuntoId"|"modulo">;

// Só a biblioteca usa os códigos antigos. Não renomear a disciplina nem recalcular métricas.
export function disciplinaDoMaterial(material: Pick<Cadastro,"materia"|"materiaId">, materias: readonly Materia[]) {
  if (material.materiaId) {
    const exata = materias.find(m => m.id === material.materiaId);
    if (exata) return exata;
  }
  const candidatas = materias.filter(m => materialPertenceAMateria(material, {
    materia:m.nome, materiaId:m.id, materiaIdsLegados:m.idsLegados
  }));
  return candidatas.length === 1 ? candidatas[0] : undefined;
}

// Recurso de um tópico coletivo. Mostrar a origem sem atribuir a aula, nota ou revisão a cada filho.
const compartilhados = [
  ["constitucional","direito a vida e igualdade",["direito a vida","direito a igualdade"]],
  ["rlm","conectivos, tabelas-verdade e negacao",["conectivos logicos","tabelas-verdade","negacao de proposicoes"]],
  ["historia","guerra dos mascates e revolucao pernambucana",["guerra dos mascates","revolucao pernambucana"]],
  ["historia","a presenca holandesa, o governo nassau e a insurreicao pernambucana",
    ["presenca holandesa e governo nassau","insurreicao pernambucana"]],
] as const;

export function apoioDoGrupo(material: Cadastro, destino: ReferenciaAssuntoMaterial) {
  if (!destino.identidadeConteudoId || !materialPertenceAMateria(material,destino) ||
    destino.assuntoId?.startsWith("individual:") || material.assuntoId?.startsWith("individual:")) return false;
  const disciplina = chaveDaMateria(destino.materia);
  return compartilhados.some(([chave,titulo,filhos]) =>
    (chave === disciplina || (chave === "historia" && ["historia pe","historia de pernambuco"].includes(disciplina))) &&
    titulo === normalizarTexto(material.assunto) &&
    filhos.some(filho => filho === normalizarTexto(destino.assunto)));
}
