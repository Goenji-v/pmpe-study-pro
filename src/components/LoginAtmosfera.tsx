import { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";

type Som = { contexto: AudioContext; fonte: AudioBufferSourceNode; volume: GainNode };
const DURACAO = 32;
const TAXA = 22050;
const VOLUME = 0.15;

/** Trilha original procedural: vento filtrado, acordes suaves e notas espaçadas.
 * Nenhum arquivo externo, reprodução apenas por ação explícita. */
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
  const somRef = useRef<Som | null>(null);
  const [ativo, setAtivo] = useState(false);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    const parar = () => {
      const som = somRef.current;
      somRef.current = null;
      if (som) encerrar(som, false);
    };
    const aoOcultar = () => {
      if (document.visibilityState === "hidden") {
        parar();
        setAtivo(false);
      }
    };
    document.addEventListener("visibilitychange", aoOcultar);
    window.addEventListener("pagehide", parar);
    return () => {
      document.removeEventListener("visibilitychange", aoOcultar);
      window.removeEventListener("pagehide", parar);
      const som = somRef.current;
      somRef.current = null;
      if (som) encerrar(som, true);
    };
  }, []);

  async function alternar() {
    setFalhou(false);
    if (somRef.current) {
      const som = somRef.current;
      somRef.current = null;
      encerrar(som, true);
      setAtivo(false);
      return;
    }
    let contexto: AudioContext | undefined;
    try {
      contexto = new AudioContext();
      const fonte = contexto.createBufferSource();
      const volume = contexto.createGain();
      volume.gain.value = 0;
      const filtro = contexto.createBiquadFilter();
      filtro.type = "lowpass";
      filtro.frequency.value = 1800;
      fonte.connect(filtro);
      filtro.connect(volume);
      volume.connect(contexto.destination);
      const som = { contexto, fonte, volume };
      somRef.current = som;
      // O resume ocorre diretamente no clique, respeitando as regras de autoplay.
      const retomada = contexto.resume();
      fonte.buffer = criarTrilha(contexto);
      fonte.loop = true;
      await retomada;
      if (somRef.current !== som) return;
      volume.gain.linearRampToValueAtTime(VOLUME, contexto.currentTime + 1.2);
      fonte.start();
      setAtivo(true);
    } catch {
      if (contexto && contexto.state !== "closed") void contexto.close().catch(() => undefined);
      if (somRef.current?.contexto === contexto) {
        somRef.current = null;
        setAtivo(false);
        setFalhou(true);
      } else if (!somRef.current) {
        setAtivo(false);
        setFalhou(true);
      }
    }
  }

  return (
    <div className="sp-atmosfera">
      <button type="button" className="sp-atmosfera__botao" aria-pressed={ativo}
        aria-label={ativo ? "Desativar som ambiente" : "Ativar som ambiente"}
        onClick={() => void alternar()}>
        {ativo ? <Volume2 size={19} aria-hidden="true" /> : <VolumeX size={19} aria-hidden="true" />}
        <span>{ativo ? "Som ambiente" : "Ativar som"}</span>
      </button>
      {falhou && <span className="sp-atmosfera__erro" role="status">Som indisponível. Tente novamente.</span>}
    </div>
  );
}
