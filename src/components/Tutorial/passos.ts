export type Passo = { alvo: string; titulo: string; texto: string };
const passo = (alvo: string, titulo: string, texto: string): Passo => ({ alvo, titulo, texto });

const missao = passo(".dashboard-pro-mission", "Missão de hoje", "Aqui aparece o próximo assunto do seu plano. Para montar o plano, importe um curso ou edital e defina sua rotina em Configurações.");
const cronometro = passo(".dashboard-pro-timer", "Cronômetro da sessão", "O contador mostra o tempo da sessão em andamento. Use os controles deste quadro para começar ou retomar o estudo.");
const tempo = passo(".dashboard-pro-stat.azul", "Horas de estudo", "Compare o tempo de hoje com o da semana. Toque no cartão para consultar as sessões registradas.");
const meta = passo(".dashboard-pro-weekly", "Meta do dia", "Veja quanto tempo já estudou e quanto falta para sua meta. Ajuste o tempo em Configurações, em Metas e revisões.");
const atividade = passo(".central-estudos-tipos", "Escolha a atividade", "Selecione o tipo de estudo. Para assistir a uma aula, escolha a matéria, o assunto e uma aula por vez.");
const sessao = passo(".central-estudos-acoes", "Registre a sessão", "Inicie o contador quando começar a estudar. Ao terminar, finalize para registrar o tempo e o conteúdo no histórico.");
const revisoes = passo(".revisoes-resumo", "Fila de revisões", "Comece pelas atrasadas e pelas de hoje. Abra a revisão correspondente para que o resultado conte para o próximo retorno.");
const questoes = passo(".central-questoes-abas", "Prática de questões", "Use Registrar para anotar um treino avulso. Ele conta no desempenho sem antecipar a revisão. Em Banco, encontre questões para praticar.");
const rotina = passo('[data-secao="planejamento"]', "Planejamento", "Escolha os dias de estudo, o ritmo e a origem dos módulos. Salve as alterações antes de sair.");
const ajuda = passo(".ajuda-pagina", "Ajuda em cada página", "A interrogação inicia o guia na tela em que você está. Para começar pelo Dashboard, abra Configurações e escolha Tutorial.");
const indice = passo(".termometro-titulo", "Termômetro por matéria", "Compare o progresso nas matérias. Use o X para ocultar a explicação do cálculo e o ícone de informação para consultá-la de novo.");
const conteudos = [
  passo(".conteudos-cabecalho", "Encontre um assunto", "Busque pelo nome. Abra a matéria e o módulo para acessar as aulas, as notas e os materiais de cada assunto."),
  passo(".conteudos-painel-form", "Cadastro manual", "Comece pela matéria. Depois adicione um módulo e os assuntos que fazem parte dele."),
  passo(".conteudos-painel-form:nth-child(3)", "Assuntos e aulas", "Cadastre o assunto no módulo escolhido. Use Notas no assunto para incluir aulas e tarefas de apoio."),
];
const plano = [
  passo(".plano-cabecalho, .plano-edital-switch", "Seu plano", "Confira a origem do plano e o progresso. Se ainda não houver missões, escolha um curso ou edital e configure sua rotina."),
  passo(".plano-semanas", "Escolha uma semana", "Os percentuais mostram o que já foi concluído em cada semana."),
  passo(".plano-dias", "Missões do dia", "Selecione o dia para abrir as atividades e iniciar a próxima missão."),
];
const cadernos = [
  passo(".cadernos-ia-cabecalho", "Cadernos de questões", "Abra um caderno salvo para continuar a resolução ou conferir a correção."),
  passo(".cadernos-ia-filtros", "Localize um caderno", "Use os filtros para encontrar o treino que deseja retomar."),
];

