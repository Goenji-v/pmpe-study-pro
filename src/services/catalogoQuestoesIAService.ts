import { correspondeFiltroCatalogo, filtroMateriaCatalogo } from "./filtrosCatalogoIA";
import { supabase } from "../lib/supabase";
import type { Dificuldade, OrigemQuestao, QuestaoIA } from "../types/index";
import {
  fingerprintQuestaoIA,
  reconciliarQuestoesComCatalogo,
  normalizarChaveIA,
  selecionarQuestoesParaReuso,
  type PreferenciaReusoIA,
} from "./catalogoQuestoesIAUtils";

type LinhaCatalogoIA = {
  id: string;
  materia_id: string | null;
  materia: string;
  modulo_id: string | null;
  modulo: string | null;
  assunto_id: string | null;
  assunto: string;
  subassunto?: string | null;
  banca: string;
  dificuldade: Dificuldade;
  enunciado: string;
  alternativas: Array<{ id: string; texto: string }>;
  resposta_correta_id: string | null;
  explicacao: string | null;
  fonte_nome?: string | null;
  origem?: OrigemQuestao | null;
  concurso_origem?: string | null;
  ano_origem?: number | null;
  numero_original?: number | null;
  norma?: string | null;
  dispositivo?: string | null;
  fingerprint: string | null;
};

export type FiltrosCatalogoIA = {
  materia: string;
  materiaId?: string;
  modulo?: string;
  moduloId?: string;
  assunto: string;
  assuntoId?: string;
  banca: string;
  dificuldade: "Fácil" | "Média" | "Difícil" | "Mista";
  quantidade: number;
  preferencia: PreferenciaReusoIA;
  concursoAlvo?: string;
};

export type ContextoPublicacaoIA = {
  concursoAlvo: string;
  editalAlvo: string;
  materiaId?: string;
  assuntoId?: string;
};

const CAMPOS_CATALOGO_TREINO =
  "id,materia_id,materia,modulo_id,modulo,assunto_id,assunto,subassunto,banca,dificuldade,enunciado,alternativas,resposta_correta_id,explicacao,fonte_nome,origem,concurso_origem,ano_origem,numero_original,norma,dispositivo,fingerprint";

export async function selecionarDoCatalogoIA(
  filtros: FiltrosCatalogoIA
) {
  const questoes = await buscarCandidatas(filtros);
  const idsRespondidos =
    filtros.preferencia !== "banco"
      ? await listarIdsRespondidos()
      : new Set<string>();

  return selecionarQuestoesParaReuso(
    questoes,
    idsRespondidos,
    filtros.quantidade,
    filtros.preferencia
  );
}

