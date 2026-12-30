import { useToast } from "../../context/ToastContext";
import { useLixeira } from "../../hooks/useLixeira";
import Lixeira from "../../components/Lixeira";
import { useAuth } from "../../context/AuthContext";
import { consultarUploadR2 } from "../../services/storageR2Service";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { fonteCadastro, modulosCadastro } from "../../utils/modulosCadastro";
import { armazenamentoSessaoDaConta as sessionStorage } from "../../services/armazenamentoConta";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { Paperclip } from "lucide-react";
import "./CentroMateriais.css";
import { ProgressoCadastro } from "./ProgressoCadastro";
import type { ProgressoMaterial } from "../../services/progressoMaterial";

import { useApp } from "../../context/AppContext";
import { listarModulosDaMateria } from "../../services/conteudos/navegarConteudos";
import { chaveDaMateria } from "../../utils/desempenhoMaterias";
import { materiasVisiveisNosEstudos } from "../../utils/destinoMissaoVisivel";
import { selecionarCadastroMaterial } from "../../utils/cadastroMaterialVisivel";

import {
  abrirMaterial,
  baixarMaterial,
  listarMateriais,
  salvarArquivoMaterial,
  salvarLinkMaterial,
  type CategoriaLinkMaterial,
  type MaterialEstudo,
} from "../../services/materiaisService";

type ModoCadastro = "arquivo" | "link";