const paginas: Record<string, Passo[]> = {
  "/": [missao, cronometro, tempo,
    passo(".dashboard-pro-stat.roxo", "Questões de hoje", "Veja quantas questões resolveu e toque para conferir os registros."),
    passo(".dashboard-pro-review-counts", "Seus retornos", "Confira as revisões atrasadas, de hoje e de amanhã. Ver todas abre a agenda completa."), meta,
    passo(".cloud-status", "Salvamento na nuvem", "Abra este indicador para conferir se há alterações pendentes e acessar os backups.")],
  "/central-estudos": [atividade, passo(".central-estudos-campo", "Matéria e assunto", "Escolha o conteúdo do estudo. Nas aulas, a marca de conclusão indica o que você já assistiu."), sessao],
  "/revisoes": [passo(".revisoes-toolbar", "Limite diário", "Confira o limite. Reorganizar agenda redistribui atrasos e excesso de revisões entre os dias disponíveis."), revisoes],
  "/questoes": [passo(".central-questoes-topo-acoes", "Monte ou retome um treino", "Gere questões ou abra o caderno para continuar um treino que você já começou."), questoes],
  "/configuracoes": [rotina, passo('[data-secao="organizacao"]', "Organização", "Confira os vínculos de assuntos, materiais e revisões antes de fazer alterações."),
    passo('[data-secao="notificacoes"]', "Notificações", "Ative os avisos neste aparelho e escolha quais lembretes deseja receber."),
    passo('[data-secao="seguranca"]', "Segurança e dados", "Altere sua senha ou abra a área de backups."),
    passo('[data-secao="tutorial"]', "Rever o tutorial", "Aqui você pode reiniciar o guia completo quando quiser.")],
  "/backup": [passo(".backup-sync-card", "Sincronização", "Confira o estado da nuvem antes de trocar de aparelho ou restaurar dados."),
    passo(".backup-exportar", "Guarde uma cópia", "Exporte um backup para o aparelho e guarde o arquivo em local seguro. Antes de restaurar, confira a data e o conteúdo da cópia.")],
  "/meu-edital": [passo(".edital-fluxo", "Etapas do edital", "Acompanhe a importação e confira as matérias antes de aplicar o edital."), passo(".edital-catalogo .edital-card-cabecalho", "Catálogo", "Procure o concurso desejado ou use a opção de enviar seu próprio edital.")],
  "/cursos": [passo(".cursos-hero", "Meus cursos", "Organize seu conteúdo por curso, matéria e aula."), passo(".cursos-importacao-passos", "Importação", "Siga as etapas e confira os nomes das matérias e das aulas antes de confirmar.")],
  "/plano": plano, "/plano-estudos": plano,
  "/calendario": [passo(".calendario-controles", "Navegue pelas datas", "Avance ou volte um mês. Use Hoje para encontrar a data atual."), passo(".calendario-detalhes-topo", "Programação do dia", "Selecione uma data na grade para consultar aqui as atividades previstas.")],
  "/cronograma-ia": [passo(".tatico-botao-estrategia", "Ajustar estratégia", "Defina o período e os minutos disponíveis por dia antes de gerar uma proposta."), passo(".tatico-missao-superior", "Missão atual", "Confira o assunto em foco e o objetivo sugerido para o próximo estudo.")],
  "/materiais": [passo(".materiais-modos", "Adicionar material", "Escolha o formato e indique a matéria e o assunto. Confira o vínculo antes de salvar."), passo(".materiais-filtros", "Sua biblioteca", "Filtre os materiais para encontrar um arquivo ou link já salvo.")],
  "/lixeira": [passo(".sp-lixeira > p:first-of-type", "Recupere itens", "Confira o prazo de 30 dias e o nome do item antes de restaurar. Se também excluiu a matéria, recupere-a primeiro.")],
  "/inteligencia": [
    indice,
    passo(".inteligencia-hub-abas button:first-child", "Visão geral", "Veja sua evolução e os assuntos com mais erros."),
    passo(".inteligencia-hub-abas button:nth-child(2)", "Central Inteligente", "Compare o aproveitamento por matéria e banca."),
    passo(".inteligencia-hub-abas button:nth-child(3)", "Relatórios", "Consulte o desempenho ao longo do tempo."),
    passo(".inteligencia-hub-abas button:nth-child(4)", "IA Coach", "Use esta consulta opcional quando quiser sugestões para ajustar a rotina.")],
  "/conteudos": conteudos, "/estudos": conteudos, "/buscar": conteudos, "/pesquisa": conteudos, "/search": conteudos,
  "/registrar-questoes": [passo(".questoes-title", "Treino avulso", "Informe o assunto, o total e os acertos. O registro entra nas estatísticas sem alterar o prazo da revisão.")],
  "/banco-questoes": [passo(".banco-biblioteca-filtros", "Filtre as questões", "Encontre questões guardadas por assunto e situação."), passo(".banco-treinar-principal", "Treinar", "Inicie uma rodada com a seleção atual.")],
  "/historico": [passo(".historico-questoes h1, .historico-questoes h2", "Histórico de questões", "Confira os resultados anteriores e abra o registro que precisa corrigir.")],
  "/historico-sessoes": [passo(".historico-sessoes-resumo", "Tempo acumulado", "Confira o total estudado no período selecionado."), passo(".historico-sessoes-filtros", "Localize uma sessão", "Ajuste os filtros para encontrar e conferir o registro de estudo.")],
  "/estatisticas": [passo(".estatisticas-filtros-card", "Desempenho em questões", "Escolha o período e a matéria para comparar o total de questões e o percentual de acertos.")],
  "/estatisticas-sessoes": [passo(".estatisticas-sessoes-resumo", "Estatísticas de estudo", "Compare o tempo registrado nas sessões e consulte a distribuição por matéria.")],
  "/desempenho": [passo(".central-desempenho-abas", "Desempenho", "Alterne entre as análises para comparar o tempo de estudo com os resultados obtidos.")],
  "/simulados": [passo(".simulados-central-acoes", "Escolha o simulado", "Escolha como deseja montar a prova. Confira o número de questões e o tempo antes de começar."), passo(".simulados-oficiais-atalho", "Provas oficiais", "Acesse os simulados publicados para o seu concurso.")],
  "/gerar-simulado-ia": [passo(".gerar-ia-origem", "Origem das questões", "Escolha de onde virão as questões. Depois defina o conteúdo e a quantidade para montar o caderno.")],
  "/caderno-questoes": cadernos, "/resolver-simulado-ia": cadernos,
  "/perfil": [passo(".perfil-acoes", "Seu perfil", "Acesse a loja para personalizar o perfil ou escolha um título em Conquistas."), passo(".perfil-estatisticas", "Progresso", "Acompanhe suas questões, moedas e conquistas.")],
  "/loja": [passo(".loja-filtros", "Personalização", "Filtre por categoria e confira o preço em moedas. Use Equipar para aplicar um item do inventário.")],
  "/conquistas": [passo(".conquistas-resumo", "Seu progresso", "Confira os marcos que você já alcançou."), passo(".conquistas-filtros", "Filtre as conquistas", "Selecione uma categoria para conferir quais objetivos ainda pode desbloquear.")],
  "/resumo-semanal": [passo(".resumo-semana-metricas", "Resumo da semana", "Veja o tempo estudado, as questões e as revisões da semana."), passo(".resumo-semana-alerta", "Pendências", "Confira quais matérias ficaram sem estudo e quantas revisões estão atrasadas.")],
  "/simulados-oficiais": [passo(".simulados-oficiais-lista header", "Provas oficiais", "Escolha uma prova publicada para o seu concurso. Confira a duração antes de iniciar.")],
  "/simulado-oficial": [passo(".simulado-oficial h1, .simulado-oficial h2", "Prova oficial", "Acompanhe o tempo e confira suas respostas antes de finalizar a prova.")],
  "/simulado-pdf": [passo(".simulado-pdf-workspace h1, .simulado-pdf-workspace h2", "Simulado em PDF", "Use o caderno da prova e registre suas alternativas no gabarito. Confira o total de questões antes de começar.")],
  "/resolver-simulado-ia/prova": [passo(".resolver-ia-cabecalho", "Resolução", "Marque uma alternativa por questão e confira as respostas antes de finalizar. O tempo de prova continua durante o tutorial.")],
  "/resolver-simulado-ia/revisao": [passo(".revisao-caderno-cabecalho", "Correção do caderno", "Consulte o resultado da tentativa e compare suas respostas com o gabarito.")],
  "/estatisticas-simulado-ia": [passo(".estatisticas-ia-cabecalho", "Resultados dos cadernos", "Acompanhe o desempenho nas tentativas concluídas e identifique os assuntos em que mais errou.")],
  "/ranking": [passo(".ranking-cabecalho", "Ranking", "Consulte sua classificação e compare o progresso com outros participantes.")],
};

