export type Prioridade =
  | "baixa"
  | "media"
  | "alta";

export type Dificuldade =
  | "facil"
  | "media"
  | "dificil";

export type Tema =
  | "escuro"
  | "claro";

export type EtapaRevisao =
  | 1
  | 2
  | 3
  | 4
  | 5;

export type MaterialAssunto = {
  id: string;
  tipo: "pdf" | "imagem" | "link";
  nome: string;
  url: string;
  criadoEm: string;
};

export type OrigemAulaCurso = {
  cursoId: string;
  cursoNome: string;
  materiaCursoId: string;
  materiaCursoNome: string;
  moduloCursoId: string;
  moduloCursoNome: string;
  aulaCursoId: string;
};

export type CandidatoVinculoCurso = {
  assuntoId: string;
  nome: string;
  score: number;
};

export type VinculoCursoAula = {
  status: "automatico" | "manual" | "ambiguo" | "complementar";
  candidatos?: CandidatoVinculoCurso[];
};

export type ProgressoAula = {
  status: "em_andamento" | "concluida";
  pontoParada?: string;
  observacao?: string;
  duvida?: string;
  atualizadoEm: string;
};

export type AulaAssunto = {
  id: string;
  nome: string;
  url?: string;
  ordem: number;
  concluida: boolean;
  concluidaEm?: string;
  /** Origem preservada para reimportar/sincronizar sem duplicar a aula. */
  origemCurso?: OrigemAulaCurso;
  /** Resultado da associação curso -> assunto canônico. */
  vinculoCurso?: VinculoCursoAula;
  /** Estado de retomada da aula, separado da conclusão oficial do conteúdo. */
  progresso?: ProgressoAula;
};

export type TipoTarefaAssunto =
  | "teoria"
  | "leitura"
  | "questoes"
  | "revisao"
  | "redacao"
  | "outra";

export type TarefaAssunto = {
  id: string;
  nome: string;
  tipo: TipoTarefaAssunto;
  ordem: number;
  concluida: boolean;
  concluidaEm?: string;
};

export type Assunto = {
  id: string;
  nome: string;
  /** Identidade pedagógica estável, independente do curso, edital e grafia. */
  identidadeConteudo?: {
    id: string;
    nome: string;
    status: "identificado" | "proprio" | "revisar";
    confirmada?: boolean;
    candidatos: Array<{ id: string; nome: string }>;
  };
  /** Referências de origem da pasta unificada; não substituem IDs de aulas. */
  origensUnificadas?: Array<{ moduloId: string; assuntoId: string }>;
  nomesAlternativos?: string[];
  concluido: boolean;
  prioridade: Prioridade;
  /** Marca o assunto oficial ativo que referencia este conteúdo canônico. */
  origemEditalId?: string;
  /** Histórico de IDs de editais que já apontaram para este mesmo conteúdo. */
  referenciasEdital?: string[];
  /** Conteúdo preservado por histórico/curso, mas fora do edital atualmente ativo. */
  foraDoEditalAtual?: boolean;
  /** IDs anteriores aceitos para preservar histórico após uma fusão. */
  idsLegados?: string[];
  /** Origem lógica do conteúdo, sem criar separação visual por fonte. */
  origemConteudo?: "edital" | "curso" | "mesclado" | "manual";
  /** Conteúdo trazido pelo curso que não faz parte do edital importado. */
  complementarAoEdital?: boolean;
  /** Associação incerta preservada para revisão manual posterior. */
  vinculoCurso?: {
    status: "confirmado" | "ambiguo" | "complementar";
    candidatos?: CandidatoVinculoCurso[];
  };
  /** Partes internas do assunto. Não contam isoladamente no edital. */
  aulas?: AulaAssunto[];
  /** Atividades de apoio. Não contam como conteúdo concluído do edital. */
  tarefas?: TarefaAssunto[];
  /** Link legado mantido enquanto as outras telas migram para `aulas`. */
  aula?: string;
  questoes?: string;
  pdf?: string;
  resumo?: string;
  anotacoes?: string;
  materiais?: MaterialAssunto[];
  atualizadoEm?: string;
  conclusaoOrigem?: "estudo" | "importado";
  concluidoEm?: string;
};

export type Modulo = {
  id: string;
  nome: string;
  ordem: number;
  assuntos: Assunto[];
};

