import { semanaEstudo } from "../utils/semanaEstudo";
import { chaveDaMateria } from "../utils/desempenhoMaterias";
import { FUNDOS_PERFIL } from "./fundosPerfil";
import type {
  ConfiguracoesApp,
  Materia,
  RegistroQuestao,
  Revisao,
  SessaoEstudo,
  Simulado,
} from "../types";
import {
  calcularMetricasConsolidadas,
  resumirSimulado,
} from "../utils/metricasConsolidadas";
import {
  calcularConquistasPermanentes,
  idRecompensaConquista,
} from "./conquistasPermanentes";

export type CompraEconomia = {
  id: string;
  itemId: string;
  preco: number;
  compradoEm: string;
};

export type EstadoEconomia = {
  moedas: number;
  recompensasRecebidas: string[];
  ultimoLoginResgatado?: string;
  sequenciaLoginAtual?: number;
  inventario?: string[];
  compras?: CompraEconomia[];
  tituloEquipado?: string;
  molduraEquipada?: string;
  temaEquipado?: string;
  iconeEquipado?: string;
  fundoPerfilEquipado?: string;
  atualizadoEm?: string;
};

export type ConfiguracoesComEconomia = ConfiguracoesApp & {
  economia?: EstadoEconomia;
};

export type RecompensaMoedas = {
  id: string;
  moedas: number;
  titulo: string;
  detalhe?: string;
  categoria:
    | "missao"
    | "revisao"
    | "simulado"
    | "questoes"
    | "meta"
    | "sequencia"
    | "nivel"
    | "redacao"
    | "login"
    | "conquista";
};

export type RecompensaLogin = RecompensaMoedas & {
  sequencia: number;
  diaCiclo: number;
};

type EntradaEconomia = {
  sessoes: SessaoEstudo[];
  questoes: RegistroQuestao[];
  revisoes: Revisao[];
  simulados: Simulado[];
  materias?: Materia[];
  missoesConcluidas: string[];
  configuracoes: ConfiguracoesApp;
  nivelAtual: number;
};

const RECOMPENSA_LOGIN = [3, 3, 4, 4, 5, 5, 20] as const;

export function obterEstadoEconomia(
  configuracoes: ConfiguracoesApp
): EstadoEconomia {
  const economia = (configuracoes as ConfiguracoesComEconomia).economia;
  const comprasValidas = Array.isArray(economia?.compras)
    ? economia.compras.filter(
        (compra): compra is CompraEconomia =>
          Boolean(compra?.id && compra?.itemId && compra?.compradoEm) &&
          Number.isFinite(Number(compra?.preco))
      )
    : [];
  const vermelhoFoiComprado = comprasValidas.some(
    (compra) => compra.itemId === "icones-vermelho-operacional" && compra.preco >= 500
  );
  const inventarioSalvo = Array.isArray(economia?.inventario)
    ? economia.inventario.filter(Boolean)
    : [];
  const inventarioNormalizado = inventarioSalvo.filter(
    (itemId) => itemId !== "icones-vermelho-operacional" || vermelhoFoiComprado
  );
  // Preserva o identificador histórico da opção gratuita ao exibi-la em branco.
  const iconeSalvo = economia?.iconeEquipado && inventarioNormalizado.includes(economia.iconeEquipado)
    ? economia.iconeEquipado
    : "icones-prata-tatica";

  return {
    moedas: Math.max(0, Math.floor(Number(economia?.moedas) || 0)),
    recompensasRecebidas: Array.isArray(economia?.recompensasRecebidas)
      ? [...new Set(economia.recompensasRecebidas.filter(Boolean))]
      : [],
    ultimoLoginResgatado: economia?.ultimoLoginResgatado,
    sequenciaLoginAtual: Math.max(
      0,
      Math.floor(Number(economia?.sequenciaLoginAtual) || 0)
    ),
    inventario: [...new Set(["icones-prata-tatica", ...inventarioNormalizado, ...FUNDOS_PERFIL.filter(f => f.conquistaId && economia?.recompensasRecebidas?.includes(`conquista-marco:${f.conquistaId}`)).map(f => f.id)])],
    compras: comprasValidas,
    tituloEquipado: economia?.tituloEquipado,
    molduraEquipada: economia?.molduraEquipada,
    temaEquipado: economia?.temaEquipado,
    fundoPerfilEquipado: economia?.fundoPerfilEquipado,
    iconeEquipado: iconeSalvo,
    atualizadoEm: economia?.atualizadoEm,
  };
}

