import { IconBase } from "./StudyProIcons";
import { ehLinkPdf } from "../../services/leitorMaterial";
import { resolverCategoriaLinkMaterial, type CategoriaLinkMaterial } from "../../utils/materiaisLinks";
import { origemDaAula } from "../../utils/origemAula";

const desenhos = {
  youtube: <><rect x="2" y="5" width="20" height="14" rx="4"/><polygon points="10 9 15 12 10 15 10 9" fill="currentColor" stroke="none"/></>,
  curso: <><path d="M22 10L12 5 2 10l10 5 10-5z"/><path d="M6 12v5c0 1.66 2.69 3 6 3s6-1.34 6-3v-5"/><path d="M22 10v6"/></>,
  questoes: <><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 3h6v2H9z"/><path d="M8.5 10l1.2 1.2 2.3-2.4"/><path d="M14 10h2"/><path d="M8.5 15l1.2 1.2 2.3-2.4"/><path d="M14 15h2"/></>,
  pdfs: <><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 15h8"/><path d="M8 18h5"/></>,
  aula_curso: <><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M10 8.5l4 2.5-4 2.5v-5z"/><path d="M12 16v4"/><path d="M8 20h8"/></>,
  links: <><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></>,
};

export type TipoIconeEstudo = keyof typeof desenhos;
const iconesEstudo = Object.keys(desenhos) as TipoIconeEstudo[];

export function IconeEstudo({ tipo }: { tipo: TipoIconeEstudo }) {
  return <IconBase size={40} className={"icone-estudo icone-estudo-" + tipo}>{desenhos[tipo]}</IconBase>;
}

export function AmostraIconesEstudo() {
  return <>{iconesEstudo.map(tipo => <IconeEstudo key={tipo} tipo={tipo} />)}</>;
}

type Recurso = {
  tipo?: string;
  nome?: string;
  url?: string;
  nomeArquivo?: string;
  mimeType?: string;
  categoriaLink?: CategoriaLinkMaterial;
};

function tipoIconeRecurso(recurso: Recurso): TipoIconeEstudo | undefined {
  const { tipo, url = "", nome = "", categoriaLink, mimeType, nomeArquivo } = recurso;
  if (tipo === "pdf" || mimeType?.includes("pdf") || /\.pdf$/i.test(nomeArquivo ?? "") || ehLinkPdf(url)) return "pdfs";
  if (tipo === "arquivo" || tipo === "imagem") return undefined;
  try {
    const endereco = new URL(url);
    if (/^https?:$/.test(endereco.protocol) && /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/.test(endereco.hostname)) return "youtube";
  } catch {
    // Também há aulas cadastradas sem endereço.
  }
  const categoria = resolverCategoriaLinkMaterial({ tipo: "link", nome, categoria: categoriaLink });
  if (categoria === "questoes") return "questoes";
  if (categoria === "aula" || origemDaAula({ url })) return "aula_curso";
  return "links";
}

export function IconeRecurso({ recurso }: { recurso: Recurso }) {
  const tipo = tipoIconeRecurso(recurso);
  if (tipo) return <IconeEstudo tipo={tipo} />;
  if (recurso.tipo === "imagem" || recurso.mimeType?.includes("image")) return <>🖼️</>;
  if (/word|document/.test(recurso.mimeType ?? "")) return <>📘</>;
  return <>📄</>;
}
