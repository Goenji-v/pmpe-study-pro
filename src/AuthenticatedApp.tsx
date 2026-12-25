import ProtectedRoute from "./components/ProtectedRoute";
import TelaCarregamento from "./components/TelaCarregamento";
import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";

import { precisaAceitarTermos } from "./utils/aceiteTermos";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { PARCERIAS_VISIVEIS } from "./config/recursos";

const PrimeiroAcesso = lazy(() => import("./pages/Legal/PrimeiroAcesso"));
const Auth = lazy(() => import("./pages/Auth/Auth"));
const RedefinirSenha = lazy(() => import("./pages/Auth/RedefinirSenha"));
const Convite = lazy(() => import("./pages/Convite/Convite"));
const PrivateApp = lazy(() => import("./PrivateApp"));

function ComAceite({ children }: { children: React.ReactNode }) {
  const { usuario } = useAuth();
  if (usuario && precisaAceitarTermos(usuario)) return <PrimeiroAcesso key={usuario.id} />;
  return children;
}

function CarregandoRota() {
  return <TelaCarregamento mensagem="Carregando dados..." />;
}

export default function AuthenticatedApp() {
  return (
    <AuthProvider>
      <Suspense fallback={<CarregandoRota />}>
        <Routes>
          <Route path="/login" element={<Auth />} />
          <Route path="/redefinir-senha" element={<RedefinirSenha />} />
          <Route
            path="/convite/:codigo"
            element={
              PARCERIAS_VISIVEIS
                ? <ComAceite><Convite /></ComAceite>
                : <Navigate to="/login" replace />
            }
          />
          <Route path="/*" element={<ProtectedRoute><ComAceite><PrivateApp /></ComAceite></ProtectedRoute>} />
        </Routes>
      </Suspense>
    </AuthProvider>
  );
}
