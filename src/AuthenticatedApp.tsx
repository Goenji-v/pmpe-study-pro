import TelaCarregamento from "./components/TelaCarregamento";
import { AtmosferaProvider } from "./components/LoginAtmosfera";
import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";

import { AuthProvider } from "./context/AuthContext";
import { PARCERIAS_VISIVEIS } from "./config/recursos";

const Auth = lazy(() => import("./pages/Auth/Auth"));
const RedefinirSenha = lazy(() => import("./pages/Auth/RedefinirSenha"));
const Convite = lazy(() => import("./pages/Convite/Convite"));
const PrivateApp = lazy(() => import("./PrivateApp"));

function CarregandoRota() {
  return <TelaCarregamento mensagem="Carregando dados..." />;
}

export default function AuthenticatedApp() {
  return (
    <AuthProvider>
      <AtmosferaProvider>
      <Suspense fallback={<CarregandoRota />}>
        <Routes>
          <Route path="/login" element={<Auth />} />
          <Route path="/redefinir-senha" element={<RedefinirSenha />} />
          <Route
            path="/convite/:codigo"
            element={
              PARCERIAS_VISIVEIS
                ? <Convite />
                : <Navigate to="/login" replace />
            }
          />
          <Route path="/*" element={<PrivateApp />} />
        </Routes>
      </Suspense>
      </AtmosferaProvider>
    </AuthProvider>
  );
}
