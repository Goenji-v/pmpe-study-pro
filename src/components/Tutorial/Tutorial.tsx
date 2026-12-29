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

function medir(alvo: HTMLElement, cartao: HTMLElement) {
  const {top, bottom, left, right} = alvo.getBoundingClientRect();
  const altura = window.innerHeight;
  const largura = window.innerWidth;
  const abaixo = altura - bottom >= top;
  const limite = cartao.offsetHeight + 30;
  const x = Math.max(4, left - 4);
  const w = Math.min(largura - 4, right + 4) - x;
  const espacoLateral = cartao.offsetWidth + 32;
  if (Math.max(altura - bottom, top) < limite && Math.max(left, largura - right) >= espacoLateral) {
    const y = Math.max(4, top - 4);
    const h = Math.min(altura - 4, bottom + 4) - y;
    if (h <= 0) return null;
    return {
      caixa: {top: y, left: x, width: w, height: h},
      posicao: {
        top: (altura - cartao.offsetHeight) / 2,
        left: left >= espacoLateral ? x - cartao.offsetWidth - 14 : x + w + 14,
      },
    };
  }
  // Em paisagem, reserve espaço para o texto mesmo se o quadro for maior que a tela.
  const y = Math.max(4, top - 4, abaixo ? 0 : limite);
  const fim = Math.min(altura - 4, bottom + 4, abaixo ? altura - limite : altura);
  const caixa = {top: y, left: x, width: w, height: fim - y};
  const posicao = {
    top: abaixo ? fim + 14 : y - cartao.offsetHeight - 14,
    left: Math.max(12, Math.min(largura - cartao.offsetWidth - 12, (left + right - cartao.offsetWidth) / 2)),
  };
  return caixa.height > 0 && caixa.width > 0 ? { caixa, posicao } : null;
}

function Destaque({ caixa }: { caixa: Caixa }) {
  const {left, top, width, height} = caixa;
  return <>
    <div className="guia-nevoa" style={{bottom: "auto", height: top}} />
    <div className="guia-nevoa" style={{top: top + height}} />
    <div className="guia-nevoa" style={{top, height, width: left}} />
    <div className="guia-nevoa" style={{top, height, left: left + width}} />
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
  const vaiSairDaOrigem = modo === "geral" && temFormulario && destino === origem.pathname &&
    !ultimo && passos[indice + 1].rota !== destino;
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
      alvo.scrollIntoView({block: "center", inline: "nearest", behavior: "instant"});
      const r = alvo.getBoundingClientRect();
      if (Math.max(r.top, innerHeight - r.bottom) < painel.offsetHeight + 30 &&
          Math.max(r.left, innerWidth - r.right) < painel.offsetWidth + 32) {
        // Reserve a parte superior para a explicação em janelas baixas.
        window.scrollBy({top: (r.top + r.bottom - innerHeight - painel.offsetHeight - 24) / 2, behavior: "instant"});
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
  }, [modo, atual.alvo, aguardando]);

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
    {foco ? <Destaque caixa={foco.caixa} /> : <div className="guia-nevoa" />}
    <div ref={cartao} tabIndex={-1} className="guia-cartao" style={foco?.posicao}>
      {!modo && <img src="/assets/study-pro-sp-v8.svg" alt="" width="72" />}
      <div aria-live="polite" aria-atomic="true">
        {modo ? <>
          <small className="guia-etapa"><span>{atual.area}</span><span>Passo {indice + 1} de {passos.length}</span></small>
          <progress aria-label="Progresso do tutorial" value={indice + 1} max={passos.length} />
        </> : <small>Primeiro acesso</small>}
        <h2 id="guia-titulo">{!modo ? "Boas-vindas ao Study Pro!" : aguardando ? "Abrindo seção…" : atual.titulo}</h2>
        <p id="guia-texto">{!modo ? "Quer fazer um tutorial rápido? Vamos mostrar como começar uma aula, acompanhar suas horas e revisar. Você pode rever o guia em Configurações → Tutorial."
          : aguardando ? "" : atual.texto}</p>
        {vaiSairDaOrigem && !aguardando && (
          <p className="guia-aviso">O próximo passo abre outra tela. Se tiver alterações por salvar, pule o tutorial antes de continuar.</p>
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
