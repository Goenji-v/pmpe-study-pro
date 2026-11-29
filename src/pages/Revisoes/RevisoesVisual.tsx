import { useEffect, useRef, useState } from "react";
type Icone = "loop" | "livro" | "ia" | "historico" | "check" | "mais" | "aula" | "questoes" | "pdf" | "foto" | "link" | "texto" | "pausa" | "play" | "stop" | "foco";
export function IconeRevisao({ nome, tamanho = 18 }: { nome: Icone; tamanho?: number }) {
  const desenhos = {
    loop: <path d="m17 2 4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3" />,
    livro: <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5" />,
    ia: <path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 14v5m-2.5-2.5h5" />,
    historico: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    mais: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
    aula: <path d="m8 5 11 7-11 7z" />,
    questoes: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2.5 0 1 1 3.6 2.3c-.7.4-1.1 1-1.1 2M12 17h.01" /></>,
    pdf: <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h6" />,
    foto: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="1.5" /><path d="m21 16-5-5-8 8" /></>,
    link: <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />,
    texto: <><rect x="5" y="4" width="14" height="16" rx="1" /><path d="M9 9h6M9 13h6M9 17h3" /></>,
    pausa: <path d="M8 5v14M16 5v14" />, play: <path d="m8 5 11 7-11 7z" />,
    stop: <rect x="6" y="6" width="12" height="12" rx="2" />,
    foco: <path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5" />,
  };
  return <svg className="rv-icone" width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{desenhos[nome]}</svg>;
}
export function NumeroAnimado({ valor }: { valor: number }) {
  const [exibido, setExibido] = useState(valor);
  const alvoInicial = useRef(valor);
  const executado = useRef(false);
  useEffect(() => {
    if (executado.current || alvoInicial.current !== valor || !window.matchMedia || window.matchMedia("(prefers-reduced-motion: reduce)").matches || !window.requestAnimationFrame) {
      executado.current = true;
      setExibido(valor);
      return;
    }
    let frame = 0;
    const inicio = performance.now();
    function atualizar(agora: number) {
      const p = Math.min(1, (agora - inicio) / 850);
      setExibido(Math.round(valor * (1 - Math.pow(1 - p, 3))));
      if (p < 1) frame = window.requestAnimationFrame(atualizar);
      else executado.current = true;
    }
    setExibido(0);
    frame = window.requestAnimationFrame(atualizar);
    return () => window.cancelAnimationFrame(frame);
  }, [valor]);
  return <strong aria-label={String(valor)}>{exibido}</strong>;
}
