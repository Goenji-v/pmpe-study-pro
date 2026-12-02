import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { carregarContextoComercial, type ContextoComercial } from "../services/parceriasService";

export function useContextoComercial() {
  const { usuario } = useAuth();
  const usuarioId = usuario?.id;
  const [contexto, setContexto] = useState<ContextoComercial | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [versao, setVersao] = useState(0);
  const recarregar = useCallback(() => setVersao((atual) => atual + 1), []);

  useEffect(() => {
    let ativo = true;
    setErro("");
    if (!usuarioId) {
      setContexto(null);
      setCarregando(false);
      return;
    }
    setCarregando(true);
    const controle = new AbortController();
    const limite = window.setTimeout(() => controle.abort(), 20_000);
    carregarContextoComercial(controle.signal)
      .then((novo) => { if (ativo) setContexto(novo); })
      .catch((falha) => { if (ativo) setErro(controle.signal.aborted ? "A consulta de acesso demorou mais que o esperado." : falha instanceof Error ? falha.message : "Erro ao verificar acesso."); })
      .finally(() => { window.clearTimeout(limite); if (ativo) setCarregando(false); });
    return () => {
      ativo = false;
      window.clearTimeout(limite);
      controle.abort();
    };
  }, [usuarioId, versao]);

  return { contexto, carregando, erro, recarregar };
}
