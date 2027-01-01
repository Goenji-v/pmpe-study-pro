import { IconeRecurso } from "../../components/StudyProIcons/IconeEstudo";
import { OrigemAula } from "../../components/OrigemAula";
import { origemDaAula } from "../../utils/origemAula";
import { progressoAnterior } from "../../utils/lixeira";
import { useLixeira, useDesfazerConclusao } from "../../hooks/useLixeira";
import Lixeira from "../../components/Lixeira";
import { criarIdUnico, moduloPessoal, normalizarTexto, novoAssuntoManual } from "../../utils/materiaPessoal";
import NovaMateria from "./NovaMateria";
import { ModuloAutomatico } from "../../components/FonteEstudo/ModuloAutomatico";
import { cadastroUnico, fonteCadastro, modulosCadastro } from "../../utils/modulosCadastro";
import PerfilAssunto from "../../components/PerfilAssunto/PerfilAssunto";
import { calcularMetricasDoAssunto } from "../../utils/metricasAssunto";
import { abrirPdfInterno, ehLinkPdf } from "../../services/leitorMaterial";
import { armazenamentoSessaoDaConta as sessionStorage } from "../../services/armazenamentoConta";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { useApp } from "../../context/AppContext";
import { useToast } from "../../context/ToastContext";
import { calcularProgressoAssuntos, conteudoConcluido } from "../../services/conteudos/navegarConteudos";
import { ehGradeSoldadoPMPE } from "../../utils/completarConteudosSoldadoPMPE";
import { localizarDestinoVisivel, materiasVisiveisNosEstudos } from "../../utils/destinoMissaoVisivel";
import type { MissaoPlano } from "../../data/planoPMPE";
import { agruparAssuntosParaExibicao, posicaoFonologia } from "../../utils/auditoriaAgrupamentoAssuntos";
import {
  materiaTemCursoImportado,
  moduloGerenciadoPorCurso,
  prepararMateriaParaConteudos,
} from "./estudosHierarquia";

import type {
  Assunto,
  AulaAssunto,
  MaterialAssunto,
  Materia,
  Modulo,
  Prioridade,
  TarefaAssunto,
  TipoTarefaAssunto,
} from "../../types";

import type { ConfiguracoesComCursos } from "../../types/cursos";
import type { ConfiguracoesComEdital } from "../../types/editalInteligente";
import { aplicarCursosAtivosNasMaterias } from "../../utils/importacaoCurso";
import FonteEstudoSelector from "../../components/FonteEstudo/FonteEstudoSelector";
import { listarAssuntosUnificadosComModulo } from "../../services/conteudos/navegarConteudos";
import { fonteEstudoAtiva } from "../../utils/fonteEstudo";

import "./Estudos.css";
import CartaoAssunto from "./CartaoAssunto";

type EditorAssunto = {
  materiaId: string;
  moduloId: string;
  assuntoId: string;
} | null;

