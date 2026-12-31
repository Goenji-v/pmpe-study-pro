import { useSituacaoBackup } from "../../hooks/useSituacaoBackup";
import { fontesIniciais } from "../../utils/modulosCadastro";
import { dataLocalIso } from "../../utils/dataLocalIso";
import AlterarSenha from "./AlterarSenha";
import { gerarPlanoEdital, preservarIdsPlanoAnterior } from "../../utils/planoEdital";
import { useEffect, useRef, useState } from "react";
import OrganizarRevisoes from "./OrganizarRevisoes";
import AssociacoesConteudo from "../../components/AssociacoesConteudo/AssociacoesConteudo";
import { PreferenciasAvisos } from "../../components/NotificationCenter/PermissaoNotificacoes";
import { useAbrirTutorial } from "../../components/Tutorial/useAbrirTutorial";
import { CircleHelp, Bell, CalendarDays, FolderTree, ShieldCheck, SlidersHorizontal, Target, UserRound } from "lucide-react";
import { mesclarConfiguracoesEditadas } from "../../utils/mesclarConfiguracoesEditadas";
import { Link } from "react-router-dom";

import "./Configuracoes.css";

import { useApp } from "../../context/AppContext";
import { useToast } from "../../context/ToastContext";
import { obterEstadoEconomia } from "../../services/economiaGamificacao";
import { encontrarItemLoja } from "../../services/lojaGamificacao";
import {
  DIAS_SEMANA,
  type ConfiguracoesComEdital,
  type DiaSemanaId,
} from "../../types/editalInteligente";

type TemaBasico = "azul" | "escuro" | "claro";
type ConfiguracoesFormulario = ConfiguracoesComEdital & {
  temaBasico?: TemaBasico;
};

type SecaoConfiguracoes = "perfil" | "planejamento" | "organizacao" | "notificacoes" | "metas" | "preferencias" | "seguranca" | "tutorial";

const SECOES_CONFIGURACOES = [
  { id: "perfil", titulo: "Meu perfil", resumo: "Dados do estudante", descricao: "Atualize seus dados e confira as informações da conta.", icone: UserRound },
  { id: "planejamento", titulo: "Planejamento", resumo: "Rotina e cronograma", descricao: "Organize dias de estudo, matérias, redação e simulado.", icone: CalendarDays },
  { id: "organizacao", titulo: "Organização", resumo: "Assuntos, materiais e revisões", descricao: "Reúna ou separe assuntos e escolha em quais deles os materiais aparecem.", icone: FolderTree },
  { id: "metas", titulo: "Metas e revisões", resumo: "Objetivos diários", descricao: "Ajuste suas metas de questões, tempo e revisões.", icone: Target },
  { id: "notificacoes", titulo: "Notificações", resumo: "Avisos neste aparelho", descricao: "Ative uma vez por aparelho e escolha os alertas que deseja receber.", icone: Bell },
  { id: "preferencias", titulo: "Preferências", resumo: "Aparência e PDFs", descricao: "Personalize o tema e o modo de leitura dos materiais.", icone: SlidersHorizontal },
  { id: "seguranca", titulo: "Segurança e dados", resumo: "Senha, backup e privacidade", descricao: "Proteja sua conta, seus estudos e seus arquivos.", icone: ShieldCheck },
  { id: "tutorial", titulo: "Tutorial", resumo: "Aprenda a usar o Study Pro", descricao: "Veja como planejar, estudar e acompanhar seu progresso.", icone: CircleHelp },
] as const;

