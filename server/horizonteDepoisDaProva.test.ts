import assert from "node:assert/strict";
import test from "node:test";
import { horizonteDepoisDaProva } from "../src/utils/planoAtivo.ts";
import type { SemanaPlano } from "../src/data/planoPMPE.ts";
test("alerta de horizonte conta pendências depois da prova sem apagar nem remanejar missões",()=>{
 const m={id:"m1",numero:1,materia:"Informática",assunto:"Word",tipo:"conteudo" as const};
 const plano: SemanaPlano[]=[{numero:1,nome:"Semana 1",dias:[{numero:1,missoes:[m]}]},{numero:2,nome:"Semana 2",dias:[{numero:7,missoes:[{...m,id:"m2"},{...m,id:"m3"}]}]}];
 const antes=JSON.stringify(plano);
 assert.deepEqual(horizonteDepoisDaProva(plano,"2026-11-02","2026-11-08",["m2"]),{fim:"2026-11-15",pendentes:1});
 assert.equal(horizonteDepoisDaProva(plano,"2026-11-02","2026-11-08",["m2","m3"]),null);
 assert.equal(horizonteDepoisDaProva(plano,"2026-11-02","2026-11-15"),null);
 assert.equal(JSON.stringify(plano),antes);
});
