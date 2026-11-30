/* Contexto e controles da mesma trilha, mantidos em um único módulo. */
/* oxlint-disable react/only-export-components */
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { Music, Volume2, VolumeX } from "lucide-react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useCarregamentoVisualAtivo } from "./TelaCarregamento";
import { volumeTrilha, VOLUME_AMBIENTE } from "../utils/volumeTrilha";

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


const chaveEstudo = (id: string) => "study-pro:trilha-estudo-iniciado:" + id;
function estudoSalvo(id: string | undefined) {
  try { return !!id && window.sessionStorage.getItem(chaveEstudo(id)) === "1"; } catch { return false; }
}
type Atmosfera = {
  temTrilha: boolean; mudo: boolean; bloqueado: boolean; aviso: string;
  alternar: () => void; marcarAreaPronta: (id: string) => void; marcarEstudo: (id: string) => void;
};
const noop = () => undefined;
const Contexto = createContext<Atmosfera>({temTrilha:false,mudo:false,bloqueado:false,aviso:"",alternar:noop,marcarAreaPronta:noop,marcarEstudo:noop});
export function useAtmosfera() { return useContext(Contexto); }

/** O elemento de áudio não é desmontado quando o login dá lugar à área interna. */
export function AtmosferaProvider({ children }: { children: ReactNode }) {
  const { usuario, carregando: verificando } = useAuth();
  const id = usuario?.id;
  const { pathname } = useLocation();
  const carregando = useCarregamentoVisualAtivo();
  const login = pathname === "/login";
  const rotaPublica = pathname === "/redefinir-senha" || pathname.startsWith("/convite/");
  const audioRef = useRef<HTMLAudioElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const urlRef = useRef<string | null>(null);
  const selecaoRef = useRef(0);
  const montadoRef = useRef(false);
  const alvoRef = useRef(0);
  const mudoRef = useRef(false);
  const bloqueioRef = useRef<string | null>(null);
  const anteriorRef = useRef<string | undefined>(undefined);
  const baixouRef = useRef<string | null>(null);
  const fadeRef = useRef(0);
  const [temTrilha, setTemTrilha] = useState(false);
  const [mudo, setMudo] = useState(false);
  const [aviso, setAviso] = useState("");
  const [areaPronta, marcarAreaPronta] = useState<string | null>(null);
  const [estudo, setEstudo] = useState<string | null>(null);

  const bloqueado = !!id && (estudo === id || estudoSalvo(id));
  const tocar = useCallback(() => {
    const audio = audioRef.current;
    if (audio && urlRef.current && alvoRef.current > 0 && !mudoRef.current && !bloqueioRef.current && document.visibilityState === "visible") {
      void audio.play().catch(() => undefined);
    }
  }, []);

  const parar = useCallback(() => {
    alvoRef.current = 0;
    cancelAnimationFrame(fadeRef.current);
    const audio = audioRef.current;
    if (audio) { audio.pause(); audio.volume = 0; }
  }, []);

  const marcarEstudo = useCallback((usuarioId: string) => {
    bloqueioRef.current = usuarioId;
    try { window.sessionStorage.setItem(chaveEstudo(usuarioId), "1"); } catch { /* armazenamento opcional */ }
    parar();
    setEstudo(usuarioId);
  }, [parar]);

  useLayoutEffect(() => {
    const anterior = anteriorRef.current;
    if (anterior && anterior !== id && !verificando) {
      try { window.sessionStorage.removeItem(chaveEstudo(anterior)); } catch { /* opcional */ }
      if (bloqueioRef.current === anterior) bloqueioRef.current = null;
      if (baixouRef.current === anterior) baixouRef.current = null;
      setEstudo(atual => atual === anterior ? null : atual);
      marcarAreaPronta(atual => atual === anterior ? null : atual);
    }
    if (!verificando) anteriorRef.current = id;
    if (id && bloqueado) bloqueioRef.current = id;
    const pronto = !!id && areaPronta === id;
    if (id && pronto && !carregando && !login) baixouRef.current = id;
    const alvo = volumeTrilha({login, autenticado:!!id, rotaPublica, areaPronta:pronto, carregando, jaBaixou:!!id && baixouRef.current === id, silenciado:mudo, estudoIniciado:bloqueado || (!!id && bloqueioRef.current === id)});
    cancelAnimationFrame(fadeRef.current);
    alvoRef.current = alvo;
    const audio = audioRef.current;
    if (!audio) return;
    if (alvo === 0) { parar(); return; }
    // O início de uma sessão real sempre prevalece, mesmo antes de renderizar.
    if (bloqueioRef.current && bloqueioRef.current !== id) bloqueioRef.current = null;
    const de = audio.volume;
    if (audio.paused || alvo >= de) {
      audio.volume = alvo;
    } else {
      const inicio = performance.now();
      const reduzir = (agora: number) => {
        if (alvoRef.current !== alvo || bloqueioRef.current) return;
        const progresso = Math.min(1, (agora-inicio)/850);
        audio.volume = de + (alvo-de)*progresso;
        if (progresso < 1) fadeRef.current = requestAnimationFrame(reduzir);
      };
      fadeRef.current = requestAnimationFrame(reduzir);
    }
    tocar();
    return () => cancelAnimationFrame(fadeRef.current);
  }, [id, verificando, login, rotaPublica, carregando, areaPronta, bloqueado, mudo, parar, tocar]);

  const carregar = useCallback((arquivo: Blob) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = URL.createObjectURL(arquivo);
    audio.src = urlRef.current;
    audio.volume = alvoRef.current;
    audio.loop = true;
    setTemTrilha(true);
    tocar();
  }, [tocar]);

  useEffect(() => {
    montadoRef.current = true;
    let cancelado = false;
    const audio = audioRef.current;
    const versao = selecaoRef.current;
    const interagir = (evento: Event) => {
      if (evento.isTrusted && !(evento.target instanceof Element && evento.target.closest(".sp-atmosfera"))) tocar();
    };
    const visibilidade = () => { if (document.visibilityState === "hidden") audio?.pause(); else tocar(); };
    const sair = () => audio?.pause();
    void lerTrilha().then(arquivo => {
      if (!cancelado && selecaoRef.current === versao && arquivo) carregar(arquivo);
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
      cancelAnimationFrame(fadeRef.current);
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
  }, [carregar, tocar]);

  function selecionar(evento: ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0];
    evento.target.value = "";
    if (!arquivo || bloqueioRef.current) return;
    if (!arquivo.type.startsWith("audio/") && !/\.(mp3|ogg|m4a|wav)$/i.test(arquivo.name)) {
      setAviso("Selecione um arquivo de áudio."); return;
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

  const alternar = useCallback(() => {
    if (bloqueioRef.current) return;
    if (!temTrilha) { inputRef.current?.click(); return; }
    mudoRef.current = !mudoRef.current;
    setMudo(mudoRef.current);
    if (mudoRef.current) parar();
    else {
      // Retoma dentro do gesto, respeitando o volume do ambiente atual.
      alvoRef.current = login ? .55 : VOLUME_AMBIENTE;
      if (audioRef.current) audioRef.current.volume = alvoRef.current;
      tocar();
    }
  }, [temTrilha, login, parar, tocar]);

  const contexto = useMemo(() => ({temTrilha,mudo,bloqueado,aviso,alternar,marcarAreaPronta,marcarEstudo}), [temTrilha,mudo,bloqueado,aviso,alternar,marcarEstudo]);
  return <Contexto.Provider value={contexto}>
    <audio ref={audioRef} loop preload="none" hidden onError={() => { if (urlRef.current) { setTemTrilha(false); setAviso("Não foi possível tocar o áudio. Selecione novamente."); } }} />
    <input ref={inputRef} type="file" accept="audio/*,.mp3,.ogg,.m4a,.wav" hidden onChange={selecionar} />
    {children}
  </Contexto.Provider>;
}

export default function LoginAtmosfera({ interno = false }: { interno?: boolean }) {
  const { temTrilha, mudo, bloqueado, aviso, alternar } = useAtmosfera();
  // Depois de começar a estudar, o botão some e não permite reativação acidental.
  if (bloqueado || (interno && !temTrilha)) return null;
  const rotulo = !temTrilha ? "Selecionar trilha de login (uma vez)" : mudo ? "Reativar som ambiente" : "Silenciar som ambiente";
  return <div className={interno ? "sp-atmosfera sp-atmosfera--interna" : "sp-atmosfera"}>
    <button type="button" className="sp-atmosfera__botao" aria-label={rotulo} title={rotulo} aria-pressed={temTrilha && !mudo} onClick={alternar}>
      {!temTrilha ? <Music size={20} aria-hidden="true" /> : mudo ? <VolumeX size={20} aria-hidden="true" /> : <Volume2 size={20} aria-hidden="true" />}
    </button>
    {aviso && <span className="sp-atmosfera__erro" role="status">{aviso}</span>}
  </div>;
}
