import type { CSSProperties } from "react";
import "../estilos/telas-study-pro.css";

type Props = { mensagem?: string; tela?: boolean };
const m = (arq: string) => ({ "--m": `url(/assets/${arq})` }) as CSSProperties;

/** Tela de carregamento (logo animada + bolinha + mensagem).
 *  tela=true: cobre a tela toda. tela=false: ocupa só a área onde for usada. */
export default function TelaCarregamento({ mensagem = "Carregando dados...", tela = true }: Props) {
  return (
    <div className={tela ? "sp-load" : "sp-load sp-load--inline"} role="status" aria-live="polite">
      <div className="sp-marca">
        <div className="sp-brilha sp-emblema" style={m("logo-emblema.webp")}>
          <img src="/assets/logo-emblema.webp" alt="Study Pro" />
        </div>
        <div className="sp-brilha sp-nome" style={m("logo-nome.webp")}>
          <img src="/assets/logo-nome.webp" alt="" />
        </div>
      </div>
      <div className="sp-load__status">
        <span className="sp-bolinha" aria-hidden="true" />
        <span>{mensagem}</span>
      </div>
      <div className="sp-load__barra" aria-hidden="true"><i /></div>
    </div>
  );
}