export type Materia = {
  id: string;
  nome: string;
  identidadeConteudoId?: string;
  associacoesConteudo?: ConfiguracoesApp["associacoesConteudo"];
  /** IDs de matérias antigas aceitos para remapear histórico sem apagar dados. */
  idsLegados?: string[];
  /** Estrutura canônica a partir da versão 2. */
  modulos?: Modulo[];
  /**
   * Espelho temporário para compatibilidade com páginas ainda não migradas.
   * Novas implementações devem usar `modulos`.
   */
  assuntos: Assunto[];
};

export type RegistroQuestao = {
  id: string;
  materia: string;
  materiaId?: string;
  modulo?: string;
  moduloId?: string;
  assunto: string;
  assuntoId?: string;
  aulaId?: string;
  aulaNome?: string;
  banca: string;
  certas: number;
  erradas: number;
  minutos: number;
  data: string;
  observacao?: string;
  /** Permite separar registros manuais de tentativas feitas dentro do app. */
  origem?: "manual" | "questoes-ia" | "simulado-ia";
  /** Liga os registros por assunto ao resultado único que os originou. */
  tentativaId?: string;
  /** Mantido fora da meta de questões respondidas, mas disponível para diagnóstico. */
  emBranco?: number;
};

export type TipoSessao =
  | "aula"
  | "revisao"
  | "questoes"
  | "simulado"
  | "estudo"
  | "leitura"
  | "videoaula"
  | "redacao";

export type SessaoEstudo = {
  id: string;
  revisaoId?: string;
  data: string;

  tipo: TipoSessao;

  materia: string;
  materiaId?: string;
  modulo?: string;
  moduloId?: string;
  assunto: string;
  assuntoId?: string;
  aulaId?: string;
  aulaNome?: string;

  objetivo?: string;
  observacao?: string;
  /** Indica se a teoria/aula planejada foi realmente concluída nesta sessão. */
  conteudoConcluido?: boolean;
  /** Ponto de retomada quando a aula termina com conteúdo pendente. */
  pontoParada?: string;
  /** Dúvida declarada ao concluir a aula; alimenta revisão e planejamento adaptativos. */
  duvida?: string;

  minutos: number;

  iniciadaEm?: string;
  finalizadaEm?: string;

  missaoId?: string;
  semana?: number;
  dia?: number;

  quantidadeQuestoes?: number;
  quantidadeAcertos?: number;
  quantidadeErros?: number;
  banca?: string;
  dificuldade?: Dificuldade;

  avaliacaoRevisao?:
    | "facil"
    | "media"
    | "dificil";
  formatoRevisao?: "teoria" | "questoes";
  notaRedacao?: number;
};

export type Simulado = {
  id: string;
  nome: string;
  banca: string;
  certas: number;
  erradas: number;
  anuladas: number;
  minutos: number;
  data: string;
  observacao?: string;
  totalQuestoes?: number;
  cadernoUrl?: string;
  comentadoUrl?: string;
  cadernoStoragePath?: string;
  cadernoNomeArquivo?: string;
  comentadoStoragePath?: string;
  comentadoNomeArquivo?: string;
  emBranco?: number;
  origem?: "manual" | "ia";
  tentativaId?: string;
};

export type AuditoriaResultadoIA = {
  revisadaEm: string;
  totalAplicadas: number;
  excluidas: Array<{ id: string; numero: number; motivo: string }>;
  questoesValidas: QuestaoIA[];
  respostas: Record<string, string>;
};

export type ResultadoQuestoesIAPersistido = {
  id: string;
  nome: string;
  data: string;
  tipo: TipoSessaoQuestoesIA;
  total: number;
  certas: number;
  erradas: number;
  emBranco: number;
  percentual: number;
  registros: RegistroQuestao[];
  cadernoId?: string;
  questoes?: QuestaoIA[];
  respostas?: Record<string, string>;
  auditoria?: AuditoriaResultadoIA;
  simulado?: Simulado;
};

export type AlternativaQuestao = {
  id: string;
  texto: string;
};

export type StatusEditorialQuestao =
  | "pendente"
  | "ativa"
  | "anulada"
  | "desatualizada"
  | "duvidosa"
  | "arquivada";

export type CompatibilidadeEdital =
  | "direta"
  | "implicita"
  | "relacionada"
  | "fora"
  | "incerta";

export type ConfiancaClassificacao =
  | "alta"
  | "media"
  | "baixa";

export type OrigemQuestao =
  | "pessoal"
  | "prova_oficial"
  | "simulado_terceiro"
  | "ia";

