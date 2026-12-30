import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { guiaCompleto, guiaDaPagina, guiaDesde } from "./passos";
import type { Modo } from "./useAbrirTutorial";
import "./Tutorial.css";

type Props = { modo: Modo | null; escolher: (modo: Modo | null) => void };
type Caixa = { top: number; height: number; left: number; width: number };

function visivel(seletor: string) {
  return Array.from(document.querySelectorAll<HTMLElement>(seletor)).find(el =>
    el.offsetHeight > 0 && el.offsetWidth > 0 && getComputedStyle(el).visibility === "visible");
}

function itemDoMenu() {
  return visivel(".sidebar-mobile-toggle") ?? visivel('#sidebar-principal .sidebar-link[aria-current="page"]')
    ?? visivel(".sidebar-grupo-ativo .sidebar-grupo-botao") ?? visivel(".user-profile-trigger");
}

function medir(alvo: HTMLElement, cartao: HTMLElement) {
  const item = itemDoMenu();
  const menu = item?.getBoundingClientRect();
  const lateral = item?.closest("#sidebar-principal");
  const topo = menu && !lateral ? menu.bottom + 4 : 0;
  const inicio = lateral ? lateral.getBoundingClientRect().right : 0;
  const foco = medirConteudo(alvo, cartao, topo, inicio);
  if (!foco) return null;
  return { ...foco, menu: menu && {top: menu.top, left: menu.left, width: menu.width, height: menu.height} };
}

function medirConteudo(alvo: HTMLElement, cartao: HTMLElement, topo: number, inicio: number) {
  const {top, bottom, left, right} = alvo.getBoundingClientRect();
  const altura = window.innerHeight;
  const largura = window.innerWidth;
  const abaixo = altura - bottom >= top - topo;
  const limite = cartao.offsetHeight + 30;
  const x = Math.max(4, left - 4);
  const w = Math.min(largura - 4, right + 4) - x;
  const espacoLateral = cartao.offsetWidth + 32;
  if (Math.max(altura - bottom, top - topo) < limite && Math.max(left - inicio, largura - right) >= espacoLateral) {
    const y = Math.max(4, top - 4);
    const h = Math.min(altura - 4, bottom + 4) - y;
    if (h <= 0) return null;
    return {
      caixa: {top: y, left: x, width: w, height: h},
      posicao: {
        top: (altura + topo - cartao.offsetHeight) / 2,
        left: left - inicio >= espacoLateral ? x - cartao.offsetWidth - 14 : x + w + 14,
      },
    };
  }
  // Em paisagem, reserve espaço para o texto mesmo se o quadro for maior que a tela.
  const y = Math.max(4, top - 4, abaixo ? 0 : limite + topo);
  const fim = Math.min(altura - 4, bottom + 4, abaixo ? altura - limite : altura);
  const caixa = {top: y, left: x, width: w, height: fim - y};
  const posicao = {
    top: abaixo ? fim + 14 : y - cartao.offsetHeight - 14,
    left: Math.max(inicio + 12, Math.min(largura - cartao.offsetWidth - 12, (left + right - cartao.offsetWidth) / 2)),
  };
  return caixa.height > 0 && caixa.width > 0 ? { caixa, posicao } : null;
}

// Recorte o conteúdo e o item de navegação sem desfocar nenhum dos dois.
function recortar(r: Caixa, furo: Caixa) {
  const x = Math.max(r.left, furo.left);
  const y = Math.max(r.top, furo.top);
  const fimX = Math.min(r.left + r.width, furo.left + furo.width);
  const fimY = Math.min(r.top + r.height, furo.top + furo.height);
  if (fimX <= x || fimY <= y) return [r];
  return [
    { ...r, height: y - r.top },
    { ...r, top: fimY, height: r.top + r.height - fimY },
    { top: y, height: fimY - y, left: r.left, width: x - r.left },
    { top: y, height: fimY - y, left: fimX, width: r.left + r.width - fimX },
  ].filter(faixa => faixa.width > 0 && faixa.height > 0);
}

function Destaque({ caixa, menu }: { caixa: Caixa; menu?: Caixa }) {
  const faixas = recortar({left: 0, top: 0, width: innerWidth, height: innerHeight}, caixa);
  const nevoa = menu ? faixas.flatMap(faixa => recortar(faixa, menu)) : faixas;
  return <>
    {nevoa.map((faixa, i) => <div key={i} className="guia-nevoa" style={faixa} />)}
    {menu && <div className="guia-menu" style={menu} />}
    <div className="guia-moldura" style={caixa} />
  </>;
}

