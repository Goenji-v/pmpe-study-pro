// Semana civil local. A data em UTC serve só para numerar semanas sem efeito do horário de verão.
export function semanaEstudo(agora=new Date()) {
  const segunda=new Date(agora.getFullYear(),agora.getMonth(),agora.getDate()-(agora.getDay()+6)%7);
  const domingo=new Date(segunda);
  domingo.setDate(segunda.getDate()+6);
  const semanas=Math.floor(Date.UTC(segunda.getFullYear(),segunda.getMonth(),segunda.getDate())/604800000);
  return {segunda,domingo,rodada:semanas%2};
}