export async function selecionarDoCatalogoParaSimuladoIA(
  entrada: {
    conteudos: Array<{
      materia: string;
      assunto: string;
    }>;
    banca: string;
    dificuldade: FiltrosCatalogoIA["dificuldade"];
    quantidade: number;
    preferencia: PreferenciaReusoIA;
    concursoAlvo?: string;
  }
) {
  const conteudosUnicos = Array.from(
    new Map(
      entrada.conteudos
        .filter(
          (item) =>
            item.materia.trim() &&
            item.assunto.trim()
        )
        .map((item) => [
          `${normalizarChaveIA(item.materia)}::${normalizarChaveIA(item.assunto)}`,
          item,
        ])
    ).values()
  );

  if (
    conteudosUnicos.length === 0 ||
    entrada.quantidade <= 0
  ) {
    return {
      reutilizadas: [] as QuestaoIA[],
      totalCompativeis:0, naoRespondidas:0,
      quantidadeGerar: Math.max(
        0,
        entrada.quantidade
      ),
    };
  }

  const idsRespondidos =
    entrada.preferencia !== "banco"
      ? await listarIdsRespondidos()
      : new Set<string>();

  const lotes = await Promise.all(
    conteudosUnicos.map((conteudo) =>
      buscarCandidatas({
        materia: conteudo.materia,
        assunto: conteudo.assunto,
        banca: entrada.banca,
        dificuldade: entrada.dificuldade,
        quantidade: entrada.quantidade,
        preferencia: entrada.preferencia,
        concursoAlvo: entrada.concursoAlvo,
      })
    )
  );

  const reutilizadas: QuestaoIA[] = [];
  const idsUsados = new Set<string>();
  const base = Math.floor(
    entrada.quantidade / conteudosUnicos.length
  );
  const resto =
    entrada.quantidade % conteudosUnicos.length;

  lotes.forEach((lote, indice) => {
    const alvo =
      base + (indice < resto ? 1 : 0);

    if (alvo <= 0) return;

    const selecionadas =
      selecionarQuestoesParaReuso(
        lote,
        idsRespondidos,
        alvo,
        entrada.preferencia
      ).reutilizadas;

    selecionadas.forEach((questao) => {
      if (
        reutilizadas.length >= entrada.quantidade ||
        idsUsados.has(questao.id)
      ) {
        return;
      }

      idsUsados.add(questao.id);
      reutilizadas.push(questao);
    });
  });

  const faltantes =
    entrada.quantidade - reutilizadas.length;

  if (faltantes > 0) {
    const mapaExtras = new Map<string, QuestaoIA>();

    lotes.flat().forEach((questao) => {
      if (!idsUsados.has(questao.id)) {
        mapaExtras.set(questao.id, questao);
      }
    });

    const extras =
      selecionarQuestoesParaReuso(
        Array.from(mapaExtras.values()),
        idsRespondidos,
        faltantes,
        entrada.preferencia
      ).reutilizadas;

    extras.forEach((questao) => {
      if (
        reutilizadas.length < entrada.quantidade &&
        !idsUsados.has(questao.id)
      ) {
        idsUsados.add(questao.id);
        reutilizadas.push(questao);
      }
    });
  }

  const idsUnicos = [...new Set(lotes.flat().map(q=>q.id))];
  return {
    totalCompativeis:idsUnicos.length,
    naoRespondidas:idsUnicos.filter(id=>!idsRespondidos.has(id)).length,
    reutilizadas,
    quantidadeGerar: Math.max(
      0,
      entrada.quantidade - reutilizadas.length
    ),
  };
}

export async function consultarResumoCatalogoIA(
  filtros: FiltrosCatalogoIA,
  historico?: ReadonlySet<string>
) {
  const questoes = await buscarCandidatas(filtros);
  const idsRespondidos = historico ?? await listarIdsRespondidos();
  const naoRespondidas = questoes.filter(
    (questao) => !idsRespondidos.has(questao.id)
  );
  const disponiveisParaReuso =
    filtros.preferencia === "nao_respondidas"
      ? naoRespondidas.length
      : questoes.length;

  return {
    totalCompativeis: questoes.length,
    naoRespondidas: naoRespondidas.length,
    disponiveisParaReuso,
    quantidadeGerar: Math.max(
      0,
      filtros.quantidade - disponiveisParaReuso
    ),
  };
}

export async function atualizarQuestoesAntesDoTreino(questoes: QuestaoIA[]) {
  if (questoes.length === 0) return [];
  const ids = [...new Set(questoes.map((q) => q.id).filter(ehUuid))];
  if (ids.length === 0) return questoes;

  const { data: authData } = await supabase.auth.getUser();
  const usuarioId = authData.user?.id;
  const ativas: QuestaoIA[] = [];

  for (let inicio = 0; inicio < ids.length; inicio += 100) {
    let consulta = supabase.from("questoes_catalogo")
      .select(CAMPOS_CATALOGO_TREINO)
      .in("id", ids.slice(inicio, inicio + 100))
      .in("origem", ["ia", "prova_oficial", "simulado_terceiro"]);

    consulta = usuarioId
      ? consulta.or(
          `status.eq.ativa,and(status.eq.pendente,criado_por.eq.${usuarioId})`
        )
      : consulta.eq("status", "ativa");

    const { data, error } = await consulta;
    if (error) throw new Error("Não foi possível verificar a validade das questões. Conecte-se e tente novamente.");
    ativas.push(...((data ?? []) as LinhaCatalogoIA[]).filter(ehQuestaoValida).map(converterLinha));
  }

  const idsCatalogados = new Set(ids);
  const locaisSemCatalogo = questoes.filter((q) => !idsCatalogados.has(q.id));
  return [
    ...reconciliarQuestoesComCatalogo(questoes.filter((q) => idsCatalogados.has(q.id)), ativas),
    ...locaisSemCatalogo,
  ];
}