export function guiaDaPagina(rota: string, disponivel: (alvo: string) => boolean) {
  if ((rota === "/plano" || rota === "/plano-estudos") && disponivel(".plano-edital-wrapper > h1")) {
    return [
      passo(".plano-edital-switch button:first-child", "Importar edital", "Comece pelo edital do concurso para montar o plano com as matérias que serão cobradas."),
      passo(".plano-edital-switch button:nth-child(2)", "Importar curso", "Se você acompanha um curso, importe as matérias e aulas para seguir a sequência do professor."),
      passo(".plano-edital-switch button:nth-child(3)", "Cadastrar assuntos", "Para organizar seu próprio conteúdo, crie a matéria, o módulo e os assuntos manualmente."),
    ];
  }
  if (rota.startsWith("/simulado-oficial/")) return paginas["/simulado-oficial"];
  if (rota.startsWith("/resolver-simulado-ia/revisao/")) return paginas["/resolver-simulado-ia/revisao"];
  if (rota === "/" && disponivel(".header-prova")) {
    return [passo(".header-prova", "Data da prova", "Confira quantos dias faltam para a prova. Toque no contador para ajustar a data em Configurações."), ...paginas["/"]];
  }
  const locais = paginas[rota]?.filter(item => disponivel(item.alvo));
  if (locais?.length) return locais;
  if (paginas[rota]?.length) return [paginas[rota][0]];
  return [passo("main h1, main h2", "Navegação", "O menu lateral reúne as áreas de estudo. No topo, consulte o salvamento e os avisos da conta."), ajuda];
}

