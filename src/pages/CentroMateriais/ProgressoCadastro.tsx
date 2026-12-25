import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CircleCheck, LoaderCircle } from "lucide-react";
import type { ProgressoMaterial } from "../../services/progressoMaterial";

export function ProgressoCadastro({ progresso, nome, aoConfirmar }: { progresso: ProgressoMaterial; nome: string; aoConfirmar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [demorado, setDemorado] = useState(false);
  const concluido = progresso.percentual === 100;

  useLayoutEffect(() => {
    const elemento = dialogo.current!;
    elemento.showModal();
    return () => elemento.close();
  }, []);

  const ok = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (!concluido) return;
    if (!dialogo.current?.open) dialogo.current?.showModal();
    ok.current?.focus();
  }, [concluido]);

  // A rede pode ficar sem resposta. Ocultar libera a navegação sem
  // cancelar a requisição ou permitir um segundo envio do mesmo cadastro.
  useEffect(() => {
    const aviso = window.setTimeout(() => setDemorado(true), 15_000);
    return () => window.clearTimeout(aviso);
  }, []);

  return (
    <dialog
      ref={dialogo}
      className="materiais-progresso"
      aria-labelledby="materiais-progresso-titulo"
      aria-describedby="materiais-progresso-nome"
      onCancel={evento => { if (concluido || !demorado) evento.preventDefault(); if (concluido) aoConfirmar(); }}
    >
      {concluido
        ? <CircleCheck className="materiais-confirmado" size={38} aria-hidden="true" />
        : <div className="materiais-marca" aria-hidden="true">
            <img src="/assets/study-pro-sp-v8.svg" alt="" />
            <LoaderCircle className="materiais-giro" size={19} />
          </div>}
      <h2 id="materiais-progresso-titulo">{concluido ? "Sincronizado" : "Carregando"}</h2>
      <p id="materiais-progresso-nome">{nome}</p>
      <div className="materiais-etapa">
        <span role="status">{progresso.etapa}</span>
        <strong aria-hidden="true">{progresso.percentual}%</strong>
      </div>
      <div
        role="progressbar"
        aria-label="Cadastro do material"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progresso.percentual}
      >
        <div style={{ width: progresso.percentual + "%" }} />
      </div>
      {concluido && <button className="materiais-ok" ref={ok} type="button" onClick={aoConfirmar}>OK</button>}
      {demorado && !concluido && (
        <button type="button" onClick={() => dialogo.current?.close()}>
          Ocultar e continuar o envio
        </button>
      )}
    </dialog>
  );
}
