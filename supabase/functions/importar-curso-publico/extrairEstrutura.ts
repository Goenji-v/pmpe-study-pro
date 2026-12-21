export function extrairEstruturaDocumento(doc: Pick<Document, "querySelector" | "querySelectorAll">, origem: URL, hostBloqueado: (host: string) => boolean) {
  // Parse into a detached document; never insert imported markup into a live DOM.
  for (const elemento of Array.from(doc.querySelectorAll("script,style,template,noscript,iframe,object,embed"))) elemento.remove();
  const tituloDocumento = limparTexto(doc.querySelector("title")?.textContent || "");
  const nome = limparTexto(doc.querySelector("h1")?.textContent || "") || tituloDocumento || origem.hostname;
  const resultado: { nome: string; descricao: string; disciplinas: Array<{ titulo: string; descricao: string; modulos: Array<{ titulo: string; descricao: string; aulas: Array<{ titulo: string; descricao: string; tipo: string; url: string; duracaoMinutos: null }> }> }> } = {
    nome: nome.slice(0, 160), descricao: "", disciplinas: [],
  };
  let disciplina: (typeof resultado.disciplinas)[number] | null = null;
  let modulo: (typeof resultado.disciplinas)[number]["modulos"][number] | null = null;
  const vistos = new Set<string>();
  const ignorar = /^(início|inicio|home|perfil|conta|sair|logout|suporte|ajuda|configurações|configuracoes|voltar|próximo|proximo|anterior|entrar|login)$/i;

  const novaDisciplina = (titulo: string) => {
    disciplina = { titulo: (limparTexto(titulo) || `Disciplina ${resultado.disciplinas.length + 1}`).slice(0, 160), descricao: "", modulos: [] };
    resultado.disciplinas.push(disciplina);
    modulo = null;
  };
  const novoModulo = (titulo: string) => {
    if (!disciplina) novaDisciplina("Conteúdo importado");
    modulo = { titulo: (limparTexto(titulo) || `Módulo ${disciplina!.modulos.length + 1}`).slice(0, 160), descricao: "", aulas: [] };
    disciplina!.modulos.push(modulo);
  };
  const adicionarAula = (titulo: string, href: string) => {
    const nomeAula = limparTexto(titulo);
    if (nomeAula.length < 2 || ignorar.test(nomeAula)) return;
    let destino: URL;
    try { destino = new URL(href, origem); } catch { return; }
    if (destino.protocol !== "https:" || destino.username || destino.password || hostBloqueado(destino.hostname)) return;
    const chave = destino.href.split("#")[0];
    if (vistos.has(chave)) return;
    if (!disciplina) novaDisciplina("Conteúdo importado");
    if (!modulo) novoModulo("Módulo 1");
    vistos.add(chave);
    const caminho = destino.pathname.toLowerCase();
    const tipo = /\.(pdf|docx?|pptx?|xlsx?)(\?|$)/i.test(caminho) ? "material" : "video";
    modulo!.aulas.push({ titulo: nomeAula.slice(0, 200), descricao: "", tipo, url: destino.href, duracaoMinutos: null });
  };

  for (const item of Array.from(doc.querySelectorAll("h2,h3,h4,a[href]"))) {
    if (vistos.size >= 500) break;
    const tag = item.tagName.toLowerCase();
    const texto = item.textContent || "";
    if (tag === "h2") novaDisciplina(texto);
    else if (tag === "h3" || tag === "h4") novoModulo(texto);
    else {
      const href = item.getAttribute("href")?.trim();
      if (href && !href.startsWith("#")) adicionarAula(texto, href);
    }
  }

  resultado.disciplinas = resultado.disciplinas
    .map((d) => ({ ...d, modulos: d.modulos.filter((m) => m.aulas.length > 0) }))
    .filter((d) => d.modulos.length > 0);
  if (!resultado.disciplinas.length) {
    throw new Error("Não encontrei uma grade aproveitável nessa página. Se o curso exige login ou carrega por aplicativo, use o script de captura.");
  }
  return resultado;
}

function limparTexto(valor: string) {
  return valor.replace(/\s+/g, " ").trim();
}