export default function Estudos() {
  const guardar = useLixeira();
  const [chaveUltima, setUltima] = useState<string>();
  const desfazer=useDesfazerConclusao();
  useEffect(()=>{
    if (!chaveUltima) return;
    const timer = window.setTimeout(()=>setUltima(undefined), 15000);
    return ()=>window.clearTimeout(timer);
  },[chaveUltima]);
  const {
    materias,
    setMaterias,
    definirConclusaoAssunto,
    definirConclusaoAula,
    importarProgressoMateria,
    questoes,
    sessoes,
    revisoes,
    configuracoes,
    setConfiguracoes,
  } = useApp();
  const ultima=configuracoes.lixeira?.find(i=>i.tipo==="Conclusão"&&i.chave===chaveUltima);
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() => {
    if (location.hash !== "#nova-materia") return;
    const campo = document.getElementById("nova-materia");
    campo?.focus();
    campo?.scrollIntoView({ block: "center" });
  }, [location.hash]);
  const buscaRef = useRef<HTMLInputElement>(null);

  const [busca, setBusca] = useState("");
  const [perfilAssunto, setPerfilAssunto] = useState<{materia: Materia; modulo: Modulo; assunto: Assunto} | null>(null);

  useEffect(() => {
    const estado = location.state as {
      focoBusca?: boolean;
      termoBusca?: string;
    } | null;
    const rotaDeBusca = ["/buscar", "/pesquisa", "/search"].includes(location.pathname);

    if (estado?.termoBusca) {
      setBusca(estado.termoBusca);
    }

    if (estado?.focoBusca || rotaDeBusca) {
      window.setTimeout(() => {
        buscaRef.current?.focus();
      }, 0);
    }
  }, [location.pathname, location.state]);
  const [cadastro, setCadastro] = useState<{materiaId: string; assuntoId?: string; abrirPerfil?: boolean} | undefined>(() => {
    const retorno = location.state?.materialAdicionado;
    if (retorno?.materiaId && retorno?.assuntoId) return { ...retorno, abrirPerfil: true };
  });
  const campoAssunto = useRef<HTMLInputElement>(null);
  const [materiaNovoModulo, setMateriaNovoModulo] = useState("");
  const [nomeModulo, setNomeModulo] = useState("");
  const [materiaNovoAssunto, setMateriaNovoAssunto] = useState("");
  const [moduloNovoAssunto, setModuloNovoAssunto] = useState("");
  const [nomeAssunto, setNomeAssunto] = useState("");
  const [prioridadeAssunto, setPrioridadeAssunto] = useState<Prioridade>("media");
  const [editor, setEditor] = useState<EditorAssunto>(null);
  const [importarAberto, setImportarAberto] = useState(false);
  const [moduloImportacao, setModuloImportacao] = useState("");
  const [assuntoImportacao, setAssuntoImportacao] = useState("");
  const [modulosFechados, setModulosFechados] = useState<Record<string, boolean>>({});
  const [assuntosExpandidos, setAssuntosExpandidos] = useState<Record<string, boolean>>({});
  const materiasComModulos = useMemo(
    () => materias.map(prepararMateriaParaConteudos),
    [materias]
  );

  const materiasCadastro = useMemo(
    () => modulosCadastro(materias, fonteCadastro(configuracoes), configuracoes),
    [materias, configuracoes]
  );
  const materiaDestino = materiasCadastro.find(m => m.id === materiaNovoAssunto);
  const modulosDestino = materiaDestino?.modulos ?? [];
  const fonteAssunto = cadastroUnico(modulosDestino).principal;
  // Respeita o atalho de um módulo recém-criado. Uma visão de curso não é gravável.
  const moduloDestino = modulosDestino.find(m => m.id === moduloNovoAssunto)
    ?? (fonteAssunto && moduloGerenciadoPorCurso(fonteAssunto)
      ? modulosDestino.find(m => !moduloGerenciadoPorCurso(m)) ?? fonteAssunto
      : fonteAssunto);
  const fonte = fonteEstudoAtiva(configuracoes);
  const trilhaRdcAtiva = !fonte && ehGradeSoldadoPMPE(configuracoes);
  const visiveis = useMemo(() => materiasVisiveisNosEstudos(materias, configuracoes), [materias, configuracoes]);
  // A busca e os cartões devem usar as mesmas aulas, nomes anteriores e assuntos.
  const termoBusca = normalizarTexto(busca).replace(/\bsilabas\b/g,"silaba");
  const catalogo = useMemo(() => new Map(visiveis.map(materia => [
    materia.id, listarAssuntosUnificadosComModulo(materias.find(m => m.id === materia.id) ?? materia)
  ])), [materias, visiveis]);
  const resultados = useMemo(() => {
    if (!termoBusca) return catalogo;
    const contem = (nome: string) => normalizarTexto(nome).includes(termoBusca);
    return new Map(visiveis.map(materia => [materia.id, (catalogo.get(materia.id) ?? []).filter(
      ({modulo, assunto}) => contem(materia.nome) || contem(modulo.nome) || contem(assunto.nome) ||
        (contem("Fonologia") && posicaoFonologia(materia.nome, assunto.nome) >= 0) ||
        assunto.nomesAlternativos?.some(contem) || assunto.aulas?.some(aula => contem(aula.nome) || contem(origemDaAula(aula) ?? "")) ||
        assunto.tarefas?.some(tarefa => contem(tarefa.nome))
    )]));
  }, [catalogo, termoBusca, visiveis]);
  const materiasFiltradas = useMemo(() => !termoBusca ? visiveis : visiveis.filter(m =>
    resultados.get(m.id)?.length || normalizarTexto(m.nome).includes(termoBusca)
  ), [visiveis, resultados, termoBusca]);

  const [avisoMissao, setAvisoMissao] = useState(false);
  const [focoMissao, setFocoMissao] = useState<string | null>(null);
  const ultimaMissaoAberta = useRef<string | null>(null);
  const estadoMissao = location.state as { abrirMissao?: MissaoPlano; semana?: number; dia?: number } | null;
  useEffect(() => {
    const missao = estadoMissao?.abrirMissao;
    if (!missao || !visiveis.length || ultimaMissaoAberta.current === location.key) return;
    ultimaMissaoAberta.current = location.key;
    const destino = localizarDestinoVisivel(visiveis, missao);
    setBusca("");
    setAvisoMissao(!destino);
    if (!destino) { setFocoMissao(null); return; }
    const { materia, modulo, assunto } = destino;
    const modulos = materia.modulos ?? [];
    const moduloExibido = modulos[0] ?? modulo;
    const assuntos = (catalogo.get(materia.id) ?? []).map(item => item.assunto);
    const grupos = agruparAssuntosParaExibicao(materia.nome, moduloExibido.id, assuntos, trilhaRdcAtiva);
    const grupo = grupos.find(g => g.assuntos.some(a => a.id === assunto.id));
    setModulosFechados(atual => ({ ...atual, [`${materia.id}:${moduloExibido.id}`]: false }));
    setAssuntosExpandidos(atual => ({ ...atual, [assunto.id]: true, ...(grupo ? { [grupo.chave]: true } : {}) }));
    setFocoMissao(assunto.id);
  }, [estadoMissao, location.key, visiveis, trilhaRdcAtiva, catalogo]);

  useEffect(() => {
    if (!focoMissao) return;
    const id = window.requestAnimationFrame(() => {
      document.getElementById("conteudo-missao-" + focoMissao)?.scrollIntoView({ block: "center" });
    });
    return () => window.cancelAnimationFrame(id);
  }, [focoMissao, materiasFiltradas, modulosFechados, assuntosExpandidos]);

  const assuntoEmEdicao = useMemo(() => {
    if (!editor) return null;
    const materia = materiasComModulos.find((item) => item.id === editor.materiaId);
    const modulo = materia?.modulos?.find((item) => item.id === editor.moduloId);
    const assunto = modulo?.assuntos.find((item) => item.id === editor.assuntoId);
    return materia && modulo && assunto ? { materia, modulo, assunto } : null;
  }, [editor, materiasComModulos]);


  function alternarModulo(materiaId: string, moduloId: string) {
    const chave = (termoBusca ? "busca:" : "") + `${materiaId}:${moduloId}`;
    setModulosFechados((atual) => {
      const fechadoAtual = atual[chave] ?? !termoBusca;
      return { ...atual, [chave]: !fechadoAtual };
    });
  }

  function alternarAssunto(assuntoId: string) {
    setAssuntosExpandidos((atual) => ({ ...atual, [assuntoId]: !atual[assuntoId] }));
  }

  function metricasAssunto(materia: Materia, modulo: Modulo, assunto: Assunto) {
    return calcularMetricasDoAssunto({ materia, modulo, assunto, sessoes, questoes, revisoes });
  }

  function adicionarMaterial({ materia, modulo, assunto }: NonNullable<typeof perfilAssunto>) {
    try {
      sessionStorage.setItem("pmpe:materiais:prefill", JSON.stringify({
        materia: materia.nome, materiaId: materia.id, modulo: modulo.nome, moduloId: modulo.id,
        assunto: assunto.nome, assuntoId: assunto.id,
      }));
    } catch {
      setPerfilAssunto(null);
      showToast("Não foi possível abrir o cadastro. Verifique o armazenamento do navegador.", "error");
      return;
    }
    navigate("/materiais", { state: { origemAssunto: {
      materiaId: materia.id, moduloId: modulo.id, assuntoId: assunto.id,
    } } });
  }

  function abrirCentral(materia: Materia, modulo: Modulo, assunto: Assunto) {
    const proximaAula = (assunto.aulas ?? [])
      .slice()
      .sort((a, b) => a.ordem - b.ordem)
      .find((aula) => !aula.concluida) ?? assunto.aulas?.[0];
    sessionStorage.setItem("pmpe:central-estudos:prefill", JSON.stringify({
      materia: materia.nome, materiaId: materia.id, modulo: modulo.nome, moduloId: modulo.id,
      assunto: assunto.nome, assuntoId: assunto.id, tipo: "aula",
      aulaId: proximaAula?.id,
      objetivo: proximaAula ? `Estudar ${assunto.nome} · ${proximaAula.nome}` : `Estudar ${assunto.nome}`,
      urlAula: proximaAula?.url ?? assunto.aula,
      urlQuestoes: assunto.questoes,
    }));
    navigate("/central-estudos");
  }

  function abrirIA(materia: Materia, modulo: Modulo, assunto: Assunto) {
    sessionStorage.setItem("pmpe:gerar-ia:prefill", JSON.stringify({
      materia: materia.nome, modulo: modulo.nome, assunto: assunto.nome,
    }));
    navigate("/gerar-simulado-ia");
  }

  function atualizarMateria(materiaId: string, transformador: (materia: Materia) => Materia) {
    setMaterias((anteriores) =>
      anteriores.map((item) => {
        if (item.id !== materiaId) return item;
        const atualizada = transformador(normalizarMateriaComModulos(item));
        return sincronizarEspelhoLegado(atualizada);
      })
    );
  }

  type Cadastro = "modulo" | "assunto";
  const [avisoCadastro, setAvisoCadastro] = useState<Partial<Record<Cadastro, string>>>({});
  function avisar(campo: Cadastro, texto = "") {
    setAvisoCadastro(atual => ({ ...atual, [campo]: texto }));
  }

  function revelarCadastro(materiaId: string, assuntoId?: string) {
    setBusca("");
    setFocoMissao(null);
    setCadastro({ materiaId, assuntoId });
  }

  useEffect(() => {
    if (!cadastro) return;
    const materia = visiveis.find(item => item.id === cadastro.materiaId);
    const modulo = materia?.modulos?.[0];
    if (!materia || !modulo) {
      showToast("Cadastro fora da fonte atual. Confira o curso ou edital selecionado.", "warning");
      setCadastro(undefined);
      return;
    }
    const chave = materia.id + ":" + modulo.id;
    const entrada = listarAssuntosUnificadosComModulo(materias.find(m => m.id === materia.id) ?? materia);
    const alvo = cadastro.assuntoId && entrada.find(({ assunto }) =>
      assunto.id === cadastro.assuntoId || assunto.origensUnificadas?.some(o => o.assuntoId === cadastro.assuntoId)
    )?.assunto;
    const grupo = alvo && agruparAssuntosParaExibicao(materia.nome, modulo.id,
      entrada.map(item => item.assunto), trilhaRdcAtiva)
      .find(g => g.tipo !== "unico" && g.assuntos.some(a => a.id === alvo.id));
    setModulosFechados(anterior => ({ ...anterior, [chave]: false }));
    if (grupo) setAssuntosExpandidos(anterior => ({ ...anterior, [grupo.chave]: true }));
    const frame = requestAnimationFrame(() => {
      const cartao = alvo && document.getElementById("conteudo-missao-" + alvo.id);
      const elemento = cartao || document.getElementById("materia-" + materia.id);
      elemento?.focus({ preventScroll: true });
      elemento?.scrollIntoView({ block: "center" });
      if (cadastro.abrirPerfil && alvo) {
        const origem = entrada.find(item => item.assunto.id === alvo.id);
        if (origem) setPerfilAssunto({ materia, ...origem });
      }
      setCadastro(undefined);
    });
    return () => cancelAnimationFrame(frame);
  }, [cadastro, visiveis, materias, trilhaRdcAtiva, showToast]);

  function prepararAssunto(materia: Materia, modulo: Modulo) {
    setMateriaNovoAssunto(materia.id);
    setModuloNovoAssunto(modulo.id);
    avisar("assunto");
  }

  function adicionarMateria(materia: Materia, modulo: Modulo) {
    setMaterias(anteriores => [...anteriores, materia]);
    setMateriaNovoModulo(materia.id);
    prepararAssunto(materia, modulo);
    revelarCadastro(materia.id, modulo.assuntos[0]?.id);
    showToast(modulo.assuntos.length ? "Matéria e primeiro assunto adicionados." : "Matéria adicionada.", "success");
  }

  function adicionarModulo() {
    const materia = materiasComModulos.find((m) => m.id === materiaNovoModulo);
    const nome = nomeModulo.trim();
    if (!materia) return avisar("modulo", "Selecione uma matéria.");
    if (normalizarTexto(materia.nome) === "portugues") {
      return avisar("modulo", "Português usa a trilha oficial do curso e não aceita módulos extras.");
    }
    if (!nome) return avisar("modulo", "Informe o nome do módulo.");
    if ((materia.modulos ?? []).some((m) => normalizarTexto(m.nome) === normalizarTexto(nome))) {
      return avisar("modulo", "Esse módulo já existe nessa matéria.");
    }
    const novo: Modulo = {
      id: criarIdUnico(`${materia.nome}-${nome}`),
      nome,
      ordem: materia.modulos?.length ?? 0,
      assuntos: [],
    };
    atualizarMateria(materia.id, (m) => ({ ...m, modulos: [...(m.modulos ?? []), novo] }));
    setNomeModulo("");
    setMateriaNovoAssunto(materia.id);
    setModuloNovoAssunto(novo.id);
    avisar("modulo");
    showToast("Módulo adicionado.", "success");
  }

  function adicionarAssunto() {
    const materia = materiaDestino;
    const modulo = moduloDestino;
    const nome = nomeAssunto.trim();
    if (!materia) return avisar("assunto", "Selecione uma matéria.");
    if (normalizarTexto(materia.nome) === "portugues") {
      return avisar("assunto", "Português usa a trilha oficial do curso e não aceita aulas extras.");
    }
    if (!modulo) return avisar("assunto",
      "Sem módulos nessa fonte. Ajuste as opções em Configurações → Planejamento.");
    if (moduloGerenciadoPorCurso(modulo)) {
      return avisar("assunto", "Esse módulo é gerenciado pelo curso importado. Use Meus Cursos para alterar a estrutura.");
    }
    if (!nome) return avisar("assunto", "Informe o nome do assunto.");
    if (modulo.assuntos.some((a) => normalizarTexto(a.nome) === normalizarTexto(nome))) {
      return avisar("assunto", "Esse assunto já existe nesse módulo.");
    }
    const novoAssunto = novoAssuntoManual(materia.nome, modulo.nome, nome, prioridadeAssunto);
    atualizarMateria(materia.id, (m) => ({
      ...m,
      modulos: (m.modulos ?? []).map((mod) =>
        mod.id === modulo.id ? { ...mod, assuntos: [...mod.assuntos, novoAssunto] } : mod
      ),
    }));
    setNomeAssunto("");
    setPrioridadeAssunto("media");
    avisar("assunto");
    revelarCadastro(materia.id, novoAssunto.id);
    showToast("Assunto adicionado.", "success");
  }

  function renomearModulo(materia: Materia, modulo: Modulo) {
    const nome = window.prompt("Novo nome do módulo:", modulo.nome)?.trim();
    if (!nome || nome === modulo.nome) return;
    atualizarMateria(materia.id, (m) => ({
      ...m,
      modulos: (m.modulos ?? []).map((mod) => mod.id === modulo.id ? { ...mod, nome } : mod),
    }));
    showToast("Módulo atualizado.", "success");
  }

  function excluirModulo(materia: Materia, modulo: Modulo) {
    const original = materiasComModulos.find(item => item.id === materia.id)?.modulos?.find(item => item.id === modulo.id);
    if ((original ?? modulo).assuntos.length > 0) {
      showToast("Mova ou exclua os assuntos deste módulo antes de removê-lo.", "warning");
      return;
    }
    if (!window.confirm(`Mover o módulo "${modulo.nome}" para a lixeira?`)) return;
    guardar({tipo:"Módulo",materia:materia.id,dado:original ?? modulo});
    atualizarMateria(materia.id, (m) => ({
      ...m,
      modulos: (m.modulos ?? []).filter((mod) => mod.id !== modulo.id),
    }));
    showToast("Módulo excluído.", "info");
  }

  function moverAssunto(materia: Materia, origemId: string, assunto: Assunto, destinoId: string) {
    if (!destinoId || destinoId === origemId) return;
    atualizarMateria(materia.id, (m) => ({
      ...m,
      modulos: (m.modulos ?? []).map((mod) => {
        if (mod.id === origemId) return { ...mod, assuntos: mod.assuntos.filter((a) => a.id !== assunto.id) };
        if (mod.id === destinoId) return { ...mod, assuntos: [...mod.assuntos, assunto] };
        return mod;
      }),
    }));
    showToast("Assunto movido.", "success");
  }

  function excluirMateria(materia: Materia) {
    if (!window.confirm(`Mover "${materia.nome}" e seu conteúdo para a lixeira por 30 dias?`)) return;
    const original = materias.find(m=>m.id===materia.id);
    if (!original) return;
    guardar({tipo:"Matéria",dado:original});
    setMaterias((anteriores) => anteriores.filter((item) => item.id !== materia.id));
    showToast("Matéria movida para a lixeira.", "info");
  }

  function excluirAssunto(materia: Materia, modulo: Modulo, assunto: Assunto) {
    const original = materiasComModulos.find(m=>m.id===materia.id)?.modulos?.find(m=>m.id===modulo.id)?.assuntos.find(a=>a.id===assunto.id);
    if (!original || !window.confirm(`Mover "${original.nome}" para a lixeira por 30 dias?`)) return;
    guardar({tipo:"Assunto",materia:materia.id,modulo:modulo.id,dado:original});
    atualizarMateria(materia.id, (m) => ({
      ...m,
      modulos: (m.modulos ?? []).map((mod) =>
        mod.id === modulo.id
          ? { ...mod, assuntos: mod.assuntos.filter((a) => a.id !== assunto.id) }
          : mod
      ),
    }));
    showToast("Assunto movido para a lixeira.", "info");
  }

  function salvarAssunto(materiaId: string, moduloId: string, assuntoId: string, alteracoes: Partial<Assunto>) {
    const atual=materiasComModulos.find(m=>m.id===materiaId)?.modulos?.find(mod=>mod.id===moduloId)?.assuntos.find(a=>a.id===assuntoId);
    if (alteracoes.materiais) for (const dado of atual?.materiais ?? []) {
      if(!alteracoes.materiais.some(m=>m.id===dado.id)) guardar({tipo:"Anexo",materia:materiaId,assunto:assuntoId,dado});
    }
    atualizarMateria(materiaId, (m) => ({
      ...m,
      modulos: (m.modulos ?? []).map((mod) =>
        mod.id !== moduloId ? mod : {
          ...mod,
          assuntos: mod.assuntos.map((assunto) =>
            assunto.id !== assuntoId ? assunto : {
              ...assunto, ...alteracoes, atualizadoEm: new Date().toISOString(),
            }
          ),
        }
      ),
    }));
  }

  function abrirImportacao(materia: Materia) {
    const primeiroModulo = (materia.modulos ?? []).slice().sort((a, b) => a.ordem - b.ordem)[0];
    setModuloImportacao(primeiroModulo?.id ?? "");
    setAssuntoImportacao(primeiroModulo?.assuntos[0]?.id ?? "");
    setImportarAberto(true);
  }

  function confirmarImportacao(materia: Materia) {
    if (!moduloImportacao || !assuntoImportacao) {
      showToast("Selecione até qual aula você já estudou.", "warning");
      return;
    }

    const quantidade = importarProgressoMateria(
      materia.id,
      moduloImportacao,
      assuntoImportacao
    );

    if (quantidade <= 0) {
      showToast("Não foi possível localizar essa aula na trilha.", "error");
      return;
    }

    setImportarAberto(false);
    showToast(
      `${quantidade} assunto${quantidade === 1 ? "" : "s"} marcado${quantidade === 1 ? "" : "s"} como já estudado${quantidade === 1 ? "" : "s"}, sem gerar revisões.`,
      "success"
    );
  }

  function revisarVinculoCurso(
    materia: Materia,
    assunto: Assunto
  ) {
    const candidatos =
      assunto.vinculoCurso?.candidatos?.filter(
        (item) => item.assuntoId !== assunto.id
      ) ?? [];

    const origens = (assunto.aulas ?? [])
      .map((aula) => aula.origemCurso)
      .filter(
        (origem): origem is NonNullable<AulaAssunto["origemCurso"]> =>
          Boolean(origem)
      );

    if (origens.length === 0) {
      showToast("Este conteúdo não possui aula importada para revisar.", "warning");
      return;
    }

    const opcoes = candidatos.length
      ? candidatos
          .map(
            (item, indice) =>
              `${indice + 1}. ${item.nome} (${Math.round(item.score * 100)}%)`
          )
          .join("\n")
      : "Nenhum candidato automático seguro.";

    const resposta = window.prompt(
      `Revisar vínculo de "${assunto.nome}"\n\n${opcoes}\n\nDigite o número do assunto correto. Digite 0 para manter como complemento.`
    );

    if (resposta === null) return;

    const numero = Number(resposta.trim());
    if (!Number.isInteger(numero) || numero < 0 || numero > candidatos.length) {
      showToast("Escolha um número válido da lista.", "warning");
      return;
    }

    const alvoId = numero > 0 ? candidatos[numero - 1]?.assuntoId : undefined;
    const configCursos = configuracoes as ConfiguracoesComCursos;
    const configEdital = configuracoes as ConfiguracoesComEdital;
    const chaves = new Set(
      origens.map((origem) => `${origem.cursoId}::${origem.aulaCursoId}`)
    );
    const agora = new Date().toISOString();

    const cursosAtualizados = (configCursos.cursos ?? []).map((curso) => ({
      ...curso,
      materias: curso.materias.map((materiaCurso) => ({
        ...materiaCurso,
        modulos: materiaCurso.modulos.map((modulo) => ({
          ...modulo,
          aulas: modulo.aulas.map((aula) => {
            if (!chaves.has(`${curso.id}::${aula.id}`)) return aula;

            return alvoId
              ? {
                  ...aula,
                  vinculoMateriaId: materia.id,
                  vinculoAssuntoId: alvoId,
                  manterComoComplementar: false,
                  vinculoRevisadoEm: agora,
                }
              : {
                  ...aula,
                  vinculoMateriaId: undefined,
                  vinculoAssuntoId: undefined,
                  manterComoComplementar: true,
                  vinculoRevisadoEm: agora,
                };
          }),
        })),
      })),
    }));

    const analiseEdital =
      configEdital.editalAtivo?.analise &&
      (configEdital.editalAtivo.plano?.versao ?? 0) >= 3
        ? configEdital.editalAtivo.analise
        : undefined;

    setConfiguracoes((atuais) => ({
      ...atuais,
      cursos: cursosAtualizados,
    }) as ConfiguracoesComCursos);

    setMaterias((atuais) =>
      aplicarCursosAtivosNasMaterias(
        atuais,
        cursosAtualizados,
        configCursos.cursosAtivosIds ?? [],
        analiseEdital
      )
    );

    showToast(
      alvoId
        ? "A associação foi atualizada e a aula foi movida para o assunto escolhido."
        : "O conteúdo foi mantido como complementar ao edital.",
      "success"
    );
  }

  return (
    <section className="conteudos-container">
      <header className="conteudos-cabecalho">
        <div>
          <h1>Conteúdos</h1>
          <p>Acompanhe suas aulas, questões e revisões por assunto.</p>
        </div>
        <input ref={buscaRef} type="search" value={busca} onChange={(e) => setBusca(e.target.value)}
          placeholder="Pesquisar matéria, módulo ou assunto" />
      </header>

      <FonteEstudoSelector />
      <Lixeira />
      {ultima && <div className="sp-desfazer" role="status">
        <span>Concluído · {ultima.nome}<small>Desfazer preserva as revisões já agendadas.</small></span>
        <button type="button" onClick={()=>{
          desfazer(ultima);
          setUltima(undefined);
        }}>Desfazer</button>
      </div>}
      <div className="conteudos-cadastros conteudos-cadastros-3">
        <article className="conteudos-painel-form">
          <h2>Nova matéria</h2>
          <NovaMateria nomes={materias.map(m => m.nome)} aoCriar={adicionarMateria}/>
        </article>

        <article className="conteudos-painel-form" onChange={() => avisar("modulo")}>
          <h2>Novo módulo</h2>
          <div className="conteudos-grid-form conteudos-grid-form-modulo">
            <select value={materiaNovoModulo} onChange={(e) => setMateriaNovoModulo(e.target.value)}>
              <option value="">Selecione a matéria</option>
              {materiasComModulos.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
            </select>
            <input value={nomeModulo} onChange={(e) => setNomeModulo(e.target.value)}
              placeholder="Ex.: Direitos Fundamentais" />
            <button type="button" onClick={adicionarModulo}>Adicionar módulo</button>
          </div>
          {avisoCadastro.modulo && <p className="conteudos-aviso" role="alert">{avisoCadastro.modulo}</p>}
        </article>

        <article className="conteudos-painel-form" onChange={() => avisar("assunto")}>
          <h2>Novo assunto</h2>
          <div className="conteudos-grid-form conteudos-grid-form-assunto">
            <select value={materiaNovoAssunto} onChange={(e) => {
              setMateriaNovoAssunto(e.target.value);
              setModuloNovoAssunto("");
            }}>
              <option value="">Matéria</option>
              {materiasCadastro.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
            </select>
            <ModuloAutomatico materia={materiaNovoAssunto} modulo={moduloDestino} />
            <input ref={campoAssunto} aria-label="Nome do novo assunto" value={nomeAssunto} onChange={(e) => setNomeAssunto(e.target.value)} placeholder="Ex.: Artigo 5º" />
            <select value={prioridadeAssunto} onChange={(e) => setPrioridadeAssunto(e.target.value as Prioridade)}>
              <option value="baixa">Baixa</option><option value="media">Média</option><option value="alta">Alta</option>
            </select>
            <button type="button" onClick={adicionarAssunto}>Adicionar assunto</button>
          </div>
          {avisoCadastro.assunto && <p className="conteudos-aviso" role="alert">{avisoCadastro.assunto}</p>}
        </article>
      </div>

      {avisoMissao && <div role="status" className="conteudos-vazio">Não foi possível localizar com segurança o conteúdo desta missão na fonte ativa. <button type="button" onClick={() => navigate("/plano", { state: { semana: estadoMissao?.semana, dia: estadoMissao?.dia } })}>Ver missão no plano</button></div>}
      {materiasFiltradas.length === 0 && <div className="conteudos-vazio">Nenhum conteúdo encontrado.</div>}

      {materiasFiltradas.map((materia) => {
        const trilhaFixa = normalizarTexto(materia.nome) === "portugues";
        const historiaPernambuco = ["historia", "historia de pernambuco"].includes(
          normalizarTexto(materia.nome)
        );
        const cursoImportado = materiaTemCursoImportado(materia);
        const pessoal = moduloPessoal(materia);
        const modulosOriginais = materia.modulos ?? [];
        const unificar = true;
        const modulosExibidos = modulosOriginais.length ? [{ ...modulosOriginais[0], nome: "Assuntos",
          assuntos: (resultados.get(materia.id) ?? [])
            .map(({assunto}) => assunto) }] : [];
        const todos = (catalogo.get(materia.id) ?? []).map(({assunto}) => assunto);
        const concluidos = todos.filter(conteudoConcluido).length;
        const progresso = calcularProgressoAssuntos(todos).percentual;
        return (
          <article key={materia.id} tabIndex={-1} id={"materia-" + materia.id} className="conteudos-materia-card">
            <div className="conteudos-materia-topo">
              <div><h2>{materia.nome}</h2><p>{concluidos} de {todos.length} assuntos concluídos · {progresso}% das aulas</p></div>
              <div className="conteudos-materia-acoes">
                <strong>{progresso}%</strong>
                {cursoImportado && <span className="conteudos-trilha-fixa">Curso importado</span>}
                {trilhaFixa && (
                  <button type="button" className="conteudos-importar" onClick={() => abrirImportacao(materia)}>Importar progresso</button>
                )}
                {(!fonte || (pessoal && !materia.assuntos.some(a => a.origemEditalId))) && !trilhaFixa && !cursoImportado && (
                  <button type="button" className="conteudos-excluir" onClick={() => excluirMateria(materia)}>Excluir matéria</button>
                )}
              </div>
            </div>
            <div className="conteudos-progresso"><div style={{ width: `${progresso}%` }} /></div>

            <div className="conteudos-modulos">
              {modulosExibidos.map((modulo) => {
                const moduloCurso = moduloGerenciadoPorCurso(modulo);
                const feitos = modulo.assuntos.filter(conteudoConcluido).length;
                const pct = calcularProgressoAssuntos(modulo.assuntos).percentual;
                const chaveModulo = (termoBusca ? "busca:" : "") + `${materia.id}:${modulo.id}`;
                const moduloFechado = modulosFechados[chaveModulo] ?? !termoBusca;
                return (
                  <section key={modulo.id} className={`conteudos-modulo-card${moduloFechado ? " fechado" : ""}`}>
                    <header className="conteudos-modulo-topo">
                      <button
                        type="button"
                        className="conteudos-modulo-toggle"
                        onClick={() => alternarModulo(materia.id, modulo.id)}
                        aria-expanded={!moduloFechado}
                        aria-label={`${moduloFechado ? "Expandir" : "Recolher"} ${modulo.nome}`}
                      >
                        <span className={`conteudos-modulo-seta${moduloFechado ? " fechada" : ""}`}>⌄</span>
                        <span className="conteudos-modulo-resumo">
                          <h3>{modulo.nome}</h3>
                          <small>{feitos}/{modulo.assuntos.length} assuntos concluídos · {pct}% das aulas{trilhaFixa ? ` · ${modulo.assuntos.reduce((t, a) => t + metricasAssunto(materia, modulo, a).minutos, 0)} min` : ""}</small>
                        </span>
                      </button>
                      <div className="conteudos-modulo-acoes">
                        {unificar || trilhaFixa || moduloCurso ? (
                          (trilhaFixa || moduloCurso) && <span className="conteudos-trilha-fixa">{trilhaFixa ? "Trilha oficial" : "Curso importado"}</span>
                        ) : (
                          <>
                            {!fonte && <><button type="button" onClick={() => renomearModulo(materia, modulo)}>Editar</button>
                            <button type="button" className="conteudos-excluir" onClick={() => excluirModulo(materia, modulo)}>Excluir</button></>}
                          </>
                        )}
                      </div>
                    </header>
                    {!moduloFechado && (
                      <>
                        <div className="conteudos-progresso conteudos-progresso-modulo"><div style={{ width: `${pct}%` }} /></div>
                        <div className="conteudos-assuntos">
                          {agruparAssuntosParaExibicao(materia.nome, modulo.id, modulo.assuntos, trilhaRdcAtiva).map((grupo) => {
                            const expandido = assuntosExpandidos[grupo.chave] ?? Boolean(termoBusca);
                            const aulasGrupo = grupo.assuntos.flatMap(a => a.aulas ?? []);
                            return (
                            <div key={grupo.chave} className={grupo.tipo === "unico" ? "conteudos-grupo-simples" : "conteudos-grupo-agregado"}>
                              {grupo.tipo !== "unico" && (
                                <button
                                  type="button"
                                  className="conteudos-grupo-cabecalho"
                                  aria-expanded={expandido}
                                  onClick={() => setAssuntosExpandidos(atual => ({...atual,[grupo.chave]:!expandido}))}
                                >
                                  <span className="conteudos-grupo-titulo">{grupo.titulo}</span>
                                  <span className="conteudos-grupo-progresso">
                                    {grupo.titulo === "Fonologia" && aulasGrupo.length ? (
                                      <>{grupo.assuntos.length} assuntos · {aulasGrupo.filter(a => a.concluida || a.progresso?.status === "concluida").length} de {aulasGrupo.length} aulas vistas</>
                                    ) : <>{grupo.assuntos.filter(conteudoConcluido).length} de {grupo.assuntos.length} {grupo.tipo === "partes" ? "aulas" : "assuntos"} · {Math.round(grupo.assuntos.filter(conteudoConcluido).length / grupo.assuntos.length * 100)}%</>}
                                  </span>
                                  <span aria-hidden="true">{expandido ? "▴" : "▾"}</span>
                                </button>
                              )}
                              {(grupo.tipo === "unico" || expandido) && grupo.assuntos.map((assunto) => {
                                const moduloOrigem = modulosOriginais.find(m => m.assuntos.some(a => a.id === assunto.id));
                                const modulo = moduloOrigem ?? modulosExibidos[0];
                                const moduloCurso = moduloGerenciadoPorCurso(modulo);
                                const urlAula = assunto.aulas?.find(a => !a.concluida)?.url ?? assunto.aulas?.[0]?.url ?? assunto.aula;
                                return (
                        <div key={assunto.id} id={"conteudo-missao-" + assunto.id} className="sp-assunto" tabIndex={-1}>
                          <CartaoAssunto
                            assunto={assunto}
                            dados={metricasAssunto(materia, modulo, assunto)}
                            expandido={Boolean(assuntosExpandidos[assunto.id])}
                            subassuntos={historiaPernambuco}
                            abrirPerfil={() => setPerfilAssunto({ materia, modulo, assunto })}
                            adicionarMaterial={() => adicionarMaterial({ materia, modulo, assunto })}
                            concluir={() => {
                              const antes=conteudoConcluido(assunto);
                              definirConclusaoAssunto(materia.id, assunto.id, !antes, modulo.id);
                              if (!antes) setUltima(guardar(progressoAnterior(materia.id,modulo.id,assunto))?.chave);
                              else {
                                setUltima(undefined);
                                setConfiguracoes(c=>({...c,lixeira:c.lixeira?.filter(i=>i.tipo!=="Conclusão" || i.dado.id!==assunto.id || i.materia!==materia.id)}));
                              }
                            }}
                            alternar={() => alternarAssunto(assunto.id)}
                            estudar={() => abrirCentral(materia, modulo, assunto)}
                            proximaAula={urlAula ? () => window.open(urlAula, "_blank", "noopener,noreferrer") : undefined}
                            notas={!moduloCurso ? () => setEditor({ materiaId: materia.id, moduloId: modulo.id, assuntoId: assunto.id }) : undefined}
                            abrirIA={() => abrirIA(materia, modulo, assunto)}
                            excluir={(!fonte || pessoal?.id === modulo.id) && !trilhaFixa && !moduloCurso ? () => excluirAssunto(materia, modulo, assunto) : undefined}
                          >
                              {assunto.complementarAoEdital && (
                                <span className="conteudos-origem-badge">
                                  {assunto.vinculoCurso?.status === "ambiguo"
                                    ? "Vínculo a revisar"
                                    : "Complementar ao edital"}
                                </span>
                              )}
                              {assunto.vinculoCurso?.status === "ambiguo" && (
                                <button
                                  type="button"
                                  className="conteudos-revisar-vinculo"
                                  onClick={() => revisarVinculoCurso(materia, assunto)}
                                >
                                  Revisar associação
                                </button>
                              )}
                            {!unificar && !fonte && !trilhaFixa && !moduloCurso && (materia.modulos ?? []).length > 1 && (
                              <select
                                className="conteudos-mover conteudos-mover-compacto"
                                value={modulo.id}
                                aria-label={`Mover ${assunto.nome} para outro módulo`}
                                onChange={(e) => moverAssunto(materia, modulo.id, assunto, e.target.value)}
                              >
                                {(materia.modulos ?? []).map((destino) => (
                                  <option key={destino.id} value={destino.id}>Mover → {destino.nome}</option>
                                ))}
                              </select>
                            )}

                          </CartaoAssunto>
                          {assuntosExpandidos[assunto.id] && (
                            <div className="conteudos-etapas-assunto">
                              {(assunto.aulas ?? []).length > 0 && (
                                <section>
                                  <h4>{historiaPernambuco ? "Subassuntos · aulas do curso" : "Videoaulas"}</h4>
                                  {(assunto.aulas ?? []).slice().sort((a, b) => a.ordem - b.ordem).map((aula, indice) => (
                                    <div key={aula.id} className="conteudos-etapa-linha">
                                      <label className="conteudos-check-aula">
                                        <input
                                          type="checkbox"
                                          checked={aula.concluida}
                                          onChange={() => definirConclusaoAula(
                                            materia.id,
                                            assunto.id,
                                            aula.id,
                                            !aula.concluida,
                                            modulo.id
                                          )}
                                        />
                                        <span className={aula.concluida ? "concluida" : ""}>
                                          {historiaPernambuco ? `Subassunto ${indice + 1} · ` : `${indice + 1}. `}
                                          {aula.nome}
                                        </span>
                                        <OrigemAula aula={aula}/>
                                      </label>
                                      {aula.url && <button type="button" onClick={() => window.open(aula.url, "_blank", "noopener,noreferrer")}><IconeRecurso recurso={{url: aula.url, categoriaLink: "aula"}} /> Abrir aula</button>}
                                    </div>
                                  ))}
                                </section>
                              )}
                              {(assunto.tarefas ?? []).length > 0 && (
                                <section>
                                  <h4>Tarefas de apoio <small>não contam no edital</small></h4>
                                  {(assunto.tarefas ?? []).slice().sort((a, b) => a.ordem - b.ordem).map((tarefa) => (
                                    <div key={tarefa.id} className="conteudos-etapa-linha">
                                      <span className={tarefa.concluida ? "concluida" : ""}>{rotuloTipoTarefa(tarefa.tipo)} · {tarefa.nome}</span>
                                    </div>
                                  ))}
                                </section>
                              )}
                            </div>
                          )}
                        </div>
                              ); })}
                            </div>
                          ); })}
                          {modulo.assuntos.length === 0 && (pessoal && !trilhaFixa ?
                            <div className="sp-vazio">
                              <span>Adicione seu primeiro assunto para estudar e anexar materiais.</span>
                              <button type="button" onClick={() => {
                                prepararAssunto(materia, pessoal);
                                campoAssunto.current?.focus();
                                campoAssunto.current?.scrollIntoView({ block: "center" });
                              }}>Adicionar primeiro assunto</button>
                            </div> : <p className="conteudos-sem-assuntos">Módulo sem assuntos.</p>)}
                        </div>
                      </>
                    )}
                  </section>
                );
              })}
            </div>
          </article>
        );
      })}

      {importarAberto && (() => {
        const portugues = materiasComModulos.find((materia) => normalizarTexto(materia.nome) === "portugues");
        if (!portugues) return null;
        const moduloSelecionado = portugues.modulos?.find((modulo) => modulo.id === moduloImportacao);
        return (
          <div className="conteudos-modal-fundo" role="presentation">
            <section className="conteudos-modal conteudos-modal-importacao" role="dialog" aria-modal="true">
              <header>
                <div>
                  <small>Português · migração de progresso</small>
                  <h2>Até onde você já estudou?</h2>
                </div>
                <button type="button" onClick={() => setImportarAberto(false)}>✕</button>
              </header>

              <p className="conteudos-importacao-aviso">
                Todos os assuntos até o escolhido serão marcados como concluídos sem criar revisões. As aulas internas desses assuntos serão preservadas para a próxima etapa da migração.
              </p>

              <label>
                Módulo
                <select
                  value={moduloImportacao}
                  onChange={(e) => {
                    const id = e.target.value;
                    setModuloImportacao(id);
                    const modulo = portugues.modulos?.find((item) => item.id === id);
                    setAssuntoImportacao(modulo?.assuntos[0]?.id ?? "");
                  }}
                >
                  {(portugues.modulos ?? []).slice().sort((a, b) => a.ordem - b.ordem).map((modulo) => (
                    <option key={modulo.id} value={modulo.id}>{modulo.nome}</option>
                  ))}
                </select>
              </label>

              <label>
                Último assunto já estudado
                <select value={assuntoImportacao} onChange={(e) => setAssuntoImportacao(e.target.value)}>
                  {(moduloSelecionado?.assuntos ?? []).map((assunto, indice) => (
                    <option key={assunto.id} value={assunto.id}>{indice + 1}. {assunto.nome}</option>
                  ))}
                </select>
              </label>

              <footer>
                <button type="button" className="secundario" onClick={() => setImportarAberto(false)}>Cancelar</button>
                <button type="button" onClick={() => confirmarImportacao(portugues)}>Importar sem revisões</button>
              </footer>
            </section>
          </div>
        );
      })()}

      {perfilAssunto && <PerfilAssunto {...perfilAssunto} adicionarMaterial={() => adicionarMaterial(perfilAssunto)} fechar={() => setPerfilAssunto(null)} />}
      {assuntoEmEdicao && (
        <EditorAssuntoModal
          materia={assuntoEmEdicao.materia}
          assunto={assuntoEmEdicao.assunto}
          onClose={() => setEditor(null)}
          onSave={(alteracoes) => {
            salvarAssunto(assuntoEmEdicao.materia.id, assuntoEmEdicao.modulo.id, assuntoEmEdicao.assunto.id, alteracoes);
            setEditor(null);
            showToast("Anotações e materiais salvos.", "success");
          }}
        />
      )}
    </section>
  );
}

function normalizarMateriaComModulos(materia: Materia): Materia {
  if (materia.modulos && materia.modulos.length > 0) return sincronizarEspelhoLegado(materia);
  const modulo: Modulo = {
    id: `modulo-geral-${materia.id}`,
    nome: "Geral",
    ordem: 0,
    assuntos: materia.assuntos ?? [],
  };
  return { ...materia, modulos: [modulo], assuntos: modulo.assuntos };
}

function sincronizarEspelhoLegado(materia: Materia): Materia {
  return {
    ...materia,
    assuntos: (materia.modulos ?? []).flatMap((modulo) => modulo.assuntos),
  };
}

function EditorAssuntoModal({
  materia,
  assunto,
  onClose,
  onSave,
}: {
  materia: Materia;
  assunto: Assunto;
  onClose: () => void;
  onSave: (alteracoes: Partial<Assunto>) => void;
}) {
  const trilhaFixa = normalizarTexto(materia.nome) === "portugues";
  const [nome, setNome] = useState(assunto.nome);
  const [prioridade, setPrioridade] = useState<Prioridade>(assunto.prioridade);
  const [resumo, setResumo] = useState(assunto.resumo ?? "");
  const [anotacoes, setAnotacoes] = useState(assunto.anotacoes ?? "");
  const [linkNome, setLinkNome] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [materiais, setMateriais] = useState<MaterialAssunto[]>(
    assunto.materiais ?? []
  );
  const [aulas, setAulas] = useState<AulaAssunto[]>(assunto.aulas ?? []);
  const [tarefas, setTarefas] = useState<TarefaAssunto[]>(assunto.tarefas ?? []);
  const [novaAulaNome, setNovaAulaNome] = useState("");
  const [novaAulaUrl, setNovaAulaUrl] = useState("");
  const [novaTarefaNome, setNovaTarefaNome] = useState("");
  const [novaTarefaTipo, setNovaTarefaTipo] = useState<TipoTarefaAssunto>("questoes");

  function adicionarLink() {
    const url = linkUrl.trim();
    if (!url) return;

    const material: MaterialAssunto = {
      id: crypto.randomUUID(),
      tipo: "link",
      nome: linkNome.trim() || "Material externo",
      url,
      criadoEm: new Date().toISOString(),
    };

    setMateriais((anteriores) => [...anteriores, material]);
    setLinkNome("");
    setLinkUrl("");
  }

  function adicionarAula() {
    const nomeAula = novaAulaNome.trim();
    if (!nomeAula) return;
    setAulas((anteriores) => [...anteriores, {
      id: criarIdUnico(`${assunto.id}-${nomeAula}`),
      nome: nomeAula,
      url: novaAulaUrl.trim() || undefined,
      ordem: anteriores.length,
      concluida: false,
    }]);
    setNovaAulaNome("");
    setNovaAulaUrl("");
  }

  function adicionarTarefa() {
    const nomeTarefa = novaTarefaNome.trim();
    if (!nomeTarefa) return;
    setTarefas((anteriores) => [...anteriores, {
      id: criarIdUnico(`${assunto.id}-${nomeTarefa}`),
      nome: nomeTarefa,
      tipo: novaTarefaTipo,
      ordem: anteriores.length,
      concluida: false,
    }]);
    setNovaTarefaNome("");
  }

  return (
    <div className="conteudos-modal-fundo conteudos-anotacoes" role="presentation">
      <section className="conteudos-modal" role="dialog" aria-modal="true" aria-labelledby="titulo-anotacoes">
        <header>
          <div>
            <small>{materia.nome}</small>
            <h2 id="titulo-anotacoes">Anotações e materiais</h2>
          </div>
          <button type="button" aria-label="Fechar anotações" onClick={onClose}>✕</button>
        </header>

        <label>
          Nome do assunto
          <input
            value={nome}
            disabled={normalizarTexto(materia.nome) === "portugues"}
            onChange={(e) => setNome(e.target.value)}
          />
        </label>

        <label>
          Prioridade
          <select
            value={prioridade}
            onChange={(e) => setPrioridade(e.target.value as Prioridade)}
          >
            <option value="baixa">Baixa</option>
            <option value="media">Média</option>
            <option value="alta">Alta</option>
          </select>
        </label>

        <label>
          Resumo
          <textarea
            value={resumo}
            onChange={(e) => setResumo(e.target.value)}
            placeholder="Escreva seu resumo do assunto"
          />
        </label>

        <label>
          Bizus e anotações
          <textarea
            value={anotacoes}
            onChange={(e) => setAnotacoes(e.target.value)}
            placeholder="Cole macetes, observações e pontos importantes"
          />
        </label>

        <div className="conteudos-editor-bloco">
          <h3>Videoaulas do assunto</h3>
          <p>As aulas são etapas internas e não aparecem como assuntos separados no edital.</p>
          {aulas.map((aula, indice) => (
            <div key={aula.id} className="conteudos-editor-item">
              <span>{indice + 1}. {aula.nome} <OrigemAula aula={aula}/></span>
              {!trilhaFixa && <button type="button" onClick={() => setAulas((atuais) => atuais.filter((item) => item.id !== aula.id))}>Remover</button>}
            </div>
          ))}
          {!trilhaFixa && (
            <div className="conteudos-editor-adicionar">
              <input value={novaAulaNome} onChange={(e) => setNovaAulaNome(e.target.value)} placeholder="Nome da aula ou parte" />
              <input inputMode="url" value={novaAulaUrl} onChange={(e) => setNovaAulaUrl(e.target.value)} placeholder="Link da videoaula (opcional)" />
              <button type="button" onClick={adicionarAula}>Adicionar aula</button>
            </div>
          )}
        </div>

        <div className="conteudos-editor-bloco">
          <h3>Tarefas de apoio</h3>
          <p>Questões, leituras e revisões ficam vinculadas ao assunto, mas não aumentam o progresso do edital.</p>
          {tarefas.map((tarefa) => (
            <div key={tarefa.id} className="conteudos-editor-item">
              <span>{rotuloTipoTarefa(tarefa.tipo)} · {tarefa.nome}</span>
              <button type="button" onClick={() => setTarefas((atuais) => atuais.filter((item) => item.id !== tarefa.id))}>Remover</button>
            </div>
          ))}
          <div className="conteudos-editor-adicionar conteudos-editor-adicionar-tarefa">
            <select value={novaTarefaTipo} onChange={(e) => setNovaTarefaTipo(e.target.value as TipoTarefaAssunto)}>
              <option value="teoria">Teoria</option>
              <option value="leitura">Leitura</option>
              <option value="questoes">Questões</option>
              <option value="revisao">Revisão</option>
              <option value="redacao">Redação</option>
              <option value="outra">Outra</option>
            </select>
            <input value={novaTarefaNome} onChange={(e) => setNovaTarefaNome(e.target.value)} placeholder="Nome da tarefa" />
            <button type="button" onClick={adicionarTarefa}>Adicionar tarefa</button>
          </div>
        </div>

        <div className="conteudos-material-form">
          <input
            value={linkNome}
            onChange={(e) => setLinkNome(e.target.value)}
            placeholder="Nome do material"
          />
          <input
            inputMode="url" value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="Link do PDF, imagem, vídeo ou site"
          />
          <button type="button" onClick={adicionarLink}>Adicionar link</button>
        </div>

        <div className="conteudos-materiais-lista">
          {materiais.map((material) => (
            <article key={material.id}>
              <a href={material.url.startsWith("https://") || material.url.startsWith("http://") ? encodeURI(material.url).replace(/%25/g, "%") : undefined} target="_blank" rel="noopener noreferrer" onClick={e => { if (!material.url.startsWith("https://") && !material.url.startsWith("http://")) { e.preventDefault(); return; } if (material.tipo === "pdf" || ehLinkPdf(material.url)) { e.preventDefault(); abrirPdfInterno({id:material.id,nome:material.nome,url:material.url}); } }}>
                <IconeRecurso recurso={material} /> {material.nome}
              </a>
              <button
                type="button"
                onClick={() =>
                  setMateriais((anteriores) =>
                    anteriores.filter((item) => item.id !== material.id)
                  )
                }
              >
                Remover
              </button>
            </article>
          ))}
        </div>

        <footer>
          <button type="button" className="secundario" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            onClick={() =>
              onSave({
                nome: nome.trim() || assunto.nome,
                prioridade,
                resumo,
                anotacoes,
                materiais,
                aulas: aulas.map((aula, ordem) => ({ ...aula, ordem })),
                tarefas: tarefas.map((tarefa, ordem) => ({ ...tarefa, ordem })),
                aula: aulas[0]?.url,
              })
            }
          >
            Salvar alterações
          </button>
        </footer>
      </section>
    </div>
  );
}

function rotuloTipoTarefa(tipo: TipoTarefaAssunto) {
  const rotulos: Record<TipoTarefaAssunto, string> = {
    teoria: "Teoria",
    leitura: "Leitura",
    questoes: "Questões",
    revisao: "Revisão",
    redacao: "Redação",
    outra: "Outra",
  };
  return rotulos[tipo];
}
