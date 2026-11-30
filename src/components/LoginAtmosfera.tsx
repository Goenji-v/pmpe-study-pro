import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Music, Volume2, VolumeX } from "lucide-react";

const VOLUME = 0.70;
const BANCO = "study-pro-trilha-login";
const LIMITE = 12 * 1024 * 1024;

function abrirBanco(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const pedido = indexedDB.open(BANCO, 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore("trilha");
    pedido.onsuccess = () => resolve(pedido.result);
    pedido.onerror = () => reject(pedido.error);
    pedido.onblocked = () => reject(new Error("Armazenamento indisponível"));
  });
}

async function lerTrilha(): Promise<Blob | null> {
  const db = await abrirBanco();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("trilha", "readonly");
    const pedido = tx.objectStore("trilha").get("audio");
    pedido.onsuccess = () => resolve(pedido.result instanceof Blob ? pedido.result : null);
    pedido.onerror = () => reject(pedido.error);
    tx.oncomplete = () => db.close();
    tx.onabort = () => { db.close(); reject(tx.error); };
  });
}

async function guardarTrilha(arquivo: Blob): Promise<void> {
  const db = await abrirBanco();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("trilha", "readwrite");
    tx.objectStore("trilha").put(arquivo, "audio");
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onabort = () => { db.close(); reject(tx.error); };
    tx.onerror = () => reject(tx.error);
  });
}

/** Áudio local, sem player externo. A seleção é armazenada somente neste navegador. */
export default function LoginAtmosfera() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const urlRef = useRef<string | null>(null);
  const mudoRef = useRef(false);
  const selecaoRef = useRef(0);
  const montadoRef = useRef(false);
  const [temTrilha, setTemTrilha] = useState(false);
  const [mudo, setMudo] = useState(false);
  const [aviso, setAviso] = useState("");

  function tentarTocar() {
    const audio = audioRef.current;
    if (audio && urlRef.current && !mudoRef.current && document.visibilityState === "visible") {
      void audio.play().catch(() => undefined);
    }
  }

  function carregar(arquivo: Blob) {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = URL.createObjectURL(arquivo);
    audio.src = urlRef.current;
    audio.volume = VOLUME;
    audio.loop = true;
    audio.muted = mudoRef.current;
    setTemTrilha(true);
    tentarTocar();
  }

  useEffect(() => {
    montadoRef.current = true;
    let cancelado = false;
    const audio = audioRef.current;
    const versao = selecaoRef.current;
    const tocar = () => {
      if (audio && urlRef.current && !mudoRef.current && document.visibilityState === "visible") {
        void audio.play().catch(() => undefined);
      }
    };
    const interagir = (evento: Event) => {
      if (evento.isTrusted && !(evento.target instanceof Element && evento.target.closest(".sp-atmosfera"))) tocar();
    };
    const visibilidade = () => {
      if (document.visibilityState === "hidden") audio?.pause();
      else tocar();
    };
    const sair = () => audio?.pause();
    void lerTrilha().then(arquivo => {
      if (cancelado || selecaoRef.current !== versao || !arquivo || !audio) return;
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = URL.createObjectURL(arquivo);
      audio.src = urlRef.current;
      audio.volume = VOLUME;
      audio.loop = true;
      audio.muted = mudoRef.current;
      setTemTrilha(true);
      tocar();
    }).catch(() => undefined);
    document.addEventListener("pointerup", interagir, true);
    document.addEventListener("keydown", interagir, true);
    document.addEventListener("click", interagir, true);
    document.addEventListener("visibilitychange", visibilidade);
    window.addEventListener("pagehide", sair);
    window.addEventListener("pageshow", tocar);
    return () => {
      cancelado = true;
      montadoRef.current = false;
      document.removeEventListener("pointerup", interagir, true);
      document.removeEventListener("keydown", interagir, true);
      document.removeEventListener("click", interagir, true);
      document.removeEventListener("visibilitychange", visibilidade);
      window.removeEventListener("pagehide", sair);
      window.removeEventListener("pageshow", tocar);
      if (audio) { audio.pause(); audio.removeAttribute("src"); audio.load(); }
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    };
  }, []);

  function selecionar(evento: ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0];
    if (!arquivo) return;
    if (!arquivo.type.startsWith("audio/") && !/\.(mp3|ogg|m4a|wav)$/i.test(arquivo.name)) {
      setAviso("Selecione um arquivo de áudio.");
      return;
    }
    if (arquivo.size > LIMITE) { setAviso("Selecione um áudio de até 12 MB."); return; }
    selecaoRef.current += 1;
    setAviso("");
    mudoRef.current = false;
    setMudo(false);
    carregar(arquivo);
    void guardarTrilha(arquivo).catch(() => {
      if (montadoRef.current) setAviso("O som toca nesta sessão; não foi possível guardar o arquivo.");
    });
  }

  function alternar() {
    if (!temTrilha) { inputRef.current?.click(); return; }
    const audio = audioRef.current;
    mudoRef.current = !mudoRef.current;
    setMudo(mudoRef.current);
    if (audio) {
      audio.muted = mudoRef.current;
      if (mudoRef.current) audio.pause();
      else tentarTocar();
    }
  }
  const rotulo = !temTrilha ? "Selecionar trilha de login (uma vez)" : mudo ? "Reativar som ambiente" : "Silenciar som ambiente";
  return (
    <div className="sp-atmosfera">
      <audio ref={audioRef} loop preload="none" onError={() => { if (urlRef.current) { setTemTrilha(false); setAviso("Não foi possível tocar o áudio. Selecione novamente."); } }} />
      <input ref={inputRef} type="file" accept="audio/*,.mp3,.ogg,.m4a,.wav" hidden onChange={selecionar} />
      <button type="button" className="sp-atmosfera__botao" aria-label={rotulo} title={rotulo}
        aria-pressed={temTrilha && !mudo} onClick={alternar}>
        {!temTrilha ? <Music size={20} aria-hidden="true" /> : mudo ? <VolumeX size={20} aria-hidden="true" /> : <Volume2 size={20} aria-hidden="true" />}
      </button>
      {aviso && <span className="sp-atmosfera__erro" role="status">{aviso}</span>}
    </div>
  );
}
