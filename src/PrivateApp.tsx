import { TutorialProvider } from "./components/Tutorial/controle";
import { carregarBackup, carregarConfiguracoes } from "./components/rotasConta";
import AberturaInterface, { RotaInicialPronta } from "./components/AberturaInterface";
import LeitorMaterial from "./components/LeitorMaterial/LeitorMaterial";
import RetomarNavegacao from "./components/RetomarNavegacao/RetomarNavegacao";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";


import "./styles/mobile.css";
import "./styles/visual-final.css";
import "./styles/visual-3d.css";
import "./styles/sidebar-organizado.css";
import "./styles/app-premium.css";
import "./styles/mobile-density.css";
import "./styles/mobile-dashboard-fixes.css";
import "./styles/visual-qa-final.css";
import "./styles/responsive-critical-fixes.css";
import "./components/BetaMonitor/BetaMonitorProducao.css";
import "./components/Sidebar/SidebarPremiumVisual.css";
import "./pages/Dashboard/DashboardHeroPremium.css";
import "./styles/premium-polish-final.css";
import "./components/StudyProIcons/StudyProIcons.css";
import temaPainelUrl from "./styles/study-pro-neon-preview.css?url";
import Sidebar from "./components/Sidebar/Sidebar";
import Header from "./components/Header/Header";
import ErrorBoundary from "./components/ErrorBoundary/ErrorBoundary";
import AvisoArmazenamento from "./components/AvisoArmazenamento/AvisoArmazenamento";
import RuntimeErrorGuard from "./components/RuntimeErrorGuard/RuntimeErrorGuard";
import QuestaoIACronometroBridge from "./components/QuestaoIACronometroBridge/QuestaoIACronometroBridge";
import CentralRedacaoBridge from "./components/CentralRedacaoBridge/CentralRedacaoBridge";
import PersonalizacaoBridge from "./components/PersonalizacaoBridge/PersonalizacaoBridge";
import DeferredAppExtras from "./components/DeferredAppExtras/DeferredAppExtras";
import CommercialAccessGate from "./components/CommercialAccessGate/CommercialAccessGate";
import { armazenamentoSessaoDaConta as sessionStorage } from "./services/armazenamentoConta";
import { PARCERIAS_VISIVEIS } from "./config/recursos";

import { AppProvider } from "./context/AppContext";
import { ToastProvider } from "./context/ToastContext";
import { CronometroProvider } from "./context/CronometroContext";

const PlanoEditalGateway = lazy(() => import("./pages/PlanoEdital/PlanoEditalGatewayCursos"));
const MeuEdital = lazy(() => import("./pages/MeuEdital/MeuEdital"));
const Cursos = lazy(() => import("./pages/Cursos/Cursos"));
const Loja = lazy(() => import("./pages/Loja/Loja"));
const ResolverSimuladoIA = lazy(() => import("./pages/ResolverSimuladoIA/ResolverSimuladoIA"));
const MeusSimuladosIA = lazy(() => import("./pages/MeusSimuladosIA/MeusSimuladosIA"));
const RevisaoCadernoIA = lazy(() => import("./pages/RevisaoCadernoIA/RevisaoCadernoIA"));
const CronogramaGateway = lazy(() => import("./pages/CronogramaIA/CronogramaGateway"));
const GerarSimuladoIA = lazy(() => import("./pages/GerarSimuladoIA/GerarSimuladoIA"));
const CentroMateriais = lazy(() => import("./pages/CentroMateriais/CentroMateriais"));
const LixeiraPage = lazy(() => import("./pages/LixeiraPage/LixeiraPage"));

