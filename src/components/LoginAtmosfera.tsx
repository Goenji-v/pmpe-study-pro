import { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";

type Som = { contexto: AudioContext; fonte: AudioBufferSourceNode; volume: GainNode };
const DURACAO = 32;
const TAXA = 22050;
const VOLUME = 0.40;

/** Trilha original procedural: vento filtrado, acordes suaves e notas espaçadas.
 * Nenhum arquivo externo; reprodução automática quando o navegador permitir. */
function criarTrilha(contexto: AudioContext): AudioBuffer {
  const buffer = contexto.createBuffer(1, DURACAO * TAXA, TAXA);
  const dados = buffer.getChannelData(0);
  const tau = Math.PI * 2;
  const frequencia = (hz: number) => tau * Math.round(hz * DURACAO) / DURACAO;
  const graves = [73.416, 110, 146.832, 174.614].map(frequencia);
  const notas = [293.665, 349.228, 261.626, 220, 293.665, 440, 349.228, 261.626].map(frequencia);
  let aleatorio = 48171;
  let vento = 0;
  for (let i = 0; i < dados.length; i++) {
    const t = i / TAXA;
    const fase = tau * t / DURACAO;
    const pad = 0.24 * Math.sin(graves[0] * t)
      + 0.12 * Math.sin(graves[1] * t + 0.18 * Math.sin(fase))
      + 0.08 * Math.sin(graves[2] * t) * (0.6 + 0.4 * Math.cos(fase))
      + 0.06 * Math.sin(graves[3] * t) * (0.5 - 0.5 * Math.cos(fase));
    const bloco = Math.min(7, Math.floor(t / 4));
    const local = t - bloco * 4;
    const envelope = Math.pow(Math.sin(Math.PI * local / 4), 2) * Math.exp(-0.28 * local);
    const melodia = 0.09 * envelope * (Math.sin(notas[bloco] * local) + 0.18 * Math.sin(2 * notas[bloco] * local));
    aleatorio = (Math.imul(aleatorio, 1664525) + 1013904223) >>> 0;
    vento += 0.032 * ((aleatorio / 4294967296 * 2 - 1) - vento);
    const borda = Math.min(1, t / 0.5, (DURACAO - t) / 0.5);
    dados[i] = pad * (0.82 + 0.18 * Math.cos(fase * 2))
      + melodia + vento * 0.25 * borda * (0.65 + 0.35 * Math.sin(fase * 3));
  }
  return buffer;
}

function encerrar(som: Som, suave: boolean) {
  const { contexto, fonte, volume } = som;
  if (contexto.state === "closed") return;
  if (!suave || contexto.state !== "running") {
    void contexto.close().catch(() => undefined);
    return;
  }
  const agora = contexto.currentTime;
  volume.gain.cancelScheduledValues(agora);
  volume.gain.setTargetAtTime(0, agora, 0.07);
  fonte.onended = () => { void contexto.close().catch(() => undefined); };
  try { fonte.stop(agora + 0.28); } catch { void contexto.close().catch(() => undefined); }
}

export default function LoginAtmosfera() {
  const [habilitado, setHabilitado] = useState(true);

  useEffect(() => {
    if (!habilitado) return;
    let encerrado = false;
    let contexto: AudioContext | null = null;
    let som: Som | null = null;

    function iniciarSeDisponivel() {
      if (encerrado || !contexto || contexto.state !== "running" || som ||
          document.visibilityState === "hidden") return;
      try {
        const fonte = contexto.createBufferSource();
        const volume = contexto.createGain();
        const filtro = contexto.createBiquadFilter();
        filtro.type = "lowpass";
        filtro.frequency.value = 1800;
        volume.gain.value = 0;
        fonte.buffer = criarTrilha(contexto);
        fonte.loop = true;
        fonte.connect(filtro);
        filtro.connect(volume);
        volume.connect(contexto.destination);
        volume.gain.linearRampToValueAtTime(VOLUME, contexto.currentTime + 0.8);
        fonte.start();
        som = { contexto, fonte, volume };
      } catch {
        parar(false);
      }
    }

    function tentarReproduzir() {
      if (encerrado || document.visibilityState === "hidden" || som) return;
      try {
        if (!contexto || contexto.state === "closed") {
          contexto = new AudioContext();
          contexto.addEventListener("statechange", iniciarSeDisponivel);
        }
        if (contexto.state === "running") iniciarSeDisponivel();
        else {
          // Retentar dentro de um gesto real desbloqueia o áudio quando
          // a política de autoplay impede a tentativa inicial.
          void contexto.resume().then(iniciarSeDisponivel).catch(() => undefined);
        }
      } catch {
        // Áudio é opcional: nunca interromper o formulário.
        parar(false);
      }
    }

    function parar(suave: boolean) {
      const anterior = contexto;
      const trilha = som;
      contexto = null;
      som = null;
      if (!anterior) return;
      anterior.removeEventListener("statechange", iniciarSeDisponivel);
      if (trilha) encerrar(trilha, suave);
      else if (anterior.state !== "closed") void anterior.close().catch(() => undefined);
    }

    const aoInteragir = (evento: Event) => {
      if (!evento.isTrusted) return;
      if (evento.target instanceof Element && evento.target.closest(".sp-atmosfera")) return;
      tentarReproduzir();
    };
    const aoVisibilidade = () => {
      if (document.visibilityState === "hidden") parar(false);
      else tentarReproduzir();
    };
    const aoSair = () => parar(false);
    document.addEventListener("pointerup", aoInteragir, true);
    document.addEventListener("keydown", aoInteragir, true);
    document.addEventListener("click", aoInteragir, true);
    document.addEventListener("visibilitychange", aoVisibilidade);
    window.addEventListener("pagehide", aoSair);
    window.addEventListener("pageshow", tentarReproduzir);
    tentarReproduzir();
    return () => {
      encerrado = true;
      document.removeEventListener("pointerup", aoInteragir, true);
      document.removeEventListener("keydown", aoInteragir, true);
      document.removeEventListener("click", aoInteragir, true);
      document.removeEventListener("visibilitychange", aoVisibilidade);
      window.removeEventListener("pagehide", aoSair);
      window.removeEventListener("pageshow", tentarReproduzir);
      parar(true);
    };
  }, [habilitado]);

  return (
    <div className="sp-atmosfera">
      <button type="button" className="sp-atmosfera__botao" aria-pressed={habilitado}
        aria-label={habilitado ? "Silenciar som ambiente" : "Reativar som ambiente"}
        title={habilitado ? "Silenciar som ambiente" : "Reativar som ambiente"}
        onClick={() => setHabilitado(valor => !valor)}>
        {habilitado ? <Volume2 size={20} aria-hidden="true" /> : <VolumeX size={20} aria-hidden="true" />}
      </button>
    </div>
  );
}
