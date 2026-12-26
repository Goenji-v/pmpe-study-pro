import TelaCarregamento from "./components/TelaCarregamento";
import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";

import PWAInstallPrompt from "./components/PWAInstallPrompt/PWAInstallPrompt";

const AuthenticatedApp = lazy(() => import("./AuthenticatedApp"));
const TermosUso = lazy(() => import("./pages/Legal/TermosUso"));
const PoliticaPrivacidade = lazy(() => import("./pages/Legal/PoliticaPrivacidade"));
declare const __AMOSTRA_CONTEUDOS__: boolean;
const AmostraConteudos = __AMOSTRA_CONTEUDOS__ ? lazy(() => import("./pages/Demo/AmostraConteudos")) : null;
const Demo = lazy(() => import("./pages/Demo/Demo"));

function CarregandoRota() {
  return <TelaCarregamento mensagem="Carregando dados..." />;
}

export default function App() {
  return (
    <BrowserRouter>
      <PWAInstallPrompt />
      <Suspense fallback={<CarregandoRota />}>
        <Routes>
          <Route path="/termos" element={<TermosUso />} />
          <Route path="/privacidade" element={<PoliticaPrivacidade />} />
          {AmostraConteudos && <Route path="/amostra-conteudos" element={<AmostraConteudos />} />}
          <Route path="/demo" element={<Demo />} />
          <Route path="/*" element={<AuthenticatedApp />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