const carregarDashboard = () => import("./pages/Dashboard/Dashboard");
const Dashboard = lazy(carregarDashboard);
const ResumoSemanal = lazy(() => import("./pages/Dashboard/ResumoSemanal"));
const Estudos = lazy(() => import("./pages/Estudos/Estudos"));
const Questoes = lazy(() => import("./pages/Questoes/Questoes"));
const Historico = lazy(() => import("./pages/Historico/Historico"));
const Estatisticas = lazy(() => import("./pages/Estatisticas/Estatisticas"));
const Revisoes = lazy(() => import("./pages/Revisoes/Revisoes"));
const CentralEstudosGateway = lazy(() => import("./pages/CentralEstudos/CentralEstudosGateway"));
const HistoricoSessoes = lazy(() => import("./pages/HistoricoSessoes/HistoricoSessoes"));
const SimuladosGateway = lazy(() => import("./pages/Simulados/SimuladosGateway"));
const SimuladosOficiais = lazy(() => import("./pages/SimuladosOficiais/SimuladosOficiais"));
const SimuladoOficial = lazy(() => import("./pages/SimuladoOficial/SimuladoOficial"));
const SimuladoPdf = lazy(() => import("./pages/SimuladoPdf/SimuladoPdf"));
const Backup = lazy(carregarBackup);
const CentralQuestoes = lazy(() => import("./pages/CentralQuestoes/CentralQuestoes"));
const Configuracoes = lazy(carregarConfiguracoes);
const BancoQuestoes = lazy(() => import("./pages/BancoQuestoes/BancoQuestoes"));
const InteligenciaHub = lazy(() => import("./pages/InteligenciaHub/InteligenciaHub"));
const EstatisticasSimuladoIA = lazy(() => import("./pages/EstatisticasSimuladoIA/EstatisticasSimuladoIA"));
const EstatisticasSessoes = lazy(() => import("./pages/EstatisticasSessoes/EstatisticasSessoes"));
const CentralDesempenho = lazy(() => import("./pages/CentralDesempenho/CentralDesempenho"));
const Calendario = lazy(() => import("./pages/Calendario/Calendario"));
const NotFound = lazy(() => import("./pages/NotFound/NotFound"));
const Ranking = lazy(() => import("./pages/Ranking/Ranking"));
const Admin = lazy(() => import("./pages/Admin/Admin"));
const Conquistas = lazy(() => import("./pages/Conquistas/Conquistas"));
const PerfilPublico = lazy(() => import("./pages/Perfil/PerfilPublico"));
const Perfil = lazy(() => import("./pages/Perfil/Perfil"));
const Parceiro = lazy(() => import("./pages/Parceiro/Parceiro"));
const ParceiroCursos = lazy(() => import("./pages/ParceiroCursos/ParceiroCursos"));
const ParceiroSimulados = lazy(() => import("./pages/ParceiroSimulados/ParceiroSimulados"));
const MeuAcesso = lazy(() => import("./pages/MeuAcesso/MeuAcesso"));
const DashboardGamificacaoSpotlight = lazy(
  () => import("./components/DashboardGamificacaoSpotlight/DashboardGamificacaoSpotlight")
);

function CarregandoRota() {
  return <p role="status">Abrindo seção…</p>;
}

