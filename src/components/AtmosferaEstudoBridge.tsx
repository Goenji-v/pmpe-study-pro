import { useLayoutEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { useCronometro } from "../context/CronometroContext";
import { useAtmosfera } from "./LoginAtmosfera";

/** Observa a sessão real sem modificar cronômetro, histórico ou sincronização. */
export default function AtmosferaEstudoBridge() {
  const { usuario } = useAuth();
  const { sessaoAtiva } = useCronometro();
  const { marcarAreaPronta, marcarEstudo } = useAtmosfera();
  const id = usuario?.id;
  const iniciado = sessaoAtiva.status === "rodando" || sessaoAtiva.status === "pausado";
  useLayoutEffect(() => {
    if (!id) return;
    if (iniciado) marcarEstudo(id);
    marcarAreaPronta(id);
  }, [id, iniciado, marcarAreaPronta, marcarEstudo]);
  return null;
}
