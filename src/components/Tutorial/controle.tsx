import { lazy, Suspense, useState, type ReactNode } from "react";
import { useApp } from "../../context/AppContext";
import { AbrirTutorial, TutorialAtivo, type Modo } from "./useAbrirTutorial";

const Tutorial = lazy(() => import("./Tutorial"));

export function TutorialProvider({ children }: { children: ReactNode }) {
  const { configuracoes, setConfiguracoes } = useApp();
  const [modo, abrir] = useState<Modo | null>(null);
  const boasVindas = configuracoes.tutorialPendente === true;
  function escolher(opcao: Modo | null) {
    if (boasVindas) setConfiguracoes(atual => ({ ...atual, tutorialPendente: false }));
    abrir(opcao);
  }

  return <AbrirTutorial.Provider value={abrir}>
    <TutorialAtivo.Provider value={modo === "geral" || modo === "completo"}>
      {children}
    </TutorialAtivo.Provider>
    {(boasVindas || modo) && <Suspense fallback={null}>
      <Tutorial modo={modo} escolher={escolher} />
    </Suspense>}
  </AbrirTutorial.Provider>;
}
