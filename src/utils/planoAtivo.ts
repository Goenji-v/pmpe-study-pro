import type { Materia, ConfiguracoesApp } from '../types';
import type { SemanaPlano } from '../data/planoPMPE';
import { encontrarAulasNosConteudos } from './relacionarCursoEdital';
import type { ConfiguracoesComCursos } from '../types/cursos';
import { materiasEquivalentes } from './uniaoGradeEstudos';
import type { ConfiguracoesComEdital } from '../types/editalInteligente';
import { gerarPlanoEdital, preservarIdsPlanoAnterior } from './planoEdital';
import { semanaPorDataInicio } from './planoUtils';
import { fonteEstudoAtiva, materiasDaFonte } from './fonteEstudo';
import { criarPlanoOperacional } from './planoOperacional';
import { aplicarDiasAtividadesSemanais } from './atividadesSemanaisPlano';

/** A mesma grade e os mesmos IDs em todas as telas. Não grava nem reordena conclusões. */
export function criarPlanoAtivo(config: ConfiguracoesApp, materias: Materia[], _agora = new Date(), concluidas: readonly string[] = []): SemanaPlano[] {
  const fonte = fonteEstudoAtiva(config);
  if (fonte?.tipo === 'curso') return criarPlanoOperacional(materias, concluidas, config);
  const gradeEdital = fonte?.tipo === 'edital' ? materiasDaFonte(materias, config) : materias;
  const edital = (config as ConfiguracoesComEdital).editalAtivo;
  let base: SemanaPlano[];
  if (edital?.analise) {
    const plano = preservarIdsPlanoAnterior(gerarPlanoEdital(edital.analise, config, fonte?.tipo === 'edital' ? undefined : materias), edital.plano);
    base = plano.semanas.map(s => ({numero: s.numero, nome: `Semana ${String(s.numero).padStart(2, '0')}`, dias: s.dias.map(d => ({
      numero: ['seg','ter','qua','qui','sex','sab','dom'].indexOf(d.diaSemana) + 1,
      missoes: d.missoes.map((m, i) => {
        const aula = fonte?.tipo !== 'edital' && (!m.tipo || m.tipo === 'conteudo')
          ? encontrarAulasNosConteudos(materias, (config as ConfiguracoesComCursos).cursosAtivosIds ?? [], m.materia, m.assunto, 1)[0]
          : undefined;
        const materia = aula && materias.find(item => materiasEquivalentes(item.nome, aula.materia));
        const ref = fonte?.tipo === 'edital' ? gradeEdital.flatMap(mat => (mat.modulos ?? []).flatMap(mod => mod.assuntos.filter(a => a.id === m.assuntoId || a.origemEditalId === m.assuntoId).map(a => ({mat,mod,a})))).find(x => materiasEquivalentes(x.mat.nome,m.materia)) : undefined;
        return {id: m.id, numero: i + 1, materia: m.materia, assunto: m.assunto, tipo: m.tipo ?? 'conteudo',
          urlAula: ref?.a.aulas?.find(l => !l.concluida && l.url)?.url ?? ref?.a.aula ?? aula?.url,
          conteudo: ref ? {materiaId:ref.mat.id,moduloId:ref.mod.id,assuntoId:ref.a.id} : aula && materia ? {materiaId: materia.id, moduloId: aula.moduloId, assuntoId: aula.assuntoId, aulaId: aula.aulaId} : undefined,
        };
      }),
    }))}));
  } else {
    return criarPlanoOperacional(materias, concluidas, config);
  }
  const grade = base.map(s => ({...s, dias: s.dias.map(d => ({...d, missoes: d.missoes.filter(m => m.tipo !== 'revisao')}))}));
  return aplicarDiasAtividadesSemanais(grade, config);
}

/** Usa datas locais e o mesmo início de semana do painel, inclusive na virada do ano. */
export function indexarPlanoPorData(plano: SemanaPlano[], dataInicio?: string) {
  const resultado = new Map<string, {semana: number; dia: number; missoes: SemanaPlano['dias'][number]['missoes']}>();
  if (semanaPorDataInicio(dataInicio) === null) return resultado;
  const [ano, mes, dia] = dataInicio!.split('-').map(Number);
  const inicio = new Date(ano, mes - 1, dia, 12);
  inicio.setDate(inicio.getDate() - (inicio.getDay() + 6) % 7);
  for (const semana of plano) for (const diaPlano of semana.dias) {
    const data = new Date(inicio);
    data.setDate(inicio.getDate() + (semana.numero - 1) * 7 + diaPlano.numero - 1);
    const chave = `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`;
    resultado.set(chave, {semana: semana.numero, dia: diaPlano.numero, missoes: diaPlano.missoes});
  }
  return resultado;
}

/** Aviso de horizonte; nunca corta missões nem recalcula conclusões. */
export function horizonteDepoisDaProva(plano: SemanaPlano[], dataInicio?: string, dataProva?: string, concluidas: readonly string[] = []) {
  if (!dataProva || !/^\d{4}-\d{2}-\d{2}$/.test(dataProva)) return null;
  const dataValida = new Date(dataProva + "T12:00:00Z");
  if (!Number.isFinite(dataValida.getTime()) || dataValida.toISOString().slice(0,10) !== dataProva) return null;
  const feitas = new Set(concluidas);
  const programacao = indexarPlanoPorData(plano,dataInicio);
  const posteriores = [...programacao.entries()].filter(([data,dia]) => data > dataProva && dia.missoes.some(m => !feitas.has(m.id)));
  if (!posteriores.length) return null;
  return {
    fim: posteriores.map(([data])=>data).sort().at(-1)!,
    pendentes: posteriores.reduce((s,[,dia])=>s+dia.missoes.filter(m=>!feitas.has(m.id)).length,0),
  };
}
