import type { ReactNode } from "react";

/** Moldura estritamente visual: o formulário, estados e handlers ficam em Auth. */
export default function LoginCartao({ children }: { children: ReactNode }) {
  return <div className="sp-card">{children}</div>;
}
