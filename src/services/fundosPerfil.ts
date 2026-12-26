export const FUNDOS_PERFIL = [
 {id:'fundo-aurora',nome:'Aurora Boreal',descricao:'Luzes verdes e azuis para destacar seu perfil.',preco:180,raridade:'raro' as const,icone:'🌌',valorVisual:'aurora'},
 {id:'fundo-cosmos',nome:'Cosmos',descricao:'Um céu violeta para sua jornada de estudos.',preco:240,raridade:'epico' as const,icone:'✨',valorVisual:'cosmos'},
 {id:'fundo-recife',nome:'Recife ao Entardecer',descricao:'Horizonte coral refletido nas águas do Capibaribe.',preco:160,raridade:'raro' as const,icone:'🌇',valorVisual:'recife'},
 {id:'fundo-abisso',nome:'Mar Profundo',descricao:'Ondas em tons de turquesa sobre um fundo azul profundo.',preco:210,raridade:'epico' as const,icone:'🌊',valorVisual:'abisso'},
 {id:'fundo-eclipse',nome:'Eclipse',descricao:'Complete a conquista Ritmo de Prova com cinco simulados de 20 questões ou mais.',preco:0,raridade:'epico' as const,icone:'🌘',valorVisual:'eclipse',conquistaId:'simulados-5'},
 {id:'fundo-farol',nome:'Farol da Memória',descricao:'Complete a conquista Memória de Longo Prazo com revisões em 15 dias distintos.',preco:0,raridade:'lendario' as const,icone:'🔦',valorVisual:'farol',conquistaId:'dias-revisao-15'},
 {id:'fundo-disciplina',nome:'Disciplina de Ouro',descricao:'Exclusivo da conquista Disciplina de Ferro: 30 dias consecutivos de estudo.',preco:0,raridade:'lendario' as const,icone:'🏅',valorVisual:'disciplina',conquistaId:'sequencia-30'},
];
export function classeFundoPerfil(id?: string | null) {
 return `fundo-perfil-${FUNDOS_PERFIL.find(f=>f.id===id)?.valorVisual ?? 'padrao'}`;
}
