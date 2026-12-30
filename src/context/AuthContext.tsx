/* Contexto exporta Provider e hook intencionalmente no mesmo módulo. */
/* oxlint-disable react/only-export-components */
import { registroTermos } from "../utils/aceiteTermos";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import type {
  Session,
  User,
} from "@supabase/supabase-js";

import {
  supabase,
} from "../lib/supabase";

type AuthContextValue = {
  usuario: User | null;
  sessao: Session | null;
  carregando: boolean;

  entrar: (
    email: string,
    senha: string
  ) => Promise<void>;

  cadastrar: (
    nome: string,
    email: string,
    senha: string,
    aceitouTermos: boolean,
    redirectTo?: string
  ) => Promise<{
    precisaConfirmarEmail: boolean;
  }>;

  entrarComGoogle: (
    redirectTo?: string
  ) => Promise<void>;

  recuperarSenha: (
    email: string
  ) => Promise<void>;

  sair: () => Promise<void>;
};

const ORIGEM_AUTH_PRODUCAO = "https://pmpe-study-pro-two.vercel.app";

const AuthContext =
  createContext<
    AuthContextValue | undefined
  >(undefined);

export function AuthProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [
    sessao,
    setSessao,
  ] = useState<Session | null>(
    null
  );

  const [
    carregando,
    setCarregando,
  ] = useState(true);

  useEffect(() => {
    let ativo = true;

    async function carregarSessao() {
      const {
        data,
        error,
      } =
        await supabase.auth.getSession();

      if (!ativo) {
        return;
      }

      if (error) {
        console.error(
          "Erro ao carregar sessão:",
          error
        );
      }

      setSessao(
        data.session
      );

      setCarregando(false);
    }

    void carregarSessao().catch((erro) => {
      if (!ativo) return;
      console.error("Erro ao iniciar sessão:", erro);
      setCarregando(false);
    });

    const {
      data: assinatura,
    } =
      supabase.auth.onAuthStateChange(
        (
          _evento,
          novaSessao
        ) => {
          if (!ativo) {
            return;
          }

          setSessao(
            novaSessao
          );

          setCarregando(false);
        }
      );

    return () => {
      ativo = false;

      assinatura.subscription
        .unsubscribe();
    };
  }, []);

  async function entrar(
    email: string,
    senha: string
  ) {
    const {
      error,
    } =
      await supabase.auth
        .signInWithPassword({
          email:
            email.trim(),
          password: senha,
        });

    if (error) {
      throw new Error(
        traduzirErro(
          error.message
        )
      );
    }
  }

  async function cadastrar(
    nome: string,
    email: string,
    senha: string,
    aceitouTermos: boolean,
    redirectTo?: string
  ) {
    if (!aceitouTermos) throw new Error("Leia e aceite os Termos de Uso para criar sua conta.");
    const {
      data,
      error,
    } =
      await supabase.auth.signUp({
        email:
          email.trim(),

        password:
          senha,

        options: {
          emailRedirectTo:
            redirectTo ??
            ORIGEM_AUTH_PRODUCAO,
          data: {
            ...registroTermos(),
            nome:
              nome.trim(),
          },
        },
      });

    if (error) {
      throw new Error(
        traduzirErro(
          error.message
        )
      );
    }

    return {
      precisaConfirmarEmail:
        !data.session,
    };
  }

  async function entrarComGoogle(
    redirectTo?: string
  ) {
    const {
      error,
    } =
      await supabase.auth
        .signInWithOAuth({
          provider: "google",
          options: {
            redirectTo:
              redirectTo ??
              ORIGEM_AUTH_PRODUCAO,
          },
        });

    if (error) {
      throw new Error(
        traduzirErro(
          error.message
        )
      );
    }
  }

  async function recuperarSenha(
    email: string
  ) {
    const redirectTo =
      `${ORIGEM_AUTH_PRODUCAO}/redefinir-senha`;

    const {
      error,
    } =
      await supabase.auth
        .resetPasswordForEmail(
          email.trim(),
          {
            redirectTo,
          }
        );

    if (error) {
      throw new Error(
        traduzirErro(
          error.message
        )
      );
    }
  }

  async function sair() {
    if (sessao?.user.id) {
      const id = sessao.user.id;
      await Promise.race([
        import("../services/avisosSegundoPlano").then(s => s.desligarPush(id)).catch(() => {}),
        new Promise(resolve => setTimeout(resolve, 2500)),
      ]);
    }
    const {
      error,
    } =
      // O padrão "global" também revogaria as sessões nos outros aparelhos.
      await supabase.auth.signOut({ scope: "local" });

    if (error) {
      throw new Error(
        traduzirErro(
          error.message
        )
      );
    }
  }

  const valor =
    useMemo(
      () => ({
        usuario:
          sessao?.user ??
          null,

        sessao,
        carregando,
        entrar,
        cadastrar,
        entrarComGoogle,
        recuperarSenha,
        sair,
      }),
      [
        sessao,
        carregando,
      ]
    );

  return (
    <AuthContext.Provider
      value={valor}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const contexto =
    useContext(
      AuthContext
    );

  if (!contexto) {
    throw new Error(
      "useAuth precisa estar dentro de AuthProvider."
    );
  }

  return contexto;
}

function traduzirErro(
  mensagem: string
) {
  const texto =
    mensagem.toLowerCase();

  if (
    texto.includes(
      "invalid login credentials"
    )
  ) {
    return "E-mail ou senha incorretos.";
  }

  if (
    texto.includes(
      "email not confirmed"
    )
  ) {
    return "Confirme seu e-mail antes de entrar.";
  }

  if (
    texto.includes(
      "user already registered"
    )
  ) {
    return "Já existe uma conta com este e-mail.";
  }

  if (
    texto.includes(
      "password should be at least"
    )
  ) {
    return "A senha não atende ao tamanho mínimo.";
  }

  if (
    texto.includes(
      "unable to validate email address"
    )
  ) {
    return "Digite um e-mail válido.";
  }

  if (
    texto.includes("provider is not enabled") ||
    texto.includes("unsupported provider")
  ) {
    return "O login com Google ainda não foi ativado no servidor.";
  }

  return mensagem;
}
