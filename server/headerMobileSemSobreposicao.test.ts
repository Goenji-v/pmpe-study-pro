import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
test("cabeçalho mobile reserva espaço real para tema, sino, perfil e nuvem",()=>{
  const css=readFileSync("src/components/Header/Header.css","utf8");
  const polish=readFileSync("src/styles/premium-polish-final.css","utf8");
  assert.doesNotMatch(css,/padding-right: 100px/);
  assert.doesNotMatch(polish,/padding-right: 96px/);
  assert.match(css,/\[aria-label="Notificações"\]\s*\{\s*position: relative/);
  assert.match(polish,/\[aria-label="Notificações"\]\s*\{\s*position: relative/);
  assert.match(css,/\.header-acoes > \.header-notification-button \{\s*flex: 0 0 42px/);
  assert.match(css,/\.header \.header-acoes \.cloud-status \{\s*width: 62px/);
  assert.match(css,/\.cloud-status-curto\s*\{\s*display: block/);
  assert.match(readFileSync("src/components/CloudStatus/CloudStatus.tsx","utf8"),/aria-label=\{`Segurança dos dados:/);
});
