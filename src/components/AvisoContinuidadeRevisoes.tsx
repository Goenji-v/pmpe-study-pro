import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { useToast } from "../context/ToastContext";
import { auditarContinuidadeRevisoes, recuperarContinuidadeRevisoes } from "../utils/continuidadeRevisoes";
import "./AvisoContinuidadeRevisoes.css";

export default function AvisoContinuidadeRevisoes() {
  const { materias, sessoes, questoes, revisoes, setRevisoes, configuracoes } = useApp();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [dispensado, setDispensado] = useState(false);
  const auditoria = useMemo(() => auditarContinuidadeRevisoes({ materias, sessoes, questoes, revisoes }),
    [materias, sessoes, questoes, revisoes]);
  const semIdentificacao = [...new Map(auditoria.semIdentificacao.map((r) =>
    [r.materia + ":" + r.assunto, r])).values()];
  if (dispensado || (!auditoria.lacunas.length && !semIdentificacao.length)) return null;

  function recuperar() {
    setRevisoes((anteriores) => recuperarContinuidadeRevisoes({ materias, sessoes, questoes,
      revisoes: anteriores, agora: new Date(), limiteDiario: configuracoes.metaRevisoesDiaria }).revisoes);
    showToast("Retornos recuperados. Os vencidos estão disponíveis agora. Confira as datas em Revisões.", "success");
    navigate("/revisoes");
  }

  return <aside className="aviso-continuidade" role="status" aria-label="Continuidade das revisões">
    <button type="button" className="aviso-continuidade-fechar" aria-label="Dispensar aviso" title="Dispensar aviso" onClick={() => setDispensado(true)}>×</button>
    {auditoria.lacunas.length > 0 && <>
      <strong>{auditoria.lacunas.length} assunto(s) com estudo registrado e sem próximo retorno</strong>
      <p>Esses assuntos precisam voltar à agenda. A recuperação preserva as atividades anteriores e deixa os retornos vencidos disponíveis agora.</p>
      <button type="button" onClick={recuperar}>Recuperar revisões desses assuntos</button>
      <details><summary>Ver assuntos sem retorno</summary><ul>{auditoria.lacunas.map((r) =>
        <li key={r.chave}>{r.referencia.materia}: {r.referencia.assunto}</li>)}</ul></details>
    </>}
    {semIdentificacao.length > 0 && <details>
      <summary>{semIdentificacao.length} histórico(s) precisam de identificação do assunto</summary>
      <p>Registros gerais e revisões manuais de simulados continuam preservados. O nome do assunto precisa ser identificado antes de associar uma aula ou criar um ciclo específico.</p>
      <ul>{semIdentificacao.map((r) => <li key={r.materia + ":" + r.assunto}>{r.materia}: {r.assunto}</li>)}</ul>
    </details>}
  </aside>;
}
