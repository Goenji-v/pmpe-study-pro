/** A trilha é independente dos dados de estudo. O bloqueio vale até novo login. */
export const VOLUME_LOGIN = 0.55;
export const VOLUME_AMBIENTE = 0.15;

export function volumeTrilha({ login, autenticado, rotaPublica, areaPronta, carregando, jaBaixou, silenciado, estudoIniciado }: {
  login: boolean; autenticado: boolean; rotaPublica: boolean; areaPronta: boolean;
  carregando: boolean; jaBaixou: boolean; silenciado: boolean; estudoIniciado: boolean;
}): number {
  if (silenciado || estudoIniciado || rotaPublica || (!login && !autenticado)) return 0;
  if (login) return VOLUME_LOGIN;
  return jaBaixou || (areaPronta && !carregando) ? VOLUME_AMBIENTE : VOLUME_LOGIN;
}
