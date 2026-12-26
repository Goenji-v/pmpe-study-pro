import { createClient } from "@supabase/supabase-js";
import { transporteMaterial, type InformarProgresso } from "./progressoMaterial";
import { abrirPdfInterno, ehLinkPdf } from "./leitorMaterial";
import { consultarUploadR2, R2_LIMITE_PDF, enviarPdfR2, baixarPdfR2, excluirPdfR2 } from "./storageR2Service";
import { materialCorrespondeAoAssunto, type ReferenciaAssuntoMaterial } from "../utils/correspondenciaMateriais";
import { armazenamentoLocalDaConta as localStorage, permiteMigracaoLegada } from "./armazenamentoConta";
import {
  supabase, SUPABASE_PUBLIC_KEY, SUPABASE_PUBLIC_URL,
} from "../lib/supabase";
import {
  resolverCategoriaLinkMaterial,
  type CategoriaLinkMaterial,
} from "../utils/materiaisLinks";

export type {
  CategoriaLinkMaterial,
} from "../utils/materiaisLinks";

export type TipoMaterial =
  | "arquivo"
  | "link";

export type MaterialEstudo = {
  id: string;
  tipo: TipoMaterial;

  nome: string;
  materia: string;
  materiaId?: string;
  modulo?: string;
  moduloId?: string;
  assunto: string;
  assuntoId?: string;
  observacao: string;
  categoriaLink?: CategoriaLinkMaterial;

  criadoEm: string;

  nomeArquivo?: string;
  mimeType?: string;
  tamanhoBytes?: number;

  url?: string;
  storagePath?: string;
};

type MaterialBanco = {
  id: string;
  user_id: string;
  local_id: string | null;
  nome: string;
  materia: string;
  assunto: string;
  tipo: TipoMaterial;
  observacao: string | null;
  url_externa: string | null;
  storage_path: string | null;
  nome_arquivo: string | null;
  mime_type: string | null;
  tamanho_bytes: number | null;
  created_at: string;
  dados: {
    materiaId?: string;
    modulo?: string;
    moduloId?: string;
    assuntoId?: string;
    categoriaLink?: CategoriaLinkMaterial;
    [chave: string]: unknown;
  } | null;
};

type RegistroMaterialLocal =
  MaterialEstudo & {
    arquivo?: Blob;
  };

const BUCKET_MATERIAIS =
  "materiais";

const MIMES_MATERIAIS_POR_EXTENSAO: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

const NOME_BANCO_LOCAL =
  "pmpe_study_pro";

const VERSAO_BANCO_LOCAL = 1;

const LOJA_MATERIAIS_LOCAL =
  "materiais";

const CHAVE_MIGRACAO_LOCAL =
  "pmpe_materiais_indexeddb_migrados_v1";

export async function listarMateriais():
  Promise<MaterialEstudo[]> {
  const usuario =
    await exigirUsuario();

  await migrarMateriaisLocais(
    usuario.id
  );

  const {
    data,
    error,
  } = await supabase
    .from("materiais")
    .select(
      [
        "id",
        "user_id",
        "local_id",
        "nome",
        "materia",
        "assunto",
        "tipo",
        "observacao",
        "url_externa",
        "storage_path",
        "nome_arquivo",
        "mime_type",
        "tamanho_bytes",
        "created_at",
        "dados",
      ].join(",")
    )
    .eq(
      "user_id",
      usuario.id
    )
    .order(
      "created_at",
      {
        ascending: false,
      }
    );

  if (error) {
    throw new Error(
      `Não foi possível listar os materiais: ${error.message}`
    );
  }

  return (
  (data ?? []) as unknown as MaterialBanco[]
).map(
  converterMaterialBanco
);
}

export async function listarMateriaisPorAssunto(
  materia: string,
  assunto: string,
  modulo?: string,
  ids: Partial<Omit<ReferenciaAssuntoMaterial, "materia" | "assunto" | "modulo">> = {}
): Promise<MaterialEstudo[]> {
  // Buscar pelo nome literal excluía os materiais antigos após renomear matérias.
  // Reaproveitamos a consulta restrita ao usuário autenticado, sem migração remota.
  const lista = await listarMateriais();
  const referencia = { materia, assunto, modulo, ...ids };
  return lista.filter((material) => materialCorrespondeAoAssunto(material, referencia));
}

