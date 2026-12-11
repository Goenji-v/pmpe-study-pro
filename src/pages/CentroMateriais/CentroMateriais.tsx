import { armazenamentoSessaoDaConta as sessionStorage } from "../../services/armazenamentoConta";
import {
  useEffect,
  useMemo,
  useState,
} from "react";

import "./CentroMateriais.css";

import { useApp } from "../../context/AppContext";
import { listarModulosDaMateria } from "../../services/conteudos/navegarConteudos";
import { gruposMateriaUnificada, nomeModuloUnificado } from "../Estudos/estudosHierarquia";
import { chaveDaMateria } from "../../utils/desempenhoMaterias";

import {
  abrirMaterial,
  baixarMaterial,
  excluirMaterial,
  listarMateriais,
  salvarArquivoMaterial,
  salvarLinkMaterial,
  type CategoriaLinkMaterial,
  type MaterialEstudo,
} from "../../services/materiaisService";

type ModoCadastro = "arquivo" | "link";

export default function CentroMateriais() {
  const { materias } = useApp();

  const [materiais, setMateriais] =
    useState<MaterialEstudo[]>([]);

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

  const [aulaDestino, setAulaDestino] = useState("");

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

  const [salvando, setSalvando] =
    useState(false);

  const [mensagem, setMensagem] =
    useState("");

  const [erro, setErro] =
    useState("");

  useEffect(() => {
    const salvo = sessionStorage.getItem("pmpe:materiais:prefill");
    if (!salvo) return;
    try {
      const prefill = JSON.parse(salvo) as { materia?: string; modulo?: string; assunto?: string };
      if (prefill.materia) { setMateria(prefill.materia); setFiltroMateria(prefill.materia); }
      if (prefill.modulo) { setModulo(prefill.modulo); setFiltroModulo(prefill.modulo); }
      if (prefill.assunto) { setAssunto(prefill.assunto); setPesquisa(prefill.assunto); }
    } finally {
      sessionStorage.removeItem("pmpe:materiais:prefill");
    }
  }, []);

  const materiaAtual = useMemo(
    () =>
      materias.find(
        (item) => chaveDaMateria(item.nome) === chaveDaMateria(materia)
      ),
    [materias, materia]
  );

  const moduloUnico = materiaAtual ? nomeModuloUnificado(materiaAtual) : "";
  const assuntosDisponiveis = useMemo(() => materiaAtual ? gruposMateriaUnificada(materiaAtual) : [], [materiaAtual]);
  const grupoAtual = assuntosDisponiveis.find(g => g.titulo === assunto || g.entradas.some(e => e.assunto.nome === assunto));
  const entradaPrincipal = grupoAtual?.entradas.find(e => e.assunto.nome === grupoAtual.titulo && (e.assunto.aulas?.length ?? 0) > 0)
    ?? grupoAtual?.entradas.find(e => e.assunto.nome === grupoAtual.titulo) ?? grupoAtual?.entradas[0];
  const aulasDisponiveis = useMemo(() => {
    const itens = (grupoAtual?.entradas ?? []).flatMap(entrada => (entrada.assunto.aulas?.length ? entrada.assunto.aulas.map(aula => ({
      chave: entrada.modulo.id + "::" + entrada.assunto.id + "::" + aula.id, nome: aula.nome, url: aula.url, aulaId: aula.id, entrada
    })) : entrada.assunto.aula ? [{ chave: entrada.modulo.id + "::" + entrada.assunto.id, nome: entrada.assunto.nome, url: entrada.assunto.aula, aulaId: undefined, entrada }] : []));
    const vistos = new Set<string>();
    return itens.filter(item => { const chave = item.url || item.nome.trim().toLowerCase(); if(vistos.has(chave)) return false; vistos.add(chave); return true; });
  }, [grupoAtual]);
  const aulaAtual = aulasDisponiveis.find(a => a.chave === aulaDestino);
  const entradaDestino = aulaAtual?.entrada ?? entradaPrincipal;
  useEffect(() => { if (moduloUnico) setModulo(moduloUnico); }, [moduloUnico]);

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
            material.aulaNome,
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
      setMateriais(lista);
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
    setMateria(valor);
    setModulo("");
    setAssunto("");
    setAulaDestino("");
  }

  async function adicionarMaterial() {
    setErro("");
    setMensagem("");

    if (!nome.trim()) {
      setErro("Informe o nome do material.");
      return;
    }

    if (!materia.trim()) {
      setErro("Selecione uma matéria.");
      return;
    }

    if (!modulo.trim()) {
      setErro("Selecione um módulo.");
      return;
    }

    if (!assunto.trim()) {
      setErro("Selecione ou informe um assunto.");
      return;
    }

    if (modo === "arquivo" && !arquivo) {
      setErro("Selecione um arquivo.");
      return;
    }

    if (modo === "link" && !url.trim()) {
      setErro("Informe o endereço do link.");
      return;
    }

    try {
      setSalvando(true);

      const novoMaterial =
        modo === "arquivo"
          ? await salvarArquivoMaterial({
              nome,
              materia,
              materiaId: materiaAtual?.id,
              modulo: entradaDestino?.modulo.nome ?? modulo,
              moduloId: entradaDestino?.modulo.id,
              assunto: entradaDestino?.assunto.nome ?? assunto,
              assuntoId: entradaDestino?.assunto.id,
              aulaId: aulaAtual?.aulaId,
              aulaNome: aulaAtual?.nome,
              observacao,
              arquivo: arquivo as File,
            })
          : await salvarLinkMaterial({
              nome,
              materia,
              materiaId: materiaAtual?.id,
              modulo: entradaDestino?.modulo.nome ?? modulo,
              moduloId: entradaDestino?.modulo.id,
              assunto: entradaDestino?.assunto.nome ?? assunto,
              assuntoId: entradaDestino?.assunto.id,
              aulaId: aulaAtual?.aulaId,
              aulaNome: aulaAtual?.nome,
              observacao,
              url,
              categoriaLink,
            });

      setMateriais((anteriores) => [
        novoMaterial,
        ...anteriores,
      ]);

      limparFormulario();
      setMensagem("Material salvo com sucesso.");
    } catch (erroSalvamento) {
      setErro(obterMensagemErro(erroSalvamento));
    } finally {
      setSalvando(false);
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
    const confirmar = window.confirm(
      `Excluir "${material.nome}"?`
    );

    if (!confirmar) {
      return;
    }

    try {
      await excluirMaterial(material.id);

      setMateriais((anteriores) =>
        anteriores.filter(
          (item) => item.id !== material.id
        )
      );
    } catch (erroExclusao) {
      setErro(obterMensagemErro(erroExclusao));
    }
  }

  function limparFormulario() {
    setNome("");
    setCategoriaLink("personalizado");
    setMateria("");
    setModulo("");
    setAssunto("");
    setAulaDestino("");
    setObservacao("");
    setUrl("");
    setArquivo(null);

    const input = document.getElementById(
      "material-arquivo"
    ) as HTMLInputElement | null;

    if (input) {
      input.value = "";
    }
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

      {mensagem && (
        <div className="materiais-mensagem materiais-sucesso">
          {mensagem}
        </div>
      )}

      <div className="materiais-grid">
        <div className="materiais-cadastro">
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
                  placeholder="Ex.: Resumo Governo de Nassau"
                />
              )}
            </Campo>

            <Campo label="Matéria">
              <select
                value={materia}
                onChange={(evento) =>
                  alterarMateria(evento.target.value)
                }
              >
                <option value="">
                  Selecione a matéria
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
            </Campo>

            <Campo label="Módulo">
              <select value={moduloUnico} disabled>
                <option value={moduloUnico}>{moduloUnico || "Selecione primeiro a matéria"}</option>
              </select>
            </Campo>

            <Campo label="Assunto">
              <select value={grupoAtual?.titulo ?? ""} onChange={evento => { setAssunto(evento.target.value); setAulaDestino(""); }} disabled={!materia}>
                <option value="">Selecione o assunto</option>
                {assuntosDisponiveis.map(item => <option key={item.chave} value={item.titulo}>{item.titulo}</option>)}
              </select>
              <input value={assunto} onChange={evento => { setAssunto(evento.target.value); setAulaDestino(""); }} placeholder="Ou digite um assunto" />
            </Campo>

            <Campo label="Destino do material">
              <select value={aulaDestino} onChange={evento => setAulaDestino(evento.target.value)} disabled={!grupoAtual}>
                <option value="">Assunto inteiro</option>
                {aulasDisponiveis.map((item, i) => <option key={item.chave} value={item.chave}>{i + 1} · {item.nome}</option>)}
              </select>
            </Campo>

            {modo === "arquivo" ? (
              <Campo label="Arquivo">
                <input
                  id="material-arquivo"
                  type="file"
                  accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg,.webp"
                  onChange={(evento) =>
                    setArquivo(
                      evento.target.files?.[0] ?? null
                    )
                  }
                />

                {arquivo && (
                  <small>
                    {arquivo.name} —{" "}
                    {formatarTamanho(arquivo.size)}
                  </small>
                )}
              </Campo>
            ) : (
              <Campo label="Endereço do link">
                <input
                  value={url}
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

          <button
            type="button"
            className="materiais-salvar"
            onClick={adicionarMaterial}
            disabled={salvando}
          >
            {salvando
              ? "Salvando..."
              : "+ Adicionar material"}
          </button>
        </div>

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

                                      <span>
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