export default function Tutorial({ modo, escolher }: Props) {
  const local = useLocation();
  const { pathname } = local;
  const navegar = useNavigate();
  const dialogo = useRef<HTMLDialogElement>(null);
  const cartao = useRef<HTMLDivElement>(null);
  const [indice, definirIndice] = useState(0);
  const [origem] = useState(() => ({ ...local, hash: window.location.hash }));
  const [temFormulario] = useState(() => Boolean(visivel("main input, main textarea, main select")));
  const [foco, definirFoco] = useState<ReturnType<typeof medir>>(null);
  const [passos] = useState(() => {
    if (modo === "completo" || !modo) return guiaCompleto;
    const locais = guiaDaPagina(origem.pathname, alvo => Boolean(visivel(alvo)));
    return guiaDesde(origem.pathname, locais, modo === "pagina");
  });
  const atual = passos[indice];
  const destino = atual.rota;
  const ultimo = indice === passos.length - 1;
  const proximo = passos[indice + 1];
  const mudaTela = proximo && proximo.rota !== destino;
  const vaiSairDaOrigem = modo === "geral" && temFormulario && destino === origem.pathname &&
    mudaTela;
  const aguardando = Boolean(modo) && pathname !== destino;

  useEffect(() => {
    if (!aguardando) return;
    if (destino === origem.pathname && modo === "geral") {
      navegar(origem, { replace: true, state: origem.state });
    } else navegar(destino, { replace: true });
  }, [aguardando, destino, navegar, origem, modo]);

  useLayoutEffect(() => {
    const el = dialogo.current!;
    el.showModal();
    return () => el.close();
  }, []);

  useEffect(() => {
    const sair = () => escolher(null);
    window.addEventListener("popstate", sair);
    return () => window.removeEventListener("popstate", sair);
  }, [escolher]);

  useLayoutEffect(() => {
    definirFoco(null);
    const painel = cartao.current!;
    painel.scrollTop = 0;
    painel.focus({preventScroll: true});
    if (!modo || aguardando) return;
    const alvo = visivel(atual.alvo) ?? visivel("main h1, main h2") ?? visivel(".ajuda-pagina");
    if (!alvo) return;
    const medirAgora = () => definirFoco(medir(alvo, painel));
    function posicionar() {
      if (!alvo) return;
      const item = itemDoMenu();
      item?.scrollIntoView({block: "nearest", inline: "nearest", behavior: "instant"});
      alvo.scrollIntoView({block: "center", inline: "nearest", behavior: "instant"});
      const r = alvo.getBoundingClientRect();
      const topo = item?.matches(".sidebar-mobile-toggle") ? item.getBoundingClientRect().bottom + 4 : 0;
      const inicio = item?.closest("#sidebar-principal")?.getBoundingClientRect().right ?? 0;
      if (Math.max(r.top - topo, innerHeight - r.bottom) < painel.offsetHeight + 30 &&
          Math.max(r.left - inicio, innerWidth - r.right) < painel.offsetWidth + 32) {
        // Perto do início da página pode faltar rolagem para encaixar o cartão acima.
        const espaco = painel.offsetHeight + 32;
        const acima = r.top + window.scrollY >= topo + espaco;
        const centro = (innerHeight + topo + (acima ? espaco : -espaco)) / 2;
        window.scrollBy({top: (r.top + r.bottom) / 2 - centro, behavior: "instant"});
      }
      medirAgora();
    }
    posicionar();
    const observador = new ResizeObserver(posicionar);
    observador.observe(alvo);
    observador.observe(painel);
    observador.observe(document.body);
    window.addEventListener("resize", posicionar);
    window.addEventListener("scroll", medirAgora, true);
    return () => {
      observador.disconnect();
      window.removeEventListener("resize", posicionar);
      window.removeEventListener("scroll", medirAgora, true);
    };
  }, [modo, atual.alvo, destino, aguardando]);

  function fechar() {
    escolher(null);
    if (modo === "geral" && pathname !== origem.pathname) {
      navegar(origem, { replace: true, state: origem.state });
    }
  }

  function avancar() {
    if (!modo) {
      escolher("completo");
    } else if (ultimo) {
      fechar();
      if (modo === "completo") navegar("/", { replace: true });
    } else definirIndice(indice + 1);
  }

  return <dialog ref={dialogo} className="guia-study" aria-labelledby="guia-titulo" aria-describedby="guia-texto"
    onCancel={evento => { evento.preventDefault(); fechar(); }}>
    {foco ? <Destaque caixa={foco.caixa} menu={foco.menu} /> : <div className="guia-nevoa" />}
    <div ref={cartao} tabIndex={-1} className="guia-cartao" style={foco?.posicao}>
      {!modo && <img src="/assets/study-pro-sp-v8.svg" alt="" width="72" />}
      <div aria-live="polite" aria-atomic="true">
        {modo ? <>
          <small className="guia-etapa"><span>{atual.caminho}</span><span>Passo {indice + 1} de {passos.length}</span></small>
          <progress aria-label="Progresso do tutorial" value={indice + 1} max={passos.length} />
        </> : <small>Primeiro acesso</small>}
        <h2 id="guia-titulo">{!modo ? "Boas-vindas ao Study Pro!" : aguardando ? `Abrindo ${atual.caminho}…` : atual.titulo}</h2>
        <p id="guia-texto">{!modo ? "Quer fazer um tutorial rápido? Vamos mostrar como começar uma aula, acompanhar suas horas e revisar. Você pode rever o guia em Configurações → Tutorial."
          : aguardando ? "" : atual.texto}</p>
        {modo && mudaTela && !aguardando && <p className="guia-destino">A seguir → <strong>{proximo.caminho}</strong></p>}
        {vaiSairDaOrigem && !aguardando && (
          <p className="guia-aviso">Se tiver alterações por salvar, pule o tutorial antes de continuar.</p>
        )}
      </div>
      <div className="guia-botoes">
        {modo && indice > 0 && <button type="button" disabled={aguardando} onClick={() => definirIndice(indice - 1)}>Voltar</button>}
        <button type="button" className="guia-avancar" disabled={aguardando} onClick={avancar}>
          {!modo ? "Quero o tutorial" : ultimo ? "Concluir" : "Próximo"}
        </button>
      </div>
      <button type="button" className="guia-pular" onClick={fechar}>
        {modo ? "Pular tutorial" : "Já sei usar o Study Pro"}
      </button>
    </div>
  </dialog>;
}
