import type { EstadoAppNuvem } from "../services/sincronizacaoService";

// Somente metadados de transporte são descartados; progresso e revisão são preservados.
function conteudo(estado: EstadoAppNuvem) {
  const { salvoEm: _salvoEm, atualizadoEm: _atualizadoEm, ...resto } = estado;
  return resto;
}

export async function idBackupConflito(
  usuarioId: string, local: EstadoAppNuvem, nuvem: EstadoAppNuvem
) {
  const serializado = JSON.stringify([usuarioId, conteudo(local), conteudo(nuvem)], (_chave, valor) => {
    if (valor && typeof valor === "object" && !Array.isArray(valor)) {
      return Object.fromEntries(Object.keys(valor).sort().map((chave) => [chave, valor[chave]]));
    }
    return valor;
  });
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(serializado)));
  // UUID versão 8, com variante RFC 9562; estável entre novas tentativas.
  hash[6] = (hash[6] & 0x0f) | 0x80;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = Array.from(hash.slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

export async function gravarBackupConfirmado(operacoes: {
  gravar: () => Promise<void>;
  confirmar: () => Promise<boolean>;
}) {
  // Uma tentativa de confirmação mesmo quando o envio falha ou expira.
  let erroGravacao: unknown;
  try {
    await operacoes.gravar();
  } catch (erro) {
    erroGravacao = erro;
  }
  if (await operacoes.confirmar()) return;
  if (erroGravacao instanceof Error) throw erroGravacao;
  throw new Error("Não foi possível confirmar o backup no Supabase. Nenhuma versão foi substituída; tente novamente.");
}
