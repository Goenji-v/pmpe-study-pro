// Compartilha apenas a consulta de disponibilidade. O POST continua validando a
// conta e o destino, sem guardar sessão, token, nome ou conteúdo do arquivo.
export function criarConsultaUpload(
  consultar: (usuarioId: string) => Promise<boolean>,
  agora = Date.now
) {
  let ultima: { usuarioId: string; resposta: Promise<boolean>; expira: number } | undefined;

  return function consultarUpload(usuarioId: string): Promise<boolean> {
    if (ultima?.usuarioId === usuarioId && agora() < ultima.expira) return ultima.resposta;
    const resposta = consultar(usuarioId).then(ativo => {
      if (ultima?.resposta === resposta) ultima.expira = agora() + 45_000;
      return ativo;
    }).catch(() => {
      // Um erro de rede não é uma configuração permanente de armazenamento.
      if (ultima?.resposta === resposta) ultima = undefined;
      return false;
    });
    ultima = { usuarioId, resposta, expira: Infinity };
    return resposta;
  };
}