export type QuestaoBanco = {
  id: string;
  materiaId: string;
  materia: string;
  moduloId?: string;
  modulo?: string;
  assuntoId: string;
  assunto: string;
  banca: string;
  dificuldade: Dificuldade;
  enunciado: string;
  alternativas: AlternativaQuestao[];
  respostaCorretaId: string;
  explicacao?: string;
  dataCriacao: string;
  subassunto?: string;
  concursoAlvo?: string;
  editalAlvo?: string;
  concursoOrigem?: string;
  cargoOrigem?: string;
  anoOrigem?: number;
  numeroOriginal?: number;
  fonteNome?: string;
  norma?: string;
  dispositivo?: string;
  motivoStatus?: string;
  statusEditorial?: StatusEditorialQuestao;
  compatibilidadeEdital?: CompatibilidadeEdital;
  confiancaClassificacao?: ConfiancaClassificacao;
  origem?: OrigemQuestao;
  global?: boolean;
  revisadaEm?: string;
  favoritada?: boolean;
  revisarDepois?: boolean;
};

export type RespostaSimulado = {
  questaoId: string;
  alternativaSelecionadaId?: string;
  correta: boolean;
};

export type SimuladoGerado = {
  id: string;
  nome: string;
  questoesIds: string[];
  respostas: RespostaSimulado[];
  iniciadoEm: string;
  finalizadoEm?: string;
  minutos?: number;
  certas?: number;
  erradas?: number;
};

export type ProgressoAnterior = {
  tipo:"Conclusão"; materia:string; modulo:string;
  dado: Pick<Assunto,"id"|"nome"|"concluido"|"concluidoEm"|"conclusaoOrigem"> & {
    aulas: Pick<AulaAssunto,"id"|"concluida"|"concluidaEm">[];
  };
};
export type ConteudoExcluido =
  | ProgressoAnterior
  | {tipo:"Matéria"; dado:Materia}
  | {tipo:"Módulo"; materia:string; dado:Modulo}
  | {tipo:"Assunto"; materia:string; modulo:string; dado:Assunto}
  | {tipo:"Anexo"; materia:string; assunto:string; dado:MaterialAssunto}
  | {tipo:"Sessão"; dado:SessaoEstudo}
  | {tipo:"Questões"; dado:RegistroQuestao}
  | {tipo:"Material"; dado:{id:string; nome:string}};
export type ItemLixeira = ConteudoExcluido & { chave:string; nome:string; excluido:number };

export type ConfiguracoesApp = {
  tutorialPendente?: boolean;
  ocultarExplicacaoTermometro?: boolean;
  lixeira?: ItemLixeira[];
  ocultarAvisoRetornosNoPainel?: boolean;
  /** Escolhas do aluno para nomes ambíguos; a chave independe do curso/concurso. */
  associacoesConteudo?: Record<string, { destinoId: string; destinoNome: string; decididoEm: string;
    origemId?: string; materiaId?: string; origemNome?: string;
    modo?: "dividir" | "vincular";
    distribuicao?: {id:string;nome:string;recursos:string[]}[]; }>;
  /** Escolha explícita da fonte que alimenta o plano; ausência conserva o modo legado. */
  fontesModulos?: { curso: boolean; edital: boolean };
  fonteEstudo?: { tipo: "edital" } | { tipo: "curso"; cursoId: string };
  /** Novas contas não recebem o plano PMPE sem escolha explícita. */
  planoPadraoAtivo?: boolean;
  armazenamentoPorConta?: boolean;
  /** Invalida cópias locais anteriores a uma limpeza confirmada pelo titular. */
  dadosReiniciadosEm?: string;
  /** Faz uma migração estrutural confirmada da nuvem prevalecer sobre caches locais antigos. */
  migracaoEstruturalEm?: string;
  nomeUsuario: string;
  concurso: string;
  bancaPadrao: string;
  metaQuestoesDiaria: number;
  metaMinutosDiaria: number;
  metaRevisoesDiaria: number;
  /** Quantidade de missões distribuídas em cada dia de segunda a sábado. */
  missoesPorDia?: number;
  salvarMarcacoesPdf?: boolean;
  /** Como abrir arquivos PDF de estudo; novas contas usam o leitor interno. */
  aberturaPdf?: "interno" | "navegador";
  diasEstudo?: Array<"seg" | "ter" | "qua" | "qui" | "sex" | "sab" | "dom">;
  materiasPorDiaSemana?: Partial<Record<"seg" | "ter" | "qua" | "qui" | "sex" | "sab" | "dom", number>>;
  /** Atividades semanais vêm no domingo por padrão, mas podem ser reposicionadas pelo aluno. */
  redacaoIndependente?: boolean;
  diaRedacaoSemanal?: "seg" | "ter" | "qua" | "qui" | "sex" | "sab" | "dom";
  diaSimuladoSemanal?: "seg" | "ter" | "qua" | "qui" | "sex" | "sab" | "dom";
  /** Semana mínima considerada como posição atual. Pendências anteriores não fazem o plano regredir. */
  semanaAtualPlano?: number;
  /** Data escolhida pelo aluno para iniciar contagem das semanas (AAAA-MM-DD). */
  dataInicioPlano?: string;
  dataProva?: string;
  tema: Tema;
};

