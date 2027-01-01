import { apoioDoGrupo } from "../../utils/bibliotecaHistorica";
import { buscarReferencias } from "../../utils/distribuirMateriais";
import { useApp } from "../../context/AppContext";
import {
  useEffect, useMemo,
  useRef,
  useState,
} from "react";

import "./MateriaisDoAssunto.css";

import {
  abrirMaterial,
  listarMateriais,
  type MaterialEstudo,
} from "../../services/materiaisService";
import type { MaterialAssunto } from "../../types";
import { abrirPdfInterno, ehLinkPdf } from "../../services/leitorMaterial";
import { listarMateriaisDaEstrutura } from "../../utils/materiaisDoConteudo";
import { separarMateriaisPorUso } from "../../utils/materiaisLinks";
import { agruparMateriaisDaDisciplina, materialPertenceAMateria } from "../../utils/correspondenciaMateriais";

type AtalhosMateriais = {
  aula?: string;
  questoes?: string;
};

type Props = {
  aulasEmRevisao?: readonly {url?:string}[];
  materia: string;
  materiaId?: string;
  modulo?: string;
  moduloId?: string;
  assunto: string;
  assuntoId?: string;
  assuntoIdsLegados?: readonly string[];
  assuntoNomesAlternativos?: readonly string[];
  identidadeConteudoId?: string;
  materiaIdsLegados?: readonly string[];
  materiaisDoConteudo?: readonly MaterialAssunto[];
  pdfDoConteudo?: string;
  onAtalhosCarregados?: (atalhos: AtalhosMateriais) => void;
};

