import type { EstadoAppNuvem } from "../services/sincronizacaoService";

// A base deve ser uma cópia realmente confirmada da revisão de origem.
// Sem base confiável, o chamador deve manter a resolução manual.
type Resultado =
  | { ok: true; estado: EstadoAppNuvem }
  | { ok: false; motivo: string };

function canonico(valor: unknown): string {
  return JSON.stringify(valor, (_chave, item: unknown) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return item;
    const registro = item as Record<string, unknown>;
    return Object.fromEntries(Object.keys(registro).sort().map(chave => [chave, registro[chave]]));
  });
}

function igual(a: unknown, b: unknown) {
  return canonico(a) === canonico(b);
}

function indexar<T>(itens: T[], chave: (item: T) => string | undefined) {
  const mapa = new Map<string, T>();
  for (const item of itens) {
    const id = chave(item);
    if (!id || mapa.has(id)) return null;
    mapa.set(id, item);
  }
  return mapa;
}

// Não ressuscita exclusões, nem escolhe a versão de uma revisão FSRS
// que recebeu alterações divergentes nos dois aparelhos.
function combinar<T>(base: T[], local: T[], nuvem: T[], chave: (item: T) => string | undefined): T[] | null {
  const b = indexar(base, chave);
  const l = indexar(local, chave);
  const n = indexar(nuvem, chave);
  if (!b || !l || !n) return null;
  for (const id of b.keys()) {
    if (!l.has(id) || !n.has(id)) return null;
  }
  const resultado: T[] = [];
  for (const id of new Set([...n.keys(), ...l.keys()])) {
    const anterior = b.get(id);
    const aparelho = l.get(id);
    const remoto = n.get(id);
    if (!l.has(id)) { resultado.push(remoto!); continue; }
    if (!n.has(id)) { resultado.push(aparelho!); continue; }
    if (igual(aparelho, remoto) || (b.has(id) && igual(remoto, anterior))) {
      resultado.push(aparelho!);
    } else if (b.has(id) && igual(aparelho, anterior)) {
      resultado.push(remoto!);
    } else {
      return null;
    }
  }
  return resultado;
}

export function reconciliarProgressoSeguro(
  base: EstadoAppNuvem | null,
  local: EstadoAppNuvem,
  nuvem: EstadoAppNuvem,
  revisaoBase: number
): Resultado {
  if (!base || !Number.isSafeInteger(revisaoBase) || revisaoBase < 0 ||
      base.syncRevision !== revisaoBase ||
      !Number.isSafeInteger(nuvem.syncRevision) || (nuvem.syncRevision ?? -1) < revisaoBase ||
      local.schemaVersion !== base.schemaVersion || nuvem.schemaVersion !== base.schemaVersion ||
      local.versao !== base.versao || nuvem.versao !== base.versao) {
    return { ok: false, motivo: "Base ou versão não confirmada" };
  }

  // Alterações estruturais, resets, economia, calendário, materiais e
  // banco de questões podem ter efeitos cruzados. Não inferir intenções.
  const estrutura = (e: EstadoAppNuvem) => ({
    materias: e.materias, configuracoes: e.configuracoes,
    bancoQuestoes: e.bancoQuestoes, simuladosGerados: e.simuladosGerados,
    migracao: e.migracao,
  });
  if (!igual(estrutura(base), estrutura(local)) || !igual(estrutura(base), estrutura(nuvem))) {
    return { ok: false, motivo: "Alteração estrutural ou configuração divergente" };
  }
  const id = (item: { id?: string }) => item.id;
  const questoes = combinar(base.questoes, local.questoes, nuvem.questoes, id);
  const sessoes = combinar(base.sessoes, local.sessoes, nuvem.sessoes, id);
  const revisoes = combinar(base.revisoes, local.revisoes, nuvem.revisoes, id);
  const simulados = combinar(base.simulados, local.simulados, nuvem.simulados, id);
  const missoesConcluidas = combinar(base.missoesConcluidas, local.missoesConcluidas, nuvem.missoesConcluidas, item => item);
  if (!questoes || !sessoes || !revisoes || !simulados || !missoesConcluidas) {
    return { ok: false, motivo: "Exclusão, identificador duplicado ou alteração concorrente incompatível" };
  }
  return { ok: true, estado: { ...nuvem, questoes, sessoes, revisoes, simulados, missoesConcluidas } };
}


// Orquestra a gravação sem depender da interface ou do cliente Supabase.
// Uma edição local durante a espera nunca autoriza descartar a fila mais nova.
export async function executarReconciliacaoProtegida(params: {
  base: EstadoAppNuvem | null;
  local: EstadoAppNuvem;
  nuvem: EstadoAppNuvem;
  revisaoBase: number;
  continuaAtual: () => boolean;
  preservar: (local: EstadoAppNuvem, nuvem: EstadoAppNuvem) => Promise<void>;
  gravar: (estado: EstadoAppNuvem, revisaoEsperada: number) => Promise<EstadoAppNuvem>;
}): Promise<EstadoAppNuvem | null> {
  const resultado = reconciliarProgressoSeguro(params.base, params.local, params.nuvem, params.revisaoBase);
  if (!resultado.ok || !params.continuaAtual()) return null;
  await params.preservar(params.local, params.nuvem);
  if (!params.continuaAtual()) return null;
  const salvo = await params.gravar(resultado.estado, params.nuvem.syncRevision!);
  // Se o aluno continuou estudando, a versão combinada está na nuvem,
  // mas não substitui o aparelho nem descarta a nova alteração pendente.
  return params.continuaAtual() ? salvo : null;
}
