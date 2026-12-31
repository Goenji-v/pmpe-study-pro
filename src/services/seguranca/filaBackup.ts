import { supabase } from "../../lib/supabase";
import type { EstadoAppNuvem } from "../sincronizacaoService";
import { registrarBackupIncrementalNuvem } from "./backupHistoricoService";

type Situacao = "ok" | "copiando" | "pendente";
type Fila = { copiando: boolean; proximo?: EstadoAppNuvem; minimo: number };
const filas = new Map<string, Fila>();
const ouvintes = new Set<() => void>();
const chave = (conta: string) => "study-pro:backup-pendente:" + conta;

// Guarda somente o número da revisão. Uma retomada sempre usa os dados da nuvem.
function pendente(conta: string) {
  try { return Number(localStorage.getItem(chave(conta))) || 0; }
  catch { return 0; }
}

function avisar() {
  for (const ouvinte of ouvintes) ouvinte();
}

export function observarBackup(ouvinte: () => void) {
  ouvintes.add(ouvinte);
  const atualizar = (e: StorageEvent) => {
    if (e.key?.startsWith("study-pro:backup-pendente:")) ouvinte();
  };
  window.addEventListener("storage", atualizar);
  return () => {
    ouvintes.delete(ouvinte);
    window.removeEventListener("storage", atualizar);
  };
}

export function situacaoBackup(conta?: string): Situacao {
  if (!conta) return "ok";
  const fila = filas.get(conta);
  if (fila?.copiando) return "copiando";
  return fila?.minimo || pendente(conta) ? "pendente" : "ok";
}

async function lerConfirmado(conta: string) {
  const { data, error } = await supabase.from("configuracoes")
    .select("dados").eq("user_id", conta).abortSignal(AbortSignal.timeout(25_000)).maybeSingle();
  const estado = data?.dados?.appState as EstadoAppNuvem | undefined;
  if (error || !estado || !Number.isSafeInteger(estado.syncRevision)) {
    throw new Error("Não foi possível confirmar a versão da nuvem.");
  }
  return estado;
}

// Serializa só as cópias. O próximo salvamento principal independe desta fila.
async function processar(conta: string, fila: Fila) {
  fila.copiando = true;
  avisar();
  do {
    const proximo = fila.proximo;
    fila.proximo = undefined;
    try {
      const estado = proximo ?? await lerConfirmado(conta);
      const revisao = estado.syncRevision ?? 0;
      if (revisao < fila.minimo) continue;
      await registrarBackupIncrementalNuvem(conta, estado);
      if (revisao >= fila.minimo) fila.minimo = 0;
      try {
        if (pendente(conta) <= revisao) localStorage.removeItem(chave(conta));
      } catch { /* Armazenamento bloqueado. A fila continua na memória. */ }
      window.dispatchEvent(new Event("pmpe-backup-atualizado"));
    } catch {
      // A falha da cópia não invalida um salvamento já confirmado.
    }
  } while (fila.proximo);
  fila.copiando = false;
  if (!fila.minimo) filas.delete(conta);
  avisar();
}

export function agendarBackup(conta: string, estado?: EstadoAppNuvem) {
  const fila = filas.get(conta) ?? { copiando: false, minimo: 0 };
  fila.minimo = Math.max(fila.minimo, pendente(conta));
  if (estado && (estado.syncRevision ?? 0) >= fila.minimo) {
    fila.minimo = estado.syncRevision ?? 0;
    fila.proximo = estado;
    try { localStorage.setItem(chave(conta), String(fila.minimo)); }
    catch { /* A cópia ainda pode funcionar sem armazenamento local. */ }
  }
  if (!fila.minimo || fila.copiando) return;
  filas.set(conta, fila);
  void processar(conta, fila);
}