// Usa o mesmo usuário e o SDK de Storage. Só este envio recebe o adaptador
// de progresso, sem trocar o transporte da sessão ou dos demais serviços.
async function storageComProgresso(usuarioId: string, informar: InformarProgresso) {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session || session.user.id !== usuarioId) {
    throw new Error("Entre novamente para enviar o material.");
  }
  return createClient(SUPABASE_PUBLIC_URL, SUPABASE_PUBLIC_KEY, {
    accessToken: async () => session.access_token,
    global: { fetch: transporteMaterial(informar) },
  }).storage;
}

function materialConfirmado(registro: MaterialBanco | null, tipo: TipoMaterial, id?: string) {
  if (!registro?.id || (id && registro.id !== id) || registro.tipo !== tipo ||
      !(tipo === "arquivo" ? registro.storage_path : registro.url_externa)) {
    throw new Error("Cadastro sem confirmação. Atualize a biblioteca antes de tentar de novo.");
  }
  return converterMaterialBanco(registro);
}

export async function salvarArquivoMaterial(
  dados: {
    nome: string;
    materia: string;
    materiaId?: string;
    modulo?: string;
    moduloId?: string;
    assunto: string;
    assuntoId?: string;
    observacao: string;
    arquivo: File;
  },
  informar?: InformarProgresso
): Promise<MaterialEstudo> {
  const usuario =
    await exigirUsuario();

  validarArquivo(
    dados.arquivo
  );

  informar?.({ percentual: 10, etapa: "Verificando armazenamento…" });

  // Decide before uploading; never retry via Supabase after an ambiguous R2 POST.
  if (/\.pdf$/i.test(dados.arquivo.name) && dados.arquivo.size <= R2_LIMITE_PDF && await consultarUploadR2(usuario.id)) {
    const { arquivo, ...meta } = dados;
    const registro = await enviarPdfR2(usuario.id, arquivo, meta, informar);
    return materialConfirmado(registro as MaterialBanco, "arquivo");
  }

  const id =
    crypto.randomUUID();

  const storagePath =
    criarCaminhoArquivo(
      usuario.id,
      id,
      dados.arquivo.name
    );

  const storage = informar ? await storageComProgresso(usuario.id, informar) : supabase.storage;
  informar?.({ percentual: 15, etapa: "Enviando arquivo…" });
  const {
    error:
      erroUpload,
  } = await storage
    .from(
      BUCKET_MATERIAIS
    )
    .upload(
      storagePath,
      dados.arquivo,
      {
        cacheControl:
          "3600",

        contentType:
          obterMimeMaterial(dados.arquivo),

        upsert: false,
      }
    );

  if (erroUpload) {
    throw new Error(
      `Não foi possível enviar o arquivo: ${erroUpload.message}`
    );
  }

  informar?.({ percentual: 90, etapa: "Sincronizando com a biblioteca…" });
  const criadoEm =
    new Date().toISOString();

  const {
    data,
    error:
      erroBanco,
    status,
  } = await supabase
    .from("materiais")
    .insert({
      id,
      user_id:
        usuario.id,
      local_id:
        id,
      nome:
        dados.nome.trim(),
      materia:
        dados.materia.trim(),
      assunto:
        dados.assunto.trim(),
      tipo:
        "arquivo",
      observacao:
        dados.observacao.trim(),
      storage_path:
        storagePath,
      nome_arquivo:
        dados.arquivo.name,
      mime_type:
        dados.arquivo.type ||
        "application/octet-stream",
      tamanho_bytes:
        dados.arquivo.size,
      created_at:
        criadoEm,
      dados: {
        materiaId: dados.materiaId,
        modulo: dados.modulo?.trim() || "Geral",
        moduloId: dados.moduloId,
        assuntoId: dados.assuntoId,
      },
    })
    .select(
      [
        "id",
        "user_id",
        "local_id",
        "nome",
        "materia",
        "assunto",
        "tipo",
        "observacao",
        "url_externa",
        "storage_path",
        "nome_arquivo",
        "mime_type",
        "tamanho_bytes",
        "created_at",
        "dados",
      ].join(",")
    )
    .single();

  if (erroBanco) {
    // Uma resposta perdida pode acontecer depois do INSERT. Não remover
    // o arquivo que pode já estar vinculado ao registro confirmado.
    if (status < 400 || status >= 500 || erroBanco.code === "PGRST116") {
      throw new Error("Sem confirmação do cadastro. Atualize a biblioteca antes de tentar de novo.");
    }
    await supabase.storage
      .from(
        BUCKET_MATERIAIS
      )
      .remove([
        storagePath,
      ]);

    throw new Error(
      `O arquivo foi enviado, mas o material não pôde ser salvo: ${erroBanco.message}`
    );
  }

  return materialConfirmado(data as unknown as MaterialBanco, "arquivo", id);
}

