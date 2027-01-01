import type { Modulo } from "../../types";
import "./ModuloAutomatico.css";

export function ModuloAutomatico({ modulo, materia, id }: {
  modulo?: Modulo; materia?: string; id?: string;
}) {
  return (
    <select id={id} className="modulo-automatico" aria-label="Módulo automático" disabled value={modulo?.id ?? ""}>
      <option value={modulo?.id ?? ""}>
        {modulo?.nome ?? (materia ? "Sem módulo nesta fonte" : "Selecione a matéria")}
      </option>
    </select>
  );
}
