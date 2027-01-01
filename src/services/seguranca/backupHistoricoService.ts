import { supabase } from "../../lib/supabase";

import type { EstadoAppNuvem } from "../sincronizacaoService";

export type TipoBackupHistorico =
  | "backup_incremental"
  | "backup_oficial_meio_dia"
  | "backup_oficial_fechamento";

export type BackupHistoricoNuvem = {
  id: string;
  nome: string;
  criadoEm: string;
  tipo: TipoBackupHistorico;
  diaLocal: string;
  janela?: string;
  syncRevision: number;
  alteracoes?: ResumoAlteracoesBackup;
};

export type ResumoEstadoBackup = {
  sessoes: number;
  questoes: number;
  revisoes: number;
  simulados: number;
  missoesConcluidas: number;
};

export type ResumoAlteracoesBackup = {
  sessoes: number;
  questoes: number;
  revisoes: number;
  simulados: number;
  missoesConcluidas: number;
};

type LinhaBackup = {
  id: string;
  nome: string;
  dados: unknown;
  created_at: string;
};

const tiposHistorico: TipoBackupHistorico[] = [
  "backup_incremental", "backup_oficial_meio_dia", "backup_oficial_fechamento",
];

export async function carregarBackupHistorico(usuarioId: string, id: string) {
  const { data, error } = await supabase.from("backups")
    .select("id,nome,dados,created_at")
    .eq("user_id", usuarioId).eq("id", id).abortSignal(AbortSignal.timeout(25_000)).single();
  if (error) throw new Error("Não foi possível abrir o backup: " + error.message);
  const backup = normalizarLinha(data as LinhaBackup);
  if (!backup) throw new Error("O conteúdo deste backup está indisponível.");
  return backup;
}

export async function registrarBackupIncrementalNuvem(
  usuarioId: string,
  estado: EstadoAppNuvem
) {
  if (!usuarioId) return;

  const agora = new Date();
  const local = obterHorarioRecife(agora);
  const janela = obterJanela(local.hora);
  const nome = `Auto ${local.dia} ${janela}`;
  const resumo = resumirEstado(estado);

  const { data: recentes, error: erroConsulta } = await supabase
    .from("backups")
    .select("id,nome,created_at,resumo:dados->resumo,revisao:dados->>syncRevision")
    .eq("user_id", usuarioId)
    .in("dados->>tipo", tiposHistorico)
    .order("created_at", { ascending: false })
    .limit(1).abortSignal(AbortSignal.timeout(20_000));

  if (erroConsulta) {
    throw new Error(
      `Não foi possível consultar o histórico de backups: ${erroConsulta.message}`
    );
  }

  const anterior = recentes?.[0];
  const revisao = obterRevisao(estado);
  // Uma cópia atrasada de outro aparelho não pode substituir uma mais nova.
  if (Number(anterior?.revisao) >= revisao) return;
  let resumoAnterior = anterior?.resumo as ResumoEstadoBackup | undefined;
  if (anterior && !resumoAnterior) {
    resumoAnterior = (await carregarBackupHistorico(usuarioId, anterior.id)).resumo;
  }
  const alteracoes = calcularAlteracoes(resumoAnterior, resumo);

  const criadoEm = agora.toISOString();
  const linha = {
    user_id: usuarioId, nome, versao: 18, created_at: criadoEm,
    dados: {
      tipo: "backup_incremental", diaLocal: local.dia, janela, criadoEm,
      syncRevision: revisao, estado, resumo, alteracoes,
    },
  };

  let alvo: { id: string; created_at: string; revisao: unknown } | null = anterior?.nome === nome ? anterior : null;
  if (!alvo) {
    const { error } = await supabase.from("backups").insert(linha)
      .abortSignal(AbortSignal.timeout(25_000));
    if (!error) return;
    if (error.code !== "23505") throw new Error("Falha ao criar a cópia automática.");
    // Um fechamento oficial ou uma gravação simultânea pode ocultar a janela atual.
    const consulta = await supabase.from("backups").select("id,created_at,revisao:dados->>syncRevision")
      .eq("user_id", usuarioId).eq("nome", nome).eq("dados->>tipo","backup_incremental")
      .abortSignal(AbortSignal.timeout(20_000)).single();
    if (consulta.error || !consulta.data) throw new Error("Não foi possível conferir a cópia anterior.");
    alvo = consulta.data;
  }
  if (!alvo) throw new Error("Cópia não localizada.");
  if (Number(alvo.revisao) >= revisao) return;
  const atualizacao = await supabase.from("backups").update(linha)
    .eq("user_id", usuarioId).eq("id", alvo.id).eq("created_at", alvo.created_at)
    .eq("dados->>tipo", "backup_incremental")
    .select("id").abortSignal(AbortSignal.timeout(25_000)).single();
  if (atualizacao.error || !atualizacao.data) throw new Error("Falha ao confirmar a cópia automática.");
}

