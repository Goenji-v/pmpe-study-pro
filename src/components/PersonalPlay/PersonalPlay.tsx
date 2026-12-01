import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import "./PersonalPlay.css";

const PLAY = "http://127.0.0.1:8787";
const CHANNEL = "spp-personal-v1";
const validId = (id: unknown): id is string => typeof id === "string" && /^[0-9a-f-]{32,36}$/i.test(id);
type Link = { id: string; source: "local" | "external"; title: string };
type Props = {
  materia: string;
  assunto: string;
  aula?: string;
  chave: string;
  concluida?: boolean;
  onConcluir?: () => void;
};
function validLink(input: unknown): input is Link {
  if (!input || typeof input !== "object") return false;
  const item = input as Partial<Link>;
  return validId(item.id) && (item.source === "local" || item.source === "external") &&
    typeof item.title === "string" && item.title.length > 0 && item.title.length <= 160;
}
function loadLink(key: string): Link | null {
  try { const value: unknown = JSON.parse(localStorage.getItem(key) ?? "null"); return validLink(value) ? value : null; }
  catch { return null; }
}
export default function PersonalPlay({ materia, assunto, aula, chave, concluida, onConcluir }: Props) {
  const { usuario } = useAuth();
  const owner = String(import.meta.env.VITE_PERSONAL_PLAY_OWNER_ID ?? "").trim();
  const enabled = !!usuario && !!owner && usuario.id === owner;
  const key = "spp:personal:v1:" + (usuario?.id ?? "") + ":" + chave;
  const [link, setLink] = useState<Link | null>(null);
  const [status, setStatus] = useState("");
  const [completion, setCompletion] = useState(false);
  const popup = useRef<Window | null>(null);
  const request = useRef("");
  const activeLink = useRef<Link | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const existing = loadLink(key);
    setLink(existing);
    activeLink.current = existing;
    setCompletion(false);
    setStatus("");
    const receive = (event: MessageEvent) => {
      if (event.origin !== PLAY || !popup.current || event.source !== popup.current ||
          !request.current || event.data?.channel !== CHANNEL || event.data?.request !== request.current) return;
      const data = event.data;
      if (data.type === "ready") { setStatus("Play conectado nesta janela."); return; }
      if (!validLink(data.lesson)) return;
      if (data.type === "linked") {
        activeLink.current = data.lesson;
        setLink(data.lesson);
        setCompletion(false);
        try { localStorage.setItem(key, JSON.stringify(data.lesson)); setStatus("Aula vinculada neste navegador."); }
        catch { setStatus("Vínculo temporário: armazenamento local indisponível."); }
      }
      if (data.type === "completed" && activeLink.current?.id === data.lesson.id &&
          activeLink.current.source === data.lesson.source) {
        setCompletion(true);
        setStatus("Play confirmou a conclusão. Confira antes de registrar.");
      }
    };
    window.addEventListener("message", receive);
    return () => {
      window.removeEventListener("message", receive);
      popup.current?.close();
      popup.current = null;
      request.current = "";
      activeLink.current = null;
    };
  }, [enabled, key]);
  if (!enabled) return null;
  function open(relink = false) {
    popup.current?.close();
    setCompletion(false);
    const nonce = crypto.randomUUID();
    request.current = nonce;
    const params = new URLSearchParams({
      spp: "1", origin: window.location.origin, request: nonce,
      subject: materia.slice(0, 120), term: (aula || assunto).slice(0, 160)
    });
    if (link && !relink) { params.set("id", link.id); params.set("source", link.source); }
    // Keep the opener for a narrowly validated postMessage bridge; no remote credentials in URL.
    popup.current = window.open(PLAY + "/#" + params.toString(), "_blank", "popup,width=1180,height=850");
    setStatus(popup.current ? "Autorize a conexão no Play. Se não abrir, confira o servidor local." : "Janela bloqueada. Permita pop-ups para o Estude Pro.");
  }
  return (
    <div className="personal-play">
      <div className="personal-play-actions">
        <button type="button" onClick={() => open()}>{link ? "▶ Assistir no Play" : "▶ Vincular aula no Play"}</button>
        {link && <button type="button" onClick={() => open(true)}>Trocar vínculo</button>}
        {link && <button type="button" onClick={() => {
          if (!window.confirm("Remover somente o vínculo local?")) return;
          popup.current?.close(); popup.current = null; request.current = ""; activeLink.current = null;
          try { localStorage.removeItem(key); } catch { /* local storage unavailable */ }
          setLink(null); setCompletion(false); setStatus("Vínculo removido.");
        }}>Desvincular</button>}
      </div>
      {link && <small>Play: {link.title}</small>}
      {status && <small role="status">{status}</small>}
      {completion && !concluida && onConcluir && <button type="button" onClick={() => {
        if (!window.confirm("Registrar esta aula específica como concluída no Estude Pro?")) return;
        onConcluir(); setCompletion(false); setStatus("Conclusão enviada às regras existentes do Estude Pro.");
      }}>Confirmar conclusão no Estude Pro</button>}
      {completion && concluida && <small>A aula já está concluída no Estude Pro.</small>}
      {completion && !onConcluir && !concluida && <small>Confira a conclusão manualmente na Central de Estudos.</small>}
    </div>
  );
}
