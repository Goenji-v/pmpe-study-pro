export const carregarConfiguracoes = () => import("../pages/Configuracoes/Configuracoes");
export const carregarBackup = () => import("../pages/Backup/Backup");

// Só prepara o código da tela. A consulta ao histórico aguarda a visita.
export function prepararConfiguracoes() {
  void carregarConfiguracoes().catch(() => undefined);
}
export function prepararBackup() {
  void carregarBackup().catch(() => undefined);
}
