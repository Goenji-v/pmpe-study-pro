import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import TelaCarregamento from "./TelaCarregamento";
import "./AberturaInterface.css";

const SinalPronto = createContext<(() => void) | null>(null);

export function RotaInicialPronta() {
  const sinalizar = useContext(SinalPronto);
  useEffect(() => { sinalizar?.(); }, [sinalizar]);
  return null;
}

export default function AberturaInterface({ children }: { children: ReactNode }) {
  const [rotaPronta, setRotaPronta] = useState(false);
  const [revelado, setRevelado] = useState(false);
  const [finalizado, setFinalizado] = useState(false);
  const sinalizar = useCallback(() => setRotaPronta(true), []);
  useEffect(() => {
    if (!rotaPronta) return;
    // A rota já montou. Fontes e imagens decorativas não precisam bloquear o estudo.
    const frame = requestAnimationFrame(() => setRevelado(true));
    return () => cancelAnimationFrame(frame);
  }, [rotaPronta]);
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