function ConteudoPrivado() {
  const location = useLocation();
  const paginaDashboard = location.pathname === "/";
  useEffect(() => {
    // Sobrepõe o download do código à validação do acesso, sem antecipar dados.
    if (paginaDashboard) void carregarDashboard().catch(() => undefined);
  }, [paginaDashboard]);
  const paginaGeradorIA = location.pathname === "/gerar-simulado-ia";
  const [geradorIAMontado, setGeradorIAMontado] = useState(paginaGeradorIA);
  const [geradorIAInstancia, setGeradorIAInstancia] = useState(0);
  const geradorIAMontadoRef = useRef(paginaGeradorIA);

  useEffect(() => {
    if (!paginaGeradorIA) return;

    const temNovaSolicitacao =
      sessionStorage.getItem("pmpe:gerar-ia:modo") !== null ||
      sessionStorage.getItem("pmpe:gerar-ia:prefill") !== null;

    if (geradorIAMontadoRef.current && temNovaSolicitacao) {
      setGeradorIAInstancia((atual) => atual + 1);
    }

    geradorIAMontadoRef.current = true;
    setGeradorIAMontado(true);
  }, [location.key, paginaGeradorIA]);

  return (
      <CommercialAccessGate>
      <ToastProvider>
        <RuntimeErrorGuard />
        <AppProvider>
          <AberturaInterface>
          <PersonalizacaoBridge />
          <RetomarNavegacao />
          <LeitorMaterial />
          {paginaDashboard && (
            <Suspense fallback={null}>
              <DashboardGamificacaoSpotlight />
            </Suspense>
          )}
          <DeferredAppExtras />
          <CronometroProvider>
            <QuestaoIACronometroBridge />
            <CentralRedacaoBridge />
          <TutorialProvider>
            <div className="layout study-pro-neon">

              <Sidebar />

              <div className="content">
                <Header />
                <AvisoArmazenamento />

                <main onFocusCapture={selecionarZero} onClickCapture={selecionarZero} className={`page ${paginaDashboard ? "page-dashboard" : "page-interna"}`}>
                  <div id="inicio-primeiros-passos" />
                  {(geradorIAMontado || paginaGeradorIA) && (
                    <div hidden={!paginaGeradorIA}>
                      <Suspense fallback={<CarregandoRota />}>
                        <link rel="stylesheet" href={temaPainelUrl} precedence="tema-painel" />
                        <GerarSimuladoIA key={geradorIAInstancia} />
                        {paginaGeradorIA && <RotaInicialPronta />}
                      </Suspense>
                    </div>
                  )}

                  {!paginaGeradorIA && (
                    <Suspense fallback={<CarregandoRota />}>
                      <link rel="stylesheet" href={temaPainelUrl} precedence="tema-painel" />
                      <Routes>
                        <Route path="/" element={<Dashboard />} />

                        <Route path="/meu-edital" element={<MeuEdital />} />
                        <Route path="/cursos" element={<Cursos />} />
                        <Route path="/curso-mentoria" element={<Navigate to="/cursos" replace />} />
                        <Route path="/plano" element={<PlanoEditalGateway />} />
                        <Route path="/plano-estudos" element={<PlanoEditalGateway />} />

                        <Route path="/calendario" element={<Calendario />} />
                        <Route path="/cronograma-ia" element={<CronogramaGateway />} />
                        <Route path="/central-estudos" element={<CentralEstudosGateway />} />
                        <Route path="/materiais" element={<CentroMateriais />} />
                        <Route path="/lixeira" element={<LixeiraPage />} />
                        <Route path="/inteligencia" element={<InteligenciaHub />} />

                        <Route path="/estudos" element={<Estudos />} />
                        <Route path="/conteudos" element={<Estudos />} />
                        <Route path="/buscar" element={<Estudos />} />
                        <Route path="/pesquisa" element={<Estudos />} />
                        <Route path="/search" element={<Estudos />} />

                        <Route path="/revisoes" element={<Revisoes />} />

                        <Route path="/questoes" element={<CentralQuestoes />} />
                        <Route path="/registrar-questoes" element={<Questoes />} />
                        <Route path="/historico" element={<Historico />} />
                        <Route path="/banco-questoes" element={<BancoQuestoes />} />
                        <Route path="/estatisticas" element={<Estatisticas />} />
                        <Route path="/resumo-semanal" element={<ResumoSemanal />} />

                        <Route path="/simulados" element={<SimuladosGateway />} />
                        <Route path="/simulados-oficiais" element={<SimuladosOficiais />} />
                        <Route path="/simulado-oficial/:id" element={<SimuladoOficial />} />
                        <Route path="/simulado-pdf" element={<SimuladoPdf />} />
                        <Route path="/resolver-simulado-ia" element={<MeusSimuladosIA />} />
                        <Route path="/caderno-questoes" element={<MeusSimuladosIA />} />
                        <Route path="/resolver-simulado-ia/prova" element={<ResolverSimuladoIA />} />
                        <Route path="/resolver-simulado-ia/revisao/:cadernoId" element={<RevisaoCadernoIA />} />
                        <Route path="/gerar-simulado-ia" element={<GerarSimuladoIA />} />
                        <Route path="/estatisticas-simulado-ia" element={<EstatisticasSimuladoIA />} />

                        <Route path="/desempenho" element={<CentralDesempenho />} />
                        <Route path="/historico-sessoes" element={<HistoricoSessoes />} />
                        <Route path="/estatisticas-sessoes" element={<EstatisticasSessoes />} />
                        <Route path="/perfil" element={<Perfil />} />
                        <Route path="/perfil/:usuarioId" element={<PerfilPublico />} />
                        <Route path="/ranking" element={<Ranking />} />
                        <Route path="/conquistas" element={<Conquistas />} />
                        <Route path="/loja" element={<Loja />} />

                        <Route
                          path="/relatorio-inteligente"
                          element={<Navigate to="/inteligencia?aba=relatorio" replace />}
                        />
                        <Route
                          path="/ia-coach"
                          element={<Navigate to="/inteligencia?aba=coach" replace />}
                        />

                        <Route path="/backup" element={<Backup />} />
                        <Route path="/configuracoes" element={<Configuracoes />} />
                        <Route path="/admin" element={<Admin />} />
                        <Route path="/parceiro" element={PARCERIAS_VISIVEIS ? <Parceiro /> : <Navigate to="/" replace />} />
                        <Route path="/parceiro/mentoria" element={PARCERIAS_VISIVEIS ? <Navigate to="/parceiro/cursos" replace /> : <Navigate to="/" replace />} />
                        <Route path="/parceiro/mentoria/aluno/:userId" element={PARCERIAS_VISIVEIS ? <Navigate to="/parceiro" replace /> : <Navigate to="/" replace />} />
                        <Route path="/parceiro/cursos" element={PARCERIAS_VISIVEIS ? <ParceiroCursos /> : <Navigate to="/" replace />} />
                        <Route path="/parceiro/simulados" element={PARCERIAS_VISIVEIS ? <ParceiroSimulados /> : <Navigate to="/" replace />} />
                        <Route path="/parceiro/relatorios" element={PARCERIAS_VISIVEIS ? <Navigate to="/parceiro" replace /> : <Navigate to="/" replace />} />
                        <Route path="/meu-acesso" element={PARCERIAS_VISIVEIS ? <MeuAcesso /> : <Navigate to="/" replace />} />

                        <Route path="*" element={<NotFound />} />
                      </Routes>
                      <RotaInicialPronta />
                    </Suspense>
                  )}
                </main>
              </div>
            </div>
          </TutorialProvider>
          </CronometroProvider>
          </AberturaInterface>
        </AppProvider>
      </ToastProvider>
      </CommercialAccessGate>
  );
}


function selecionarZero({ target }: { target: EventTarget }) {
  if (target instanceof HTMLInputElement && target.type === "number" && target.value === "0") target.select();
}

export default function PrivateApp() {
  return (
    <ErrorBoundary>
      <ConteudoPrivado />
    </ErrorBoundary>
  );
}
