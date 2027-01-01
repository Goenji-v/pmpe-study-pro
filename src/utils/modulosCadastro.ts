import { normalizarTexto } from "./materiaPessoal";
import type { ConfiguracoesApp, Materia, Modulo } from "../types";
import { listarModulosDaMateria } from "../services/conteudos/navegarConteudos";
import { moduloDoCatalogoSoldadoPMPE } from "./completarConteudosSoldadoPMPE";
import { cursoDoModulo, fonteEstudoAtiva } from "./fonteEstudo";

type Fontes = NonNullable<ConfiguracoesApp["fontesModulos"]>;

function origem(modulo: Modulo) {
  const nome = normalizarTexto(modulo.nome);
  if (/^curso(-visao)?:/.test(modulo.id) || moduloDoCatalogoSoldadoPMPE(modulo.id) ||
    /^(curso importado|(aulas? (do )?|curso )?rdc)$/.test(nome)) return "curso";
  if (modulo.id.startsWith("modulo-geral-") || /^(geral|edital|edital atual|edital pmpe)$/.test(nome)) return "edital";
  return "manual";
}

// Preferências antigas podiam marcar as duas origens. Use a fonte ativa como desempate.
export function fonteCadastro(config: ConfiguracoesApp): Fontes | undefined {
  const salva = config.fontesModulos;
  if (salva && salva.curso !== salva.edital) return salva;
  const fonte = fonteEstudoAtiva(config);
  if (!fonte) return undefined;
  return { curso: fonte.tipo === "curso", edital: fonte.tipo === "edital" };
}

export function modulosDeQuestoes(materia: Materia, config: ConfiguracoesApp): Modulo[] {
  return modulosCadastro([materia], fonteCadastro(config), config)[0].modulos ?? [];
}

export function fontesIniciais(materias: Materia[], config: ConfiguracoesApp): Fontes {
  const salva = fonteCadastro(config);
  if (salva) return salva;
  const curso = materias.some(m => m.modulos?.some(mod => origem(mod) === "curso"));
  return { curso, edital: !curso };
}

// Restrita aos seletores de cadastro. Não use para persistir matérias ou apurar progresso.
export function modulosCadastro(materias: Materia[], escolha: Fontes | undefined, config?: ConfiguracoesApp): Materia[] {
  const ativa = config && fonteEstudoAtiva(config);
  return materias.map(materia => {
    const disponiveis = listarModulosDaMateria(materia);
    const temCurso = disponiveis.some(mod => origem(mod) === "curso");
    const modulos = disponiveis.filter(mod => {
      const cursoId = cursoDoModulo(mod.id);
      if (ativa?.tipo === "curso" && cursoId && cursoId !== ativa.cursoId) return false;
      const tipo = origem(mod);
      if (tipo === "manual") return true;
      if (escolha) return escolha[tipo];
      return !temCurso || tipo === "curso";
    }).map(mod => origem(mod) === "curso" && mod.nome === "Geral"
      ? { ...mod, nome: "Curso importado" } : mod);
    return { ...materia, modulos, assuntos: modulos.flatMap(mod => mod.assuntos) };
  });
}

// A fonte é única na interface. As chaves de gravação continuam sendo as
// do assunto original, inclusive quando veio de um módulo pessoal.
export function cadastroUnico(modulos: Modulo[] = []) {
  const principal = modulos.find(m => /^(aulas? (do )?|curso )?rdc$/.test(normalizarTexto(m.nome)))
    ?? modulos.find(m => moduloDoCatalogoSoldadoPMPE(m.id))
    ?? modulos.find(m => origem(m) !== "manual")
    ?? modulos.find(m => m.id.startsWith("modulo-pessoal-"))
    ?? modulos[0];
  const lista = modulos.flatMap(modulo => modulo.assuntos.map(assunto => ({
    modulo, assunto, chave: JSON.stringify([modulo.id, assunto.id]),
  })));
  const contagem = new Map<string, number>();
  for (const { assunto } of lista) {
    const nome = normalizarTexto(assunto.nome);
    contagem.set(nome, (contagem.get(nome) ?? 0) + 1);
  }
  const opcoes = lista.map(item => ({
    ...item,
    rotulo: contagem.get(normalizarTexto(item.assunto.nome)) === 1
      ? item.assunto.nome
      : item.assunto.nome + " · " + item.modulo.nome,
  }));
  return { principal, opcoes };
}

export function localizarOpcao(
  opcoes: ReturnType<typeof cadastroUnico>["opcoes"],
  dados: { assuntoId?: string; assunto?: string; moduloId?: string; modulo?: string }
) {
  const nome = normalizarTexto(dados.assunto ?? "");
  if (!dados.assuntoId && !nome) return undefined;
  const candidatos = opcoes.filter(({assunto, modulo}) => {
    if (dados.moduloId && dados.moduloId !== modulo.id) return false;
    if (!dados.moduloId && dados.modulo && normalizarTexto(dados.modulo) !== normalizarTexto(modulo.nome)) return false;
    return dados.assuntoId ? assunto.id === dados.assuntoId : normalizarTexto(assunto.nome) === nome;
  });
  return candidatos.length === 1 ? candidatos[0] : undefined;
}
