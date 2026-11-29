import type { ReactNode } from "react";
import "../estilos/telas-study-pro.css";

const Icone = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">{children}</svg>
);

/** Moldura da tela de login: foto do lobo + 3 cartões à esquerda; children (o cartão do login) à direita. */
export default function LoginMoldura({ children }: { children: ReactNode }) {
  return (
    <main className="sp-login sp-entra">
      <section className="sp-login__foto" aria-hidden="true">
        <img className="sp-login__img" src="/assets/login-lobo.webp" alt="" />
        <div className="sp-feats">
          <div className="sp-feat">
            <Icone><path d="M7 18a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 8.5 4.5 4.5 0 0 1 17 18z" /></Icone>
            <div><strong>Sincronização</strong><span>Seus dados atualizados em todos os dispositivos.</span></div>
          </div>
          <div className="sp-feat">
            <Icone><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></Icone>
            <div><strong>Segurança</strong><span>Cada conta acessa somente os próprios registros.</span></div>
          </div>
          <div className="sp-feat">
            <Icone><path d="m3 17 6-6 4 4 8-8" /><path d="M15 7h6v6" /></Icone>
            <div><strong>Seu progresso</strong><span>Acompanhe sua evolução e mantenha o foco.</span></div>
          </div>
        </div>
      </section>
      <section className="sp-login__painel">{children}</section>
    </main>
  );
}