// Identidade explícita tem prioridade; nomes legados só resolvem quando únicos.
// Um ID que não existe na fonte ativa não é convertido por semelhança de nome.
export function selecionarCadastroMaterial<T extends { id: string; nome: string }>(
  itens: readonly T[], id: string, nome: string, chave: (valor: string) => string = valor => valor
): T | undefined {
  if (id) return itens.find(item => item.id === id);
  if (!nome.trim()) return undefined;
  const candidatos = itens.filter(item => chave(item.nome) === chave(nome));
  return candidatos.length === 1 ? candidatos[0] : undefined;
}
