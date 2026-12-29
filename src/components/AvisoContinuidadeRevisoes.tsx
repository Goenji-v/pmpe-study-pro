import { useMemo } from "react";
import { X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { useToast } from "../context/ToastContext";
import { auditarContinuidadeRevisoes, recuperarContinuidadeRevisoes } from "../utils/continuidadeRevisoes";
import "./AvisoContinuidadeRevisoes.css";

export default function AvisoContinuidadeRevisoes({ noPainel = false }: { noPainel?: boolean }) {
  const { materias, sessoes, questoes, revisoes, setRevisoes, configuracoes, setConfiguracoes } = useApp();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const auditoria = useMemo(() => auditarContinuidadeRevisoes({ materias, sessoes, questoes, revisoes }),
    [materias, sessoes, questoes, revisoes]);
  const semIdentificacao = [...new Map(auditoria.semIdentificacao.map((r) =>
    [r.materia + ":" + r.assunto, r])).values()];
  const total = auditoria.lacunas.length;
  const podeReativar = !noPainel && configuracoes.ocultarAvisoRetornosNoPainel;
  if (!total && !semIdentificacao.length && !podeReativar) return null;

  function ocultarNoPainel(ocultar: boolean) {
    setConfiguracoes(antes => ({ ...antes, ocultarAvisoRetornosNoPainel: ocultar }));
    showToast(ocultar
      ? "Aviso oculto. Você pode reativá-lo em Configurações → Organização."
      : "O Dashboard voltará a mostrar o aviso quando houver assuntos sem retorno.", "info");
  }

  function recuperar() {
    setRevisoes((anteriores) => recuperarContinuidadeRevisoes({ materias, sessoes, questoes,
      revisoes: anteriores, agora: new Date(), limiteDiario: configuracoes.metaRevisoesDiaria }).revisoes);
    showToast("Retornos recuperados. Os vencidos estão disponíveis agora. Confira as datas em Revisões.", "success");
    navigate("/revisoes");
  }

  return <aside className="aviso-continuidade" role="status" aria-label="Continuidade das revisões">
    {noPainel && <button type="button" className="aviso-continuidade-fechar"
      aria-label="Ocultar aviso do Dashboard" title="Ocultar aviso do Dashboard"
      onClick={() => ocultarNoPainel(true)}><X size={20} /></button>}
    {total > 0 && <>
      <strong>{total} {total === 1 ? "assunto" : "assuntos"} com estudo registrado e sem próximo retorno</strong>
      <p>Se quiser, recupere os retornos sem alterar o histórico. Os que já venceram ficam disponíveis hoje.</p>
      <button type="button" onClick={recuperar}>Recuperar revisões desses assuntos</button>
      <details><summary>Ver assuntos sem retorno</summary><ul>{auditoria.lacunas.map((r) =>
        <li key={r.chave}>{r.referencia.materia}: {r.referencia.assunto}</li>)}</ul></details>
    </>}
    {semIdentificacao.length > 0 && <details>
      <summary>{semIdentificacao.length} histórico(s) precisam de identificação do assunto</summary>
      <p>Registros gerais e revisões manuais de simulados continuam preservados. O nome do assunto precisa ser identificado antes de associar uma aula ou criar um ciclo específico.</p>
      <ul>{semIdentificacao.map((r) => <li key={r.materia + ":" + r.assunto}>{r.materia}: {r.assunto}</li>)}</ul>
    </details>}
    {podeReativar && <button className="aviso-continuidade-reativar" type="button" onClick={() => ocultarNoPainel(false)}>
      Voltar a mostrar o aviso de retornos no Dashboard
    </button>}
  </aside>;
}
