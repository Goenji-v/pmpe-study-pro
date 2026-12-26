import { armazenamentoLocalDaConta as localStorage, armazenamentoSessaoDaConta as sessionStorage } from "./armazenamentoConta";
import { supabase } from "../lib/supabase";
import type {
  QuestaoIA,
  TipoSessaoQuestoesIA,
} from "../types/index";
import { CHAVE_ORIGEM_REVISAO_QUESTOES, inferirTipoSessaoQuestoesIA } from "../utils/resultadoQuestoesIA";
import { assinaturaCadernoIA } from "./catalogoQuestoesIAUtils";
import { obterEscopoArmazenamento } from "./armazenamentoConta";

export type CadernoSimuladoIA = {
  id: string;
  nome: string;
  materia: string;
  modulo?: string;
  assunto: string;
  banca: string;
  dificuldade: string;
  questoes: QuestaoIA[];
  criadoEm: string;
  atualizadoEm: string;
  estatisticas?: EstatisticasCadernoIA;
  tipo?: TipoSessaoQuestoesIA;
  geracaoId?: string;
};

export type EstatisticasCadernoIA = {
  tentativas: number;
  acertos: number;
  erros: number;
  emBranco: number;
  aproveitamento: number;
  ultimaTentativaEm: string;
};

type RegistroBanco = {
  id: string;
  dados: CadernoSimuladoIA;
  created_at: string;
  updated_at: string;
};

const CHAVE_LOCAL = "pmpe_cadernos_simulados_ia";
const CHAVE_QUESTOES_ATIVAS = "pmpe_questoes_ia";
const CHAVE_TIPO_SESSAO_ATIVA = "pmpe:sessao-questoes-ia:tipo";
export const CHAVE_RASCUNHO_QUESTOES_IA = "pmpe:questoes-ia:rascunho";

export async function listarCadernosSimuladosIA(): Promise<CadernoSimuladoIA[]> {
  const escopoInicial = obterEscopoArmazenamento();
  const locais = carregarLocais();

  const { data, error } = await supabase
    .from("cadernos_simulados_ia")
    .select("id,dados,created_at,updated_at")
    .order("updated_at", { ascending: false });

  if (error) {
    console.error("Erro ao carregar cadernos IA:", error);
    return ordenar(locais);
  }

  const remotos = ((data ?? []) as RegistroBanco[]).map((registro) => ({
    ...registro.dados,
    id: registro.id,
    criadoEm: registro.dados.criadoEm || registro.created_at,
    atualizadoEm: registro.dados.atualizadoEm || registro.updated_at,
  }));

  const mapa = new Map<string, CadernoSimuladoIA>();
  locais.forEach((item) => mapa.set(item.id, item));
  remotos.forEach((item) => mapa.set(item.id, item));

  const unidos = normalizarDuplicados(
    Array.from(mapa.values())
  );
  if (obterEscopoArmazenamento() !== escopoInicial) return [];
  salvarLocais(unidos);
  return unidos;
}

export async function salvarCadernoSimuladoIA(
  caderno: CadernoSimuladoIA
): Promise<CadernoSimuladoIA> {
  const escopoInicial = obterEscopoArmazenamento();
  salvarLocal(caderno);

  const {
    data: { user },
    error: erroUsuario,
  } = await supabase.auth.getUser();

  if (obterEscopoArmazenamento() !== escopoInicial || (escopoInicial && user?.id !== escopoInicial.usuarioId)) return caderno;
  if (erroUsuario || !user) {
    if (erroUsuario) {
      console.error("Erro ao identificar usuário do caderno IA:", erroUsuario);
    }
    return caderno;
  }

  const { error } = await supabase
    .from("cadernos_simulados_ia")
    .upsert(
      {
        id: caderno.id,
        user_id: user.id,
        dados: caderno,
        updated_at: caderno.atualizadoEm,
      },
      { onConflict: "id" }
    );

  if (error) {
    console.error("Erro ao salvar caderno IA:", error);
  }

  return caderno;
}

export async function excluirCadernoSimuladoIA(id: string): Promise<void> {
  salvarLocais(carregarLocais().filter((item) => item.id !== id));

  const { error } = await supabase
    .from("cadernos_simulados_ia")
    .delete()
    .eq("id", id);

  if (error) {
    throw new Error("Não foi possível excluir o caderno agora.");
  }
}

