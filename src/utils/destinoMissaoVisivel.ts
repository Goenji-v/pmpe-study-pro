import type { Materia, Modulo, Assunto, AulaAssunto, ConfiguracoesApp } from "../types";
import type { MissaoPlano } from "../data/planoPMPE";
import { obterReferenciasDaMissao } from "../data/planoPMPE";
import { chaveDaMateria } from "./desempenhoMaterias";
import { correspondeAoHistoricoRdc } from "./historicoAssuntoEquivalente";
import { moduloPessoal } from "./materiaPessoal";
import { fonteEstudoAtiva, materiasDaFonte } from "./fonteEstudo";
import { exibirTrilhaRdcEmConteudos } from "./completarConteudosSoldadoPMPE";
import { listarModulosDaMateria } from "../services/conteudos/navegarConteudos";

export function materiasVisiveisNosEstudos(materias: Materia[], config: ConfiguracoesApp): Materia[] {
  const fonte = fonteEstudoAtiva(config);
  const base = (fonte ? materiasDaFonte(materias, config) : materias).map(materia => {
    const modulos = listarModulosDaMateria(materia);
    return { ...materia, modulos, assuntos: modulos.flatMap(m => m.assuntos) };
  });
  if (!fonte) return exibirTrilhaRdcEmConteudos(base, config);
  // A coleção pessoal aparece em Conteúdos e Materiais, sem alterar o plano da fonte.

  for (const materia of materias) {
    const pessoal = moduloPessoal(materia);
    if (!pessoal) continue;
    const existente = base.find(m => m.id === materia.id);
    if (existente) {
      // Uma disciplina do curso também pode ter um módulo pessoal.
      // Completar apenas a visão, sem substituir a fonte ou incluir aulas de outro curso.
      const ids = new Set(existente.assuntos.map(a => a.id));
      const faltantes = pessoal.assuntos.filter(a => !ids.has(a.id) && a.origemConteudo === "manual" &&
        !a.aulas?.some(l => l.origemCurso));
      if (faltantes.length) {
        const atuais = existente.modulos ?? [];
        existente.modulos = atuais.some(m => m.id === pessoal.id)
          ? atuais.map(m => m.id === pessoal.id ? {...m, assuntos:[...m.assuntos,...faltantes]} : m)
          : [...atuais,{...pessoal, assuntos:faltantes}];
        existente.assuntos = existente.modulos.flatMap(m => m.assuntos);
      }
      continue;
    }
    const modulos = listarModulosDaMateria(materia).filter(m =>
      m.id === pessoal.id || (!m.id.startsWith("curso") && m.assuntos.every(a => a.origemConteudo === "manual")));
    base.push({ ...materia, modulos, assuntos: modulos.flatMap(m => m.assuntos) });
  }
  return base;
}

type Destino = { materia: Materia; modulo: Modulo; assunto: Assunto; aula?: AulaAssunto };
const normalizar = (texto: string) => texto.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/\s+/g," ");
const chaveMateria = (nome: string) => ["historia","historia pe","historia de pernambuco"].includes(normalizar(nome)) ? "historia de pernambuco" : chaveDaMateria(nome);

export function localizarDestinoVisivel(materias: Materia[], missao: MissaoPlano): Destino | null {
  const refs = obterReferenciasDaMissao(missao);
  const candidatos: Destino[] = materias.flatMap(materia =>
    (chaveMateria(materia.nome) === chaveMateria(missao.materia) || refs.some(r => r.materiaId === materia.id || materia.idsLegados?.includes(r.materiaId)))
      ? (materia.modulos ?? []).flatMap(modulo => modulo.assuntos.map(assunto => ({ materia, modulo, assunto }))) : []
  );
  const porId = candidatos.filter(({ assunto }) => refs.some(r => r.assuntoId === assunto.id));
  const porAlias = candidatos.filter(({ assunto }) => refs.some(r => assunto.idsLegados?.includes(r.assuntoId) || correspondeAoHistoricoRdc(assunto.id,r.assuntoId)));
  const porUrl = missao.urlAula ? candidatos.filter(({ assunto }) => assunto.aula === missao.urlAula || assunto.aulas?.some(a => a.url === missao.urlAula)) : [];
  const porNome = candidatos.filter(({ assunto }) => normalizar(assunto.nome) === normalizar(missao.assunto));
  // Uma referência inequívoca é necessária; nunca unir por semelhança parcial.
  for (const encontrados of [porId, porAlias, porUrl, porNome]) {
    if (encontrados.length === 1) {
      const d = encontrados[0];
      const aula = d.assunto.aulas?.find(a => refs.some(r => r.aulaId === a.id)) ??
        (missao.urlAula ? d.assunto.aulas?.find(a => a.url === missao.urlAula) : undefined);
      return { ...d, aula };
    }
  }
  return null;
}