/** Consulta apenas metadados da última cópia da conta; não baixa o estado. */
export async function consultarUltimoBackupNuvem(usuarioId: string): Promise<string | null> {
  const { data, error } = await supabase.from("backups")
    .select("created_at,criadoEm:dados->>criadoEm")
    .eq("user_id", usuarioId)
    .in("dados->>tipo", tiposHistorico)
    .order("created_at", { ascending: false }).limit(1);
  if (error) throw new Error("Não foi possível consultar a última cópia na nuvem.");
  return data?.[0]?.criadoEm ?? data?.[0]?.created_at ?? null;
}

export async function listarBackupsHistoricoNuvem(
  usuarioId: string
): Promise<BackupHistoricoNuvem[]> {
  const limite = new Date();
  limite.setDate(limite.getDate() - 14);

  const { data, error } = await supabase
    .from("backups")
    .select("id,nome,created_at,tipo:dados->>tipo,diaLocal:dados->>diaLocal,janela:dados->>janela,criadoEm:dados->>criadoEm,syncRevision:dados->syncRevision,alteracoes:dados->alteracoes")
    .eq("user_id", usuarioId)
    .in("dados->>tipo", tiposHistorico)
    .gte("created_at", limite.toISOString())
    .order("created_at", { ascending: false })
    .limit(120);

  if (error) {
    throw new Error(
      `Não foi possível carregar o histórico de backups: ${error.message}`
    );
  }

  return (data ?? []).map((linha) => ({
    id: linha.id,
    nome: linha.nome,
    tipo: linha.tipo as TipoBackupHistorico,
    criadoEm: linha.criadoEm ?? linha.created_at,
    diaLocal: linha.diaLocal ?? obterHorarioRecife(new Date(linha.created_at)).dia,
    janela: linha.janela ?? undefined,
    syncRevision: Number(linha.syncRevision ?? 0),
    alteracoes: linha.alteracoes as ResumoAlteracoesBackup | undefined,
  }));
}

export function resumirEstado(
  estado: EstadoAppNuvem
): ResumoEstadoBackup {
  return {
    sessoes: estado.sessoes.length,
    questoes: estado.questoes.length,
    revisoes: estado.revisoes.length,
    simulados: estado.simulados.length,
    missoesConcluidas: estado.missoesConcluidas.length,
  };
}

function normalizarLinha(
  linha: LinhaBackup
) {
  if (!linha.dados || typeof linha.dados !== "object") {
    return null;
  }

  const dados = linha.dados as {
    tipo?: unknown;
    diaLocal?: unknown;
    janela?: unknown;
    criadoEm?: unknown;
    syncRevision?: unknown;
    estado?: unknown;
    resumo?: unknown;
    alteracoes?: unknown;
  };

  if (
    dados.tipo !== "backup_incremental" &&
    dados.tipo !== "backup_oficial_meio_dia" &&
    dados.tipo !== "backup_oficial_fechamento"
  ) {
    return null;
  }

  if (!dados.estado || typeof dados.estado !== "object") {
    return null;
  }

  const estado = dados.estado as EstadoAppNuvem;
  const resumo =
    dados.resumo && typeof dados.resumo === "object"
      ? (dados.resumo as ResumoEstadoBackup)
      : resumirEstado(estado);

  return {
    id: linha.id,
    nome: linha.nome,
    criadoEm:
      typeof dados.criadoEm === "string"
        ? dados.criadoEm
        : linha.created_at,
    tipo: dados.tipo,
    diaLocal:
      typeof dados.diaLocal === "string"
        ? dados.diaLocal
        : obterHorarioRecife(new Date(linha.created_at)).dia,
    janela:
      typeof dados.janela === "string"
        ? dados.janela
        : undefined,
    syncRevision:
      typeof dados.syncRevision === "number"
        ? dados.syncRevision
        : obterRevisao(estado),
    estado,
    resumo,
    alteracoes:
      dados.alteracoes && typeof dados.alteracoes === "object"
        ? (dados.alteracoes as ResumoAlteracoesBackup)
        : undefined,
  };
}

function calcularAlteracoes(
  anterior: ResumoEstadoBackup | undefined,
  atual: ResumoEstadoBackup
): ResumoAlteracoesBackup {
  if (!anterior) {
    return { ...atual };
  }

  return {
    sessoes: atual.sessoes - anterior.sessoes,
    questoes: atual.questoes - anterior.questoes,
    revisoes: atual.revisoes - anterior.revisoes,
    simulados: atual.simulados - anterior.simulados,
    missoesConcluidas:
      atual.missoesConcluidas - anterior.missoesConcluidas,
  };
}

function obterRevisao(estado: EstadoAppNuvem) {
  return typeof estado.syncRevision === "number" &&
    Number.isFinite(estado.syncRevision)
    ? Math.max(0, Math.floor(estado.syncRevision))
    : 0;
}

function obterHorarioRecife(data: Date) {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Recife",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(data);

  const mapa = Object.fromEntries(
    partes.map((parte) => [parte.type, parte.value])
  );

  return {
    dia: `${mapa.year}-${mapa.month}-${mapa.day}`,
    hora: Number(mapa.hour),
  };
}

function obterJanela(hora: number) {
  if (hora >= 5 && hora < 11) return "manhã";
  if (hora >= 11 && hora < 17) return "tarde";
  if (hora >= 17 && hora < 23) return "noite";
  return "madrugada";
}
