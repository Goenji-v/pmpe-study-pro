import { useEffect, useState } from "react";
import { supabase, SUPABASE_PUBLIC_URL } from "../../lib/supabase";
import type { MaterialEstudo } from "../../services/materiaisService";

type Consumo = { confirmados_bytes: number; reservados_bytes: number; limite_bytes: number };
type Estado = { status: "carregando" | "erro" } | { status: "ok"; consumo: Consumo };
const staging = SUPABASE_PUBLIC_URL === "https://isjzyyoqvftrltkctanw.supabase.co";
const mb = (bytes: number) => (bytes / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 2 });

function consumoValido(value: unknown): value is Consumo {
  if (!value || typeof value !== "object") return false;
  const obj = value as Partial<Consumo>;
  return [obj.confirmados_bytes, obj.reservados_bytes, obj.limite_bytes].every(n => typeof n === "number" && Number.isSafeInteger(n) && n >= 0) && obj.limite_bytes === 1_000_000_000;
}

function PainelPrevia({ materiais, carregando }: { materiais: MaterialEstudo[]; carregando: boolean }) {
  const [estado, setEstado] = useState<Estado>({ status: "carregando" });
  useEffect(() => {
    let ativo = true;
    let geracao = 0;
    function consultar() {
      const id = ++geracao;
      setEstado({ status: "carregando" });
      void (async () => {
        try {
          const { data, error } = await supabase.rpc("storage_engine_meu_consumo");
          if (!ativo || id !== geracao) return;
          setEstado(!error && consumoValido(data) ? { status: "ok", consumo: data } : { status: "erro" });
        } catch {
          if (ativo && id === geracao) setEstado({ status: "erro" });
        }
      })();
    }
    consultar();
    const { data: { subscription } } = supabase.auth.onAuthStateChange(event => {
      if (event === "SIGNED_OUT" || event === "SIGNED_IN" || event === "USER_UPDATED") {
        ++geracao;
        setEstado({ status: "carregando" });
        if (event !== "SIGNED_OUT") setTimeout(() => { if (ativo) consultar(); }, 0);
      }
    });
    return () => { ativo = false; subscription.unsubscribe(); };
  }, [materiais.length]);
  const arquivos = materiais.filter(item => item.tipo === "arquivo");
  const conhecidos = arquivos.filter(item => Number.isSafeInteger(item.tamanhoBytes) && (item.tamanhoBytes ?? -1) >= 0);
  const total = conhecidos.reduce((soma, item) => soma + (item.tamanhoBytes ?? 0), 0);
  const consumo = estado.status === "ok" ? estado.consumo : null;
  const usados = consumo ? consumo.confirmados_bytes + consumo.reservados_bytes : 0;
  return (
    <section className="materiais-armazenamento" aria-label="Meu armazenamento">
      <h2>Meu armazenamento</h2>
      <p>{carregando ? "Consultando materiais..." : `${mb(total)} MB nos materiais catalogados (${arquivos.length} arquivos).`}</p>
      {!carregando && conhecidos.length !== arquivos.length && <p>Alguns arquivos não têm tamanho registrado; o total é parcial.</p>}
      <div className="materiais-armazenamento-cota">
        <strong>Cloudflare R2 — prévia</strong>
        {consumo ? <>
          <p>{mb(usados)} MB de {mb(consumo.limite_bytes)} MB reservados ou confirmados</p>
          <progress aria-label="Cota R2 utilizada" value={Math.min(usados, consumo.limite_bytes)} max={consumo.limite_bytes} />
        </> : <p role="status">{estado.status === "erro" ? "Consumo R2 indisponível." : "Consultando cota R2..."}</p>}
        <p>Os arquivos anteriores permanecem no Supabase. O R2 é um piloto opcional na prévia, quando liberado.</p>
      </div>
    </section>
  );
}
export function PainelArmazenamento(props: { materiais: MaterialEstudo[]; carregando: boolean }) {
  return staging ? <PainelPrevia {...props} /> : null;
}
