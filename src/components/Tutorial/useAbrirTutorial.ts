import { createContext, useContext } from "react";

export type Modo = "completo" | "pagina";
export const AbrirTutorial = createContext<(modo: Modo) => void>(() => {});
export const useAbrirTutorial = () => useContext(AbrirTutorial);
