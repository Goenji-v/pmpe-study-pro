import type { Materia, Modulo } from "../../types";
import {
  ehModuloVisaoCurso,
  listarModulosDaMateria,
} from "../../services/conteudos/navegarConteudos";

export function prepararMateriaParaConteudos(materia: Materia): Materia {
  const modulos = listarModulosDaMateria(materia);
  return {
    ...materia,
    modulos,
    assuntos: modulos.flatMap((modulo) => modulo.assuntos),
  };
}

export function moduloGerenciadoPorCurso(modulo: Pick<Modulo, "id">) {
  return ehModuloVisaoCurso(modulo.id);
}

export function materiaTemCursoImportado(materia: Materia) {
  return (materia.modulos ?? []).some(
    (modulo) =>
      moduloGerenciadoPorCurso(modulo) ||
      modulo.assuntos.some((assunto) =>
        (assunto.aulas ?? []).some((aula) => Boolean(aula.origemCurso))
      )
  );
}

import { CONTEUDOS_SOLDADO_PMPE } from "../../data/conteudosSoldadoPMPE";
import type { Assunto } from "../../types";

const normalizar = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export type EntradaMateriaUnificada = { modulo: Modulo; assunto: Assunto };
export type GrupoMateriaUnificada = { chave: string; titulo: string; entradas: EntradaMateriaUnificada[] };

/** Projeção de interface: não altera os módulos, IDs ou progresso persistidos. */
export function gruposMateriaUnificada(materia: Materia, modulos = listarModulosDaMateria(materia)): GrupoMateriaUnificada[] {
  const disciplina = CONTEUDOS_SOLDADO_PMPE.find(d => d.id === materia.id || [d.nome, ...d.aliases].some(n => normalizar(n) === normalizar(materia.nome)));
  const grupos = new Map<string, GrupoMateriaUnificada>();
  for (const modulo of modulos) {
    for (const assunto of modulo.assuntos) {
      const nome = normalizar(assunto.nome);
      const urls = [assunto.aula, ...(assunto.aulas ?? []).map(a => a.url)];
      const ids = new Set(urls.flatMap(url => {
        if (!url || !url.includes("resumodoconcurseiro.com.br")) return [];
        const match = url.match(/[?&]aula=(\d+)/);
        return match ? [Number(match[1])] : [];
      }));
      const exatos = disciplina?.assuntos.filter(([, titulo, , aliases]) => [titulo, ...(aliases ?? [])].some(t => normalizar(t) === nome)) ?? [];
      const porAula = disciplina?.assuntos.filter(([, , aulas]) => aulas.some(([id, titulo, , anteriores]) => ids.has(id) || [titulo, ...(anteriores ?? [])].some(t => normalizar(t) === nome))) ?? [];
      const topico = exatos.length === 1 ? exatos[0] : porAula.length === 1 ? porAula[0] : undefined;
      const parte = assunto.nome.match(/^(.+?)\s*[-–—:]\s*parte\s*(?:\d+|[IVX]+)$/i);
      const titulo = topico?.[1] ?? parte?.[1] ?? assunto.nome;
      const chave = topico ? "rdc:" + topico[0] : "nome:" + normalizar(titulo);
      const grupo = grupos.get(chave) ?? { chave, titulo, entradas: [] };
      if (!grupo.entradas.some(e => e.modulo.id === modulo.id && e.assunto.id === assunto.id)) grupo.entradas.push({ modulo, assunto });
      grupos.set(chave, grupo);
    }
  }
  return [...grupos.values()];
}

export function nomeModuloUnificado(materia: Materia, modulos = listarModulosDaMateria(materia)): string {
  return modulos.some(m => /rdc/i.test(m.nome) || moduloGerenciadoPorCurso(m) || m.assuntos.some(a => (a.aulas ?? []).some(l => l.origemCurso || l.url?.includes("resumodoconcurseiro.com.br")))) ? "Aulas do RDC" : "Conteúdos";
}
