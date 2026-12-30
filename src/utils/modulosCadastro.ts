import type { ConfiguracoesApp, Materia, Modulo } from "../types";
import { listarModulosDaMateria } from "../services/conteudos/navegarConteudos";
import { moduloDoCatalogoSoldadoPMPE } from "./completarConteudosSoldadoPMPE";
import { fonteEstudoAtiva } from "./fonteEstudo";

type Fontes = NonNullable<ConfiguracoesApp["fontesModulos"]>;

function origem(modulo: Modulo) {
  const nome = modulo.nome.trim().toLowerCase();
  if (/^curso(-visao)?:/.test(modulo.id) || moduloDoCatalogoSoldadoPMPE(modulo.id) ||
    /^(aulas? (do )?|curso )?rdc$/.test(nome)) return "curso";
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
  return modulosCadastro([materia], fonteCadastro(config))[0].modulos ?? [];
}

export function fontesIniciais(materias: Materia[], config: ConfiguracoesApp): Fontes {
  const salva = fonteCadastro(config);
  if (salva) return salva;
  const curso = materias.some(m => m.modulos?.some(mod => origem(mod) === "curso"));
  return { curso, edital: !curso };
}

// Restrita aos seletores de cadastro. Não use para persistir matérias ou apurar progresso.
export function modulosCadastro(materias: Materia[], escolha: Fontes | undefined): Materia[] {
  return materias.map(materia => {
    const disponiveis = listarModulosDaMateria(materia);
    const temCurso = disponiveis.some(mod => origem(mod) === "curso");
    const modulos = disponiveis.filter(mod => {
      const tipo = origem(mod);
      if (tipo === "manual") return true;
      if (escolha) return escolha[tipo];
      return !temCurso || tipo === "curso";
    }).map(mod => origem(mod) === "curso" && mod.nome === "Geral"
      ? { ...mod, nome: "Curso importado" } : mod);
    return { ...materia, modulos, assuntos: modulos.flatMap(mod => mod.assuntos) };
  });
}
