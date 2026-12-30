import type { Assunto, Materia, Modulo, Prioridade } from "../types";

export function normalizarTexto(texto: string) {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/\s+/g, " ");
}

export function criarIdUnico(texto: string) {
  const base = normalizarTexto(texto).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return (base || "item") + "-" + crypto.randomUUID().slice(0, 8);
}

export function novoAssuntoManual(materia: string, modulo: string, nome: string, prioridade: Prioridade): Assunto {
  return {
    id: criarIdUnico([materia, modulo, nome].join("-")),
    nome: nome.trim(), prioridade, concluido: false, origemConteudo: "manual",
    resumo: "", anotacoes: "", materiais: [], atualizadoEm: new Date().toISOString(),
  };
}

export function criarMateriaPessoal(nome: string, primeiro: string, prioridade: Prioridade) {
  const id = criarIdUnico(nome);
  const modulo: Modulo = { id: "modulo-pessoal-" + id, nome: "Meus assuntos", ordem: 0, assuntos: [] };
  if (primeiro.trim()) modulo.assuntos.push(novoAssuntoManual(nome, modulo.nome, primeiro, prioridade));
  const materia: Materia = { id, nome: nome.trim(), modulos: [modulo], assuntos: modulo.assuntos };
  return { materia, modulo };
}

export function moduloPessoal(materia: Materia) {
  return materia.modulos?.find(m => m.id === "modulo-pessoal-" + materia.id);
}
