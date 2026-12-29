import { createContext, useContext } from "react";

export type Modo = "completo" | "geral" | "pagina";
export const TutorialAtivo = createContext(false);
export const useTutorialAtivo = () => useContext(TutorialAtivo);
export const AbrirTutorial = createContext<(modo: Modo) => void>(() => {});
export const useAbrirTutorial = () => useContext(AbrirTutorial);
