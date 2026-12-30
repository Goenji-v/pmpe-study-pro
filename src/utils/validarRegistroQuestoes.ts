export function validarRegistroQuestoes(certas: number, erradas: number, minutos: number): string | null {
  if (![certas, erradas, certas + erradas].every(Number.isSafeInteger) || certas < 0 || erradas < 0) {
    return "Use números inteiros a partir de zero para acertos e erros.";
  }
  if (!Number.isFinite(minutos) || minutos < 0) return "Informe um tempo válido a partir de zero.";
  if (certas + erradas === 0) return "Informe pelo menos uma questão certa ou errada.";
  return null;
}
