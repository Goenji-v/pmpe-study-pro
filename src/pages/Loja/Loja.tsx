import { semanaEstudo } from "../../utils/semanaEstudo";
import "../../styles/moldurasNivel.css";
import { classeFundoPerfil } from "../../services/fundosPerfil";
import "../Perfil/FundosPerfil.css";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import "./Loja.css";

import { IconeEstudo, iconesEstudo } from "../../components/StudyProIcons/IconeEstudo";
import { useApp } from "../../context/AppContext";
import { useToast } from "../../context/ToastContext";
import {
  obterEstadoEconomia,
  type ConfiguracoesComEconomia,
} from "../../services/economiaGamificacao";
import {
  CATALOGO_LOJA, disponivelNaLoja,
  comprarItemLoja,
  desequiparTipoLoja,
  encontrarItemLoja,
  equiparItemLoja,
  itemEstaEquipado,
  itensDoInventario,
  type ItemLoja,
  type TipoItemLoja,
} from "../../services/lojaGamificacao";

type Aba = "loja" | "inventario";
type Filtro = "todos" | TipoItemLoja;
type TemaBasico = "azul" | "escuro" | "claro";

const FILTROS: Array<{ id: Filtro; nome: string }> = [
  { id: "todos", nome: "Todos" },
  { id: "moldura", nome: "Molduras" },
  { id: "tema", nome: "Temas" },
  { id: "fundo-perfil", nome: "Fundos de perfil" },
  { id: "icone", nome: "Cores dos ícones" },
];