type Secao = { area: string; menu?: string; rota: string; passos: Passo[] };
const secoes: Secao[] = [
  { area: "Dashboard", rota: "/", passos: paginas["/"] },
  { area: "Planejamento", menu: "Meu Edital", rota: "/meu-edital", passos: [paginas["/meu-edital"][0]] },
  { area: "Planejamento", menu: "Plano de Estudos", rota: "/plano", passos: [plano[0]] },
  { area: "Planejamento", menu: "Calendário", rota: "/calendario", passos: [paginas["/calendario"][0]] },
  { area: "Planejamento", menu: "Cronograma IA", rota: "/cronograma-ia", passos: [paginas["/cronograma-ia"][0]] },
  { area: "Estudo de foco", menu: "Central de Estudos", rota: "/central-estudos", passos: [atividade, sessao] },
  { area: "Estudo de foco", menu: "Meus Cursos", rota: "/cursos", passos: [paginas["/cursos"][0]] },
  { area: "Estudo de foco", menu: "Conteúdos", rota: "/estudos", passos: [conteudos[0]] },
  { area: "Estudo de foco", menu: "Materiais", rota: "/materiais", passos: [paginas["/materiais"][0]] },
  { area: "Estudo de foco", menu: "Revisões", rota: "/revisoes", passos: [revisoes] },
  { area: "Prática", menu: "Questões", rota: "/questoes", passos: [questoes] },
  { area: "Prática", menu: "Simulados", rota: "/simulados", passos: [paginas["/simulados"][0]] },
  { area: "Prática", menu: "Desempenho", rota: "/desempenho", passos: [paginas["/desempenho"][0]] },
  { area: "Lixeira", rota: "/lixeira", passos: paginas["/lixeira"] },
  { area: "Inteligência", rota: "/inteligencia", passos: [
    indice, passo(".inteligencia-hub-abas", "Análises e relatórios", "Explore as bancas na Central Inteligente ou acompanhe a evolução em Relatórios. A consulta ao IA Coach é opcional."),
  ] },
  { area: "Configurações", rota: "/configuracoes", passos: [rotina, ajuda] },
];

function numerar(grupos: Secao[]) {
  return grupos.flatMap(({ area, menu, rota, passos }) => passos.map(item => ({ ...item, area, rota, caminho: menu ? area + ' › ' + menu : area })));
}

export const guiaCompleto = numerar(secoes);

// O botão do topo explica primeiro a tela aberta e continua sem repetir a mesma aba.
export function guiaDesde(rota: string, locais: Passo[], somentePagina: boolean) {
  const canonica = paginas[rota] ? secoes.find(s => paginas[s.rota] === paginas[rota]) : undefined;
  const inicio = { menu: canonica?.menu, area: canonica?.area ?? "Tela atual", rota, passos: locais };
  if (somentePagina) return numerar([inicio]);
  const i = canonica ? secoes.indexOf(canonica) : -1;
  return numerar([inicio, ...secoes.slice(i + 1), ...secoes.slice(0, Math.max(i, 0))]);
}