export type Revisao = {
  id: string;
  /** Revisão antiga vinculada a uma revisão única do mesmo assunto principal.
   * Mantém a etapa, a data e o status original para auditoria.
   * Não equivale a conclusão, não altera notas e não aparece como pendência.
   */
  integradaEmId?: string;
  integradaEm?: string;
  /** Revisão de um bloco didático inteiro (ex.: Classes de palavras). */
  escopoGrupo?: boolean;
  /** As aulas já estão agrupadas no assunto e a revisão usa o ID dele. */
  revisaoIndividualDoAssunto?: boolean;
  /** IDs dos assuntos que formam o bloco; mantém a rastreabilidade histórica. */
  grupoAssuntosIds?: string[];
  sessaoId?: string;
  materiaId: string;
  moduloId?: string;
  assuntoId: string;
  materia: string;
  modulo?: string;
  assunto: string;
  etapa: EtapaRevisao;
  /** Após concluir a etapa 5: bom resultado retorna em 15 dias; médio/baixo em 10. */
  manutencao?: boolean;
  /** Rastreia o retorno recuperado sem reescrever a atividade original. */
  retomada?: {
    recuperadaEm: string;
    ultimaAtividadeEm?: string;
    revisaoAnteriorId?: string;
    sessaoAnteriorId?: string;
    motivo: "historico_sem_retorno";
    prioridadeHoje?: boolean;
  };
  dataCriacao: string;
  dataPrevista: string;
  concluida: boolean;
  dataConclusao?: string;
  desempenho?: "facil" | "media" | "dificil";
  certas?: number;
  erradas?: number;
  /** Sinal que antecipou a revisão fora do ciclo normal. */
  motivoAdaptativo?: "duvida" | "baixo_desempenho";
  /** Evita processar duas vezes o mesmo resultado de questões/IA. */
  ultimaTentativaAdaptativaId?: string;
  /** Contagem conservadora, limitada a 2; não reinicia a etapa espaçada. */
  sequenciaResultadosBaixos?: number;
  /** Dois resultados abaixo de 60% pedem revisão da teoria antes de novo treino. */
  reforcoTeoriaRecomendado?: boolean;
  reagendadaEm?: string;
  /** Origem rastreável da revisão extraordinária criada após simulado. */
  origemSimulado?: {
    tentativaId: string;
    /** Nome original da prova para identificar a revisão na agenda. */
    nome?: string;
    materiaDiagnostico: string;
    assuntoDiagnostico: string;
    /** Sem conteúdo = permite questões IA, sem fabricar vínculo com videoaula. */
    vinculo: "conteudo" | "sem_conteudo";
  };
};

export interface QuestaoIA {
  id: string;
  materia: string;
  materiaId?: string;
  modulo?: string;
  moduloId?: string;
  assunto: string;
  assuntoId?: string;
  subassunto?: string;
  banca: string;
  dificuldade:
    | "Fácil"
    | "Média"
    | "Difícil";

  enunciado: string;

  alternativas: {
    A: string;
    B: string;
    C: string;
    D: string;
    E: string;
  };

  respostaCorreta:
    | "A"
    | "B"
    | "C"
    | "D"
    | "E";

  explicacao: string;
  fonteNome?: string;
  origem?: OrigemQuestao;
  concursoOrigem?: string;
  anoOrigem?: number;
  numeroOriginal?: number;
  norma?: string;
  dispositivo?: string;
  verificadaEm?: string;
}

export type TipoSessaoQuestoesIA =
  | "questoes"
  | "simulado";
