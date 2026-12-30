import { useRef, useState } from "react";
import { BookOpen, X } from "lucide-react";
import { TextoTermos } from "./TermosUso";

export function LeituraTermos({ aceitou, aoMudar }: { aceitou:boolean; aoMudar:(valor:boolean) => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const texto = useRef<HTMLDivElement>(null);
  const [chegouAoFim, setChegouAoFim] = useState(false);
  const [leu, setLeu] = useState(false);

  function conferirLeitura() {
    const el = texto.current;
    if (el && el.scrollTop + el.clientHeight >= el.scrollHeight - 3) setChegouAoFim(true);
  }

  function abrir() {
    dialogo.current?.showModal();
    texto.current?.focus();
    conferirLeitura();
  }

  return <div className="legal-aceite">
    <button type="button" className="legal-abrir" onClick={abrir}>
      <BookOpen size={18} aria-hidden="true" />{leu ? "Reler os Termos de Uso" : "Ler os Termos de Uso"}
    </button>
    <label>
      <input type="checkbox" disabled={!leu} aria-required="true" checked={aceitou}
        onChange={e => aoMudar(e.target.checked)} />
      Li e concordo com os Termos de Uso
    </label>
    <dialog ref={dialogo} aria-labelledby="termos-titulo" className="legal-modal">
      <header>
        <img src="/assets/study-pro-sp-v8.svg" alt="Study Pro" width="52" />
        <div><h2 id="termos-titulo">Termos de Uso</h2><small>27 de setembro de 2026</small></div>
        <button type="button" aria-label="Fechar" onClick={() => dialogo.current?.close()}><X /></button>
      </header>
      <div ref={texto} className="legal-leitura" role="region" aria-label="Texto dos termos"
        tabIndex={0} onScroll={conferirLeitura}>
        <TextoTermos emDialogo />
      </div>
      <button type="button" disabled={!chegouAoFim} className="legal-concluir" onClick={() => {
        setLeu(true);
        dialogo.current?.close();
      }}>{chegouAoFim ? "Concluir leitura" : "Role até o fim dos termos"}</button>
    </dialog>
  </div>;
}