export async function salvarLinkMaterial(
  dados: {
    nome: string;
    materia: string;
    materiaId?: string;
    modulo?: string;
    moduloId?: string;
    assunto: string;
    assuntoId?: string;
    observacao: string;
    url: string;
    categoriaLink?: CategoriaLinkMaterial;
  },
  informar?: InformarProgresso
): Promise<MaterialEstudo> {
  const usuario =
    await exigirUsuario();

  informar?.({ percentual: 50, etapa: "Sincronizando link com a biblioteca…" });
  const id =
    crypto.randomUUID();

  const {
    data,
    error,
  } = await supabase
    .from("materiais")
    .insert({
      id,
      user_id:
        usuario.id,
      local_id:
        id,
      nome:
        dados.nome.trim(),
      materia:
        dados.materia.trim(),
      assunto:
        dados.assunto.trim(),
      tipo:
        "link",
      observacao:
        dados.observacao.trim(),
      url_externa:
        normalizarUrl(
          dados.url
        ),
      created_at:
        new Date()
          .toISOString(),
      dados: {
        materiaId: dados.materiaId,
        modulo: dados.modulo?.trim() || "Geral",
        moduloId: dados.moduloId,
        assuntoId: dados.assuntoId,
        categoriaLink:
          dados.categoriaLink ??
          resolverCategoriaLinkMaterial({
            tipo: "link",
            nome: dados.nome,
          }),
      },
    })
    .select(
      [
        "id",
        "user_id",
        "local_id",
        "nome",
        "materia",
        "assunto",
        "tipo",
        "observacao",
        "url_externa",
        "storage_path",
        "nome_arquivo",
        "mime_type",
        "tamanho_bytes",
        "created_at",
        "dados",
      ].join(",")
    )
    .single();

  if (error) {
    throw new Error(
      `Não foi possível salvar o link: ${error.message}`
    );
  }

  return materialConfirmado(data as unknown as MaterialBanco, "link", id);
}

export async function excluirMaterial(
  id: string
): Promise<void> {
  const usuario =
    await exigirUsuario();

  const {
    data,
    error:
      erroBusca,
  } = await supabase
    .from("materiais")
    .select(
      "id, storage_path"
    )
    .eq(
      "id",
      id
    )
    .eq(
      "user_id",
      usuario.id
    )
    .maybeSingle();

  if (erroBusca) {
    throw new Error(
      `Não foi possível localizar o material: ${erroBusca.message}`
    );
  }

  const registro =
    data as {
      id: string;
      storage_path:
        string | null;
    } | null;

  if (!registro) {
    throw new Error(
      "Material não encontrado."
    );
  }

  if (registro.storage_path?.startsWith("r2/")) {
    await excluirPdfR2(id);
    return;
  }

  if (
    registro.storage_path
  ) {
    const {
      error:
        erroStorage,
    } = await supabase.storage
      .from(
        BUCKET_MATERIAIS
      )
      .remove([
        registro.storage_path,
      ]);

    if (erroStorage) {
      throw new Error(
        `Não foi possível excluir o arquivo: ${erroStorage.message}`
      );
    }
  }

  const {
    error:
      erroBanco,
  } = await supabase
    .from("materiais")
    .delete()
    .eq(
      "id",
      id
    )
    .eq(
      "user_id",
      usuario.id
    );

  if (erroBanco) {
    throw new Error(
      `Não foi possível excluir o material: ${erroBanco.message}`
    );
  }
}

