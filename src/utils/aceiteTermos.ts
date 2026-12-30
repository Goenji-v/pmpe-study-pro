import type { User } from "@supabase/supabase-js";

const VERSAO = "2026-09-27";
// Contas anteriores à implantação da leitura obrigatória mantêm o acesso.
const INICIO = Date.parse("2026-12-25T20:00:00-03:00");

export function registroTermos() {
  return { termos_versao: VERSAO, termos_aceitos_em: new Date().toISOString() };
}

export function precisaAceitarTermos(usuario: Pick<User, "created_at" | "user_metadata">) {
  const dados = usuario.user_metadata;
  return Date.parse(usuario.created_at) >= INICIO &&
    !(dados?.termos_versao === VERSAO && Number.isFinite(Date.parse(dados?.termos_aceitos_em)));
}