function secaoConfiguracoesDaHash(hash: string): SecaoConfiguracoes {
  const identificador = hash.replace(/^#config-/, "");
  if (identificador === "planejamento" || identificador === "rotina" || identificador === "atividades") return "planejamento";
  if (identificador === "organizacao") return "organizacao";
  if (identificador === "notificacoes") return "notificacoes";
  if (identificador === "tutorial") return "tutorial";
  if (identificador === "metas") return "metas";
  if (identificador === "preferencias" || identificador === "aparencia" || identificador === "leitura") return "preferencias";
  if (identificador === "seguranca" || identificador === "senha" || identificador === "backup") return "seguranca";
  return "perfil";
}

export default function Configuracoes() {
  const { configuracoes, setConfiguracoes, materias, statusNuvem, erroNuvem, alteracoesPendentes, ultimaSincronizacao } = useApp();
  const copia = useSituacaoBackup();
  const abrirTutorial = useAbrirTutorial();
  const { showToast } = useToast();
  const configInicial = configuracoes as ConfiguracoesFormulario;
  const economia = obterEstadoEconomia(configuracoes);
  const temaLojaEquipado = encontrarItemLoja(economia.temaEquipado);
  const ritmoInicial = Math.max(
    1,
    Math.min(4, configInicial.materiasPorDia ?? configInicial.missoesPorDia ?? 1)
  );
  const temaBasicoInicial: TemaBasico =
    configInicial.temaBasico ?? (configInicial.tema === "claro" ? "claro" : "azul");

  const [invalido, setInvalido] = useState<{ id:string; texto:string } | null>(null);
  const [salvo, setSalvo] = useState<{ anterior:string | null; mudou:boolean } | null>(null);
  function limparAvisos() {
    setInvalido(null);
    setSalvo(null);
  }
  function iniciarGuiaCompleto() {
    const editou = Object.keys(camposEditados.current).length > 0 || diasRitmoEditados.current !== undefined;
    if (editou && !window.confirm("O tutorial abre outras páginas. Sair sem salvar suas alterações?")) return;
    abrirTutorial("completo");
  }
  function indicarErro(secao: SecaoConfiguracoes, id: string, texto: string) {
    setSalvo(null);
    setInvalido({id, texto});
    escolherSecao(secao);
    requestAnimationFrame(() => {
      const campo = document.getElementById(id);
      campo?.focus({preventScroll:true});
      campo?.scrollIntoView({block:"center"});
    });
  }
  function avisoCampo(id:string) {
    return invalido?.id === id && <p id={"erro-" + id} className="configuracoes-retorno" role="alert">{invalido.texto}</p>;
  }

  const camposEditados = useRef<Partial<ConfiguracoesFormulario>>({});
  const diasRitmoEditados = useRef<Partial<Record<DiaSemanaId, number>> | null | undefined>(undefined);

  const [secaoAtiva, setSecaoAtiva] = useState<SecaoConfiguracoes>(() =>
    typeof window === "undefined" ? "perfil" : secaoConfiguracoesDaHash(window.location.hash)
  );

  useEffect(() => {
    const sincronizarAbaComHash = () => setSecaoAtiva(secaoConfiguracoesDaHash(window.location.hash));
    window.addEventListener("hashchange", sincronizarAbaComHash);
    return () => window.removeEventListener("hashchange", sincronizarAbaComHash);
  }, []);

  function escolherSecao(secao: SecaoConfiguracoes) {
    setSecaoAtiva(secao);
    window.history.replaceState(
      window.history.state, "",
      `${window.location.pathname}${window.location.search}#config-${secao}`
    );
  }

  const [formulario, setFormulario] = useState<ConfiguracoesFormulario>({
    ...configInicial,
    temaBasico: temaBasicoInicial,
    diasEstudo:
      configInicial.diasEstudo?.length
        ? configInicial.diasEstudo
        : ["seg", "ter", "qua", "qui", "sex", "sab"],
    materiasPorDia: ritmoInicial,
    missoesPorDia: ritmoInicial,
    diaRedacaoSemanal: configInicial.diaRedacaoSemanal ?? "dom",
    diaSimuladoSemanal: configInicial.diaSimuladoSemanal ?? "dom",
  });

  const fontes = fontesIniciais(materias, formulario);


  function atualizarCampo<K extends keyof ConfiguracoesFormulario>(
    campo: K,
    valor: ConfiguracoesFormulario[K]
  ) {
    limparAvisos();
    camposEditados.current = { ...camposEditados.current, [campo]: valor };
    setFormulario((anterior) => ({ ...anterior, [campo]: valor }));
  }

  function alterarPersistenciaPdf(salvar: boolean) {
    // A preferência é salva imediatamente, não reutiliza o restante do formulário.
    setFormulario((anterior) => ({ ...anterior, salvarMarcacoesPdf: salvar }));
    setConfiguracoes((anterior) => ({ ...anterior, salvarMarcacoesPdf: salvar }));
    showToast("Preferência de marcações salva.", "success");
  }

  function alterarAberturaPdf(aberturaPdf: "interno" | "navegador") {
    // Atualiza somente esta preferência sobre o estado mais recente.
    // Moedas, conquistas e edições ainda não salvas continuam intactas.
    setFormulario((anterior) => ({ ...anterior, aberturaPdf }));
    setConfiguracoes((anterior) => ({ ...anterior, aberturaPdf }));
    showToast("Preferência de abertura de PDFs salva.", "success");
  }

  function atualizarRitmoDiario(valor: number) {
    limparAvisos();
    const ritmo = Math.max(1, Math.min(4, valor));
    camposEditados.current = {
      ...camposEditados.current,
      materiasPorDia: ritmo,
      missoesPorDia: ritmo,
    };
    setFormulario((anterior) => ({
      ...anterior,
      materiasPorDia: ritmo,
      missoesPorDia: ritmo,
    }));
  }

  function atualizarRitmoDaSemana(dia: DiaSemanaId, valor: number) {
    limparAvisos();
    diasRitmoEditados.current = { ...(diasRitmoEditados.current ?? {}), [dia]: valor };
    setFormulario((anterior) => ({
      ...anterior,
      materiasPorDiaSemana: { ...anterior.materiasPorDiaSemana, [dia]: valor },
    }));
  }

  function usarRitmoPadrao() {
    limparAvisos();
    diasRitmoEditados.current = null;
    setFormulario((anterior) => ({ ...anterior, materiasPorDiaSemana: undefined }));
  }

  function alternarDia(dia: DiaSemanaId) {
    const atuais = formulario.diasEstudo ?? [];
    const diasEstudo = atuais.includes(dia)
      ? atuais.filter((item) => item !== dia)
      : DIAS_SEMANA.map((item) => item.id).filter(
          (item) => [...atuais, dia].includes(item)
        );
    atualizarCampo("diasEstudo", diasEstudo);
  }

  function salvarConfiguracoes() {
    // Nunca salve a cópia antiga completa: outros fluxos podem ter recebido
    // moedas, conquistas, progresso ou revisões enquanto esta tela estava aberta.
    const campos = { ...camposEditados.current };
    const diasEditados = diasRitmoEditados.current;
    if (campos.nomeUsuario !== undefined) campos.nomeUsuario = campos.nomeUsuario.trim();
    if (campos.concurso !== undefined) campos.concurso = campos.concurso.trim();
    if (campos.materiasPorDia !== undefined || campos.missoesPorDia !== undefined) {
      const ritmo = Math.max(1, Math.min(4, formulario.materiasPorDia ?? formulario.missoesPorDia ?? 1));
      campos.materiasPorDia = ritmo;
      campos.missoesPorDia = ritmo;
    }
    if (campos.temaBasico !== undefined) {
      campos.tema = campos.temaBasico === "claro" ? "claro" : "escuro";
    }

    const paraValidar = mesclarConfiguracoesEditadas(
      configuracoes as ConfiguracoesFormulario, campos, diasEditados
    );
    limparAvisos();
    if (campos.nomeUsuario !== undefined && !paraValidar.nomeUsuario.trim()) {
      indicarErro("perfil", "nomeUsuario", "Informe o nome do usuário.");
      return;
    }
    if (campos.concurso !== undefined && !paraValidar.concurso.trim()) {
      indicarErro("perfil", "concurso", "Informe o concurso.");
      return;
    }
    if (paraValidar.dataInicioPlano) {
      const [ano, mes, dia] = paraValidar.dataInicioPlano.split("-").map(Number);
      const selecionada = new Date(ano, mes - 1, dia, 12);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(paraValidar.dataInicioPlano) ||
          selecionada.getFullYear() !== ano || selecionada.getMonth() !== mes - 1 ||
          selecionada.getDate() !== dia || paraValidar.dataInicioPlano > dataLocalIso()) {
        indicarErro("planejamento", "dataInicioPlano", "Informe uma data válida de início do plano, não futura.");
        return;
      }
    }
    if (campos.diasEstudo && campos.diasEstudo.length === 0) {
      indicarErro("planejamento", "diasEstudo", "Escolha pelo menos um dia da semana para estudar.");
      return;
    }
    if (
      paraValidar.metaQuestoesDiaria < 0 ||
      paraValidar.metaMinutosDiaria < 0 ||
      paraValidar.metaRevisoesDiaria < 0
    ) {
      indicarErro("metas", "metaQuestoes", "Confira as metas e a quantidade de matérias por dia.");
      return;
    }

    const atualizarPlano = diasEditados !== undefined ||
      (["diasEstudo", "materiasPorDia", "missoesPorDia", "diaRedacaoSemanal", "redacaoIndependente",
        "diaSimuladoSemanal", "metaQuestoesDiaria", "metaMinutosDiaria",
        "metaRevisoesDiaria", "concurso", "bancaPadrao"] as const)
        .some((campo) => Object.prototype.hasOwnProperty.call(campos, campo));

    setConfiguracoes((anterior) => {
      const dadosAtualizados = mesclarConfiguracoesEditadas(
        anterior as ConfiguracoesFormulario, campos, diasEditados
      );
      if (!atualizarPlano || !dadosAtualizados.editalAtivo?.plano) {
        return dadosAtualizados;
      }
      const ativo = dadosAtualizados.editalAtivo;
      return {
        ...dadosAtualizados,
        editalAtivo: {
          ...ativo,
          plano: preservarIdsPlanoAnterior(
            gerarPlanoEdital(ativo.analise, dadosAtualizados, materias),
            ativo.plano
          ),
        },
      };
    });
    camposEditados.current = {};
    diasRitmoEditados.current = undefined;
    setSalvo({ anterior: ultimaSincronizacao, mudou: Object.keys(campos).length > 0 || diasEditados !== undefined });
  }

  function restaurarPadrao() {
    if (!window.confirm("Deseja restaurar as configurações padrão?")) return;

    limparAvisos();
    const padrao = {
      fontesModulos: undefined,
      metaQuestoesDiaria: 30,
      metaMinutosDiaria: 120,
      metaRevisoesDiaria: 5,
      missoesPorDia: 1,
      materiasPorDia: 1,
      materiasPorDiaSemana: undefined,
      salvarMarcacoesPdf: false,
      aberturaPdf: "interno" as const,
      diasEstudo: ["seg", "ter", "qua", "qui", "sex", "sab"] as DiaSemanaId[],
      diaRedacaoSemanal: "dom" as DiaSemanaId,
      diaSimuladoSemanal: "dom" as DiaSemanaId,
      tema: "escuro" as const,
      temaBasico: "azul" as TemaBasico,
    };
    setFormulario((anterior) => ({ ...anterior, ...padrao }));
    setConfiguracoes((anterior) => {
      const atualizado = { ...anterior, ...padrao } as ConfiguracoesFormulario;
      if (!atualizado.editalAtivo?.plano) return atualizado;
      const ativo = atualizado.editalAtivo;
      return {
        ...atualizado,
        editalAtivo: {
          ...ativo,
          plano: preservarIdsPlanoAnterior(
            gerarPlanoEdital(ativo.analise, atualizado, materias), ativo.plano
          ),
        },
      };
    });
    camposEditados.current = {};
    diasRitmoEditados.current = undefined;
    showToast("Configurações padrão restauradas.", "info");
  }

  const falha = statusNuvem === "offline" ? "Sem internet. Reconecte-se para sincronizar as alterações." :
    statusNuvem === "conflito" ? "Há alterações em outro aparelho. Abra o indicador da nuvem para resolver o conflito." :
    statusNuvem === "erro" ? (erroNuvem || "Não foi possível sincronizar.") + " Tente novamente pela nuvem. Se continuar, fale com o suporte." : "";
  const retorno = falha || (alteracoesPendentes || statusNuvem !== "sincronizado"
    ? "Configurações aplicadas neste aparelho. Aguardando a sincronização…"
    : copia === "pendente" ? "Dados salvos na nuvem. Backup pendente. Abra a nuvem para tentar novamente."
    : !salvo?.mudou ? "Nenhuma alteração pendente."
    : ultimaSincronizacao && ultimaSincronizacao !== salvo.anterior
    ? "Configurações salvas na nuvem." : "Configurações aplicadas neste aparelho.");
  const diasSelecionados = formulario.diasEstudo ?? [];
  const temaBasico = formulario.temaBasico ?? "azul";

  const secaoAtual = SECOES_CONFIGURACOES.find((item) => item.id === secaoAtiva) ?? SECOES_CONFIGURACOES[0];

  return (
    <section className="configuracoes-container">
      <header className="configuracoes-topo">
        <span className="configuracoes-etiqueta">CENTRAL DE PREFERÊNCIAS</span>
        <h1 className="configuracoes-title">Configurações</h1>
        <p className="configuracoes-subtitle">
          Todas as opções da sua conta e dos seus estudos, organizadas por área.
        </p>
      </header>

      <div className="configuracoes-layout">
        <nav className="configuracoes-nav" aria-label="Áreas das configurações">
          <span className="configuracoes-nav-legenda">SEÇÕES</span>
          {SECOES_CONFIGURACOES.map((secao) => {
            const Icone = secao.icone;
            const selecionada = secaoAtiva === secao.id;
            return (
              <button
                key={secao.id}
                data-secao={secao.id}
                type="button"
                className={selecionada ? "configuracoes-nav-item ativo" : "configuracoes-nav-item"}
                aria-current={selecionada ? "page" : undefined}
                onClick={() => escolherSecao(secao.id)}
              >
                <span className="configuracoes-nav-icone"><Icone size={19} /></span>
                <span className="configuracoes-nav-texto">
                  <strong>{secao.titulo}</strong>
                  <small>{secao.resumo}</small>
                </span>
              </button>
            );
          })}
        </nav>

        <div className="configuracoes-area">
          <header className="configuracoes-area-cabecalho">
            <span>CONFIGURAÇÕES / {secaoAtual.titulo.toUpperCase()}</span>
            <h2 id={`config-${secaoAtiva}`}>{secaoAtual.titulo}</h2>
            <p>{secaoAtual.descricao}</p>
          </header>

          <div className={`configuracoes-grid configuracoes-grid-${secaoAtiva}`}>
            {secaoAtiva === "tutorial" && (
              <div className="configuracoes-card">
                <h2>Guia do Study Pro</h2>
                <p>Aqui o guia começa pelo Dashboard. Pelo ponto de interrogação no topo, ele começa na tela atual e continua pelas outras áreas.</p>
                <div className="configuracoes-acoes">
                  <button type="button" className="configuracoes-salvar" onClick={iniciarGuiaCompleto}>Iniciar tutorial completo</button>
                  <button type="button" className="configuracoes-restaurar" onClick={() => abrirTutorial("pagina")}>Conhecer as configurações</button>
                </div>
              </div>
            )}
            {secaoAtiva === "notificacoes" && <PreferenciasAvisos />}
            {secaoAtiva === "organizacao" && <><OrganizarRevisoes /><AssociacoesConteudo /></>}
            {secaoAtiva === "perfil" && (
              <>
        <div className="configuracoes-card">
          <h2 id="config-identidade">Perfil</h2>

          <div className="configuracoes-form-group">
            <label htmlFor="nomeUsuario">Nome do usuário</label>
            <input
              id="nomeUsuario" aria-invalid={invalido?.id === "nomeUsuario"} aria-describedby={invalido?.id === "nomeUsuario" ? "erro-nomeUsuario" : undefined}
              value={formulario.nomeUsuario}
              onChange={(evento) => atualizarCampo("nomeUsuario", evento.target.value)}
            />
            {avisoCampo("nomeUsuario")}
          </div>

          <div className="configuracoes-form-group">
            <label htmlFor="concurso">Concurso</label>
            <input
              id="concurso" aria-invalid={invalido?.id === "concurso"} aria-describedby={invalido?.id === "concurso" ? "erro-concurso" : undefined}
              value={formulario.concurso}
              onChange={(evento) => atualizarCampo("concurso", evento.target.value)}
              placeholder="Exemplo: PMPE"
            />
            {avisoCampo("concurso")}
          </div>

          <div className="configuracoes-form-group">
            <label htmlFor="bancaPadrao">Banca padrão</label>
            <select
              id="bancaPadrao"
              value={formulario.bancaPadrao}
              onChange={(evento) => atualizarCampo("bancaPadrao", evento.target.value)}
            >
              <option value="AOCP">AOCP</option>
              <option value="CEBRASPE">CEBRASPE</option>
              <option value="FGV">FGV</option>
              <option value="FCC">FCC</option>
              <option value="VUNESP">VUNESP</option>
              <option value="IBFC">IBFC</option>
              <option value="IDECAN">IDECAN</option>
              <option value="Outra">Outra</option>
            </select>
          </div>
        </div>

        <div className="configuracoes-card">
          <h2>Resumo do perfil</h2>
          <div className="configuracoes-resumo-item">
            <span>Usuário</span><strong>{formulario.nomeUsuario}</strong>
          </div>
          <div className="configuracoes-resumo-item">
            <span>Concurso</span><strong>{formulario.concurso}</strong>
          </div>
          <div className="configuracoes-resumo-item">
            <span>Dias de estudo</span><strong>{diasSelecionados.length}/7</strong>
          </div>
          <div className="configuracoes-resumo-item">
            <span>Matérias por dia</span><strong>{formulario.materiasPorDia ?? 1}</strong>
          </div>
          <div className="configuracoes-resumo-item">
            <span>Redação semanal</span>
            <strong>{formulario.redacaoIndependente ? "Independente" : DIAS_SEMANA.find((dia) => dia.id === (formulario.diaRedacaoSemanal ?? "dom"))?.nome ?? "Domingo"}</strong>
          </div>
          <div className="configuracoes-resumo-item">
            <span>Simulado semanal</span>
            <strong>{DIAS_SEMANA.find((dia) => dia.id === (formulario.diaSimuladoSemanal ?? "dom"))?.nome ?? "Domingo"}</strong>
          </div>
          <div className="configuracoes-resumo-item">
            <span>Tema básico</span><strong>{nomeTemaBasico(temaBasico)}</strong>
          </div>
          <div className="configuracoes-resumo-item">
            <span>Tempo</span>
            <strong>
              {Math.floor(formulario.metaMinutosDiaria / 60)}h {formulario.metaMinutosDiaria % 60}min
            </strong>
          </div>
          <div className="configuracoes-resumo-item">
            <span>Questões</span><strong>{formulario.metaQuestoesDiaria}/dia</strong>
          </div>
          <div className="configuracoes-resumo-item">
            <span>Revisões</span><strong>{formulario.metaRevisoesDiaria}/dia</strong>
          </div>
          <div className="configuracoes-resumo-item">
            <span>Edital</span>
            <strong>{formulario.editalAtivo?.confirmadoEm ? "Configurado" : "Não configurado"}</strong>
          </div>
        </div>

              </>
            )}

            {secaoAtiva === "planejamento" && (
              <>
        <div className="configuracoes-card configuracoes-fontes">
          <h2>Módulos nos cadastros</h2>
          <p className="configuracoes-ajuda">Escolha uma fonte para assuntos, materiais e questões. Seus módulos pessoais e o histórico continuam disponíveis.</p>
          <div role="group" aria-label="Módulos nos cadastros">
            {(["curso", "edital"] as const).map(tipo => (
              <label key={tipo}>
                <input type="radio" name="fonte-cadastro" id={`fonte-${tipo}`} checked={fontes[tipo]}
                  onChange={() => atualizarCampo("fontesModulos", { curso: tipo === "curso", edital: tipo === "edital" })} />
                {tipo === "curso" ? "Curso (RDC)" : "Edital (Geral)"}
              </label>
            ))}
          </div>

          <p className="configuracoes-ajuda">Módulos personalizados continuam disponíveis. Seu plano, histórico e arquivos ficam como estão.</p>
        </div>
        <div className="configuracoes-card configuracoes-disponibilidade-card">
          <h2 id="config-rotina">Disponibilidade semanal</h2>
          <p className="configuracoes-ajuda">
            Marque somente os dias em que você realmente consegue estudar.
          </p>

          {avisoCampo("diasEstudo")}
          <div id="diasEstudo" tabIndex={-1} className="configuracoes-dias" role="group" aria-label="Dias disponíveis para estudo">
            {DIAS_SEMANA.map((dia) => {
              const ativo = diasSelecionados.includes(dia.id);
              return (
                <button
                  key={dia.id}
                  type="button"
                  className={ativo ? "ativo" : ""}
                  aria-pressed={ativo}
                  title={dia.nome}
                  onClick={() => alternarDia(dia.id)}
                >
                  <span>{ativo ? "✓" : ""}</span>
                  <small>{dia.curto}</small>
                </button>
              );
            })}
          </div>

          <div className="configuracoes-form-group">
            <label htmlFor="dataProva">Data da prova</label>
            <input
              id="dataProva"
              type="date"
              value={formulario.dataProva ?? ""}
              onChange={(evento) => atualizarCampo("dataProva", evento.target.value || undefined)}
            />
            <small>
              Opcional. Mostra quantos dias faltam no Dashboard e no Calendário,
              sem reorganizar missões nem alterar seu histórico.
            </small>
          </div>

          <div className="configuracoes-form-group">
            <label htmlFor="dataInicioPlano">Data de início do seu cronograma</label>
            <input
              id="dataInicioPlano" aria-invalid={invalido?.id === "dataInicioPlano"} aria-describedby={invalido?.id === "dataInicioPlano" ? "erro-dataInicioPlano" : undefined}
              type="date"
              value={formulario.dataInicioPlano ?? ""}
              onChange={(evento) => atualizarCampo("dataInicioPlano", evento.target.value || undefined)}
            />
            {avisoCampo("dataInicioPlano")}
            <small>
              A semana avança pelo calendário, mesmo que você não tenha estudado.
              Pendências anteriores continuam disponíveis. Informe a data real de início:
              nenhum progresso será marcado automaticamente.
            </small>
          </div>

          <div className="configuracoes-form-group">
            <label htmlFor="materiasPorDia">Matérias por dia</label>
            <select
              id="materiasPorDia"
              value={formulario.materiasPorDia ?? 1}
              onChange={(evento) => atualizarRitmoDiario(Number(evento.target.value))}
            >
              {[1, 2, 3, 4].map((quantidade) => (
                <option value={quantidade} key={quantidade}>
                  {quantidade} {quantidade === 1 ? "matéria" : "matérias"}
                </option>
              ))}
            </select>
            <small>
Este é o padrão. Abaixo você pode escolher uma quantidade diferente para cada dia. Salve e altere novamente quando precisar.
            </small>
          </div>
          <div className="configuracoes-ritmo-semana">{DIAS_SEMANA.map(dia => <label key={dia.id}><span>{dia.nome}</span><select aria-label={`Matérias na ${dia.nome}`} value={formulario.materiasPorDiaSemana?.[dia.id] ?? formulario.materiasPorDia ?? 1} onChange={e => atualizarRitmoDaSemana(dia.id, Number(e.target.value))}>{[1,2,3,4].map(n => <option key={n} value={n}>{n} {n===1?'matéria':'matérias'}</option>)}</select></label>)}</div>
          <button type="button" onClick={usarRitmoPadrao}>Usar o padrão em todos os dias</button>
        </div>

        <div className="configuracoes-card configuracoes-agenda-semanal">
          <h2 id="config-atividades">Redação e simulado semanal</h2>
          <p className="configuracoes-ajuda">
            Escolha um dia fixo ou estude Redação por conta própria na Central de Estudos.
          </p>

          <div className="configuracoes-form-group">
            <label><input type="checkbox" checked={Boolean(formulario.redacaoIndependente)} onChange={e => atualizarCampo("redacaoIndependente", e.target.checked)} /> Redação independente (fora do plano tático)</label>
            <label htmlFor="diaRedacaoSemanal">Dia da redação</label>
            <select
              id="diaRedacaoSemanal" disabled={formulario.redacaoIndependente}
              value={formulario.diaRedacaoSemanal ?? "dom"}
              onChange={(evento) =>
                atualizarCampo("diaRedacaoSemanal", evento.target.value as DiaSemanaId)
              }
            >
              {DIAS_SEMANA.map((dia) => (
                <option key={dia.id} value={dia.id}>{dia.nome}</option>
              ))}
            </select>
          </div>

          <div className="configuracoes-form-group">
            <label htmlFor="diaSimuladoSemanal">Dia do simulado</label>
            <select
              id="diaSimuladoSemanal"
              value={formulario.diaSimuladoSemanal ?? "dom"}
              onChange={(evento) =>
                atualizarCampo("diaSimuladoSemanal", evento.target.value as DiaSemanaId)
              }
            >
              {DIAS_SEMANA.map((dia) => (
                <option key={dia.id} value={dia.id}>{dia.nome}</option>
              ))}
            </select>
          </div>

          <small className="configuracoes-agenda-aviso">
            Mudar o dia não altera o restante do cronograma: apenas reposiciona essas duas atividades semanais.
          </small>
        </div>

              </>
            )}

            {secaoAtiva === "metas" && (
              <>
        <div className="configuracoes-card">
          <h2 id="config-metas">Metas diárias</h2>

          <div className="configuracoes-form-group">
            <label htmlFor="metaQuestoes">Questões por dia</label>
            <input
              id="metaQuestoes" aria-invalid={invalido?.id === "metaQuestoes"} aria-describedby={invalido?.id === "metaQuestoes" ? "erro-metaQuestoes" : undefined}
              type="number"
              min={0}
              value={formulario.metaQuestoesDiaria}
              onChange={(evento) =>
                atualizarCampo("metaQuestoesDiaria", Math.max(0, Number(evento.target.value)))
              }
            />
            {avisoCampo("metaQuestoes")}
          </div>

          <div className="configuracoes-form-group">
            <label htmlFor="metaMinutos">Minutos de estudo por dia</label>
            <input
              id="metaMinutos"
              type="number"
              min={0}
              value={formulario.metaMinutosDiaria}
              onChange={(evento) =>
                atualizarCampo("metaMinutosDiaria", Math.max(0, Number(evento.target.value)))
              }
            />
          </div>

          <div className="configuracoes-form-group">
            <label htmlFor="metaRevisoes">Revisões por dia</label>
            <input
              id="metaRevisoes"
              type="number"
              min={0}
              value={formulario.metaRevisoesDiaria}
              onChange={(evento) =>
                atualizarCampo("metaRevisoesDiaria", Math.max(0, Number(evento.target.value)))
              }
            />
            <small>A mesma meta continua sendo usada para reorganizar a fila de revisões.</small>
          </div>
        </div>

              </>
            )}

            {secaoAtiva === "preferencias" && (
              <>
        <div className="configuracoes-card">
          <h2 id="config-aparencia">Aparência</h2>
          <div className="configuracoes-form-group">
            <label htmlFor="temaBasico">Tema básico gratuito</label>
            <select
              id="temaBasico"
              value={temaBasico}
              onChange={(evento) => atualizarCampo("temaBasico", evento.target.value as TemaBasico)}
            >
              <option value="azul">Azul padrão</option>
              <option value="claro">Claro / branco</option>
              <option value="escuro">Escuro / preto</option>
            </select>
            <small>
              Azul, branco e preto são gratuitos. Temas especiais ficam disponíveis na Loja por moedas.
            </small>
          </div>

          {temaLojaEquipado?.tipo === "tema" && (
            <div className="configuracoes-tema-loja-aviso">
              <strong>{temaLojaEquipado.icone} {temaLojaEquipado.nome} está equipado pela Loja.</strong>
              <span>Ele tem prioridade visual. Para voltar ao tema básico, desequipe o tema no Inventário.</span>
            </div>
          )}

          <div className="configuracoes-preview">
            <span>Pré-visualização do tema básico</span>
            <div className={`configuracoes-tema-preview tema-${temaBasico}`}>
              <strong>{formulario.concurso || "Concurso"}</strong>
              <p>{nomeTemaBasico(temaBasico)}</p>
            </div>
          </div>
        </div>

        <section className="configuracoes-card">
          <h2 id="config-leitura">Leitura de PDFs</h2>
          <div className="configuracoes-form-group">
            <label htmlFor="abertura-pdf">Ao abrir um PDF de estudo</label>
            <select
              id="abertura-pdf"
              value={formulario.aberturaPdf ?? "interno"}
              onChange={(evento) => alterarAberturaPdf(evento.target.value === "navegador" ? "navegador" : "interno")}
            >
              <option value="interno">Dentro do Study Pro</option>
              <option value="navegador">No navegador — nova aba</option>
            </select>
            <p className="configuracoes-ajuda">
              A preferência é salva automaticamente nesta conta. Se o navegador bloquear a nova aba,
              você poderá abri-la por um link. Os simulados mantêm seu leitor próprio.
            </p>
          </div>
          <label className="configuracoes-checkbox">
            <input type="checkbox" checked={formulario.salvarMarcacoesPdf === true} onChange={e => alterarPersistenciaPdf(e.target.checked)}/>
            <span>Salvar minhas marcações nos PDFs dos materiais</span>
          </label>
          <p className="configuracoes-ajuda">Esta opção é salva automaticamente. Ativado: caneta e marca-texto ficam salvos neste aparelho para sua conta. Desativado: as marcações desta leitura são descartadas ao fechar. Os rascunhos de simulados mantêm seu funcionamento próprio.</p>
        </section>
              </>
            )}

            {secaoAtiva === "seguranca" && (
              <>
        <AlterarSenha />
        <div className="configuracoes-card configuracoes-backup-card">
          <h2 id="config-backup">Backups</h2>
          <p>
            Consulte os backups incrementais, os backups oficiais do dia e as cópias de segurança de conflito.
          </p>
          <Link className="configuracoes-backup-link" to="/backup">
            Abrir Backup e segurança →
          </Link>
        </div>

        <div className="configuracoes-card configuracoes-legal-card">
          <h2>Privacidade e documentos</h2>
          <p>
            Consulte as regras de uso do Study Pro e como os dados da sua conta e dos seus estudos são tratados.
          </p>
          <div className="configuracoes-legal-links">
            <Link to="/termos">Termos de Uso</Link>
            <Link to="/privacidade">Política de Privacidade</Link>
          </div>
          <small>
            Informações comerciais e canal exclusivo de atendimento serão publicados antes da abertura de cobranças ao público.
          </small>
        </div>
              </>
            )}
          </div>

          {secaoAtiva !== "tutorial" && secaoAtiva !== "organizacao" && secaoAtiva !== "notificacoes" && (<>
          <p className="configuracoes-salvamento-aviso">
            As alterações de perfil, planejamento, metas e tema são aplicadas ao salvar.
            As preferências de leitura de PDF são salvas automaticamente.
          </p>
      {salvo && <p className="configuracoes-retorno" role={falha || copia === "pendente" ? "alert" : "status"}>{retorno}</p>}
      <div className="configuracoes-acoes">
        <button className="configuracoes-salvar" onClick={salvarConfiguracoes}>
          Salvar configurações
        </button>
        <button className="configuracoes-restaurar" onClick={restaurarPadrao}>
          Restaurar padrão
        </button>
      </div>
          </>)}
        </div>
      </div>
    </section>
  );
}

function nomeTemaBasico(tema: TemaBasico) {
  if (tema === "claro") return "Claro / branco";
  if (tema === "escuro") return "Escuro / preto";
  return "Azul padrão";
}
