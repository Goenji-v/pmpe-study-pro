import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../../context/AppContext";
import { useToast } from "../../context/ToastContext";
import AvisoContinuidadeRevisoes from "../../components/AvisoContinuidadeRevisoes";
import { localizarReferenciaCanonica } from "../../services/conteudos/sincronizacaoCanonica";
import { pendentesUnicasPorAssunto } from "../../utils/revisoesAssuntoPrincipal";
import { statusDaRevisao } from "../../utils/revisoes";

export default function OrganizarRevisoes() {
  const { materias, revisoes, setRevisoes, configuracoes } = useApp();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const pendentes = useMemo(() => pendentesUnicasPorAssunto(revisoes), [revisoes]);
  const paraRevisar = pendentes.filter(r => statusDaRevisao(r.dataPrevista) !== "futura").length;
  const [revisaoParaVincular, setRevisaoParaVincular] = useState<string | null>(null);
  const [destinoRevisao, setDestinoRevisao] = useState("");
  const destinosRevisao = useMemo(() => materias.flatMap((materia) =>
    (materia.modulos ?? []).flatMap((modulo) => modulo.assuntos.map((assunto) => ({
      materia, modulo, assunto,
    })))
  ), [materias]);
  const revisoesSemVinculo = useMemo(() => pendentes.filter((revisao) =>
    !revisao.escopoGrupo &&
    !revisao.origemSimulado && !localizarReferenciaCanonica(materias, revisao)
  ), [materias, pendentes]);

  function corrigirVinculo(revisaoId: string) {
    const destino = destinosRevisao[Number(destinoRevisao)];
    if (!destino || !revisoes.some((revisao) => revisao.id === revisaoId && !revisao.concluida)) {
      showToast("Selecione um assunto válido para corrigir o vínculo.", "warning");
      return;
    }
    // Somente a referência da pendência é alterada. Histórico, etapa, data
    // e resultados continuam exatamente como antes.
    setRevisoes((anteriores) => anteriores.map((revisao) => revisao.id !== revisaoId
      ? revisao
      : {
          ...revisao,
          materiaId: destino.materia.id, materia: destino.materia.nome,
          moduloId: destino.modulo.id, modulo: destino.modulo.nome,
          assuntoId: destino.assunto.id, assunto: destino.assunto.nome,
        }
    ));
    setRevisaoParaVincular(null);
    setDestinoRevisao("");
    showToast("Revisão vinculada ao assunto selecionado. Seu histórico foi preservado.", "success");
  }

  return (
    <section className="configuracoes-card" aria-label="Organização das revisões">
      <h2>Revisões e próximos retornos</h2>
      <p className="revisoes-blocos-explicacao">Cada assunto tem uma revisão, mesmo com várias aulas. Após a etapa 5, o próximo retorno ocorre em 15 dias para resultado bom e em 10 dias para resultado médio ou baixo.</p>
      <AvisoContinuidadeRevisoes />
      {configuracoes.metaRevisoesDiaria > 0 && paraRevisar > configuracoes.metaRevisoesDiaria && (
        <p className="aviso-continuidade" role="status">Há {paraRevisar} revisões disponíveis para uma meta de {configuracoes.metaRevisoesDiaria} por dia. Os retornos permanecem visíveis. Escolha os prioritários. A agenda mantém as datas originais.</p>
      )}

      {revisoesSemVinculo.length > 0 && (
        <section className="revisoes-reparo-vinculos" aria-label="Revisões com vínculo pendente">
          <h2>⚠ Revisões sem aula localizada ({revisoesSemVinculo.length})</h2>
          <p>Essas revisões não foram apagadas. Elas podem ser de cursos antigos, como Fonologia e Sílaba. Associe ao assunto correto, sem perder datas ou tentativas. Não atribuímos outro conteúdo automaticamente.</p>
          {revisoesSemVinculo.map((revisao) => (
            <div key={revisao.id} className="revisoes-reparo-item">
              <strong>{revisao.materia} → {revisao.assunto}</strong>
              {revisaoParaVincular === revisao.id ? (
                <div className="revisoes-reparo-campos">
                  <label>Assunto correspondente
                    <select value={destinoRevisao} onChange={(e) => setDestinoRevisao(e.target.value)}>
                      <option value="">Selecione</option>
                      {destinosRevisao.map((destino, indice) => (
                        <option value={indice} key={destino.materia.id + ":" + destino.modulo.id + ":" + destino.assunto.id}>
                          {destino.materia.nome} → {destino.modulo.nome} → {destino.assunto.nome}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button type="button" disabled={!destinoRevisao} onClick={() => corrigirVinculo(revisao.id)}>Salvar vínculo</button>
                  <button type="button" onClick={() => { setRevisaoParaVincular(null); setDestinoRevisao(""); }}>Cancelar</button>
                </div>
              ) : (
                <button type="button" onClick={() => { setRevisaoParaVincular(revisao.id); setDestinoRevisao(""); }}>Associar ao assunto correto</button>
              )}
            </div>
          ))}
          <button type="button" onClick={() => navigate("/cursos")}>Ver cursos importados</button>
        </section>
      )}
    </section>
  );
}
