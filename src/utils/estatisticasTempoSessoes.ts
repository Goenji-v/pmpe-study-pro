import { chaveDaMateria } from "./desempenhoMaterias";

const nomesCanonicos: Record<string, string> = {
  portugues: "Português",
  rlm: "Raciocínio Lógico e Matemática",
  constitucional: "Direito Constitucional",
  "direitos humanos": "Direitos Humanos",
};

export function nomeMateriaSessao(nome: string | undefined) {
  const original = nome?.trim() || "Sem matéria";
  return nomesCanonicos[chaveDaMateria(original)] ?? original;
}

export function rotuloSessoes(n: number) {
  return n + (n === 1 ? " sessão" : " sessões");
}

export function calcularPorMateria(sessoes: ReadonlyArray<{ materia?: string; minutos: number }>, minutosTotais: number) {
  const grupos = new Map<string, { materia: string; minutos: number; sessoes: number }>();
  for (const sessao of sessoes) {
    const materia = nomeMateriaSessao(sessao.materia);
    const chave = chaveDaMateria(materia);
    const atual = grupos.get(chave) ?? { materia, minutos: 0, sessoes: 0 };
    atual.minutos += Number(sessao.minutos) || 0;
    atual.sessoes += 1;
    grupos.set(chave, atual);
  }
  return [...grupos.values()].map(dados => ({
    ...dados,
    percentual: minutosTotais === 0 ? 0 : Math.round(dados.minutos / minutosTotais * 100),
  })).sort((a, b) => b.minutos - a.minutos);
}
