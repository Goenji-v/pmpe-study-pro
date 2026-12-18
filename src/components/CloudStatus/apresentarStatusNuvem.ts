import type { StatusNuvem } from "../../context/AppContext";

export function apresentarStatusNuvem(
  status: StatusNuvem,
  pendentes: number,
  ultimaSincronizacao: string | null,
) {
  if (status === "conflito") return { classe: "conflito", curto: "Conflito", texto: "Conflito de dados", detalhe: "As versões local e remota precisam ser reconciliadas." };
  if (status === "erro") return { classe: "erro", curto: "Erro", texto: "Erro na nuvem", detalhe: "Não foi possível confirmar o salvamento na nuvem." };
  if (status === "offline") return { classe: "offline", curto: "Offline", texto: pendentes > 0 ? `Offline · ${pendentes} pendente${pendentes > 1 ? "s" : ""}` : "Offline", detalhe: "Sem conexão. A nuvem não pode confirmar alterações agora." };
  if (status === "carregando") return { classe: "carregando", curto: "Carregando", texto: "Carregando nuvem", detalhe: "Aguardando a leitura da nuvem." };
  if (status === "salvando" || pendentes > 0) return { classe: "salvando", curto: "Salvando", texto: "Salvando na nuvem", detalhe: "Há alterações aguardando confirmação da nuvem." };
  if (!ultimaSincronizacao || Number.isNaN(Date.parse(ultimaSincronizacao))) return { classe: "carregando", curto: "Aguardando", texto: "Sem confirmação da nuvem", detalhe: "Ainda não há horário de sincronização confirmado." };
  return { classe: "sincronizado", curto: "Salvo", texto: "Salvo na nuvem", detalhe: "Última sincronização confirmada pelo Supabase." };
}
