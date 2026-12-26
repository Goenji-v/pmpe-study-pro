export const MIMES_MATERIAIS_POR_EXTENSAO: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

export function validarArquivo(
  arquivo: File
) {
  const limite =
    50 * 1024 * 1024;

  if (
    arquivo.size >
    limite
  ) {
    throw new Error(
      "O arquivo ultrapassa o limite de 50 MB."
    );
  }

  const extensao =
    obterExtensaoArquivo(
      arquivo.name
    );

  if (
    !MIMES_MATERIAIS_POR_EXTENSAO[
      extensao
    ]
  ) {
    throw new Error(
      "Formato não permitido. Use PDF, Word, TXT, PNG, JPG ou WebP."
    );
  }

  const mimeEsperado =
    MIMES_MATERIAIS_POR_EXTENSAO[
      extensao
    ];

  if (
    arquivo.type &&
    arquivo.type !==
      mimeEsperado
  ) {
    throw new Error(
      "O tipo do arquivo não corresponde à extensão informada."
    );
  }
}

export function obterExtensaoArquivo(
  nome: string
) {
  const indice =
    nome.lastIndexOf(".");

  if (
    indice < 0 ||
    indice ===
      nome.length - 1
  ) {
    return "";
  }

  return nome
    .slice(indice + 1)
    .toLowerCase()
    .replace(
      /[^a-z0-9]/g,
      ""
    );
}
