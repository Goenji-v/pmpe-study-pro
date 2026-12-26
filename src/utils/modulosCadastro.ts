import type { ConfiguracoesApp, Materia, Modulo } from "../types";
import { listarModulosDaMateria } from "../services/conteudos/navegarConteudos";
import { moduloDoCatalogoSoldadoPMPE } from "./completarConteudosSoldadoPMPE";
import { fonteEstudoAtiva } from "./fonteEstudo";

type Fontes = NonNullable<ConfiguracoesApp["fontesModulos"]>;

function origem(modulo: Modulo) {
  const nome = modulo.nome.trim().toLowerCase();
  if (/^curso(-visao)?:/.test(modulo.id) || moduloDoCatalogoSoldadoPMPE(modulo.id) ||
    /^(aulas? (do )?|curso )?rdc$/.test(nome)) return "curso";
  if (modulo.id.startsWith("modulo-geral-") || /^(geral|edital)$/.test(nome)) return "edital";
  return "manual";
}

export function fontesIniciais(materias: Materia[], config: ConfiguracoesApp): Fontes {
  const fonte = fonteEstudoAtiva(config);
  const curso = fonte ? fonte.tipo === "curso" :
    materias.some(m => m.modulos?.some(mod => origem(mod) === "curso"));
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
