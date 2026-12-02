/** Percentual exclusivamente visual, nunca uma medição de bytes ou do banco. */
export function calcularProgressoEntrada({ decorrido, livrePor, reduzirMovimento = false }: {
  decorrido: number; livrePor: number | null; reduzirMovimento?: boolean;
}) {
  const minimo = reduzirMovimento ? 0 : 2800;
  const estabilizacao = 300;
  const final = reduzirMovimento ? 0 : 250;
  const livre = livrePor !== null && livrePor >= estabilizacao;
  const completo = livre && decorrido >= minimo;
  const tempoCompleto = livrePor === null ? 0 : Math.min(decorrido - minimo, livrePor - estabilizacao);
  return {
    percentual: completo ? 100 : Math.max(1, Math.min(94, Math.floor(1 + decorrido / 2800 * 93))),
    encerrar: completo && tempoCompleto >= final,
  };
}

/** Não inventa conclusão. Após 12s, oferece recuperação ou devolve o shell já montado. */
export function avaliarEsperaEntrada(decorrido: number, pendencias: readonly { tela: boolean }[]) {
  const lenta = decorrido >= 12000 && pendencias.length > 0;
  return { lenta, liberarOverlay: lenta && pendencias.every(p => !p.tela) };
}
