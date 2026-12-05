import type { Revisao, SessaoEstudo } from "../types";
import { pendentesUnicasPorAssunto } from "./revisoesAssuntoPrincipal";

export function diaLocal(data: Date) {
  return [data.getFullYear(), String(data.getMonth() + 1).padStart(2, "0"), String(data.getDate()).padStart(2, "0")].join("-");
}

export function lembretesDoDia(revisoes: Revisao[], sessoes: SessaoEstudo[], agora: Date, sessaoEmCurso: boolean) {
  const dia = diaLocal(agora);
  const pendentes = pendentesUnicasPorAssunto(revisoes).filter(r => {
    const data = new Date(r.dataPrevista);
    return Number.isFinite(data.getTime()) && diaLocal(data) <= dia;
  }).length;
  const estudou = sessoes.some(s => {
    const data = new Date(s.finalizadaEm ?? s.data);
    return Number.isFinite(data.getTime()) && diaLocal(data) === dia && s.minutos > 0;
  });
  return {
    dia,
    revisoes: pendentes,
    lembrarEstudo: agora.getHours() >= 19 && !estudou && !sessaoEmCurso,
  };
}

export function chaveAlertaCronometro(sessao: { sessaoId?: string; iniciadoEm: string | null; status: string }, segundos: number) {
  if (sessao.status !== "rodando" || !sessao.iniciadoEm || segundos < 3600) return null;
  return sessao.sessaoId ?? sessao.iniciadoEm;
}