export async function abrirMaterial(
  material: MaterialEstudo
): Promise<void> {
  if (
    material.tipo ===
    "link"
  ) {
    if (!material.url) {
      throw new Error(
        "O link não possui endereço válido."
      );
    }

    if (ehLinkPdf(material.url)) {
      abrirPdfInterno({id: material.id, nome: material.nome, url: material.url});
      return;
    }
    window.open(
      material.url,
      "_blank",
      "noopener,noreferrer"
    );

    return;
  }

  if (
    !material.storagePath
  ) {
    throw new Error(
      "Este material não possui arquivo na nuvem."
    );
  }

  if (material.storagePath.startsWith("r2/")) {
    const blob = await baixarPdfR2(material.id);
    const url = URL.createObjectURL(blob);
    abrirPdfInterno({id: material.id,nome:material.nome,url});
    window.setTimeout(() => URL.revokeObjectURL(url), 10 * 60 * 1000);
    return;
  }

  const {
    data,
    error,
  } = await supabase.storage
    .from(
      BUCKET_MATERIAIS
    )
    .createSignedUrl(
      material.storagePath,
      300
    );

  if (error) {
    throw new Error(
      `Não foi possível abrir o arquivo: ${error.message}`
    );
  }

  if (material.mimeType?.includes("pdf") || /\.pdf$/i.test(material.nomeArquivo ?? "")) {
    abrirPdfInterno({id: material.id, nome: material.nome, url: data.signedUrl});
    return;
  }

  const novaAba =
    window.open(
      data.signedUrl,
      "_blank",
      "noopener,noreferrer"
    );

  if (!novaAba) {
    throw new Error(
      "O navegador bloqueou a abertura do arquivo."
    );
  }
}

export async function baixarMaterial(
  material: MaterialEstudo
): Promise<void> {
  if (
    material.tipo ===
    "link"
  ) {
    await abrirMaterial(
      material
    );

    return;
  }

  if (
    !material.storagePath
  ) {
    throw new Error(
      "Este material não possui arquivo na nuvem."
    );
  }

  if (material.storagePath.startsWith("r2/")) {
    const blob = await baixarPdfR2(material.id);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = material.nomeArquivo || "material.pdf";
    document.body.appendChild(a); a.click(); a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    return;
  }

  const {
    data,
    error,
  } = await supabase.storage
    .from(
      BUCKET_MATERIAIS
    )
    .download(
      material.storagePath
    );

  if (error) {
    throw new Error(
      `Não foi possível baixar o arquivo: ${error.message}`
    );
  }

  const urlTemporaria =
    URL.createObjectURL(data);

  const ancora =
    document.createElement(
      "a"
    );

  ancora.href =
    urlTemporaria;

  ancora.download =
    material.nomeArquivo ||
    material.nome;

  document.body.appendChild(
    ancora
  );

  ancora.click();
  ancora.remove();

  URL.revokeObjectURL(
    urlTemporaria
  );
}

async function migrarMateriaisLocais(
  userId: string
): Promise<void> {
  if (!permiteMigracaoLegada()) return;
  const chaveUsuario =
    `${CHAVE_MIGRACAO_LOCAL}_${userId}`;

  if (
    localStorage.getItem(
      chaveUsuario
    ) === "1"
  ) {
    return;
  }

  let locais:
    RegistroMaterialLocal[] =
    [];

  try {
    locais =
      await listarRegistrosLocais();
  } catch (erro) {
    console.warn(
      "Não foi possível verificar os materiais antigos:",
      erro
    );

    return;
  }

  if (
    locais.length === 0
  ) {
    localStorage.setItem(
      chaveUsuario,
      "1"
    );

    return;
  }

  for (
    const material of locais
  ) {
    try {
      await migrarMaterialLocal(
        userId,
        material
      );
    } catch (erro) {
      console.error(
        `Falha ao migrar o material "${material.nome}":`,
        erro
      );

      return;
    }
  }

  localStorage.setItem(
    chaveUsuario,
    "1"
  );
}

