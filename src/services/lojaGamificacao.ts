import { semanaEstudo } from "../utils/semanaEstudo";
import { FUNDOS_PERFIL } from "./fundosPerfil";
import type { EstadoEconomia } from "./economiaGamificacao";

export type TipoItemLoja = "tema" | "moldura" | "icone" | "fundo-perfil";
export type RaridadeItemLoja = "comum" | "raro" | "epico" | "lendario";

export type ItemLoja = {
  id: string;
  tipo: TipoItemLoja;
  nome: string;
  descricao: string;
  preco: number;
  raridade: RaridadeItemLoja;
  icone: string;
  valorVisual: string;
  ativo?: boolean;
  rodada?: 0|1;
  conquistaId?: string;
};

export function disponivelNaLoja(item:ItemLoja, agora=new Date()){
  return item.ativo!==false && (item.rodada===undefined || item.rodada===semanaEstudo(agora).rodada);
}

export const CATALOGO_LOJA: ItemLoja[] = [
  {
    id:"moldura-aurora",tipo:"moldura",nome:"Aurora",rodada:0,
    descricao:"Feixes de luz verde e violeta atravessam o cartão de nível.",
    preco:180,raridade:"lendario",icone:"✦",valorVisual:"aurora"
  },
  {
    id:"moldura-eclipse",tipo:"moldura",nome:"Eclipse",rodada:1,
    descricao:"Um anel de luz dourada pulsa na borda do cartão de nível.",
    preco:180,raridade:"lendario",icone:"◉",valorVisual:"eclipse"
  },
  ...FUNDOS_PERFIL.map(fundo => ({...fundo, tipo: "fundo-perfil" as const})),
  {
    id: "icones-prata-tatica",
    tipo: "icone",
    nome: "Prata Tática",
    descricao: "Cor padrão gratuita do Study Pro. Mantém todos os ícones com acabamento prateado.",
    preco: 0,
    raridade: "comum",
    icone: "⚪",
    valorVisual: "prata-tatica",
  },
  {
    id: "icones-vermelho-operacional",
    tipo: "icone",
    nome: "Vermelho Operacional",
    descricao: "Troca todos os ícones para o vermelho operacional com brilho premium.",
    preco: 500,
    raridade: "raro",
    icone: "🔴",
    valorVisual: "vermelho-operacional",
  },
  {
    id: "icones-azul-eletrico",
    tipo: "icone",
    nome: "Azul Elétrico",
    descricao: "Troca todos os ícones para azul elétrico com brilho tecnológico.",
    preco: 560,
    raridade: "raro",
    icone: "🔵",
    valorVisual: "azul-eletrico",
  },
  {
    id: "icones-roxo-neon",
    tipo: "icone",
    nome: "Roxo Neon",
    descricao: "Troca todos os ícones para roxo neon com visual futurista.",
    preco: 620,
    raridade: "epico",
    icone: "🟣",
    valorVisual: "roxo-neon",
  },
  {
    id: "icones-dourado-elite",
    tipo: "icone",
    nome: "Dourado Elite",
    descricao: "Troca todos os ícones para dourado premium com destaque de elite.",
    preco: 750,
    raridade: "lendario",
    icone: "🟡",
    valorVisual: "dourado-elite",
  },
  {
    id: "icones-jade", tipo: "icone", nome: "Jade",
    descricao: "Ícones em verde menta com brilho esmeralda.",
    preco: 360, raridade: "raro", icone: "🟢", valorVisual: "jade",
  },
  {
    id: "icones-cobre", tipo: "icone", nome: "Cobre",
    descricao: "Ícones em tons de cobre e laranja intenso.",
    preco: 400, raridade: "raro", icone: "🟠", valorVisual: "cobre",
  },
  {
    id: "moldura-prisma", tipo: "moldura", nome: "Prisma",
    descricao: "Borda violeta com reflexo ciano no cartão de nível.",
    preco: 280, raridade: "epico", icone: "💠", valorVisual: "prisma",
  },
  {
    id: "moldura-brasa", tipo: "moldura", nome: "Brasa",
    descricao: "Contorno rubi e luz âmbar no cartão de nível.",
    preco: 320, raridade: "epico", icone: "🔥", valorVisual: "brasa",
  },
  {
    id: "moldura-aco",
    tipo: "moldura",
    nome: "Aço Azul",
    descricao: "Contorno arredondado em azul com reflexos de aço e brilho ciano.",
    preco: 150,
    raridade: "comum",
    icone: "🔷",
    valorVisual: "aco",
  },
  {
    id: "moldura-tatica",
    tipo: "moldura",
    nome: "Tática",
    descricao: "Moldura verde com cantos angulares reforçados e faixas táticas.",
    preco: 240,
    raridade: "raro",
    icone: "🟩",
    valorVisual: "tatica",
  },
  {
    id: "moldura-elite",
    tipo: "moldura",
    nome: "Elite Dourada",
    descricao: "Moldura dourada de alto destaque para o Dashboard.",
    preco: 420,
    raridade: "lendario",
    icone: "👑",
    valorVisual: "elite",
    ativo: false,
  },
  {
    id: "tema-preto-premium",
    tipo: "tema",
    nome: "Preto Premium",
    descricao: "Interface quase preta, contraste alto e acabamento prateado.",
    preco: 220,
    raridade: "raro",
    icone: "⚫",
    valorVisual: "preto-premium",
  },
  {
    id: "tema-grafite",
    tipo: "tema",
    nome: "Grafite",
    descricao: "Cinza grafite profundo com cartões neutros e visual discreto.",
    preco: 180,
    raridade: "comum",
    icone: "◼️",
    valorVisual: "grafite",
  },
  {
    id: "tema-carbono",
    tipo: "tema",
    nome: "Carbono",
    descricao: "Preto técnico com contraste de aço e aparência mais esportiva.",
    preco: 290,
    raridade: "epico",
    icone: "⬛",
    valorVisual: "carbono",
  },
  {
    id: "tema-ardosia",
    tipo: "tema",
    nome: "Ardósia",
    descricao: "Cinza azulado fechado para quem prefere um tema escuro mais suave.",
    preco: 250,
    raridade: "raro",
    icone: "🌑",
    valorVisual: "ardosia",
  },
  /* Temas antigos ficam preservados para quem já comprou, mas saem das novas vendas. */
  {
    id: "tema-azul-operacional",
    tipo: "tema",
    nome: "Azul Operacional",
    descricao: "Azul mais intenso nos destaques e na gamificação.",
    preco: 120,
    raridade: "comum",
    icone: "🔵",
    valorVisual: "azul-operacional",
    ativo: false,
  },
  {
    id: "tema-roxo-estrategico",
    tipo: "tema",
    nome: "Roxo Estratégico",
    descricao: "Acentos roxos para um visual mais tecnológico.",
    preco: 170,
    raridade: "raro",
    icone: "🟣",
    valorVisual: "roxo-estrategico",
    ativo: false,
  },
  {
    id: "tema-esmeralda-foco",
    tipo: "tema",
    nome: "Esmeralda Foco",
    descricao: "Destaques verdes para uma interface de foco e progresso.",
    preco: 190,
    raridade: "raro",
    icone: "🟢",
    valorVisual: "esmeralda-foco",
    ativo: false,
  },
  {
    id: "tema-dourado-elite",
    tipo: "tema",
    nome: "Dourado Elite",
    descricao: "Tema legado preservado apenas para quem já o adquiriu.",
    preco: 330,
    raridade: "epico",
    icone: "🟡",
    valorVisual: "dourado-elite",
    ativo: false,
  },
];