export default function CentroMateriais() {
  const guardar = useLixeira();
  const {showToast} = useToast();
  const { materias, configuracoes } = useApp();
  const navigate = useNavigate();
  const origem = useLocation().state?.origemAssunto;
  const destinoConfirmado = useRef<{ materiaId: string; assuntoId: string } | undefined>(undefined);
  const { usuario } = useAuth();
  const consultaIniciada = useRef<string | undefined>(undefined);
  function anteciparConsulta() {
    if (modo !== "arquivo" || !usuario || consultaIniciada.current === usuario.id) return;
    consultaIniciada.current = usuario.id;
    void consultarUploadR2(usuario.id);
  }

  const [todosMateriais, setMateriais] = useState<MaterialEstudo[]>([]);
  const materiais = useMemo(()=>todosMateriais.filter(m=>!configuracoes.lixeira?.some(
    i=>i.tipo==="Material" && i.dado.id===m.id)),[todosMateriais,configuracoes.lixeira]);

  const [carregando, setCarregando] =
    useState(true);

  const [modo, setModo] =
    useState<ModoCadastro>("arquivo");

  const [nome, setNome] =
    useState("");

  const [
    categoriaLink,
    setCategoriaLink,
  ] = useState<CategoriaLinkMaterial>(
    "personalizado"
  );

  const [materia, setMateria] =
    useState("");

  const [modulo, setModulo] =
    useState("");

  const [assunto, setAssunto] =
    useState("");

  const [materiaId, setMateriaId] = useState("");
  const [moduloId, setModuloId] = useState("");
  const [assuntoId, setAssuntoId] = useState("");

  const [observacao, setObservacao] =
    useState("");

  const [url, setUrl] =
    useState("");

  const [arquivo, setArquivo] =
    useState<File | null>(null);

  const [pesquisa, setPesquisa] =
    useState("");

  const [filtroMateria, setFiltroMateria] =
    useState("");

  const [filtroModulo, setFiltroModulo] =
    useState("");

  const [progresso, setProgresso] = useState<ProgressoMaterial | null>(null);
  const enviando = useRef(false);
  const campoNome = useRef<HTMLInputElement>(null);
  const campoArquivo = useRef<HTMLInputElement>(null);
  const avisoCadastro = useRef<HTMLDivElement>(null);
  const [erroCadastro, setErroCadastro] = useState("");

  const [erro, setErro] =
    useState("");

  useEffect(() => {
    if (erroCadastro) avisoCadastro.current?.scrollIntoView({ block: "nearest" });
  }, [erroCadastro]);

  useEffect(() => {
    const salvo = sessionStorage.getItem("pmpe:materiais:prefill");
    if (!salvo) return;
    try {
      const prefill = JSON.parse(salvo) as { materia?: string; modulo?: string; assunto?: string; materiaId?: string; moduloId?: string; assuntoId?: string };
      campoNome.current?.focus();
      setMateriaId(prefill.materiaId ?? "");
      setModuloId(prefill.moduloId ?? "");
      setAssuntoId(prefill.assuntoId ?? "");
      if (prefill.materia) { setMateria(prefill.materia); setFiltroMateria(prefill.materia); }
      if (prefill.modulo) { setModulo(prefill.modulo); setFiltroModulo(prefill.modulo); }
      if (prefill.assunto) { setAssunto(prefill.assunto); setPesquisa(prefill.assunto); }
    } finally {
      sessionStorage.removeItem("pmpe:materiais:prefill");
    }
  }, []);

  // A seleção de novos materiais usa a mesma fonte visível da tela Estudos.
  // A biblioteca abaixo continua consultando todos os registros históricos.
  const materiasCadastro = useMemo(
    () => modulosCadastro(
      configuracoes.fontesModulos ? materias : materiasVisiveisNosEstudos(materias, configuracoes),
      fonteCadastro(configuracoes)
    ),
    [materias, configuracoes]
  );

  const materiaAtual = selecionarCadastroMaterial(materiasCadastro, materiaId, materia, chaveDaMateria);
  const modulosDisponiveis = materiaAtual?.modulos ?? [];
  const moduloAtual = selecionarCadastroMaterial(modulosDisponiveis, moduloId, modulo);
  const assuntosDisponiveis = moduloAtual?.assuntos ?? [];
  const assuntoAtual = selecionarCadastroMaterial(assuntosDisponiveis, assuntoId, assunto);

  const materiaisFiltrados = useMemo(() => {
    const termo = normalizar(pesquisa);

    return materiais.filter((material) => {
      const materiaSelecionada = materias.find(
        (item) => chaveDaMateria(item.nome) === chaveDaMateria(filtroMateria)
      );
      const correspondeMateria =
        !filtroMateria ||
        (material.materiaId && materiaSelecionada?.id
          ? material.materiaId === materiaSelecionada?.id
          : chaveDaMateria(material.materia) === chaveDaMateria(filtroMateria));

      const correspondeModulo =
        !filtroModulo ||
        material.modulo === filtroModulo ||
        (!material.modulo && filtroModulo === "Geral");

      const correspondePesquisa =
        !termo ||
        normalizar(
          [
            material.nome,
            material.materia,
            material.modulo,
            material.assunto,
            material.observacao,
            material.nomeArquivo,
          ]
            .filter(Boolean)
            .join(" ")
        ).includes(termo);

      return (
        correspondeMateria &&
        correspondeModulo &&
        correspondePesquisa
      );
    });
  }, [
    materiais,
    pesquisa,
    filtroMateria,
    filtroModulo,
    materias,
  ]);

  const grupos = useMemo(() => {
    const mapa = new Map<
      string,
      Map<
        string,
        Map<string, MaterialEstudo[]>
      >
    >();

    materiaisFiltrados.forEach((material) => {
      const nomeModulo =
        material.modulo || "Geral";
      // IDs estáveis identificam a matéria atual; grafias históricas conhecidas
      // aparecem no mesmo grupo, sem mesclar assuntos ou módulos diferentes.
      const nomeMateria = materias.find((item) => item.id === material.materiaId)?.nome
        ?? materias.find((item) => chaveDaMateria(item.nome) === chaveDaMateria(material.materia))?.nome
        ?? material.materia;

      if (!mapa.has(nomeMateria)) {
        mapa.set(nomeMateria, new Map());
      }

      const modulos = mapa.get(nomeMateria);

      if (!modulos) {
        return;
      }

      if (!modulos.has(nomeModulo)) {
        modulos.set(nomeModulo, new Map());
      }

      const assuntos = modulos.get(nomeModulo);

      if (!assuntos) {
        return;
      }

      if (!assuntos.has(material.assunto)) {
        assuntos.set(material.assunto, []);
      }

      assuntos.get(material.assunto)?.push(material);
    });

    return Array.from(mapa.entries()).sort(([a], [b]) =>
      a.localeCompare(b, "pt-BR")
    );
  }, [materiaisFiltrados, materias]);

  useEffect(() => {
    carregarMateriais();
  }, []);

  async function carregarMateriais() {
    try {
      setCarregando(true);
      setErro("");

      const lista = await listarMateriais();
      // A listagem inicial pode chegar depois de um cadastro mais recente.
      setMateriais(atuais => {
        const ids = new Set(atuais.map(item => item.id));
        return [...atuais, ...lista.filter(item => !ids.has(item.id))];
      });
    } catch (erroCarregamento) {
      setErro(obterMensagemErro(erroCarregamento));
    } finally {
      setCarregando(false);
    }
  }

  function alterarModoCadastro(
    novoModo: ModoCadastro
  ) {
    setModo(novoModo);

    if (
      novoModo === "arquivo" &&
      categoriaLink !== "personalizado"
    ) {
      setCategoriaLink("personalizado");
      setNome("");
    }
  }

  function alterarMateria(valor: string) {
    setMateriaId(valor);
    setMateria(materiasCadastro.find(item => item.id === valor)?.nome ?? "");
    const opcoes = materiasCadastro.find(item => item.id === valor)?.modulos;
    const unico = opcoes?.length === 1 ? opcoes[0] : undefined;
    setModulo(unico?.nome ?? "");
    setModuloId(unico?.id ?? "");
    setAssunto("");
    setAssuntoId("");
  }

  function alterarModulo(valor: string) {
    setModuloId(valor);
    setModulo(modulosDisponiveis.find(item => item.id === valor)?.nome ?? "");
    setAssunto("");
    setAssuntoId("");
  }

  async function adicionarMaterial() {
    if (enviando.current) return;
    setErro("");
    setErroCadastro("");

    if (!nome.trim()) {
      setErroCadastro("Informe o nome do material.");
      return;
    }

    if (!materia.trim()) {
      setErroCadastro("Selecione uma matéria.");
      return;
    }

    if (!materiaAtual) {
      setErroCadastro("Selecione novamente a matéria na fonte de estudo ativa.");
      return;
    }

    if (!modulo.trim() || !moduloAtual) {
      setErroCadastro(modulosDisponiveis.length ? "Selecione um módulo." : "Sem módulos nessa fonte. Confira as opções em Configurações → Planejamento.");
      return;
    }

    if (!assunto.trim()) {
      setErroCadastro("Selecione ou informe um assunto.");
      return;
    }

    if ((assuntoId && !assuntoAtual) || (!assuntoAtual && assuntosDisponiveis.filter(item => item.nome === assunto).length > 1)) {
      setErroCadastro("Selecione o assunto correto da lista antes de salvar.");
      return;
    }

    if (modo === "arquivo" && !arquivo) {
      setErroCadastro("Selecione um arquivo.");
      return;
    }

    if (modo === "link" && !url.trim()) {
      setErroCadastro("Informe o endereço do link.");
      return;
    }

    enviando.current = true;
    setProgresso({ percentual: 0, etapa: "Verificando acesso…" });
    try {
      const dados = {
        nome,
        materia: materiaAtual.nome,
        materiaId: materiaAtual.id,
        modulo: moduloAtual.nome,
        moduloId: moduloAtual.id,
        assunto: assuntoAtual?.nome ?? assunto,
        assuntoId: assuntoAtual?.id,
        observacao,
      };
      const novoMaterial = modo === "arquivo"
        ? await salvarArquivoMaterial({ ...dados, arquivo: arquivo! }, setProgresso)
        : await salvarLinkMaterial({ ...dados, url, categoriaLink }, setProgresso);

      if (origem && origem.materiaId === dados.materiaId && origem.moduloId === dados.moduloId &&
          dados.assuntoId && origem.assuntoId === dados.assuntoId) {
        destinoConfirmado.current = { materiaId: dados.materiaId, assuntoId: dados.assuntoId };
      }
      setMateriais(anteriores => [
        novoMaterial, ...anteriores.filter(item => item.id !== novoMaterial.id),
      ]);
      setProgresso({
        percentual: 100,
        etapa: modo === "arquivo" ? "Seu arquivo foi carregado na nuvem." : "Seu link foi salvo na nuvem.",
      });
    } catch (erroSalvamento) {
      setErroCadastro(obterMensagemErro(erroSalvamento));
      enviando.current = false;
      setProgresso(null);
    }
  }

  async function abrir(material: MaterialEstudo) {
    try {
      setErro("");
      await abrirMaterial(material);
    } catch (erroAbertura) {
      setErro(obterMensagemErro(erroAbertura));
    }
  }

  async function baixar(material: MaterialEstudo) {
    try {
      setErro("");
      await baixarMaterial(material);
    } catch (erroDownload) {
      setErro(obterMensagemErro(erroDownload));
    }
  }

  async function excluir(material: MaterialEstudo) {
    if (!window.confirm(`Mover "${material.nome}" para a lixeira por 30 dias?`)) return;
    guardar({tipo:"Material",dado:{id:material.id,nome:material.nome}});
    showToast("Material movido para a lixeira. Você pode restaurá-lo por 30 dias.", "success");
  }

  function limparFormulario() {
    setNome("");
    setCategoriaLink("personalizado");
    setMateria("");
    setMateriaId("");
    setModulo("");
    setModuloId("");
    setAssunto("");
    setAssuntoId("");
    setObservacao("");
    setUrl("");
    setArquivo(null);

    if (campoArquivo.current) campoArquivo.current.value = "";
  }

  function selecionarCategoriaLink(
    categoria: CategoriaLinkMaterial
  ) {
    setCategoriaLink(categoria);

    if (categoria === "aula") {
      setNome("Aula");
      return;
    }

    if (categoria === "questoes") {
      setNome("Questões");
      return;
    }

    if (
      nome.trim().toLowerCase() === "aula" ||
      normalizar(nome) === "questoes"
    ) {
      setNome("");
    }
  }

  return (
    <section className="materiais-container">
      <div className="materiais-cabecalho">
        <div>
          <h1>📚 Centro de Materiais</h1>

          <p>
            Organize PDFs, documentos, imagens e links
            por matéria e assunto.
          </p>
        </div>

        <div className="materiais-total">
          <span>Materiais salvos</span>
          <strong>{materiais.length}</strong>
        </div>
      </div>

      {erro && (
        <div className="materiais-mensagem materiais-erro">
          {erro}
        </div>
      )}

      {progresso && <ProgressoCadastro progresso={progresso} nome={nome.trim()} aoConfirmar={() => {
        if (destinoConfirmado.current) {
          navigate("/estudos", { replace: true, state: { materialAdicionado: destinoConfirmado.current } });
          return;
        }
        limparFormulario();
        enviando.current = false;
        setProgresso(null);
      }} />}

      <Lixeira />
      <div className="materiais-grid">
        <fieldset className="materiais-cadastro" disabled={!!progresso} aria-label="Adicionar material" onFocusCapture={anteciparConsulta} onChange={() => {
          setErroCadastro("");
        }}>
          <h2>Adicionar material</h2>

          <div className="materiais-modos">
            <button
              type="button"
              className={modo === "arquivo" ? "ativo" : ""}
              onClick={() => alterarModoCadastro("arquivo")}
            >
              📄 Arquivo
            </button>

            <button
              type="button"
              className={modo === "link" ? "ativo" : ""}
              onClick={() => alterarModoCadastro("link")}
            >
              🔗 Link
            </button>
          </div>

          <div className="materiais-formulario">
            <Campo label="Nome do material">
              {modo === "link" ? (
                <>
                  <div
                    className="materiais-nome-opcoes"
                    role="group"
                    aria-label="Tipo do link"
                  >
                    <button
                      type="button"
                      className={
                        categoriaLink === "aula"
                          ? "ativo"
                          : ""
                      }
                      onClick={() =>
                        selecionarCategoriaLink(
                          "aula"
                        )
                      }
                    >
                      🎬 Aula
                    </button>

                    <button
                      type="button"
                      className={
                        categoriaLink === "questoes"
                          ? "ativo"
                          : ""
                      }
                      onClick={() =>
                        selecionarCategoriaLink(
                          "questoes"
                        )
                      }
                    >
                      📝 Questões
                    </button>

                    <button
                      type="button"
                      className={
                        categoriaLink === "personalizado"
                          ? "ativo"
                          : ""
                      }
                      onClick={() =>
                        selecionarCategoriaLink(
                          "personalizado"
                        )
                      }
                    >
                      ✏️ Personalizado
                    </button>
                  </div>

                  {categoriaLink ===
                  "personalizado" ? (
                    <input
                      value={nome}
                      onChange={(evento) =>
                        setNome(
                          evento.target.value
                        )
                      }
                      ref={campoNome}
                  placeholder="Ex.: Resumo Governo de Nassau"
                    />
                  ) : (
                    <small>
                      {categoriaLink === "aula"
                        ? "Na Central de Estudos aparecerá o botão “Abrir aula”."
                        : "Na Central de Estudos aparecerá o botão “Abrir questões”."}
                    </small>
                  )}
                </>
              ) : (
                <input
                  value={nome}
                  onChange={(evento) =>
                    setNome(evento.target.value)
                  }
                  ref={campoNome}
                  placeholder="Ex.: Resumo Governo de Nassau"
                />
              )}
            </Campo>

            {assuntoId && !assuntoAtual && <p role="alert">
              Este assunto não está disponível na fonte atual. Confira a matéria e o módulo antes de salvar.
            </p>}
            <Campo label="Matéria">
              <select
                value={materiaAtual?.id ?? ""}
                onChange={(evento) =>
                  alterarMateria(evento.target.value)
                }
              >
                <option value="">
                  Selecione a matéria
                </option>

                {materiasCadastro.map((item) => (
                  <option
                    key={item.id}
                    value={item.id}
                  >
                    {item.nome}
                  </option>
                ))}
              </select>
            </Campo>

            <Campo label="Módulo">
              <select
                value={moduloAtual?.id ?? ""}
                onChange={(evento) =>
                  alterarModulo(evento.target.value)
                }
                disabled={!materia}
              >
                <option value="">
                  {materia
                    ? "Selecione o módulo"
                    : "Selecione primeiro a matéria"}
                </option>

                {modulosDisponiveis.map((item) => (
                  <option
                    key={item.id}
                    value={item.id}
                  >
                    {item.nome}
                  </option>
                ))}
              </select>
              {materiaAtual && !modulosDisponiveis.length && <small role="status">
                Sem módulos para essa fonte. <Link to="/configuracoes#config-planejamento">Escolher fontes</Link>
              </small>}
            </Campo>

            <Campo label="Assunto">
              <select
                value={assuntoAtual?.id ?? ""}
                onChange={(evento) => {
                  const id = evento.target.value;
                  setAssuntoId(id);
                  setAssunto(assuntosDisponiveis.find(item => item.id === id)?.nome ?? "");
                }}
                disabled={!modulo}
              >
                <option value="">
                  {modulo
                    ? "Selecione o assunto"
                    : "Selecione primeiro o módulo"}
                </option>

                {assuntosDisponiveis.map((item) => (
                  <option
                    key={item.id}
                    value={item.id}
                  >
                    {item.nome}
                  </option>
                ))}
              </select>

              <input
                value={assunto}
                onChange={(evento) => {
                  setAssuntoId("");
                  setAssunto(evento.target.value);
                }}
                placeholder="Ou digite um assunto"
              />
            </Campo>

            {modo === "arquivo" ? (
              <Campo label="Arquivo">
                <label className="materiais-escolher">
                  <Paperclip size={16} aria-hidden="true" />
                  {arquivo ? "Trocar arquivo" : "Escolher arquivo"}
                  <input
                    ref={campoArquivo}
                    id="material-arquivo"
                    type="file"
                    accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg,.webp"
                    aria-describedby={arquivo ? "material-selecionado" : undefined}
                    onChange={(evento) => {
                      const escolhido = evento.target.files?.[0] ?? null;
                      if (escolhido && (!nome.trim() || nome === arquivo?.name.replace(/\.[^.]+$/, ""))) {
                        setNome(escolhido.name.replace(/\.[^.]+$/, "") || escolhido.name);
                      }
                      setArquivo(escolhido);
                    }}
                  />
                </label>
                {arquivo && (
                  <small id="material-selecionado">
                    {arquivo.name} — {formatarTamanho(arquivo.size)}
                  </small>
                )}
              </Campo>
            ) : (
              <Campo label="Endereço do link">
                <input
                  inputMode="url" value={url}
                  onChange={(evento) =>
                    setUrl(evento.target.value)
                  }
                  placeholder="https://..."
                />
              </Campo>
            )}

            <Campo label="Observação">
              <textarea
                value={observacao}
                onChange={(evento) =>
                  setObservacao(evento.target.value)
                }
                placeholder="Anotação opcional sobre este material"
              />
            </Campo>
          </div>

          {erroCadastro && (
            <div
              ref={avisoCadastro}
              className="materiais-mensagem materiais-erro"
              role="alert"
            >
              {erroCadastro}
            </div>
          )}
          <div className="materiais-rodape">
            <button
              type="button"
              className="materiais-salvar"
              onClick={adicionarMaterial}
              disabled={!!progresso}
            >
              {progresso ? `Carregando · ${progresso.percentual}%` : "+ Adicionar material"}
            </button>
          </div>
        </fieldset>

        <div className="materiais-biblioteca">
          <div className="materiais-filtros">
            <input
              value={pesquisa}
              onChange={(evento) =>
                setPesquisa(evento.target.value)
              }
              placeholder="Pesquisar material..."
            />

            <select
              value={filtroMateria}
              onChange={(evento) =>
                setFiltroMateria(evento.target.value)
              }
            >
              <option value="">
                Todas as matérias
              </option>

              {materias.map((item) => (
                <option
                  key={item.id}
                  value={item.nome}
                >
                  {item.nome}
                </option>
              ))}
            </select>

            <select
              value={filtroModulo}
              onChange={(evento) =>
                setFiltroModulo(evento.target.value)
              }
              disabled={!filtroMateria}
            >
              <option value="">
                Todos os módulos
              </option>

              {materias
                .find((item) => item.nome === filtroMateria)
                ? listarModulosDaMateria(
                    materias.find(
                      (item) => item.nome === filtroMateria
                    )!
                  ).map((item) => (
                    <option
                      key={item.id}
                      value={item.nome}
                    >
                      {item.nome}
                    </option>
                  ))
                : null}
            </select>
          </div>

          {carregando ? (
            <div className="materiais-vazio">
              Carregando materiais...
            </div>
          ) : grupos.length === 0 ? (
            <div className="materiais-vazio">
              <h2>Nenhum material encontrado</h2>

              <p>
                Adicione um PDF, documento, imagem ou link.
              </p>
            </div>
          ) : (
            <div className="materiais-grupos">
              {grupos.map(([nomeMateria, modulos]) => (
                <section
                  key={nomeMateria}
                  className="materiais-materia"
                >
                  <h2>📘 {nomeMateria}</h2>

                  {Array.from(modulos.entries())
                    .sort(([a], [b]) =>
                      a.localeCompare(b, "pt-BR")
                    )
                    .map(([nomeModulo, assuntos]) => (
                      <div
                        key={nomeModulo}
                        className="materiais-modulo"
                      >
                        <h3>🗂️ {nomeModulo}</h3>

                        {Array.from(assuntos.entries())
                          .sort(([a], [b]) =>
                            a.localeCompare(b, "pt-BR")
                          )
                          .map(([nomeAssunto, itens]) => (
                            <div
                              key={nomeAssunto}
                              className="materiais-assunto"
                            >
                              <h4>📂 {nomeAssunto}</h4>

                              <div className="materiais-lista">
                                {itens.map((material) => (
                                  <article
                                    key={material.id}
                                    className="material-card"
                                  >
                                    <div className="material-icone">
                                      {iconeMaterial(material)}
                                    </div>

                                    <div className="material-info">
                                      <strong>{material.nome}</strong>

                                      <span className={material.tipo === "link" ? "material-url" : undefined}>
                                        {material.tipo === "arquivo"
                                          ? `${material.nomeArquivo ?? "Arquivo"} • ${formatarTamanho(material.tamanhoBytes ?? 0)}`
                                          : material.url}
                                      </span>

                                      {material.observacao && (
                                        <p>{material.observacao}</p>
                                      )}

                                      <small>
                                        Adicionado em{" "}
                                        {formatarData(material.criadoEm)}
                                      </small>
                                    </div>

                                    <div className="material-acoes">
                                      <button
                                        type="button"
                                        className="material-abrir"
                                        onClick={() => abrir(material)}
                                      >
                                        Abrir
                                      </button>

                                      {material.tipo === "arquivo" && (
                                        <button
                                          type="button"
                                          className="material-baixar"
                                          onClick={() => baixar(material)}
                                        >
                                          Baixar
                                        </button>
                                      )}

                                      <button
                                        type="button"
                                        className="material-excluir"
                                        onClick={() => excluir(material)}
                                      >
                                        Excluir
                                      </button>
                                    </div>
                                  </article>
                                ))}
                              </div>
                            </div>
                          ))}
                      </div>
                    ))}
                </section>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function Campo({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="materiais-campo">
      <label>{label}</label>
      {children}
    </div>
  );
}

function iconeMaterial(material: MaterialEstudo) {
  if (material.tipo === "link") {
    return "🔗";
  }

  const tipo = material.mimeType ?? "";

  if (tipo.includes("pdf")) {
    return "📕";
  }

  if (tipo.includes("image")) {
    return "🖼️";
  }

  if (
    tipo.includes("word") ||
    tipo.includes("document")
  ) {
    return "📘";
  }

  return "📄";
}

function formatarTamanho(bytes: number) {
  if (bytes <= 0) {
    return "Tamanho desconhecido";
  }

  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(
    bytes /
    (1024 * 1024)
  ).toFixed(1)} MB`;
}

function formatarData(valor: string) {
  return new Date(valor).toLocaleDateString("pt-BR");
}

function obterMensagemErro(erro: unknown) {
  if (erro instanceof Error && (erro.name === "TimeoutError" || erro.message === "Failed to fetch")) {
    return "Sem confirmação do servidor. Verifique a conexão e a biblioteca antes de repetir.";
  }
  return erro instanceof Error
    ? erro.message
    : "Ocorreu um erro inesperado.";
}

function normalizar(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}
