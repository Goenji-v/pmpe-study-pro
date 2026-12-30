import { useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { supabase } from "../../lib/supabase";
import { precisaAceitarTermos, registroTermos } from "../../utils/aceiteTermos";
import { LeituraTermos } from "./LeituraTermos";

export default function PrimeiroAcesso() {
  const { sair } = useAuth();
  const [aceitou, setAceitou] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  async function confirmar() {
    if (!aceitou || salvando) return;
    setSalvando(true);
    setErro("");
    try {
      const {data, error} = await supabase.auth.updateUser({ data: registroTermos() });
      if (error || !data.user || precisaAceitarTermos(data.user)) throw new Error();
    } catch {
      setErro("Não foi possível registrar o aceite. Confira a conexão e tente novamente.");
    } finally {
      setSalvando(false);
    }
  }
  return <main className="legal-page">
    <section className="legal-primeiro">
      <img src="/assets/study-pro-sp-v8.svg" alt="Study Pro" width="80" />
      <h1>Antes de começar</h1>
      <p>Leia e aceite os termos para acessar sua nova conta.</p>
      <LeituraTermos aceitou={aceitou} aoMudar={setAceitou} />
      {erro && <p role="alert">{erro}</p>}
      <button className="legal-concluir" disabled={!aceitou || salvando} onClick={confirmar}>
        {salvando ? "Confirmando…" : "Entrar no Study Pro"}
      </button>
      <button className="legal-abrir" disabled={salvando} onClick={() => void sair()}>Sair sem aceitar</button>
    </section>
  </main>;
}
