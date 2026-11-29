import { useEffect, useRef, useState } from "react";

const VIDEO = "https://www.youtube-nocookie.com/embed/kXYiU_JCYtU?start=5&autoplay=1&controls=1&playsinline=1&rel=0&loop=1&playlist=kXYiU_JCYtU";

/** O clipe oficial permanece visível, com os controles originais.
 * A incorporação é desmontada ao sair do login ou ocultar o player. */
export default function LoginMusicaYoutube() {
  const quadro = useRef<HTMLDivElement>(null);
  const [visivel, setVisivel] = useState(false);
  const [pausado, setPausado] = useState(false);
  useEffect(() => {
    const elemento = quadro.current;
    if (!elemento) return;
    let naTela = false;
    const atualizar = () => setVisivel(naTela && document.visibilityState === "visible" && elemento.clientWidth >= 200 && elemento.clientHeight >= 200);
    if (typeof IntersectionObserver === "undefined") return;
    const observador = new IntersectionObserver(([entrada]) => {
      naTela = entrada.isIntersecting && entrada.intersectionRatio >= 0.6;
      atualizar();
    }, { threshold: [0, 0.6, 1] });
    observador.observe(elemento);
    document.addEventListener("visibilitychange", atualizar);
    return () => {
      observador.disconnect();
      document.removeEventListener("visibilitychange", atualizar);
    };
  }, []);
  return (
    <aside className="sp-login__musica" aria-label="Trilha de login experimental">
      <div className="sp-login__musica-topo">
        <span>Numb · Linkin Park</span>
        <button type="button" onClick={() => setPausado(p => !p)}>{pausado ? "Reativar" : "Desligar"}</button>
      </div>
      <div className="sp-login__musica-quadro" ref={quadro}>
        {visivel && !pausado ? <iframe
          title="Numb — Linkin Park, clipe oficial"
          src={VIDEO}
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        /> : <div className="sp-login__musica-espera">{pausado ? "Música desligada" : "Player do YouTube"}</div>}
      </div>
      <a href="https://www.youtube.com/watch?v=kXYiU_JCYtU&t=5s" target="_blank" rel="noreferrer">Assistir no YouTube</a>
    </aside>
  );
}