async function migrarMaterialLocal(
  userId: string,
  material:
    RegistroMaterialLocal
): Promise<void> {
  const {
    data:
      existente,
    error:
      erroBusca,
  } = await supabase
    .from("materiais")
    .select(
      "id"
    )
    .eq(
      "user_id",
      userId
    )
    .eq(
      "local_id",
      material.id
    )
    .maybeSingle();

  if (erroBusca) {
    throw erroBusca;
  }

  if (existente) {
    return;
  }

  let storagePath:
    string | null =
    null;

  if (
    material.tipo ===
      "arquivo" &&
    material.arquivo
  ) {
    const nomeArquivo =
      material.nomeArquivo ||
      material.nome;

    storagePath =
      criarCaminhoArquivo(
        userId,
        material.id,
        nomeArquivo
      );

    const {
      error:
        erroUpload,
    } = await supabase.storage
      .from(
        BUCKET_MATERIAIS
      )
      .upload(
        storagePath,
        material.arquivo,
        {
          cacheControl:
            "3600",

          contentType:
            obterMimeMaterial(
              material.arquivo,
              material.nomeArquivo
            ),

          upsert: true,
        }
      );

    if (erroUpload) {
      throw erroUpload;
    }
  }

  const {
    error,
  } = await supabase
    .from("materiais")
    .insert({
      id:
        validarUuid(
          material.id
        )
          ? material.id
          : crypto.randomUUID(),

      user_id:
        userId,

      local_id:
        material.id,

      nome:
        material.nome,

      materia:
        material.materia,

      assunto:
        material.assunto,

      tipo:
        material.tipo,

      observacao:
        material.observacao ||
        "",

      url_externa:
        material.tipo ===
          "link"
          ? material.url ||
            null
          : null,

      storage_path:
        storagePath,

      nome_arquivo:
        material.nomeArquivo ||
        null,

      mime_type:
        material.mimeType ||
        null,

      tamanho_bytes:
        material.tamanhoBytes ??
        material.arquivo?.size ??
        null,

      created_at:
        material.criadoEm,

      dados: {
        migradoDoIndexedDB: true,
        materiaId: material.materiaId,
        modulo: material.modulo || "Geral",
        moduloId: material.moduloId,
        assuntoId: material.assuntoId,
        categoriaLink:
          material.categoriaLink ??
          resolverCategoriaLinkMaterial({
            tipo: material.tipo,
            nome: material.nome,
          }),
      },
    });

  if (error) {
    if (storagePath) {
      await supabase.storage
        .from(
          BUCKET_MATERIAIS
        )
        .remove([
          storagePath,
        ]);
    }

    throw error;
  }
}

async function listarRegistrosLocais():
  Promise<
    RegistroMaterialLocal[]
  > {
  const banco =
    await abrirBancoLocal();

  return new Promise(
    (
      resolve,
      reject
    ) => {
      const transacao =
        banco.transaction(
          LOJA_MATERIAIS_LOCAL,
          "readonly"
        );

      const loja =
        transacao.objectStore(
          LOJA_MATERIAIS_LOCAL
        );

      const requisicao =
        loja.getAll();

      requisicao.onsuccess =
        () => {
          resolve(
            requisicao.result as
              RegistroMaterialLocal[]
          );
        };

      requisicao.onerror =
        () => {
          reject(
            requisicao.error ??
            new Error(
              "Não foi possível ler os materiais antigos."
            )
          );
        };
    }
  );
}

function abrirBancoLocal():
  Promise<IDBDatabase> {
  return new Promise(
    (
      resolve,
      reject
    ) => {
      const requisicao =
        indexedDB.open(
          NOME_BANCO_LOCAL,
          VERSAO_BANCO_LOCAL
        );

      requisicao.onsuccess =
        () => {
          resolve(
            requisicao.result
          );
        };

      requisicao.onerror =
        () => {
          reject(
            requisicao.error ??
            new Error(
              "Não foi possível abrir o banco local."
            )
          );
        };

      requisicao.onupgradeneeded =
        () => {
          const banco =
            requisicao.result;

          if (
            !banco.objectStoreNames.contains(
              LOJA_MATERIAIS_LOCAL
            )
          ) {
            banco.createObjectStore(
              LOJA_MATERIAIS_LOCAL,
              {
                keyPath:
                  "id",
              }
            );
          }
        };
    }
  );
}

