import {
  useState,
  type FormEvent,
} from "react";

import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";

import {
  ArrowRight,
  Database,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ShieldCheck,
  UserRound,
} from "lucide-react";

import LoginMoldura from "../../components/LoginMoldura";
import LoginCartao from "../../components/LoginCartao";
import TelaCarregamento from "../../components/TelaCarregamento";
import { PARCERIAS_VISIVEIS } from "../../config/recursos";
import {
  limparTentativasLogin,
  obterSegundosBloqueioLogin,
  registrarFalhaLogin,
} from "../../utils/loginAttemptGuard";

import {
  useAuth,
} from "../../context/AuthContext";

type Modo =
  | "login"
  | "cadastro"
  | "recuperar";

const EMAIL_LEMBRADO_CHAVE = "pmpe-study-pro-email";
const ORIGEM_AUTH_PRODUCAO = "https://pmpe-study-pro-two.vercel.app";

export default function Auth() {
  const {
    usuario,
    carregando,
    entrar,
    cadastrar,
    entrarComGoogle,
    recuperarSenha,
  } = useAuth();

  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const convite = PARCERIAS_VISIVEIS ? searchParams.get("convite") : null;

  const [modo, setModo] = useState<Modo>(
    searchParams.get("modo") === "cadastro" ? "cadastro" : "login"
  );
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState(() => {
    try {
      return window.localStorage.getItem(EMAIL_LEMBRADO_CHAVE) ?? "";
    } catch {
      return "";
    }
  });
  const [senha, setSenha] = useState("");
  const [confirmarSenha, setConfirmarSenha] = useState("");
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [mostrarConfirmarSenha, setMostrarConfirmarSenha] = useState(false);
  const [lembrar, setLembrar] = useState(() => {
    try {
      return Boolean(window.localStorage.getItem(EMAIL_LEMBRADO_CHAVE));
    } catch {
      return false;
    }
  });
  const [enviando, setEnviando] = useState(false);
  const [enviandoGoogle, setEnviandoGoogle] = useState(false);
  const [erro, setErro] = useState("");
  const [mensagem, setMensagem] = useState("");

  if (carregando) return <TelaCarregamento mensagem="Verificando sua conta..." />;

  if (!carregando && usuario) {
    return (
      <Navigate
        to={convite ? `/convite/${encodeURIComponent(convite)}` : "/"}
        replace
      />
    );
  }

  const origem =
    (
      location.state as
        | { origem?: string }
        | null
    )?.origem ?? (convite ? `/convite/${encodeURIComponent(convite)}` : "/");

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();

    if (enviando) {
      return;
    }

    setErro("");
    setMensagem("");

    try {
      setEnviando(true);

      if (modo === "login") {
        validarEmailSenha();

        const segundosBloqueio = obterSegundosBloqueioLogin(window.localStorage);
        if (segundosBloqueio > 0) {
          throw new Error(
            `Muitas tentativas seguidas. Aguarde ${segundosBloqueio}s e tente novamente.`
          );
        }

        try {
          await entrar(email, senha);
          limparTentativasLogin(window.localStorage);
        } catch (erroLogin) {
          const bloqueioCriado = registrarFalhaLogin(window.localStorage);
          if (bloqueioCriado > 0) {
            throw new Error(
              `Muitas tentativas seguidas. Aguarde ${bloqueioCriado}s e tente novamente.`
            );
          }
          throw erroLogin;
        }

        try {
          if (lembrar) {
            window.localStorage.setItem(EMAIL_LEMBRADO_CHAVE, email.trim());
          } else {
            window.localStorage.removeItem(EMAIL_LEMBRADO_CHAVE);
          }
        } catch {
          // O login continua normalmente mesmo se o navegador bloquear o armazenamento local.
        }

        navigate(origem, { replace: true });
        return;
      }

      if (modo === "cadastro") {
        validarCadastro();

        const resultado = await cadastrar(
          nome,
          email,
          senha,
          convite
            ? `${ORIGEM_AUTH_PRODUCAO}/convite/${encodeURIComponent(convite)}`
            : ORIGEM_AUTH_PRODUCAO
        );

        if (resultado.precisaConfirmarEmail) {
          setMensagem("Conta criada. Confira seu e-mail para confirmar o cadastro.");
          setModo("login");
        } else {
          navigate(origem, { replace: true });
        }

        return;
      }

      validarEmail();
      await recuperarSenha(email);
      setMensagem("Enviamos as instruções de recuperação para seu e-mail.");
    } catch (erroEnvio) {
      setErro(
        erroEnvio instanceof Error
          ? erroEnvio.message
          : "Não foi possível concluir a operação."
      );
    } finally {
      setEnviando(false);
    }
  }

  async function entrarGoogle() {
    if (enviando || enviandoGoogle) {
      return;
    }

    setErro("");
    setMensagem("");

    try {
      setEnviandoGoogle(true);

      const destino =
        origem === "/"
          ? ORIGEM_AUTH_PRODUCAO
          : origem.startsWith("/")
            ? `${ORIGEM_AUTH_PRODUCAO}${origem}`
            : ORIGEM_AUTH_PRODUCAO;

      await entrarComGoogle(destino);
    } catch (erroGoogle) {
      setErro(
        erroGoogle instanceof Error
          ? erroGoogle.message
          : "Não foi possível entrar com o Google."
      );
      setEnviandoGoogle(false);
    }
  }

  function validarEmail() {
    if (!email.trim() || !email.includes("@")) {
      throw new Error("Digite um e-mail válido.");
    }
  }

  function validarEmailSenha() {
    validarEmail();

    if (!senha) {
      throw new Error("Digite sua senha.");
    }
  }

  function validarCadastro() {
    validarEmail();

    if (nome.trim().length < 2) {
      throw new Error("Digite seu nome.");
    }

    if (senha.length < 8) {
      throw new Error("A senha precisa ter pelo menos 8 caracteres.");
    }

    if (senha !== confirmarSenha) {
      throw new Error("As senhas não coincidem.");
    }
  }

  function trocarModo(novoModo: Modo) {
    setModo(novoModo);
    setErro("");
    setMensagem("");
    setSenha("");
    setConfirmarSenha("");
    setMostrarSenha(false);
    setMostrarConfirmarSenha(false);
  }

  return (
    <LoginMoldura>
      <LoginCartao>
          <div className="sp-topo">
            <span className="sp-eyebrow">
              {modo === "login"
                ? "ACESSAR CONTA"
                : modo === "cadastro"
                  ? "CRIAR CONTA"
                  : "RECUPERAR ACESSO"}
            </span>

            <h1>
              {modo === "login"
                ? "Entrar"
                : modo === "cadastro"
                  ? "Cadastro"
                  : "Recuperar senha"}
            </h1>

            <p className="sp-login__sub">
              {modo === "login"
                ? "Use seu e-mail e senha para continuar."
                : modo === "cadastro"
                  ? "Crie sua conta para manter seus dados sincronizados."
                  : "Informe o e-mail cadastrado para recuperar o acesso."}
            </p>
          </div>

          {modo !== "recuperar" && (
            <div className="sp-social">
              <button
                type="button"
                className="sp-google"
                onClick={() => void entrarGoogle()}
                disabled={enviando || enviandoGoogle}
              >
                <span className="sp-google-marca" aria-hidden="true">G</span>
                <span>{enviandoGoogle ? "Conectando..." : "Continuar com Google"}</span>
              </button>

              <div className="sp-ou" aria-hidden="true">ou</div>
            </div>
          )}

          <form onSubmit={enviar} className="sp-form">
            {modo === "cadastro" && (
              <div className="sp-campo">
                <label htmlFor="auth-nome">
                  <span>Nome</span>
                </label>
                <div className="sp-input">
                  <span className="sp-ico"><UserRound size={19} aria-hidden="true" /></span>
                  <input
                    id="auth-nome"
                    type="text"
                    value={nome}
                    onChange={(evento) => setNome(evento.target.value)}
                    autoComplete="name"
                    placeholder="Seu nome"
                  />
                </div>
              </div>
            )}

            <div className="sp-campo">
              <label htmlFor="auth-email">
                <span>E-mail</span>
              </label>
              <div className="sp-input">
                <span className="sp-ico"><Mail size={19} aria-hidden="true" /></span>
                <input
                  id="auth-email"
                  type="email"
                  value={email}
                  onChange={(evento) => setEmail(evento.target.value)}
                  autoComplete="email"
                  placeholder="seuemail@exemplo.com"
                />
              </div>
            </div>

            {modo !== "recuperar" && (
              <div className="sp-campo">
                <label htmlFor="auth-senha">
                  <span>Senha</span>
                </label>
                <div className="sp-input sp-input-senha">
                  <span className="sp-ico"><LockKeyhole size={19} aria-hidden="true" /></span>
                  <input
                    id="auth-senha"
                    type={mostrarSenha ? "text" : "password"}
                    value={senha}
                    onChange={(evento) => setSenha(evento.target.value)}
                    autoComplete={modo === "cadastro" ? "new-password" : "current-password"}
                    minLength={modo === "cadastro" ? 8 : undefined}
                    placeholder="Sua senha"
                  />
                  <button
                    type="button"
                    className="sp-olho"
                    onClick={() => setMostrarSenha((valor) => !valor)}
                    aria-label={mostrarSenha ? "Ocultar senha" : "Mostrar senha"}
                    title={mostrarSenha ? "Ocultar senha" : "Mostrar senha"}
                  >
                    {mostrarSenha ? <EyeOff size={20} /> : <Eye size={20} />}
                  </button>
                </div>
              </div>
            )}

            {modo === "cadastro" && (
              <div className="sp-campo">
                <label htmlFor="auth-confirmar-senha">
                  <span>Confirmar senha</span>
                </label>
                <div className="sp-input sp-input-senha">
                  <span className="sp-ico"><LockKeyhole size={19} aria-hidden="true" /></span>
                  <input
                    id="auth-confirmar-senha"
                    type={mostrarConfirmarSenha ? "text" : "password"}
                    value={confirmarSenha}
                    onChange={(evento) => setConfirmarSenha(evento.target.value)}
                    autoComplete="new-password"
                    minLength={8}
                    placeholder="Repita a senha"
                  />
                  <button
                    type="button"
                    className="sp-olho"
                    onClick={() => setMostrarConfirmarSenha((valor) => !valor)}
                    aria-label={mostrarConfirmarSenha ? "Ocultar confirmação da senha" : "Mostrar confirmação da senha"}
                    title={mostrarConfirmarSenha ? "Ocultar senha" : "Mostrar senha"}
                  >
                    {mostrarConfirmarSenha ? <EyeOff size={20} /> : <Eye size={20} />}
                  </button>
                </div>
              </div>
            )}

            {modo === "login" && (
              <div className="sp-lembra">
                <label className="sp-lembrar">
                  <input
                    type="checkbox"
                    checked={lembrar}
                    onChange={(evento) => setLembrar(evento.target.checked)}
                  />
                  <span aria-hidden="true" />
                  Lembrar de mim
                </label>

                <button
                  type="button"
                  className="sp-link"
                  onClick={() => trocarModo("recuperar")}
                >
                  Esqueci minha senha?
                </button>
              </div>
            )}

            {erro && <div className="sp-erro" role="alert">{erro}</div>}
            {mensagem && <div className="sp-sucesso" role="status">{mensagem}</div>}

            <button
              type="submit"
              disabled={enviando}
              className="sp-botao"
            >
              <span>
                {enviando
                  ? modo === "login" ? "Entrando..." : "Aguarde..."
                  : modo === "login"
                    ? "Entrar"
                    : modo === "cadastro"
                      ? "Criar conta"
                      : "Enviar instruções"}
              </span>
              {modo === "login" && !enviando && <ArrowRight size={20} aria-hidden="true" />}
            </button>
          </form>

          {modo === "login" && (
            <div className="sp-seguranca">
              <div className="sp-seguro">
                <div className="sp-ico">
                  <ShieldCheck size={27} strokeWidth={2.1} />
                </div>
                <div>
                  <strong>Seus dados estão protegidos</strong>
                  <span>
                    Acesso autenticado e boas práticas de proteção da sua conta.
                  </span>
                </div>
              </div>

              <div className="sp-selos" aria-label="Recursos de segurança">
                <span>
                  <LockKeyhole size={18} />
                  <small>Conexão segura<br />(SSL)</small>
                </span>
                <span>
                  <Database size={18} />
                  <small>Dados<br />protegidos</small>
                </span>
                <span>
                  <ShieldCheck size={18} />
                  <small>Privacidade<br />e LGPD</small>
                </span>
              </div>
            </div>
          )}

          <div className="sp-conta">
            {modo === "login" ? (
              <p>
                Ainda não possui uma conta?{" "}
                <button type="button" onClick={() => trocarModo("cadastro")}>
                  Criar conta
                </button>
              </p>
            ) : (
              <button type="button" onClick={() => trocarModo("login")}>
                ← Voltar para o login
              </button>
            )}

            <nav className="sp-legal" aria-label="Documentos legais">
              <Link to="/termos">Termos de Uso</Link>
              <span aria-hidden="true">•</span>
              <Link to="/privacidade">Política de Privacidade</Link>
            </nav>

            {modo === "cadastro" && (
              <small className="sp-legal-aviso">
                Ao criar sua conta, você declara ter lido os documentos aplicáveis ao uso do Study Pro.
              </small>
            )}
          </div>
      </LoginCartao>
    </LoginMoldura>
  );
}
