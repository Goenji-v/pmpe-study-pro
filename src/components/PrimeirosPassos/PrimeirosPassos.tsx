import { createPortal } from "react-dom";
import { type ReactNode, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { deveExibirPrimeirosPassos } from "../../utils/primeirosPassos";

import "./PrimeirosPassos.css";

export default function PrimeirosPassos({ totalAssuntos, children }: { totalAssuntos: number; children?: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [ocultado, setOcultado] = useState(false);

  if (!deveExibirPrimeirosPassos({
    rota: location.pathname,
    totalAssuntos,
    ocultado,
  })) {
    return null;
  }

  // O painel é montado antes dos extras. Deixe o guia no fluxo de leitura,
  // sem cobrir as ações de notificação em janelas estreitas ou baixas.
  const inicio = document.getElementById("inicio-primeiros-passos");
  if (!inicio) return null;
  return createPortal(
    <aside className="primeiros-passos" aria-label="Primeiros passos no Study Pro">
      <header>
        <div>
          <span>PRIMEIRO ACESSO</span>
          <h2>Comece por aqui</h2>
          <p>Escolha de onde vem seu conteúdo. Depois o Study Pro organiza o plano e as revisões.</p>
        </div>
        <button
          type="button"
          className="primeiros-passos-fechar"
          aria-label="Fechar primeiros passos"
          onClick={() => setOcultado(true)}
        >
          ×
        </button>
      </header>

      <ol>
        <li><strong>1</strong><span>Adicione seu conteúdo</span></li>
        <li><strong>2</strong><span>Defina sua rotina</span></li>
        <li><strong>3</strong><span>Siga a primeira missão</span></li>
      </ol>

      <div className="primeiros-passos-acoes">
        <button type="button" className="primario" onClick={() => navigate("/cursos")}>Importar curso</button>
        <button type="button" onClick={() => navigate("/meu-edital")}>Importar edital</button>
        <button type="button" onClick={() => navigate("/conteudos")}>Cadastrar manualmente</button>
      </div>
      {children}
    </aside>,
    inicio
  );
}