export default function MateriaisDoAssunto({
  aulasEmRevisao = [],
  materia,
  materiaId,
  modulo,
  moduloId,
  assunto,
  assuntoId,
  assuntoIdsLegados,
  assuntoNomesAlternativos,
  identidadeConteudoId,
  materiaIdsLegados,
  materiaisDoConteudo,
  pdfDoConteudo,
  onAtalhosCarregados,
}: Props) {
  const {configuracoes,materias} = useApp();
  const referencias=useMemo(()=>buscarReferencias(materias,configuracoes.associacoesConteudo,
    materiaId,assuntoId,assuntoIdsLegados),[materias,configuracoes.associacoesConteudo,materiaId,assuntoId,assuntoIdsLegados]);
  const [compartilhados, setCompartilhados] = useState<MaterialEstudo[]>([]);
  const [extras,setExtras]=useState<MaterialEstudo[]>([]);
  const [
    materiais,
    setMateriais,
  ] = useState<MaterialEstudo[]>([]);

  const [
    carregando,
    setCarregando,
  ] = useState(false);

  const [erro, setErro] =
    useState("");
  const geracaoRequisicao = useRef(0);

  // carregar usa somente os três campos abaixo; o callback apenas devolve
  // os atalhos encontrados para a Central de Estudos.
  /* oxlint-disable react-hooks/exhaustive-deps */
  useEffect(() => {
    void carregar();
    return () => { geracaoRequisicao.current += 1; };
  }, [materia, materiaId, modulo, moduloId, assunto, assuntoId, assuntoIdsLegados,assuntoNomesAlternativos,identidadeConteudoId,materiaIdsLegados, configuracoes.lixeira, referencias]);
  /* oxlint-enable react-hooks/exhaustive-deps */

  async function carregar() {
    const geracao = ++geracaoRequisicao.current;
    setExtras([]);
    setCompartilhados([]);
    if (!materia.trim()) {
      setMateriais([]);
      setErro("");
      onAtalhosCarregados?.({});
      return;
    }

    try {
      setCarregando(true);
      setMateriais([]);
      setErro("");

      const todos = (await listarMateriais()).filter(m=>!configuracoes.lixeira?.some(i=>i.tipo==="Material" && i.dado.id===m.id));
      if (geracao !== geracaoRequisicao.current) return;
      if (!assunto.trim()) {
        // Somente a matéria foi selecionada: mostrar todo conteúdo dela,
        // sem atribuir links ou arquivos a um assunto não escolhido.
        setMateriais(todos.filter((material) =>
          materialPertenceAMateria(material, { materia, materiaId,materiaIdsLegados })
        ));
        onAtalhosCarregados?.({});
        return;
      }

      // Com assunto selecionado, exibir somente vínculos confirmados.
      // Materiais dos demais assuntos permanecem intactos no cadastro.
      const referencia = {
          materia, materiaId, modulo, moduloId,
          assunto, assuntoId, assuntoIdsLegados,
          assuntoNomesAlternativos,identidadeConteudoId,materiaIdsLegados,
      };
      const { vinculados: lista } = agruparMateriaisDaDisciplina(todos, referencia);
      // O cadastro coletivo fica disponível para consulta, sem virar atalho de uma aula específica.
      const diretos = new Set(lista.map(m => m.id));
      setCompartilhados(todos.filter(m => !diretos.has(m.id) && !referencias.nuvem.has(m.id) &&
        apoioDoGrupo(m, referencia)));
      setMateriais(lista);
      setExtras(todos.filter(m=>referencias.nuvem.has(m.id) && !lista.some(l=>l.id===m.id)));

      const separados =
        separarMateriaisPorUso(lista);

      onAtalhosCarregados?.({
        aula:
          separados.aula?.url,
        questoes:
          separados.questoes?.url,
      });
    } catch (erroCarregamento) {
      if (geracao !== geracaoRequisicao.current) return;
      onAtalhosCarregados?.({});
      setErro(
        erroCarregamento instanceof Error
          ? erroCarregamento.message
          : "Não foi possível carregar os materiais."
      );
    } finally {
      if (geracao === geracaoRequisicao.current) setCarregando(false);
    }
  }

  async function abrir(
    material: MaterialEstudo
  ) {
    try {
      setErro("");

      await abrirMaterial(
        material
      );
    } catch (erroAbertura) {
      setErro(
        erroAbertura instanceof Error
          ? erroAbertura.message
          : "Não foi possível abrir o material."
      );
    }
  }

  if (!materia.trim()) {
    return null;
  }

  const apoioDaRevisao = aulasEmRevisao.length > 1;
  const assuntoSelecionado = Boolean(assunto.trim());
  const materiaisComuns = assuntoSelecionado
    ? [...materiais, ...extras, ...compartilhados]
    : materiais;
  const materiaisCurso = assuntoSelecionado
    ? listarMateriaisDaEstrutura({
        materiais: [...(materiaisDoConteudo??[]),...referencias.links],
        pdf: pdfDoConteudo,
      }).filter(item => !materiais.some(material => material.url === item.url) &&
        (!apoioDaRevisao || !item.url || !aulasEmRevisao.some(aula => aula.url === item.url)))
    : [];

  // Se não houver arquivo correspondente, indicar isso no próprio assunto,
  // em vez de exibir arquivos de Ortografia ou de outros temas.
  return (
    <section className="materiais-assunto-box" data-apoio={apoioDaRevisao || undefined}>
      <div className="materiais-assunto-topo">
        <div>
          <span>
            {apoioDaRevisao ? "MATERIAIS DE APOIO" : assuntoSelecionado ? "MATERIAIS VINCULADOS" : "MATERIAIS DA MATÉRIA"}
          </span>

          {!apoioDaRevisao && <h3>
            {materia}
            {assuntoSelecionado && (
              <>
                {modulo ? ` → ${modulo}` : ""}
                {" → "}
                {assunto}
              </>
            )}
          </h3>}
        </div>

        <button
          type="button"
          onClick={carregar}
          disabled={carregando}
        >
          Atualizar
        </button>
      </div>

      {erro && (
        <div className="materiais-assunto-erro">
          {erro}
        </div>
      )}

      {carregando ? (
        <div className="materiais-assunto-vazio">
          Carregando materiais...
        </div>
      ) : materiaisComuns.length === 0 ? (
        !erro && materiaisCurso.length === 0 && (
          <div className="materiais-assunto-vazio">
            {apoioDaRevisao ? "Nenhum arquivo extra neste assunto." : assuntoSelecionado
              ? "Nenhum PDF, imagem, documento ou link extra foi vinculado diretamente a este assunto."
              : "Nenhum material cadastrado nesta matéria."}
          </div>
        )
      ) : (
        <div className="materiais-assunto-lista">
          {materiaisComuns.map(
            (material) => (
              <article
                key={material.id}
                className="materiais-assunto-card"
              >
                <div className="materiais-assunto-icone">
                  {iconeMaterial(
                    material
                  )}
                </div>

                <div className="materiais-assunto-info">
                  <strong>
                    {material.nome}
                  </strong>

                  <span>
                    {material.tipo ===
                    "arquivo"
                      ? material.nomeArquivo ||
                        "Arquivo"
                      : material.url}
                  </span>

                  {compartilhados.includes(material) && (
                    <p>Material compartilhado · {material.assunto}</p>
                  )}
                  {material.observacao && (
                    <p>
                      {
                        material.observacao
                      }
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    abrir(material)
                  }
                >
                  Abrir
                </button>
              </article>
            )
          )}
        </div>
      )}

      {materiaisCurso.length > 0 && (
        <div className="materiais-assunto-curso">
          <h4>PDFs e links do conteúdo</h4>
          <div className="materiais-assunto-lista">
            {materiaisCurso.map((material) => (
              <article className="materiais-assunto-card" key={material.id}>
                <div className="materiais-assunto-icone">{material.tipo === "pdf" ? "📕" : "🔗"}</div>
                <div className="materiais-assunto-info">
                  <strong>{material.nome}</strong>
                  <span>Material já associado ao conteúdo do curso</span>
                </div>
                <button type="button" onClick={() => {
                  if (material.tipo === "pdf" || ehLinkPdf(material.url)) {
                    try {
                      abrirPdfInterno({
                        id: `conteudo:${assuntoId ?? assunto}:${material.id}`,
                        nome: material.nome,
                        url: material.url,
                      });
                    } catch {
                      setErro("Não foi possível abrir este PDF.");
                    }
                  } else {
                    window.open(material.url, "_blank", "noopener,noreferrer");
                  }
                }} aria-label={`Abrir ${material.nome} do curso`}>
                  Abrir
                </button>
              </article>
            ))}
          </div>
        </div>
      )}

    </section>
  );
}

function iconeMaterial(
  material: MaterialEstudo
) {
  if (
    material.tipo === "link"
  ) {
    return "🔗";
  }

  const tipo =
    material.mimeType ?? "";

  if (
    tipo.includes("pdf")
  ) {
    return "📕";
  }

  if (
    tipo.includes("image")
  ) {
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