export async function registrarQuestoesAtuaisComoCaderno(
  tipo?: TipoSessaoQuestoesIA,
  geracaoId?: string
): Promise<CadernoSimuladoIA | null> {
  const questoes = carregarQuestoesAtuais();
  if (questoes.length === 0) return null;

  const assinaturaAtual = assinatura(questoes);
  const existentes = await listarCadernosSimuladosIA();
  const jaExiste = existentes.find(
    (caderno) => assinatura(caderno.questoes) === assinaturaAtual
  );

  if (jaExiste) {
    if (
      (tipo && jaExiste.tipo !== tipo) ||
      (geracaoId && jaExiste.geracaoId !== geracaoId)
    ) {
      const atualizado = {
        ...jaExiste,
        ...(tipo ? { tipo } : {}),
        ...(geracaoId ? { geracaoId } : {}),
        atualizadoEm: new Date().toISOString(),
      };
      await salvarCadernoSimuladoIA(atualizado);
      return atualizado;
    }

    return jaExiste;
  }

  const agora = new Date().toISOString();
  const primeira = questoes[0];
  const assuntos = Array.from(
    new Set(questoes.map((item) => item.assunto).filter(Boolean))
  );

  const assunto =
    assuntos.length === 1
      ? assuntos[0]
      : assuntos.length > 1
        ? `${assuntos[0]} + ${assuntos.length - 1}`
        : "Assuntos diversos";

  const caderno: CadernoSimuladoIA = {
    id: crypto.randomUUID(),
    nome: `${primeira?.materia || "Simulado IA"} — ${assunto}`,
    materia: primeira?.materia || "Misto",
    modulo: primeira?.modulo,
    assunto,
    banca: primeira?.banca || "Não informada",
    dificuldade: obterDificuldade(questoes),
    questoes,
    criadoEm: agora,
    atualizadoEm: agora,
    tipo: tipo ?? inferirTipoSessaoQuestoesIA(questoes),
    ...(geracaoId ? { geracaoId } : {}),
  };

  await salvarCadernoSimuladoIA(caderno);
  return caderno;
}

export function ativarCadernoSimuladoIA(caderno: CadernoSimuladoIA) {
  const salvo = sessionStorage.getItem(CHAVE_ORIGEM_REVISAO_QUESTOES);
  if (salvo) {
    try {
      const origem = JSON.parse(salvo);
      if (!caderno.geracaoId || origem.geracaoId !== caderno.geracaoId || origem.cadernoId !== caderno.id) {
        sessionStorage.removeItem(CHAVE_ORIGEM_REVISAO_QUESTOES);
      }
    } catch {
      sessionStorage.removeItem(CHAVE_ORIGEM_REVISAO_QUESTOES);
    }
  }
  sessionStorage.removeItem(CHAVE_RASCUNHO_QUESTOES_IA);
  localStorage.setItem(
    CHAVE_QUESTOES_ATIVAS,
    JSON.stringify(caderno.questoes)
  );
  sessionStorage.setItem("pmpe:caderno-simulado-ia:ativo", caderno.id);
  definirTipoSessaoQuestoesIAAtiva(
    caderno.tipo ?? inferirTipoSessaoQuestoesIA(caderno.questoes)
  );
}

export function obterCadernoSimuladoIAAtivoId() {
  return sessionStorage.getItem("pmpe:caderno-simulado-ia:ativo");
}

export function limparCadernoSimuladoIAAtivo() {
  sessionStorage.removeItem(CHAVE_ORIGEM_REVISAO_QUESTOES);
  sessionStorage.removeItem("pmpe:caderno-simulado-ia:ativo");
}

export function definirTipoSessaoQuestoesIAAtiva(
  tipo: TipoSessaoQuestoesIA
) {
  sessionStorage.setItem(CHAVE_TIPO_SESSAO_ATIVA, tipo);
}

export function obterTipoSessaoQuestoesIAAtiva(
  questoes: QuestaoIA[] = []
): TipoSessaoQuestoesIA {
  const tipo = sessionStorage.getItem(CHAVE_TIPO_SESSAO_ATIVA);
  return tipo === "questoes" || tipo === "simulado"
    ? tipo
    : inferirTipoSessaoQuestoesIA(questoes);
}

export async function registrarResultadoCadernoSimuladoIA(
  cadernoId: string,
  resultado: Omit<EstatisticasCadernoIA, "tentativas">
): Promise<void> {
  const caderno = (await listarCadernosSimuladosIA()).find(
    (item) => item.id === cadernoId
  );

  if (!caderno) return;

  await salvarCadernoSimuladoIA({
    ...caderno,
    atualizadoEm: new Date().toISOString(),
    estatisticas: {
      tentativas: (caderno.estatisticas?.tentativas ?? 0) + 1,
      ...resultado,
    },
  });
}

