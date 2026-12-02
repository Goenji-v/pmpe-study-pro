import TelaCarregamento from "../TelaCarregamento";
import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { useContextoComercial } from "../../hooks/useContextoComercial";
import { PARCERIAS_VISIVEIS } from "../../config/recursos";
import "./CommercialAccessGate.css";

export default function CommercialAccessGate({ children }: { children: ReactNode }) {
  const { contexto, carregando, erro, recarregar } = useContextoComercial();
  const location = useLocation();
  if (carregando) return <TelaCarregamento mensagem="Verificando seu acesso..." />;
  if (erro) return <div className="licenca-estado licenca-erro"><strong>Não foi possível validar o acesso.</strong><span>{erro}</span><button type="button" onClick={recarregar}>Tentar novamente</button></div>;
  if (contexto && !contexto.acessoPermitido) {
    if (PARCERIAS_VISIVEIS && location.pathname === "/meu-acesso") return children;
    return (
      <main className="licenca-bloqueada">
        <span>ACESSO {contexto.status.toUpperCase()}</span>
        <h1>Sua licença precisa ser regularizada</h1>
        <p>{contexto.motivoBloqueio || "O período de acesso terminou ou a licença foi suspensa."}</p>
        {PARCERIAS_VISIVEIS && contexto.parceiroNome && <small>Curso responsável: {contexto.parceiroNome}</small>}
        {contexto.expiraEm && <small>Data de expiração: {new Date(contexto.expiraEm).toLocaleDateString("pt-BR")}</small>}
        {PARCERIAS_VISIVEIS && <Link to="/meu-acesso">Ver detalhes do meu acesso</Link>}
      </main>
    );
  }
  return children;
}