export async function salvarQuestoesGeradasNoCatalogo(
  questoes: QuestaoIA[],
  contexto: ContextoPublicacaoIA
): Promise<QuestaoIA[]> {
  if (questoes.length === 0) return [];

  questoes.forEach((questao, indice) =>
    validarQuestaoAntesDePublicar(questao, indice + 1)
  );

  const fingerprints = await Promise.all(
    questoes.map((questao) => fingerprintQuestaoIA(questao))
  );

  const { data, error } = await supabase.functions.invoke(
    "publicar-questoes-ia",
    {
      body: {
        questoes,
        contexto: {
          concursoAlvo: contexto.concursoAlvo.trim() || "PMPE",
          editalAlvo:
            contexto.editalAlvo.trim() ||
            contexto.concursoAlvo.trim() ||
            "PMPE",
          materiaId: contexto.materiaId,
          assuntoId: contexto.assuntoId,
        },
      },
    }
  );

  if (error) {
    throw new Error(
      `Não foi possível publicar as questões no catálogo seguro: ${error.message}`
    );
  }

  const linhas =
    data && typeof data === "object" && Array.isArray(data.questoes)
      ? (data.questoes as LinhaCatalogoIA[])
      : [];

  const validas = linhas.filter(ehQuestaoValida);
  const porFingerprint = new Map(
    validas.map((linha) => [linha.fingerprint, converterLinha(linha)])
  );

  return fingerprints.map((fingerprint, indice) => {
    const publicada = porFingerprint.get(fingerprint);
    if (!publicada) {
      throw new Error(
        `A questão ${indice + 1} não pôde ser confirmada no catálogo após a publicação.`
      );
    }
    return publicada;
  });
}

export async function registrarRespostasQuestoesIA(
  questoes: QuestaoIA[],
  respostas: Record<string, string>
) {
  const respondidas = questoes.filter(
    (questao) => respostas[questao.id] && ehUuid(questao.id)
  );

  if (respondidas.length === 0) return;

  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) return;

  const linhas = respondidas.map((questao) => ({
    user_id: authData.user.id,
    questao_id: questao.id,
    resposta: respostas[questao.id],
    correta: respostas[questao.id] === questao.respostaCorreta,
  }));

  const { error } = await supabase
    .from("respostas_questoes_ia")
    .insert(linhas);

  if (error) {
    throw new Error(
      `O resultado foi salvo no aparelho, mas o histórico online falhou: ${error.message}`
    );
  }
}

async function buscarCandidatas(filtros: FiltrosCatalogoIA) {
  const linhas: LinhaCatalogoIA[] = [];
  const tamanhoPagina = 500;
  // Paginação estável evita perder candidatas quando o catálogo passa de 1.000.
  for (let inicio = 0; ; inicio += tamanhoPagina) {
    let consulta = supabase
      .from("questoes_catalogo")
      .select(CAMPOS_CATALOGO_TREINO)
      .in("origem", ["ia", "prova_oficial", "simulado_terceiro"])
      .eq("status", "ativa")
      .eq("compatibilidade_edital", "direta")
      .eq("concurso_alvo", filtros.concursoAlvo?.trim() || "PMPE")
      .or(filtroMateriaCatalogo(filtros.materia))
      .or(`assunto_chave.eq.${JSON.stringify(normalizarChaveIA(filtros.assunto))},assunto_chave.is.null`)
      .order("id")
      .range(inicio, inicio + tamanhoPagina - 1);

    if (filtros.dificuldade !== "Mista") {
      consulta = consulta.eq("dificuldade", converterDificuldade(filtros.dificuldade));
    }
    const { data, error } = await consulta;
    if (error) throw new Error(`Não foi possível consultar o banco compartilhado: ${error.message}`);
    const pagina = (data ?? []) as LinhaCatalogoIA[];
    linhas.push(...pagina.filter(linha => correspondeFiltroCatalogo(linha, filtros) && ehQuestaoValida(linha)));
    if (pagina.length < tamanhoPagina) break;
  }
  return linhas.map(converterLinha);
}