async function exigirUsuario() {
  const {
    data,
    error,
  } =
    await supabase.auth
      .getUser();

  if (error) {
    throw new Error(
      `Não foi possível identificar o usuário: ${error.message}`
    );
  }

  if (!data.user) {
    throw new Error(
      "Faça login para acessar os materiais."
    );
  }

  return data.user;
}

function converterMaterialBanco(
  registro:
    MaterialBanco
): MaterialEstudo {
  const categoriaLink =
    resolverCategoriaLinkMaterial({
      tipo: registro.tipo,
      nome: registro.nome,
      categoria:
        registro.dados?.categoriaLink,
    });

  return {
    id:
      registro.id,

    tipo:
      registro.tipo,

    nome:
      registro.nome,

    materia:
      registro.materia,

    materiaId:
      registro.dados?.materiaId,

    modulo:
      registro.dados?.modulo || "Geral",

    moduloId:
      registro.dados?.moduloId,

    assunto:
      registro.assunto,

    assuntoId:
      registro.dados?.assuntoId,

    observacao:
      registro.observacao ||
      "",

    categoriaLink,

    criadoEm:
      registro.created_at,

    nomeArquivo:
      registro.nome_arquivo ||
      undefined,

    mimeType:
      registro.mime_type ||
      undefined,

    tamanhoBytes:
      registro.tamanho_bytes ??
      undefined,

    url:
      registro.url_externa ||
      undefined,

    storagePath:
      registro.storage_path ||
      undefined,
  };
}

export function obterCategoriaLinkMaterial(
  material: Pick<
    MaterialEstudo,
    "tipo" | "nome" | "categoriaLink"
  >
): CategoriaLinkMaterial {
  return resolverCategoriaLinkMaterial({
    tipo: material.tipo,
    nome: material.nome,
    categoria: material.categoriaLink,
  });
}

function criarCaminhoArquivo(
  userId: string,
  materialId: string,
  nomeArquivo: string
) {
  return [
    userId,
    materialId,
    sanitizarNomeArquivo(
      nomeArquivo
    ),
  ].join("/");
}

function sanitizarNomeArquivo(
  nome: string
) {
  const partes =
    nome.split(".");

  const extensao =
    partes.length > 1
      ? partes.pop()
      : "";

  const base =
    partes
      .join(".")
      .normalize("NFD")
      .replace(
        /[\u0300-\u036f]/g,
        ""
      )
      .replace(
        /[^a-zA-Z0-9_-]+/g,
        "-"
      )
      .replace(
        /^-+|-+$/g,
        ""
      ) ||
    "arquivo";

  return extensao
    ? `${base}.${extensao
        .toLowerCase()
        .replace(
          /[^a-z0-9]/g,
          ""
        )}`
    : base;
}

function validarArquivo(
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

function obterMimeMaterial(
  arquivo: Blob,
  nomeArquivo?: string
) {
  const nome =
    nomeArquivo ??
    ("name" in arquivo
      ? String(
          (
            arquivo as File
          ).name
        )
      : "");

  const extensao =
    obterExtensaoArquivo(
      nome
    );

  const mimePermitido =
    MIMES_MATERIAIS_POR_EXTENSAO[
      extensao
    ];

  if (!mimePermitido) {
    throw new Error(
      "Formato não permitido. Use PDF, Word, TXT, PNG, JPG ou WebP."
    );
  }

  return mimePermitido;
}

function obterExtensaoArquivo(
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

function normalizarUrl(
  valor: string
) {
  const texto =
    valor.trim();

  if (
    /^https?:\/\//i.test(
      texto
    )
  ) {
    return texto;
  }

  return `https://${texto}`;
}

function validarUuid(
  valor: string
) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    valor
  );
}