function carregarQuestoesAtuais(): QuestaoIA[] {
  const salvo = localStorage.getItem(CHAVE_QUESTOES_ATIVAS);
  if (!salvo) return [];

  try {
    const valor: unknown = JSON.parse(salvo);
    return Array.isArray(valor) ? (valor as QuestaoIA[]) : [];
  } catch {
    return [];
  }
}

function carregarLocais(): CadernoSimuladoIA[] {
  const salvo = localStorage.getItem(CHAVE_LOCAL);
  if (!salvo) return [];

  try {
    const valor: unknown = JSON.parse(salvo);
    return Array.isArray(valor) ? (valor as CadernoSimuladoIA[]) : [];
  } catch {
    return [];
  }
}

function salvarLocal(caderno: CadernoSimuladoIA) {
  const mapa = new Map(carregarLocais().map((item) => [item.id, item]));
  mapa.set(caderno.id, caderno);
  salvarLocais(Array.from(mapa.values()));
}

function salvarLocais(cadernos: CadernoSimuladoIA[]) {
  localStorage.setItem(CHAVE_LOCAL, JSON.stringify(ordenar(cadernos)));
}

function normalizarDuplicados(
  cadernos: CadernoSimuladoIA[]
) {
  const grupos = new Map<
    string,
    CadernoSimuladoIA
  >();

  for (const caderno of cadernos) {
    const chave =
      caderno.geracaoId?.trim()
        ? `geracao:${caderno.geracaoId.trim()}`
        : `assinatura:${assinatura(caderno.questoes)}`;

    const existente = grupos.get(chave);

    if (!existente) {
      grupos.set(chave, caderno);
      continue;
    }

    grupos.set(
      chave,
      escolherCadernoMaisCompleto(
        existente,
        caderno
      )
    );
  }

  return ordenar(
    Array.from(grupos.values())
  );
}

function escolherCadernoMaisCompleto(
  a: CadernoSimuladoIA,
  b: CadernoSimuladoIA
) {
  const tentativasA =
    a.estatisticas?.tentativas ?? 0;
  const tentativasB =
    b.estatisticas?.tentativas ?? 0;

  const atualizadoA =
    new Date(
      a.atualizadoEm || a.criadoEm
    ).getTime();
  const atualizadoB =
    new Date(
      b.atualizadoEm || b.criadoEm
    ).getTime();

  const preferido =
    tentativasB > tentativasA ||
    (
      tentativasB === tentativasA &&
      atualizadoB > atualizadoA
    )
      ? b
      : a;

  const outro =
    preferido.id === a.id
      ? b
      : a;

  const criadoEm =
    new Date(a.criadoEm).getTime() <=
    new Date(b.criadoEm).getTime()
      ? a.criadoEm
      : b.criadoEm;

  return {
    ...preferido,
    criadoEm,
    atualizadoEm:
      atualizadoA >= atualizadoB
        ? a.atualizadoEm
        : b.atualizadoEm,
    geracaoId:
      preferido.geracaoId ||
      outro.geracaoId,
    estatisticas:
      escolherEstatisticasMaisCompletas(
        preferido.estatisticas,
        outro.estatisticas
      ),
  };
}

function escolherEstatisticasMaisCompletas(
  a?: EstatisticasCadernoIA,
  b?: EstatisticasCadernoIA
) {
  if (!a) return b;
  if (!b) return a;

  if (a.tentativas !== b.tentativas) {
    return a.tentativas > b.tentativas
      ? a
      : b;
  }

  return new Date(a.ultimaTentativaEm).getTime() >=
    new Date(b.ultimaTentativaEm).getTime()
    ? a
    : b;
}

function ordenar(cadernos: CadernoSimuladoIA[]) {
  return [...cadernos].sort(
    (a, b) =>
      new Date(b.atualizadoEm || b.criadoEm).getTime() -
      new Date(a.atualizadoEm || a.criadoEm).getTime()
  );
}

function assinatura(questoes: QuestaoIA[]) {
  return assinaturaCadernoIA(questoes);
}

function obterDificuldade(questoes: QuestaoIA[]) {
  const dificuldades = Array.from(
    new Set(questoes.map((item) => item.dificuldade).filter(Boolean))
  );
  return dificuldades.length === 1 ? dificuldades[0] : "Mista";
}
