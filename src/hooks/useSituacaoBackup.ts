import { useSyncExternalStore } from "react";
import { useAuth } from "../context/AuthContext";
import { observarBackup, situacaoBackup } from "../services/seguranca/filaBackup";

export function useSituacaoBackup() {
  const { usuario } = useAuth();
  return useSyncExternalStore(observarBackup, () => situacaoBackup(usuario?.id));
}
