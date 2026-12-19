import {
  SCHEMA_VERSION_ATUAL,
} from "./schemaVersion";

export type MotivoBackupAutomatico =
  | "antes_migracao_schema"
  | "antes_migracao_edital"
  | "antes_reconciliacao_estrutural"
  | "antes_rollback"
  | "antes_restauracao_manual"
  | "antes_resolucao_conflito";

export type BackupAutomaticoLocal = {
  id: string;
  usuarioId: string;
  criadoEm: string;
  motivo: MotivoBackupAutomatico;
  schemaVersionOrigem: number;
  schemaVersionDestino: typeof SCHEMA_VERSION_ATUAL;
  checksum: string;
  dados: unknown;
};

const LIMITE_BACKUPS_AUTOMATICOS = 10;
const PREFIXO_CHAVE = "pmpe:seguranca:backups-automaticos";

function chaveDoUsuario(usuarioId: string) {
  return `${PREFIXO_CHAVE}:${usuarioId}`;
}

function obterSchemaVersion(valor: unknown): number {
  if (!valor || typeof valor !== "object") return 0;

  const objeto = valor as {
    schemaVersion?: unknown;
    versao?: unknown;
  };

  if (
    typeof objeto.schemaVersion === "number" &&
    Number.isFinite(objeto.schemaVersion)
  ) {
    return objeto.schemaVersion;
  }

  if (
    typeof objeto.versao === "number" &&
    Number.isFinite(objeto.versao)
  ) {
    return objeto.versao;
  }

  return 1;
}

function checksumTexto(texto: string) {
  // FNV-1a de 32 bits: suficiente para detectar cópias idênticas no cache
  // local sem depender de APIs assíncronas do navegador.
  let hash = 0x811c9dc5;

  for (let indice = 0; indice < texto.length; indice += 1) {
    hash ^= texto.charCodeAt(indice);
    hash = Math.imul(hash, 0x01000193);
  }

  return (hash >>> 0).toString(16).padStart(8, "0");
}

function clonarSerializavel(valor: unknown) {
  const serializado = JSON.stringify(valor);

  if (typeof serializado !== "string") {
    throw new Error("O estado atual não pôde ser serializado para backup.");
  }

  return {
    serializado,
    copia: JSON.parse(serializado) as unknown,
  };
}

export function listarBackupsAutomaticosLocais(
  usuarioId: string
): BackupAutomaticoLocal[] {
  if (typeof window === "undefined") return [];

  const bruto = window.localStorage.getItem(
    chaveDoUsuario(usuarioId)
  );

  if (!bruto) return [];

  try {
    const dados = JSON.parse(bruto) as unknown;
    if (!Array.isArray(dados)) return [];

    return dados.filter(
      (item): item is BackupAutomaticoLocal =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as BackupAutomaticoLocal).id === "string" &&
        typeof (item as BackupAutomaticoLocal).criadoEm === "string"
    );
  } catch {
    return [];
  }
}

/**
 * Reduz apenas os backups automáticos quando a cota do localStorage fica
 * pressionada. Nunca apaga o estado operacional atual nem dados da nuvem.
 */
export function limparBackupsAutomaticosDeOutrasContas(
  usuarioIdAtual: string
): number {
  if (typeof window === "undefined") return 0;

  let removidos = 0;
  const prefixo = `${PREFIXO_CHAVE}:`;
  const chaveAtual = chaveDoUsuario(usuarioIdAtual);
  const chaves: string[] = [];

  for (let indice = 0; indice < window.localStorage.length; indice += 1) {
    const chave = window.localStorage.key(indice);
    if (
      chave &&
      chave.startsWith(prefixo) &&
      chave !== chaveAtual
    ) {
      chaves.push(chave);
    }
  }

  chaves.forEach((chave) => {
    try {
      window.localStorage.removeItem(chave);
      removidos += 1;
    } catch {
      // Limpeza best-effort: nunca derruba o estado operacional atual.
    }
  });

  if (removidos > 0) {
    window.dispatchEvent(new Event("pmpe-backup-atualizado"));
  }

  return removidos;
}