export function listarRecompensasConquistadas(
  entrada: EntradaEconomia
): RecompensaMoedas[] {
  const recompensas: RecompensaMoedas[] = [];

  [...new Set(entrada.missoesConcluidas)].forEach((missaoId) => {
    recompensas.push({
      id: `missao:${missaoId}`,
      moedas: 6,
      titulo: "Missão concluída",
      detalhe: "Consistência no plano de estudos.",
      categoria: "missao",
    });
  });

  entrada.revisoes
    .filter((revisao) => revisao.concluida)
    .forEach((revisao) => {
      recompensas.push({
        id: `revisao:${revisao.id}`,
        moedas: 3,
        titulo: "Revisão concluída",
        detalhe: `${revisao.materia} — ${revisao.assunto}`,
        categoria: "revisao",
      });
    });

  entrada.simulados.forEach((simulado) => {
    const aproveitamento = resumirSimulado(simulado).aproveitamento;
    recompensas.push({
      id: `simulado:${simulado.id}`,
      moedas: 12,
      titulo: "Simulado finalizado",
      detalhe: simulado.nome,
      categoria: "simulado",
    });

    if (aproveitamento >= 80) {
      recompensas.push({
        id: `simulado-bonus80:${simulado.id}`,
        moedas: 5,
        titulo: "Bônus de desempenho",
        detalhe: `${Math.round(aproveitamento)}% no simulado.`,
        categoria: "simulado",
      });
    }
  });

  entrada.sessoes
    .filter((sessao) => sessao.tipo === "redacao")
    .forEach((sessao) => {
      recompensas.push({
        id: `redacao:${sessao.id}`,
        moedas: 8,
        titulo: "Treino de redação",
        detalhe: sessao.assunto,
        categoria: "redacao",
      });
    });

  const dias = listarDiasComAtividade(entrada);
  const jornada = jornadaSemanal(entrada,new Date(),dias);
  for (const m of jornada.metas) {
    if(m.concluida) recompensas.push({id:m.id,titulo:"Missão semanal · "+m.titulo,moedas:m.moedas,categoria:"missao"});
  }
  for (const m of jornada.segredos) {
    if(m.concluida) recompensas.push({id:m.id,titulo:m.titulo,detalhe:m.detalhe,moedas:m.moedas,categoria:"conquista"});
  }
  const metaMinutos = Math.max(
    30,
    Math.floor(Number(entrada.configuracoes.metaMinutosDiaria) || 0)
  );
  const metaQuestoes = Math.max(
    10,
    Math.floor(Number(entrada.configuracoes.metaQuestoesDiaria) || 0)
  );

  dias.forEach(({ data, minutos, questoes }) => {
    if (questoes >= 20) {
      recompensas.push({
        id: `questoes:20:${data}`,
        moedas: 4,
        titulo: "20 questões no dia",
        categoria: "questoes",
      });
    }
    if (questoes >= 30) {
      recompensas.push({
        id: `questoes:30:${data}`,
        moedas: 2,
        titulo: "30 questões no dia",
        detalhe: "Bônus incremental.",
        categoria: "questoes",
      });
    }
    if (questoes >= 50) {
      recompensas.push({
        id: `questoes:50:${data}`,
        moedas: 2,
        titulo: "50 questões no dia",
        detalhe: "Bônus incremental.",
        categoria: "questoes",
      });
    }
    if (questoes >= 100) {
      recompensas.push({
        id: `questoes:100:${data}`,
        moedas: 4,
        titulo: "100 questões no dia",
        detalhe: "Bônus incremental.",
        categoria: "questoes",
      });
    }

    if (minutos >= metaMinutos) {
      recompensas.push({
        id: `meta-tempo:${data}`,
        moedas: 8,
        titulo: "Meta diária de tempo",
        detalhe: `${metaMinutos} min ou mais. O bônus é o mesmo mesmo estudando além da meta.`,
        categoria: "meta",
      });
    }

    if (questoes >= metaQuestoes) {
      recompensas.push({
        id: `meta-questoes:${data}`,
        moedas: 6,
        titulo: "Meta diária de questões",
        detalhe: `${metaQuestoes} questões ou mais.`,
        categoria: "meta",
      });
    }
  });

  listarRecompensasSequencia(dias).forEach((recompensa) =>
    recompensas.push(recompensa)
  );

  for (let nivel = 2; nivel <= Math.max(1, entrada.nivelAtual); nivel += 1) {
    recompensas.push({
      id: `nivel:${nivel}`,
      moedas: 15,
      titulo: `Nível ${nivel} alcançado`,
      detalhe: "Bônus único por avanço de nível.",
      categoria: "nivel",
    });
  }

  const economia = obterEstadoEconomia(entrada.configuracoes);
  calcularConquistasPermanentes({
    sessoes: entrada.sessoes,
    questoes: entrada.questoes,
    revisoes: entrada.revisoes,
    simulados: entrada.simulados,
    materias: entrada.materias ?? [],
    missoesConcluidas: entrada.missoesConcluidas,
    configuracoes: entrada.configuracoes,
    recompensasRecebidas: economia.recompensasRecebidas,
  })
    .filter((conquista) => conquista.desbloqueada)
    .forEach((conquista) => {
      recompensas.push({
        id: idRecompensaConquista(conquista.id),
        moedas: conquista.moedas,
        titulo: `Conquista: ${conquista.titulo}`,
        detalhe: conquista.descricao,
        categoria: "conquista",
      });
    });

  return deduplicarRecompensas(recompensas);
}