export async function listarIdsRespondidos() {
  const resultado=new Set<string>();
  const tamanho=500;
  for(let inicio=0; ; inicio+=tamanho){
    const {data,error}=await supabase.from("respostas_questoes_ia")
      .select("questao_id").order("questao_id").range(inicio,inicio+tamanho-1);
    if(error) throw new Error("Não foi possível consultar seu histórico de questões: "+error.message);
    for(const linha of data??[]) resultado.add(String(linha.questao_id));
    if(!data || data.length<tamanho) return resultado;
  }
}

function converterLinha(linha: LinhaCatalogoIA): QuestaoIA {
  const alternativas = Object.fromEntries(
    (Array.isArray(linha.alternativas) ? linha.alternativas : []).map(
      (alternativa) => [alternativa.id, alternativa.texto]
    )
  );

  return {
    id: linha.id,
    materia: linha.materia,
    materiaId: linha.materia_id ?? undefined,
    modulo: linha.modulo ?? undefined,
    moduloId: linha.modulo_id ?? undefined,
    assunto: linha.assunto,
    assuntoId: linha.assunto_id ?? undefined,
    subassunto: linha.subassunto ?? undefined,
    banca: linha.banca,
    dificuldade:
      linha.dificuldade === "facil"
        ? "Fácil"
        : linha.dificuldade === "dificil"
          ? "Difícil"
          : "Média",
    enunciado: linha.enunciado,
    alternativas: {
      A: alternativas.A ?? "",
      B: alternativas.B ?? "",
      C: alternativas.C ?? "",
      D: alternativas.D ?? "",
      E: alternativas.E ?? "",
    },
    respostaCorreta: linha.resposta_correta_id as QuestaoIA["respostaCorreta"],
    explicacao: linha.explicacao ?? "",
    fonteNome: linha.fonte_nome ?? undefined,
    origem: linha.origem ?? undefined,
    concursoOrigem: linha.concurso_origem ?? undefined,
    anoOrigem: linha.ano_origem ?? undefined,
    numeroOriginal: linha.numero_original ?? undefined,
    norma: linha.norma ?? undefined,
    dispositivo: linha.dispositivo ?? undefined,
  };
}

function ehQuestaoValida(linha: LinhaCatalogoIA) {
  const alternativas = Array.isArray(linha.alternativas)
    ? linha.alternativas
    : [];
  const ids = alternativas.map((item) => item.id);
  const textos = alternativas.map((item) => item.texto?.trim());

  return (
    ["A", "B", "C", "D", "E"].includes(linha.resposta_correta_id ?? "") &&
    alternativas.length === 5 &&
    new Set(ids).size === 5 &&
    ["A", "B", "C", "D", "E"].every((letra) => ids.includes(letra)) &&
    textos.every(Boolean) &&
    new Set(textos.map(normalizarChaveIA)).size === 5 &&
    Boolean(linha.enunciado.trim())
  );
}

function validarQuestaoAntesDePublicar(
  questao: QuestaoIA,
  numero: number
) {
  const alternativaTextos = Object.values(questao.alternativas).map((texto) =>
    texto.trim()
  );

  if (
    !questao.enunciado.trim() ||
    !questao.explicacao.trim() ||
    !questao.fonteNome?.trim() ||
    !["A", "B", "C", "D", "E"].includes(questao.respostaCorreta) ||
    alternativaTextos.length !== 5 ||
    alternativaTextos.some((texto) => !texto) ||
    new Set(alternativaTextos.map(normalizarChaveIA)).size !== 5
  ) {
    throw new Error(
      `A questão ${numero} falhou na validação e não foi publicada no catálogo.`
    );
  }
}

function converterDificuldade(
  dificuldade: QuestaoIA["dificuldade"]
): Dificuldade {
  if (dificuldade === "Fácil") return "facil";
  if (dificuldade === "Difícil") return "dificil";
  return "media";
}

function ehUuid(valor: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    valor
  );
}
