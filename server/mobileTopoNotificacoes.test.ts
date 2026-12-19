import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("sino mobile ancora o contador no próprio botão, inclusive no CSS final", async () => {
  const [header, final, centro] = await Promise.all([
    readFile("src/components/Header/Header.css", "utf8"),
    readFile("src/styles/premium-polish-final.css", "utf8"),
    readFile("src/components/NotificationCenter/NotificationCenter.css", "utf8"),
  ]);
  const seletor = '.header .header-acoes > .header-notification-button[aria-label="Notificações"]';
  for (const css of [header, final]) {
    const bloco = css.slice(css.indexOf(seletor)).split("}")[0];
    assert.match(bloco, /position:\s*relative\b/);
    assert.doesNotMatch(bloco, /position:\s*static\b/);
  }
  assert.match(centro, /\.header \.header-notification-button\[aria-label="Notificações"\]\.tem-notificacoes::after\s*\{\s*top:\s*1px;\s*right:\s*1px;/);
});