export function aplicarRecompensasPendentes(
  estado: EstadoEconomia,
  recompensas: RecompensaMoedas[],
  agora = new Date()
) {
  const recebidas = new Set(estado.recompensasRecebidas);
  const novas = recompensas.filter(
    (recompensa) => !recebidas.has(recompensa.id)
  );

  if (novas.length === 0) {
    return { estado, novas: [] as RecompensaMoedas[], totalMoedas: 0 };
  }

  novas.forEach((recompensa) => recebidas.add(recompensa.id));
  const totalMoedas = novas.reduce(
    (total, recompensa) => total + recompensa.moedas,
    0
  );

  return {
    novas,
    totalMoedas,
    estado: {
      ...estado,
      moedas: estado.moedas + totalMoedas,
      recompensasRecebidas: [...recebidas],
      atualizadoEm: agora.toISOString(),
    },
  };
}

export function obterRecompensaLogin(
  estado: EstadoEconomia,
  hoje = chaveDataLocal(new Date())
): RecompensaLogin | null {
  const id = `login:${hoje}`;
  if (estado.recompensasRecebidas.includes(id)) return null;

  const ontem = deslocarData(hoje, -1);
  const manteveSequencia = estado.ultimoLoginResgatado === ontem;
  const sequencia = manteveSequencia
    ? (estado.sequenciaLoginAtual ?? 0) + 1
    : 1;
  const diaCiclo = ((sequencia - 1) % 7) + 1;
  const moedas = RECOMPENSA_LOGIN[diaCiclo - 1];

  return {
    id,
    moedas,
    titulo: diaCiclo === 7 ? "Bônus de 7 dias" : "Login diário",
    detalhe:
      diaCiclo === 7
        ? "Você completou 7 dias consecutivos de login."
        : `Dia ${diaCiclo} de 7 da sequência de login.`,
    categoria: "login",
    sequencia,
    diaCiclo,
  };
}

export function resgatarRecompensaLogin(
  estado: EstadoEconomia,
  hoje = chaveDataLocal(new Date()),
  agora = new Date()
) {
  const recompensa = obterRecompensaLogin(estado, hoje);
  if (!recompensa) {
    return { estado, recompensa: null as RecompensaLogin | null };
  }

  return {
    recompensa,
    estado: {
      ...estado,
      moedas: estado.moedas + recompensa.moedas,
      recompensasRecebidas: [
        ...new Set([...estado.recompensasRecebidas, recompensa.id]),
      ],
      ultimoLoginResgatado: hoje,
      sequenciaLoginAtual: recompensa.sequencia,
      atualizadoEm: agora.toISOString(),
    },
  };
}

