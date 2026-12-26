import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CircleCheck, LoaderCircle } from "lucide-react";
import type { ProgressoMaterial } from "../../services/progressoMaterial";

type Props = { progresso: ProgressoMaterial; nome: string; aoConfirmar: () => void };

export function ProgressoCadastro({ progresso, nome, aoConfirmar }: Props) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const ok = useRef<HTMLButtonElement>(null);
  const [podeOcultar, setPodeOcultar] = useState(false);
  const [oculto, setOculto] = useState(false);
  const concluido = progresso.percentual === 100;
  const compacto = oculto && !concluido;

  useLayoutEffect(() => {
    if (compacto) return;
    const elemento = dialogo.current!;
    elemento.showModal();
    return () => elemento.close();
  }, [compacto]);

  useLayoutEffect(() => {
    if (concluido) ok.current?.focus();
  }, [concluido]);

  // Apenas a disponibilidade do botão depende do relógio. O progresso vem do envio.
  useEffect(() => {
    if (concluido) return;
    const aviso = window.setTimeout(() => setPodeOcultar(true), 3_000);
    return () => window.clearTimeout(aviso);
  }, [concluido]);

  if (compacto) {
    return createPortal(
      <button type="button" className="materiais-envio-compacto"
        aria-label={`Reabrir envio de ${nome}, ${progresso.percentual}%`}
        onClick={() => setOculto(false)}>
        <span>Carregando</span>
        <strong>{progresso.percentual}%</strong>
        <progress value={progresso.percentual} max={100} aria-label="Envio em andamento" />
      </button>,
      document.body
    );
  }

  return (
    <dialog
      ref={dialogo}
      className={`materiais-progresso${concluido ? " materiais-concluido" : ""}`}
      aria-label={concluido ? "Concluído" : "Carregando"}
      aria-describedby="materiais-progresso-nome"
      onCancel={evento => {
        evento.preventDefault();
        if (concluido) aoConfirmar();
        else if (podeOcultar) setOculto(true);
      }}
    >
      {concluido ? (
        <>
          <CircleCheck className="materiais-confirmado" size={88} strokeWidth={1.8} aria-hidden="true" />
          <span id="materiais-progresso-nome" role="status" className="materiais-leitor">
            {nome}. {progresso.etapa}
          </span>
          <strong className="materiais-percentual-final" aria-hidden="true">100%</strong>
        </>
      ) : (
        <>
          <div className="materiais-marca" aria-hidden="true">
            <img src="/assets/study-pro-sp-v8.svg" alt="" />
            <LoaderCircle className="materiais-giro" size={19} />
          </div>
          <h2>Carregando</h2>
          <p id="materiais-progresso-nome">{nome}</p>
          <div className="materiais-etapa">
            <span role="status">{progresso.etapa}</span>
            <strong aria-hidden="true">{progresso.percentual}%</strong>
          </div>
        </>
      )}
      <div role="progressbar" aria-label="Cadastro do material"
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={progresso.percentual}>
        <div style={{ width: progresso.percentual + "%" }} />
      </div>
      {concluido
        ? <button className="materiais-ok" ref={ok} type="button" onClick={aoConfirmar}>OK</button>
        : podeOcultar && (
          <button type="button" onClick={() => setOculto(true)}>Ocultar e continuar o envio</button>
        )}
    </dialog>
  );
}