export default function Loja() {
  const navigate = useNavigate();
  const { configuracoes, setConfiguracoes } = useApp();
  const { showToast } = useToast();
  const [aba, setAba] = useState<Aba>("loja");
  const [filtro, setFiltro] = useState<Filtro>("todos");

  const economia = useMemo(() => obterEstadoEconomia(configuracoes), [configuracoes]);
  const inventario = useMemo(() => itensDoInventario(economia), [economia]);

  const itensVisiveis = useMemo(() => {
    const origem = aba === "loja" ? CATALOGO_LOJA.filter((item) => disponivelNaLoja(item)) : inventario;
    if (filtro === "todos") return origem;
    return origem.filter((item) => item.tipo === filtro);
  }, [aba, filtro, inventario]);

  const moldura = encontrarItemLoja(economia.molduraEquipada);
  const tema = encontrarItemLoja(economia.temaEquipado);
  const corIcones = encontrarItemLoja(economia.iconeEquipado);
  const configTema = configuracoes as typeof configuracoes & { temaBasico?: TemaBasico };
  const temaBasico: TemaBasico =
    configTema.temaBasico ?? (configuracoes.tema === "claro" ? "claro" : "azul");

  function salvarEconomia(proximaEconomia: ReturnType<typeof obterEstadoEconomia>) {
    setConfiguracoes((atuais) => ({
      ...atuais,
      economia: proximaEconomia,
    }) as ConfiguracoesComEconomia);
  }

  function comprar(item: ItemLoja) {
    const resultado = comprarItemLoja(economia, item.id);
    if (resultado.erro) {
      showToast(resultado.erro, resultado.estado.moedas < item.preco ? "warning" : "info");
      return;
    }

    salvarEconomia(resultado.estado);
    showToast(`${item.nome} foi adicionado ao seu inventário.`);
  }

  function equipar(item: ItemLoja) {
    if (itemEstaEquipado(economia, item)) {
      salvarEconomia(desequiparTipoLoja(economia, item.tipo));
      showToast(`${item.nome} foi desequipado.`, "info");
      return;
    }

    const resultado = equiparItemLoja(economia, item.id);
    if (resultado.erro) {
      showToast(resultado.erro, "warning");
      return;
    }

    salvarEconomia(resultado.estado);
    showToast(`${item.nome} equipado.`);
  }

  return (
    <div className="loja-page">
      <section className="loja-hero">
        <div>
          <span className="loja-kicker">ECONOMIA STUDY PRO</span>
          <h1>Loja & Inventário</h1>
          <p>
            Estude, acumule moedas e desbloqueie visuais especiais para o Study Pro.
            O branco é grátis. Cada cor comprada vale para o conjunto inteiro de ícones.
          </p>
        </div>

        <div className="loja-saldo" aria-label={`${economia.moedas} moedas disponíveis`}>
          <span>🪙</span>
          <div>
            <strong>{economia.moedas}</strong>
            <small>moedas disponíveis</small>
          </div>
        </div>
      </section>

      <section className="loja-equipados" aria-label="Personalização equipada">
        <button type="button" className="loja-equipado-item" onClick={() => navigate("/conquistas")}>
          <span>Título</span>
          <strong>🏆 Desbloqueado em Conquistas</strong>
        </button>
        <ResumoEquipado rotulo="Fundo do perfil" item={encontrarItemLoja(economia.fundoPerfilEquipado)} fallback="Fundo padrão" />
        <ResumoEquipado rotulo="Moldura" item={moldura} fallback="Moldura padrão" />
        <ResumoEquipado rotulo="Tema" item={tema} fallback={`Grátis: ${nomeTemaBasico(temaBasico)}`} />
        <ResumoEquipado rotulo="Cores dos ícones" item={corIcones} fallback="⚪ Branco" />
      </section>

      <div className="loja-controles">
        <div className="loja-tabs" role="tablist" aria-label="Loja e inventário">
          <button
            type="button"
            className={aba === "loja" ? "loja-tab loja-tab-ativa" : "loja-tab"}
            onClick={() => setAba("loja")}
          >
            🛍️ Loja
          </button>
          <button
            type="button"
            className={aba === "inventario" ? "loja-tab loja-tab-ativa" : "loja-tab"}
            onClick={() => setAba("inventario")}
          >
            🎒 Inventário <span>{inventario.length}</span>
          </button>
        </div>

        <div className="loja-filtros" aria-label="Filtrar itens">
          {FILTROS.map((opcao) => (
            <button
              type="button"
              key={opcao.id}
              className={filtro === opcao.id ? "ativo" : ""}
              onClick={() => setFiltro(opcao.id)}
            >
              {opcao.nome}
            </button>
          ))}
        </div>
      </div>

      {itensVisiveis.length > 0 ? (
        <section className="loja-grid">
          {itensVisiveis.map((item) => {
            const possui = (economia.inventario ?? []).includes(item.id);
            const equipado = itemEstaEquipado(economia, item);
            const saldoInsuficiente = economia.moedas < item.preco;

            return (
              <article
                key={item.id}
                className={`loja-card raridade-${item.raridade} ${equipado ? "loja-card-equipado" : ""}`}
              >
                <div className="loja-card-topo">
                  <span className="loja-card-icone" aria-hidden="true">{item.icone}</span>
                  <span className={`loja-raridade raridade-${item.raridade}`}>{nomeRaridade(item.raridade)}</span>
                </div>

                <div className="loja-card-corpo">
                  <small>{nomeTipo(item.tipo)}</small>
                  <h2>{item.nome}</h2>
                  {item.rodada!==undefined && <strong className="loja-oferta">
                    {possui?"Edição semanal · permanente":"Disponível até "+semanaEstudo().domingo.toLocaleDateString("pt-BR")+" · sua para sempre"}
                  </strong>}
                  <p>{item.descricao}</p>
                  <PreviewItem item={item} />
                </div>

                <div className="loja-card-rodape">
                  {item.conquistaId && !possui ? <button type="button" className="loja-botao-secundario" onClick={() => navigate("/conquistas")}>Desbloquear em Conquistas</button> : aba === "loja" && !possui ? (
                    <>
                      <div className="loja-preco">
                        <span>🪙</span>
                        <strong>{item.preco}</strong>
                      </div>
                      <button
                        type="button"
                        className="loja-botao-primario"
                        onClick={() => comprar(item)}
                        disabled={saldoInsuficiente}
                        title={saldoInsuficiente ? `Faltam ${item.preco - economia.moedas} moedas` : undefined}
                      >
                        {saldoInsuficiente ? `Faltam ${item.preco - economia.moedas}` : "Comprar"}
                      </button>
                    </>
                  ) : (
                    <>
                      <div className="loja-posse">
                        {equipado && item.id === "icones-prata-tatica" ? "✓ Branco padrão · Grátis" : equipado ? "✓ Equipado" : possui ? "✓ No inventário" : ""}
                      </div>
                      {possui && !(equipado && item.id === "icones-prata-tatica") && (
                        <button
                          type="button"
                          className={equipado ? "loja-botao-secundario" : "loja-botao-primario"}
                          onClick={() => equipar(item)}
                        >
                          {equipado ? "Desequipar" : "Equipar"}
                        </button>
                      )}
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      ) : (
        <section className="loja-vazio">
          <div>🎒</div>
          <h2>{aba === "loja" ? "Nenhum item disponível nesta categoria." : "Seu inventário ainda não tem itens desta categoria."}</h2>
          <p>{aba === "inventario" ? "Volte para a Loja, acumule moedas estudando e escolha sua primeira personalização." : "Novos itens serão adicionados futuramente."}</p>
          {aba === "inventario" && <button type="button" className="loja-botao-primario" onClick={() => setAba("loja")}>Ver Loja</button>}
        </section>
      )}

      <section className="loja-regra">
        <strong>Como funciona</strong>
        <p>
          Temas, molduras e cores dos ícones são comprados uma única vez e ficam permanentemente no inventário.
          Ao equipar uma cor de ícones, todos os ícones personalizados do Study Pro passam a usar aquela paleta.
        </p>
      </section>
    </div>
  );
}

function ResumoEquipado({ rotulo, item, fallback }: { rotulo: string; item?: ItemLoja; fallback: string }) {
  return <div className="loja-equipado-item"><span>{rotulo}</span><strong>{item ? `${item.icone} ${item.nome}` : fallback}</strong></div>;
}

function PreviewItem({ item }: { item: ItemLoja }) {
  if (item.tipo === "fundo-perfil") return <div className={`loja-preview-fundo ${classeFundoPerfil(item.id)}`}><i /><span>Seu perfil</span></div>;
  if (item.tipo === "moldura") {
    return <div className={`loja-preview loja-preview-moldura moldura-${item.valorVisual}`}><span>Nível 4</span><strong>808 XP</strong></div>;
  }

  if (item.tipo === "icone") {
    return (
      <div className="loja-preview loja-preview-icones" data-study-icon-theme={item.valorVisual}
        role="img" aria-label={`Ícones de YouTube, curso, questões, PDFs, aula e links em ${item.nome}`}>
        {iconesEstudo.map(tipo => <IconeEstudo key={tipo} tipo={tipo} />)}
      </div>
    );
  }

  return <div className={`loja-preview loja-preview-tema tema-${item.valorVisual}`}><i /><span>Prévia do tema</span></div>;
}

function nomeTemaBasico(tema: TemaBasico) {
  if (tema === "claro") return "Claro / branco";
  if (tema === "escuro") return "Escuro / preto";
  return "Azul padrão";
}

function nomeTipo(tipo: TipoItemLoja) {
  if (tipo === "fundo-perfil") return "FUNDO DO PERFIL";
  if (tipo === "moldura") return "MOLDURA";
  if (tipo === "icone") return "CORES DOS ÍCONES";
  return "TEMA";
}

function nomeRaridade(raridade: ItemLoja["raridade"]) {
  if (raridade === "lendario") return "Lendário";
  if (raridade === "epico") return "Épico";
  if (raridade === "raro") return "Raro";
  return "Comum";
}