export function reduzirBackupsAutomaticosLocais(
  usuarioId: string,
  limite: number
): number {
  if (typeof window === "undefined") return 0;

  const chave = chaveDoUsuario(usuarioId);
  const quantidade = Math.max(0, Math.floor(limite));
  const existentes = listarBackupsAutomaticosLocais(usuarioId)
    .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));

  if (quantidade === 0 || existentes.length === 0) {
    window.localStorage.removeItem(chave);
    window.dispatchEvent(new Event("pmpe-backup-atualizado"));
    return 0;
  }

  const mantidos = existentes.slice(0, quantidade);

  try {
    window.localStorage.setItem(
      chave,
      JSON.stringify(mantidos)
    );
    window.dispatchEvent(new Event("pmpe-backup-atualizado"));
    return mantidos.length;
  } catch {
    // Se nem a versão reduzida couber, liberar esse cache é mais seguro do que
    // bloquear a fila de sincronização. O dado principal continua preservado.
    window.localStorage.removeItem(chave);
    window.dispatchEvent(new Event("pmpe-backup-atualizado"));
    return 0;
  }
}

export function criarBackupAutomaticoLocal(
  usuarioId: string,
  estado: unknown,
  motivo: MotivoBackupAutomatico
): BackupAutomaticoLocal {
  const { serializado, copia } = clonarSerializavel(estado);
  const checksum = checksumTexto(serializado);
  const existentes = listarBackupsAutomaticosLocais(usuarioId);

  // Evita criar várias cópias exatamente iguais durante o mesmo processo de
  // inicialização/migração.
  const existenteIgual = existentes.find(
    (backup) =>
      backup.checksum === checksum &&
      backup.motivo === motivo
  );

  if (existenteIgual) {
    return existenteIgual;
  }

  const agora = new Date().toISOString();
  const backup: BackupAutomaticoLocal = {
    id: `auto-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    usuarioId,
    criadoEm: agora,
    motivo,
    schemaVersionOrigem: obterSchemaVersion(estado),
    schemaVersionDestino: SCHEMA_VERSION_ATUAL,
    checksum,
    dados: copia,
  };

  if (typeof window !== "undefined") {
    const proximos = [backup, ...existentes]
      .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))
      .slice(0, LIMITE_BACKUPS_AUTOMATICOS);

    const chave = chaveDoUsuario(usuarioId);
    let salvou = false;
    let ultimoErro: unknown = null;

    // localStorage tem cota limitada. Tentamos manter até 10 cópias; se não
    // couber, descartamos apenas as mais antigas até que o backup novo caiba.
    for (
      let quantidade = proximos.length;
      quantidade >= 1;
      quantidade -= 1
    ) {
      try {
        window.localStorage.setItem(
          chave,
          JSON.stringify(proximos.slice(0, quantidade))
        );
        salvou = true;
        break;
      } catch (erro) {
        ultimoErro = erro;
      }
    }

    if (!salvou) {
      throw new Error(
        `Não foi possível reservar espaço local para o backup automático. ${
          ultimoErro instanceof Error ? ultimoErro.message : ""
        }`.trim()
      );
    }

    window.dispatchEvent(new Event("pmpe-backup-atualizado"));
  }

  return backup;
}

export function obterBackupAutomaticoLocal(
  usuarioId: string,
  backupId: string
) {
  return listarBackupsAutomaticosLocais(usuarioId).find(
    (backup) => backup.id === backupId
  ) ?? null;
}

/** Uma alteração online só prossegue depois de preservar uma cópia durável. */
export async function garantirBackupAutomatico(params: {
  usuarioId: string;
  estado: unknown;
  motivo: MotivoBackupAutomatico;
  salvarNaNuvem: (dados: unknown) => Promise<string>;
}): Promise<{ id: string; destino: "local" | "nuvem" }> {
  try {
    const backup = criarBackupAutomaticoLocal(params.usuarioId, params.estado, params.motivo);
    return { id: backup.id, destino: "local" };
  } catch (erroLocal) {
    // Nunca substituir dados por falta de espaço nem declarar sucesso com
    // uma cópia apenas em memória. A alternativa precisa confirmar o save.
    const { copia } = clonarSerializavel(params.estado);
    try {
      const id = await params.salvarNaNuvem(copia);
      if (!id) throw new Error("O backup na nuvem não retornou uma confirmação.");
      return { id, destino: "nuvem" };
    } catch (erroNuvem) {
      const detalhe = (erro: unknown) => erro instanceof Error ? erro.message : "falha desconhecida";
      throw new Error(`Alteração não iniciada: não foi possível preservar o backup local nem na nuvem. Local: ${detalhe(erroLocal)} Nuvem: ${detalhe(erroNuvem)}`);
    }
  }
}
