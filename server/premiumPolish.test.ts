import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const privateApp = readFileSync(new URL("../src/PrivateApp.tsx", import.meta.url), "utf8");
const header = readFileSync(
  new URL("../src/components/Header/Header.tsx", import.meta.url),
  "utf8"
);
const premium = readFileSync(
  new URL("../src/styles/premium-polish-final.css", import.meta.url),
  "utf8"
);

test("acabamento premium é carregado depois das camadas visuais existentes", () => {
  const hero = privateApp.indexOf("./pages/Dashboard/DashboardHeroPremium.css");
  const polish = privateApp.indexOf("./styles/premium-polish-final.css");

  assert.ok(hero >= 0);
  assert.ok(polish > hero);
});

test("topo usa ícones vetoriais ampliados para notificações, tutorial e tema", () => {
  assert.match(header, /import \{[^}]*\bBell\b[^}]*\} from "lucide-react"/);
  for (const icone of ["Bell", "CircleHelp", "Sun", "Moon"]) {
    assert.ok(header.includes("<" + icone + " size={28}"), icone);
  }
  assert.doesNotMatch(header, />\s*🔔\s*</);
});

test("acabamento preserva mobile, acessibilidade e tema claro", () => {
  assert.match(premium, /@media \(max-width: 600px\)/);
  assert.match(premium, /prefers-reduced-motion: reduce/);
  assert.match(premium, /data-study-base-theme="claro"/);
  assert.match(premium, /:focus-visible/);
});

test("layout premium mantém sidebar e conteúdo alinhados no desktop", () => {
  assert.match(premium, /width: 248px !important/);
  assert.match(premium, /margin-left: 248px !important/);
  assert.match(premium, /width: min\(100%, 1540px\)/);
});
