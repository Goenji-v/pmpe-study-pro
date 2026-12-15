import test from "node:test";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { posix as path } from "node:path";

const candidatos = [
  "server/corsConfig.ts",
  "src/components/GeracaoIADrawer/GeracaoIADrawer.tsx",
  "src/components/GeracaoIADrawer/GeracaoIADrawer.css",
  "src/components/ui/Button.tsx", "src/components/ui/Card.tsx", "src/components/ui/ui.css",
  "src/services/acompanhamentoParceiroService.ts",
  "src/utils/gerarSimulado.ts", "src/utils/topicosIndividuais.ts",
  "src/services/storage.ts", "src/services/inteligencia/calcularResumo.ts",
  "src/styles/global.css", "src/styles/layout.css", "src/styles/toast.css",
  "src/components/MissaoDoDia/MissaoDoDia.tsx", "src/components/MissaoDoDia/MissaoDoDia.css",
  "src/components/Flashcards/Flashcard.tsx", "src/components/Flashcards/Quiz.tsx",
  "src/components/Flashcards/Resultado.tsx", "src/components/Flashcards/Flashcards.css",
  "src/services/flashcardsOfflineQueue.ts", "src/services/flashcardsProgressoService.ts",
  "src/types/flashcards.ts", "src/utils/flashcardsAdaptativo.ts",
];
const semExt = (s: string) => s.replace(/\.(?:tsx?|jsx?|mjs|cjs)$/, "");
const quote = /["'`]([^"'\x60\r\n]+)["'\x60]/g;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const genericos = new Set(["Button", "Card", "storage", "global.css", "Quiz", "Resultado", "Flashcard"]);

test("auditoria temporária: referências de todos os arquivos rastreados", { skip: !existsSync(".git") }, () => {
  const tracked = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8", maxBuffer: 10_000_000 }).split("\0").filter(Boolean);
  const fontes = new Map<string, string>();
  const binarios: string[] = [];
  for (const p of tracked) {
    if (p === "server/auditoriaDependenciasTemporaria.test.ts") continue;
    if (!statSync(p).isFile()) throw new Error("Não foi possível inspecionar: " + p);
    const bytes = readFileSync(p);
    if (bytes.includes(0)) { binarios.push(p); continue; }
    fontes.set(p, bytes.toString("utf8"));
  }
  console.log("AUDIT_COVERAGE " + JSON.stringify({ tracked: tracked.length, text: fontes.size, binary: binarios.length, binaryCode: binarios.filter(p => /\.(tsx?|jsx?|css|json|yml|yaml|html|mjs|cjs|sh|ps1)$/i.test(p)) }));
  const targets = candidatos.map(p => ({ p, stem: semExt(path.basename(p)), noExt: semExt(p) }));
  const hits = new Map(candidatos.map(p => [p, new Map<string, string>()]));
  const dinamicos = new Set<string>();
  for (const [source, text] of fontes) {
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const where = source + ":" + (i + 1);
      const refs = [...line.matchAll(quote)].map(m => m[1]);
      for (const t of targets) {
        if (source === t.p) continue;
        const literal = refs.some(raw => {
          const spec = raw.split("?")[0].split("#")[0].replace(/\\/g, "/");
          const resolved = path.normalize(spec.startsWith(".") ? path.join(path.dirname(source), spec) : spec.replace(/^\//, ""));
          return resolved === t.p || semExt(resolved) === t.noExt || spec === t.p || spec === t.noExt ||
            spec.endsWith("/" + t.noExt) || spec.endsWith("/" + t.p);
        });
        const pathRef = line.includes(t.p) || line.includes(t.noExt);
        const nameRef = !genericos.has(t.stem) && new RegExp("(^|[^a-zA-Z0-9_$])" + escape(t.stem) + "($|[^a-zA-Z0-9_$])").test(line);
        if (literal || pathRef || nameRef) {
          hits.get(t.p)?.set(source, where + " [" + (literal ? "literal" : pathRef ? "path" : "name") + "]");
        }
      }
      if (/import\.meta\.glob|require\.context|\bimport\s*\(\s*[^"'\x60\s]|\brequire\s*\(\s*[^"'\x60\s]|\b(?:readFileSync|readFile|readdirSync|readdir|globSync|glob|new URL)\s*\(\s*[^"'\x60\s]/.test(line) ||
          /\b(?:import|require)\s*\(\s*\x60[^\x60]*\$\{/.test(line)) {
        if (/\.(?:tsx?|jsx?|mjs|cjs|js|json|yaml|yml|html|css|sh|ps1)$/.test(source)) dinamicos.add(where);
      }
    }
  }
  for (const p of candidatos) {
    const refs = [...(hits.get(p)?.values() ?? [])];
    console.log("AUDIT_REF " + JSON.stringify({ path:p, lines: fontes.get(p)?.split(/\r?\n/).length ?? null, sources: refs }));
  }
  console.log("AUDIT_DYNAMIC " + JSON.stringify([...dinamicos]));
  const relacionados = [...fontes.keys()].filter(p => /flashcard|quiz|mentoria/i.test(p));
  console.log("AUDIT_FEATURE_FILES " + JSON.stringify(relacionados));
});