export function encontrarItemLoja(
  itemId?: string | null,
  catalogo: ItemLoja[] = CATALOGO_LOJA
) {
  if (!itemId) return undefined;
  return catalogo.find((item) => item.id === itemId);
}

export function itensDoInventario(
  estado: EstadoEconomia,
  catalogo: ItemLoja[] = CATALOGO_LOJA
) {
  const ids = new Set(estado.inventario ?? []);
  return catalogo.filter((item) => ids.has(item.id));
}

export function itemEstaEquipado(estado: EstadoEconomia, item: ItemLoja) {
  if (item.tipo === "fundo-perfil") return estado.fundoPerfilEquipado === item.id;
  if (item.tipo === "moldura") return estado.molduraEquipada === item.id;
  if (item.tipo === "icone") return estado.iconeEquipado === item.id;
  return estado.temaEquipado === item.id;
}

export function comprarItemLoja(
  estado: EstadoEconomia,
  itemId: string,
  agora = new Date(),
  catalogo: ItemLoja[] = CATALOGO_LOJA
): { estado: EstadoEconomia; item?: ItemLoja; erro?: string } {
  const item = encontrarItemLoja(itemId, catalogo);
  if (!item) return { estado, erro: "Item não encontrado." };
  if (!disponivelNaLoja(item, agora)) return { estado, item, erro: "Este item não está disponível para compra." };

  if (item.conquistaId) return { estado, item, erro: "Este fundo é desbloqueado por conquista." };
  const inventario = new Set(estado.inventario ?? []);
  if (inventario.has(item.id)) {
    return { estado, item, erro: "Este item já está no seu inventário." };
  }

  if (estado.moedas < item.preco) {
    return {
      estado,
      item,
      erro: `Faltam ${item.preco - estado.moedas} moedas para comprar este item.`,
    };
  }

  inventario.add(item.id);
  const compradoEm = agora.toISOString();

  return {
    item,
    estado: {
      ...estado,
      moedas: estado.moedas - item.preco,
      inventario: [...inventario],
      compras: [
        ...(estado.compras ?? []),
        {
          id: `compra:${item.id}:${compradoEm}`,
          itemId: item.id,
          preco: item.preco,
          compradoEm,
        },
      ],
      atualizadoEm: compradoEm,
    },
  };
}

export function equiparItemLoja(
  estado: EstadoEconomia,
  itemId: string,
  agora = new Date(),
  catalogo: ItemLoja[] = CATALOGO_LOJA
): { estado: EstadoEconomia; item?: ItemLoja; erro?: string } {
  const item = encontrarItemLoja(itemId, catalogo);
  if (!item) return { estado, erro: "Item não encontrado." };

  if (!(estado.inventario ?? []).includes(item.id)) {
    return { estado, item, erro: "Compre este item antes de equipar." };
  }

  const base = {
    ...estado,
    atualizadoEm: agora.toISOString(),
  };

  if (item.tipo === "fundo-perfil") return { item, estado: { ...base, fundoPerfilEquipado: item.id } };
  if (item.tipo === "moldura") {
    return { item, estado: { ...base, molduraEquipada: item.id } };
  }

  if (item.tipo === "icone") {
    return { item, estado: { ...base, iconeEquipado: item.id } };
  }

  return { item, estado: { ...base, temaEquipado: item.id } };
}

export function desequiparTipoLoja(
  estado: EstadoEconomia,
  tipo: TipoItemLoja,
  agora = new Date()
): EstadoEconomia {
  const proximo = { ...estado, atualizadoEm: agora.toISOString() };
  if (tipo === "fundo-perfil") delete proximo.fundoPerfilEquipado;
  if (tipo === "moldura") delete proximo.molduraEquipada;
  if (tipo === "tema") delete proximo.temaEquipado;
  if (tipo === "icone") proximo.iconeEquipado = "icones-prata-tatica";
  return proximo;
}
