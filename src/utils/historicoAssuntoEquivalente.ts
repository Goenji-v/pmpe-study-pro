import { CONTEUDOS_SOLDADO_PMPE } from "../data/conteudosSoldadoPMPE";
import type { Revisao } from "../types";
import { chaveAssuntoPrincipal } from "./revisoesAssuntoPrincipal";
import { revisaoOriginadaDeSimulado } from "./revisoesRegulares";
import { textoIdentidadeCurso } from "./classificacaoCurso";

type Referencia = Pick<Revisao, "materia" | "assunto"> &
  Partial<Pick<Revisao, "materiaId" | "assuntoId" | "escopoGrupo" | "revisaoIndividualDoAssunto">>;

function normalizarTitulo(titulo: string) {
  return textoIdentidadeCurso(titulo).replace(/^(?:em producao )?(?:\d+ )?/, "");
}

/** Usa o catálogo conhecido, não correspondência aproximada de palavras.
 * Aulas isoladas de assuntos com várias partes não equivalem ao bloco inteiro. */
export function chaveEquivalenciaRdc(ref: Referencia): string | null {
  if (ref.escopoGrupo) return null;
  const materia = textoIdentidadeCurso(ref.materia);
  const disciplina = CONTEUDOS_SOLDADO_PMPE.find(d =>
    [d.nome, ...d.aliases].some(n => textoIdentidadeCurso(n) === materia)
  );
  if (!disciplina) return null;
  const id = ref.assuntoId ?? "";
  const prefixo = "soldado-pmpe-2026:" + disciplina.id + ":assunto:";
  if (id.startsWith(prefixo)) {
    const chave = id.slice(prefixo.length);
    return disciplina.assuntos.some(a => a[0] === chave) ? prefixo + chave : null;
  }
  const aula = id.match(/^curso-visao-assunto:curso%3Ardc-pmpe-g4uvgyi%3Amodulo%3Ardc-pmpe-g4uvgyi-modulo-\d+::curso%3Ardc-pmpe-g4uvgyi%3Aaula%3Ardc-pmpe-g4uvgyi-aula-(\d+)$/i);
  if (aula) {
    const candidatos = disciplina.assuntos.filter(a => a[2].length === 1 && a[2][0][0] === Number(aula[1]));
    return candidatos.length === 1 ? prefixo + candidatos[0][0] : null;
  }
  const titulo = normalizarTitulo(ref.assunto);
  const candidatos = disciplina.assuntos.filter(([, nome, , aliases = []]) =>
    [nome, ...aliases].some(n => normalizarTitulo(n) === titulo));
  return candidatos.length === 1 ? prefixo + candidatos[0][0] : null;
}

export function existeHistoricoDoAssunto(revisoes: readonly Revisao[], ref: Referencia, usarCatalogoRdc: boolean): boolean {
  const chave = usarCatalogoRdc ? chaveEquivalenciaRdc(ref) : null;
  const principal = chaveAssuntoPrincipal(ref);
  return revisoes.some(r => {
    if (revisaoOriginadaDeSimulado(r) || r.integradaEmId) return false;
    if (Boolean(r.escopoGrupo) !== Boolean(ref.escopoGrupo)) return false;
    if (chave && chaveEquivalenciaRdc(r) === chave) return true;
    if (principal && chaveAssuntoPrincipal(r) === principal) return true;
    if (!ref.materiaId || r.materiaId !== ref.materiaId) return false;
    if (ref.assuntoId && r.assuntoId === ref.assuntoId) return true;
    // IDs distintos com mesmo título exato dentro da matéria também são equivalentes.
    // Não usar prefixos, similaridade ou nomes de aulas compartilhadas.
    return normalizarTitulo(r.assunto) !== "" && normalizarTitulo(r.assunto) === normalizarTitulo(ref.assunto);
  });
}
