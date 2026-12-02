import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { avaliarEsperaEntrada, calcularProgressoEntrada } from "../utils/progressoEntrada";

type Props = { mensagem?: string; tela?: boolean };
type Registro = { mensagem: string; tela: boolean };
type Registrar = (registro: Registro) => () => void;
type Visual = { mensagem: string; percentual: number; lenta?: boolean };
type Ciclo = { inicio: number; livreDesde: number | null; mensagem: string };
const ContextoVisual = createContext<Registrar | null>(null);
const m = (arq: string) => ({ "--m": `url(/assets/${arq})` }) as CSSProperties;

/** Coordenador somente visual: nenhuma regra de autenticação ou sincronização.
 * A mesma tela permanece montada enquanto os fallbacks reais se alternam. */
export function CarregamentoVisualProvider({ children }: { children: ReactNode }) {
  const pendencias = useRef(new Map<symbol, Registro>());
  const ciclo = useRef<Ciclo | null>(null);
  const [visual, setVisual] = useState<Visual | null>(null);
  const registrar = useCallback<Registrar>((registro) => {
    const id = Symbol();
    pendencias.current.set(id, registro);
    const atual = ciclo.current;
    if (atual) {
      atual.livreDesde = null;
      atual.mensagem = registro.mensagem;
    } else if (registro.tela) {
      ciclo.current = { inicio: performance.now(), livreDesde: null, mensagem: registro.mensagem };
      setVisual({ mensagem: registro.mensagem, percentual: 1 });
    }
    return () => {
      pendencias.current.delete(id);
      if (ciclo.current && pendencias.current.size === 0) ciclo.current.livreDesde = performance.now();
    };
  }, []);

  const ativo = visual !== null;
  useEffect(() => {
    if (!ativo) return;
    const atualizar = () => {
      const atual = ciclo.current;
      if (!atual) return;
      const agora = performance.now();
      const espera = avaliarEsperaEntrada(agora - atual.inicio, [...pendencias.current.values()]);
      if (espera.liberarOverlay) {
        ciclo.current = null;
        setVisual(null);
        return;
      }
      const resultado = calcularProgressoEntrada({
        decorrido: agora - atual.inicio,
        livrePor: atual.livreDesde === null || pendencias.current.size > 0 ? null : agora - atual.livreDesde,
        reduzirMovimento: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      });
      if (resultado.encerrar) {
        ciclo.current = null;
        setVisual(null);
      } else {
        const etapa = [...pendencias.current.values()].find(p => p.tela)?.mensagem ?? [...pendencias.current.values()].at(-1)?.mensagem ?? atual.mensagem;
        const mensagem = resultado.percentual === 100 ? "Tudo pronto!" : etapa;
        setVisual(anterior => anterior?.percentual === resultado.percentual && anterior.mensagem === mensagem && Boolean(anterior.lenta) === espera.lenta ? anterior : {mensagem, percentual: resultado.percentual, lenta: espera.lenta});
      }
    };
    const intervalo = window.setInterval(atualizar, 50);
    return () => window.clearInterval(intervalo);
  }, [ativo]);

  return <ContextoVisual.Provider value={registrar}>
    {children}
    {visual && <CarregamentoArte mensagem={visual.mensagem} percentual={visual.percentual} lenta={visual.lenta} tela />}
  </ContextoVisual.Provider>;
}

function CarregamentoArte({ mensagem = "Carregando dados...", tela = true, percentual, lenta }: Props & { percentual?: number; lenta?: boolean }) {
  const [esperaLonga, setEsperaLonga] = useState(false);
  useEffect(() => {
    if (percentual !== undefined) return;
    const timer = window.setTimeout(() => setEsperaLonga(true), 12000);
    return () => window.clearTimeout(timer);
  }, [percentual]);
  const recuperacao = percentual === undefined ? esperaLonga : lenta;
  function tentarNovamente() {
    if (window.confirm("Recarregar esta página? Seus dados salvos permanecem. Se houver uma atividade não salva nesta aba, cancele para preservá-la.")) window.location.reload();
  }
  return (
    <div className={tela ? "sp-load" : "sp-load sp-load--inline"}>
      <div className="sp-marca">
        <div className="sp-brilha sp-emblema" style={m("logo-emblema.webp")}>
          <img src="/assets/logo-emblema.webp" alt="Study Pro" />
        </div>
        <div className="sp-brilha sp-nome" style={m("logo-nome.webp")}>
          <img src="/assets/logo-nome.webp" alt="" />
        </div>
      </div>
      <div className="sp-load__status" role="status" aria-live="polite">
        {percentual !== 100 && <span className="sp-bolinha" aria-hidden="true" />}
        <span>{mensagem}</span>
      </div>
      {percentual === undefined ? <div className="sp-load__barra" aria-hidden="true"><i /></div> :
        <div className="sp-load__progresso">
          <div className="sp-load__percentual" aria-hidden="true">{percentual}%</div>
          <div className="sp-load__barra sp-load__barra--progresso" role="progressbar" aria-label="Progresso visual da entrada" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentual}>
            <i style={{ width: `${percentual}%` }} />
          </div>
          <small>{recuperacao ? "A etapa ainda não terminou" : "Preparando seu ambiente de estudos"}</small>
        </div>}
      {recuperacao && <div className="sp-load__recuperacao" role="status">
        <strong>A entrada está demorando mais que o normal.</strong>
        <p>Confira sua conexão. Você pode tentar novamente sem apagar os dados do navegador.</p>
        <button type="button" onClick={tentarNovamente}>Tentar novamente</button>
      </div>}
    </div>
  );
}

/** Mantém os fallbacks internos e sinaliza ao coordenador quando estão montados. */
export default function TelaCarregamento({ mensagem = "Carregando dados...", tela = true }: Props) {
  const registrar = useContext(ContextoVisual);
  useLayoutEffect(() => registrar?.({ mensagem, tela }), [registrar, mensagem, tela]);
  if (registrar && tela) return null;
  return <CarregamentoArte mensagem={mensagem} tela={tela} />;
}
