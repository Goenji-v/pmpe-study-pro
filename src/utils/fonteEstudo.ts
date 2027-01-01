import type { ConfiguracoesApp, Materia, Assunto, Modulo } from "../types";
import type { ConfiguracoesComCursos } from "../types/cursos";
import type { ConfiguracoesComEdital } from "../types/editalInteligente";
import { listarModulosDaMateria } from "../services/conteudos/navegarConteudos";
import { textoIdentidadeCurso } from "./classificacaoCurso";

export type FonteEstudo = NonNullable<ConfiguracoesApp["fonteEstudo"]>;
export function cursosDisponiveis(config: ConfiguracoesApp) {
  const c = config as ConfiguracoesComCursos;
  return (c.cursos ?? []).filter(curso => (c.cursosAtivosIds ?? []).includes(curso.id));
}
export function fonteEstudoAtiva(config: ConfiguracoesApp): FonteEstudo | undefined {
  const fonte = config.fonteEstudo;
  if (fonte?.tipo === "edital" && (config as ConfiguracoesComEdital).editalAtivo?.analise) return fonte;
  if (fonte?.tipo === "curso" && cursosDisponiveis(config).some(c => c.id === fonte.cursoId)) return fonte;
  return undefined;
}
export function cursoDoModulo(id: string): string | undefined {
  if (id.startsWith("curso-visao:")) {
    try { return decodeURIComponent(id.slice("curso-visao:".length).split("::")[0]); } catch { return undefined; }
  }
  return id.match(/^curso:(.+?):modulo:/)?.[1];
}
function idsAssunto(a: Assunto) { return [a.id, a.origemEditalId, ...(a.idsLegados ?? []), ...(a.referenciasEdital ?? [])]; }
function aulaImportada(a: NonNullable<Assunto["aulas"]>[number]) {
  return Boolean(a.origemCurso || a.id.startsWith("curso:") || a.id.startsWith("curso-visao-aula:"));
}
function manual(a: Assunto): Assunto {
  const importadas = (a.aulas ?? []).filter(aulaImportada);
  return {...a, aulas: a.aulas?.filter(l => !aulaImportada(l)), aula: importadas.some(l => l.url && l.url === a.aula) ? undefined : a.aula};
}
/** Somente uma projeção: jamais persistir este resultado na árvore da conta. */
export function materiasDaFonte(materias: Materia[], config: ConfiguracoesApp): Materia[] {
  const fonte = fonteEstudoAtiva(config);
  if (!fonte) return materias;
  const analise = (config as ConfiguracoesComEdital).editalAtivo?.analise;
  const resultado: Materia[] = [];
  for (const materia of materias) {
    const modulos = listarModulosDaMateria(materia);
    let selecionados: Modulo[];
    if (fonte.tipo === "edital") {
      const oficial = analise?.materias.find(m => m.id === materia.id || m.conteudoCanonicoId === materia.id ||
        materia.idsLegados?.includes(m.id) || textoIdentidadeCurso(m.nome) === textoIdentidadeCurso(materia.nome));
      if (!oficial) continue;
      const ids = new Set(oficial.assuntos.flatMap(a => [a.id, a.conteudoCanonicoId].filter(Boolean)));
      selecionados = modulos.filter(m => !cursoDoModulo(m.id)).map(m => ({...m, assuntos: m.assuntos.filter(a =>
        !a.foraDoEditalAtual && !a.complementarAoEdital && (idsAssunto(a).some(id => id && ids.has(id)) ||
          oficial.assuntos.some(o => textoIdentidadeCurso(o.nome) === textoIdentidadeCurso(a.nome)))
      ).map(manual)}));
    } else {
      const cursoId = fonte.cursoId;
      const modulosCurso = modulos.filter(m => cursoDoModulo(m.id) === cursoId);
      // A visão importada é prioritária; aulas já presentes nela não entram outra vez.
      const vistas = new Set(modulosCurso.flatMap(m => m.assuntos.flatMap(a => (a.aulas ?? []).map(l => l.origemCurso?.aulaCursoId).filter(Boolean))));
      const outros = modulos.filter(m => !cursoDoModulo(m.id)).map(m => ({...m, assuntos: m.assuntos.flatMap(a => {
        const aulas = (a.aulas ?? []).filter(l => l.origemCurso?.cursoId === cursoId && !vistas.has(l.origemCurso.aulaCursoId));
        if (!aulas.length) return [];
        for (const aula of aulas) vistas.add(aula.origemCurso!.aulaCursoId);
        return [{...a, aulas, aula: aulas.find(l => !l.concluida && l.url)?.url ?? aulas.find(l => l.url)?.url,
          concluido: aulas.every(l => l.concluida)}];
      })}));
      selecionados = [...modulosCurso, ...outros];
    }
    selecionados = selecionados.filter(m => m.assuntos.length);
    if (selecionados.length) resultado.push({...materia, modulos: selecionados, assuntos: selecionados.flatMap(m => m.assuntos)});
  }
  return resultado;
}

/** Marcação por fonte: não marca ou desmarca aulas de outros cursos. */
export function atualizarConclusaoDaFonte(assunto: Assunto, idsVisiveis: ReadonlySet<string> | undefined, concluido: boolean, preservarAulas: boolean, cursoSelecionado: boolean, agora: string) {
  const aulas = preservarAulas ? assunto.aulas : assunto.aulas?.map(aula => !idsVisiveis || idsVisiveis.has(aula.id) ? {...aula, concluida:concluido, concluidaEm:concluido ? aula.concluidaEm ?? agora : undefined} : aula);
  const parcial = cursoSelecionado && idsVisiveis !== undefined && (assunto.aulas ?? []).some(a => !idsVisiveis.has(a.id));
  return {aulas, concluido:parcial ? Boolean(aulas?.length && aulas.every(a => a.concluida)) : concluido};
}