export function chaveDataLocal(data: Date) {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

function listarDiasComAtividade(entrada: Atividade) {
  const chaves = new Set<string>();

  entrada.sessoes.forEach((item) => adicionarData(chaves, item.data));
  entrada.questoes.forEach((item) => adicionarData(chaves, item.data));
  entrada.simulados.forEach((item) => adicionarData(chaves, item.data));
  entrada.revisoes.forEach((item) => {
    if (item.concluida && item.dataConclusao) {
      adicionarData(chaves, item.dataConclusao);
    }
  });

  return [...chaves]
    .sort()
    .map((data) => {
      const metricas = calcularMetricasConsolidadas({
        sessoes: entrada.sessoes.filter((item) => chaveDataAtividade(item.data) === data),
        questoes: entrada.questoes.filter((item) => chaveDataAtividade(item.data) === data),
        revisoes: entrada.revisoes.filter(
          (item) => item.concluida && chaveDataAtividade(item.dataConclusao) === data
        ),
        simulados: entrada.simulados.filter((item) => chaveDataAtividade(item.data) === data),
      });

      return {
        data,
        minutos: metricas.minutos,
        questoes: metricas.questoes,
        houveAtividade:
          metricas.minutos > 0 ||
          metricas.questoes > 0 ||
          metricas.revisoesConcluidas > 0 ||
          metricas.simulados > 0,
      };
    })
    .filter((item) => item.houveAtividade);
}

function listarRecompensasSequencia(
  dias: Array<{ data: string; houveAtividade: boolean }>
): RecompensaMoedas[] {
  if (dias.length === 0) return [];

  const recompensas: RecompensaMoedas[] = [];
  let sequencia = 0;
  let anterior: string | null = null;

  dias.forEach((dia) => {
    sequencia =
      anterior && deslocarData(anterior, 1) === dia.data ? sequencia + 1 : 1;
    anterior = dia.data;

    const premio = premioDaSequencia(sequencia);
    if (!premio) return;

    recompensas.push({
      id: `sequencia:${sequencia}:${dia.data}`,
      moedas: premio,
      titulo: `${sequencia} dias de sequência`,
      detalhe: "Bônus por manter constância real de estudo.",
      categoria: "sequencia",
    });
  });

  return recompensas;
}

function premioDaSequencia(dias: number) {
  if (dias === 7) return 12;
  if (dias === 14) return 20;
  if (dias === 30) return 50;
  if (dias === 60) return 75;
  if (dias >= 90 && dias % 30 === 0) return 100;
  return 0;
}

function deduplicarRecompensas(recompensas: RecompensaMoedas[]) {
  const mapa = new Map<string, RecompensaMoedas>();
  recompensas.forEach((recompensa) => mapa.set(recompensa.id, recompensa));
  return [...mapa.values()];
}

function adicionarData(destino: Set<string>, valor: string) {
  const chave = chaveDataAtividade(valor);
  if (chave) destino.add(chave);
}

/** Preserva o dia civil informado pelo dispositivo, mesmo quando os testes ou
 * o servidor executam em outro fuso horário. */
function chaveDataAtividade(valor?: string) {
  if (!valor) return "";
  const dataCivil = valor.match(/^(\d{4}-\d{2}-\d{2})(?:T|$)/)?.[1];
  if (dataCivil) return dataCivil;
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? "" : chaveDataLocal(data);
}

function inicioDoDia(chave: string) {
  const [ano, mes, dia] = chave.split("-").map(Number);
  return new Date(ano, mes - 1, dia, 0, 0, 0, 0);
}

function deslocarData(chave: string, dias: number) {
  const data = inicioDoDia(chave);
  data.setDate(data.getDate() + dias);
  return chaveDataLocal(data);
}

type Atividade = Pick<EntradaEconomia,"sessoes"|"questoes"|"revisoes"|"simulados">;
export function jornadaSemanal(entrada:Atividade, agora=new Date(), dias=listarDiasComAtividade(entrada)){
  const {segunda,domingo}=semanaEstudo(agora);
  const inicio=chaveDataLocal(segunda);
  const hoje=chaveDataLocal(agora);
  const naSemana=(data:string)=>data>=inicio && data<=hoje;
  const ativos=dias.filter(d=>naSemana(d.data));
  const revisoes=entrada.revisoes.filter(r=>r.concluida && !r.integradaEmId && naSemana(chaveDataAtividade(r.dataConclusao)));
  const sessoes=entrada.sessoes.filter(s=>s.minutos>0 && naSemana(chaveDataAtividade(s.data)));
  const disciplinas=new Set(sessoes.map(s=>chaveDaMateria(s.materia)).filter(Boolean));
  const combinado=sessoes.some(s=>!s.revisaoId && s.tipo!=="revisao" &&
    revisoes.some(r=>chaveDataAtividade(s.data)===chaveDataAtividade(r.dataConclusao) &&
      chaveDaMateria(s.materia)===chaveDaMateria(r.materia)));
  let consecutivos=0,melhor=0,anterior="";
  for(const dia of ativos){
    consecutivos=anterior && deslocarData(anterior,1)===dia.data?consecutivos+1:1;
    melhor=Math.max(melhor,consecutivos);
    anterior=dia.data;
  }
  const metas=[
    {id:"dias",titulo:"Dias de estudo",valor:ativos.length,meta:4,moedas:12},
    {id:"questoes",titulo:"Questões",valor:ativos.reduce((s,d)=>s+d.questoes,0),meta:45,moedas:15},
    {id:"revisoes",titulo:"Revisões concluídas",valor:revisoes.length,meta:3,moedas:12},
    {id:"ritmo",titulo:"Dias seguidos",valor:melhor,meta:3,moedas:10},
  ].map(m=>({...m,id:"semana:"+inicio+":"+m.id,concluida:m.valor>=m.meta}));
  const segredos=[
    {id:"segredo:trio",titulo:"Tripla fronteira",dica:"Alterne as disciplinas nesta semana.",detalhe:"Estudou três matérias na mesma semana.",concluida:disciplinas.size>=3,moedas:25},
    {id:"segredo:dupla",titulo:"Dose dupla",dica:"Combine estudo e revisão de uma matéria.",detalhe:"Estudou e revisou a mesma matéria no mesmo dia.",concluida:combinado,moedas:20},
  ];
  return {metas,segredos,domingo};
}
