import type { ReactNode } from "react";
import LoginMusicaYoutube from "./LoginMusicaYoutube";

/** Arte e marca independentes, sem interferir no formulário de autenticação. */
export default function LoginMoldura({ children }: { children: ReactNode }) {
  return (
    <main className="sp-login sp-entra sp-login--youtube">
      <section className="sp-login__foto" aria-hidden="true">
        <div className="sp-login__arte">
          <div className="sp-login__lobo">
            <img className="sp-login__img" src="/assets/login-lobo.webp" alt="" />
          </div>
          <div className="sp-login__emblema">
            <img src="/assets/logo-emblema.webp" alt="" />
          </div>
          <div className="sp-login__marca">
            <img src="/assets/logo-nome.webp" alt="" />
          </div>
        </div>
      </section>
      <section className="sp-login__painel">{children}</section>
      <LoginMusicaYoutube />
    </main>
  );
}
