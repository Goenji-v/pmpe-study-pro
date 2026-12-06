import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import TelaCarregamento from "./TelaCarregamento";
import "./AberturaInterface.css";

const SinalPronto = createContext<(() => void) | null>(null);

export function RotaInicialPronta() {
  const sinalizar = useContext(SinalPronto);
  useEffect(() => { sinalizar?.(); }, [sinalizar]);
  return null;
}

function imagemPronta(src: string) {
  const imagem = new Image();
  imagem.src = src;
  return imagem.decode();
}

export default function AberturaInterface({ children }: { children: ReactNode }) {
  const [rotaPronta, setRotaPronta] = useState(false);
  const [recursosProntos, setRecursosProntos] = useState(false);
  const [revelado, setRevelado] = useState(false);
  const [finalizado, setFinalizado] = useState(false);
  const sinalizar = useCallback(() => setRotaPronta(true), []);
  useEffect(() => {
    if (!rotaPronta) return;
    let ativo = true;
    let limite = 0;
    let frame1 = 0;
    let frame2 = 0;
    const recursos = Promise.allSettled([
      document.fonts.ready,
      document.fonts.load('400 16px Barlow'),
      document.fonts.load('600 16px Barlow'),
      document.fonts.load('700 18px "Saira Condensed"'),
      document.fonts.load('800 18px "Saira Condensed"'),
      ...["/assets/logo-emblema.webp", "/assets/logo-nome.webp",
        "/assets/study-pro-wordmark-v7.png", "/assets/study-pro-sp-v8.svg"].map(imagemPronta),
    ]);
    const esperaMaxima = new Promise<void>((resolve) => {
      limite = window.setTimeout(resolve, 4000);
    });
    void Promise.race([recursos, esperaMaxima]).then(() => {
      window.clearTimeout(limite);
      if (!ativo) return;
      frame1 = requestAnimationFrame(() => {
        frame2 = requestAnimationFrame(() => {
          if (ativo) setRecursosProntos(true);
        });
      });
    });
    return () => {
      ativo = false;
      window.clearTimeout(limite);
      cancelAnimationFrame(frame1);
      cancelAnimationFrame(frame2);
    };
  }, [rotaPronta]);
  useEffect(() => {
    if (rotaPronta && recursosProntos) setRevelado(true);
  }, [rotaPronta, recursosProntos]);
  useEffect(() => {
    if (!revelado) return;
    const id = window.setTimeout(() => setFinalizado(true), 350);
    return () => window.clearTimeout(id);
  }, [revelado]);
  return (
    <SinalPronto.Provider value={sinalizar}>
      <div className="sp-abertura-conteudo" inert={!revelado} aria-hidden={!revelado}>
        {children}
      </div>
      {!finalizado && <div className={revelado ? "sp-abertura-capa sp-abertura-saindo" : "sp-abertura-capa"}>
        <TelaCarregamento mensagem="Carregando seus dados..." />
      </div>}
    </SinalPronto.Provider>
  );
}
