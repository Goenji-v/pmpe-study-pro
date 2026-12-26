export async function arquivoTemAssinaturaPdf(arquivo: Blob) {
  return (await arquivo.slice(0,5).text()) === "%PDF-";
}
export function mensagemFalhaPdf(erro: unknown) {
  const mensagem = erro instanceof Error && ["Arquivo indisponível.","O endereço não fornece um PDF diretamente."].includes(erro.message)
    ? erro.message : "Não foi possível abrir o PDF dentro do Study Pro. O provedor pode não permitir a leitura por outro site.";
  return mensagem + " Use Abrir no provedor ou selecione uma cópia do PDF neste aparelho para fazer anotações.";
}
