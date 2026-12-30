import type { QuestaoIA } from "../types/index";

export type PreferenciaReusoIA =
  | "banco"
  | "completar"
  | "nao_respondidas"
  | "misturar";

export function normalizarChaveIA(valor: string) {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function chaveConteudoQuestaoIA(
  questao: Pick<QuestaoIA, "materia" | "assunto" | "enunciado">
) {
  return normalizarChaveIA(
    `${questao.materia}::${questao.assunto}::${questao.enunciado}`
  );
}

export function assinaturaCadernoIA(questoes: QuestaoIA[]) {
  return questoes
    .map(chaveConteudoQuestaoIA)
    .sort()
    .join("|");
}

export function selecionarQuestoesParaReuso(
  questoes: QuestaoIA[],
  idsRespondidos: ReadonlySet<string>,
  quantidade: number,
  preferencia: PreferenciaReusoIA,
  aleatorio: () => number = Math.random
) {
  const unicas = [...new Map(questoes.map(q => [q.id, q])).values()];
  const sorteadas = embaralhar(unicas, aleatorio);
  const novas = sorteadas.filter(q => !idsRespondidos.has(q.id));
  const vistas = sorteadas.filter(q => idsRespondidos.has(q.id));
  const candidatas = preferencia === "nao_respondidas" ? novas
    : preferencia === "banco" ? sorteadas
    : preferencia === "completar" ? [...novas, ...vistas]
    : novas.length >= vistas.length
      ? novas.flatMap((q, i) => vistas[i] ? [q, vistas[i]] : [q])
      : vistas.flatMap((q, i) => novas[i] ? [novas[i], q] : [q]);
  const reutilizadas = candidatas.slice(0, Math.max(0, quantidade));

  return {
    reutilizadas,
    quantidadeGerar: Math.max(0, quantidade - reutilizadas.length),
  };
}

export function embaralhar<T>(
  itens: T[],
  aleatorio: () => number = Math.random
) {
  const resultado = [...itens];

  for (let indice = resultado.length - 1; indice > 0; indice -= 1) {
    const destino = Math.floor(aleatorio() * (indice + 1));
    [resultado[indice], resultado[destino]] = [
      resultado[destino],
      resultado[indice],
    ];
  }

  return resultado;
}

export async function fingerprintQuestaoIA(questao: QuestaoIA) {
  const letras = ["A", "B", "C", "D", "E"] as const;
  const conteudo = [
    questao.materia,
    questao.assunto,
    questao.banca,
    questao.enunciado,
    ...letras.map((letra) => `${letra}:${questao.alternativas[letra]}`),
    questao.respostaCorreta,
  ]
    .map(normalizarChaveIA)
    .join("::");

  const bytes = new TextEncoder().encode(conteudo);
  const digest = await crypto.subtle.digest("SHA-256", bytes);

  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function ehUuid(valor: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    valor
  );
}

// O cadastro pessoal também gera UUID, mas não tem linha no catálogo compartilhado.
export function pertenceAoCatalogo(q: Pick<QuestaoIA, "origem" | "id">) {
  return q.origem !== "pessoal" && ehUuid(q.id);
}

export function reconciliarQuestoesComCatalogo(
  locais: QuestaoIA[],
  ativas: QuestaoIA[],
  validar: (q: QuestaoIA) => boolean = q => q.origem !== "pessoal"
) {
  const porId = new Map(ativas.map((q) => [q.id, q]));
  return locais.flatMap((q) => {
    if (!validar(q)) return [q];
    const atual = porId.get(q.id);
    return atual ? [{ ...q, ...atual,
      // O gabarito vem do catálogo. O destino do registro é o escolhido no treino.
      materia: q.materia, materiaId: q.materiaId ?? atual.materiaId,
      modulo: q.modulo ?? atual.modulo, moduloId: q.moduloId ?? atual.moduloId,
      assunto: q.assunto, assuntoId: q.assuntoId ?? atual.assuntoId,
    }] : [];
  });
}
