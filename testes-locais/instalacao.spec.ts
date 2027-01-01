import { expect, test, type Page } from "@playwright/test";

const chave = "studio-pro:pwa-prompt-dispensado";

async function oferecerInstalacao(page: Page) {
  await expect(page.getByRole("heading", { name: "Termos de Uso" })).toBeVisible();
  await page.evaluate(() => {
    const evento = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
      prompt: async () => { document.body.dataset.instalacao = "solicitada"; },
      userChoice: Promise.resolve({ outcome: "accepted", platform: "web" }),
    });
    window.dispatchEvent(evento);
  });
  await page.clock.fastForward(13_000);
}

test("X fecha o aviso sem instalar e mantém a escolha por sete dias", async ({ page }) => {
  await page.clock.install();
  await page.goto("/termos");
  await oferecerInstalacao(page);
  const fechar = page.getByRole("button", { name: "Fechar aviso de instalação" });
  const instalar = page.getByRole("button", { name: "Instalar", exact: true });
  await expect(fechar).toBeInViewport({ ratio: 1 });
  await expect(instalar).toBeInViewport({ ratio: 1 });
  await fechar.click();
  await expect(fechar).toBeHidden();
  await expect(instalar).toBeHidden();
  expect(await page.evaluate(() => document.body.dataset.instalacao)).toBeUndefined();
  expect(await page.evaluate(k => localStorage.getItem(k), chave)).toBeTruthy();
  await oferecerInstalacao(page);
  await expect(fechar).toBeHidden();
  await page.reload();
  await oferecerInstalacao(page);
  await expect(fechar).toBeHidden();
  await page.evaluate(k => localStorage.setItem(k, String(Date.now() - 7 * 86400000)), chave);
  await page.reload();
  await oferecerInstalacao(page);
  await instalar.click();
  await expect(page.locator("body")).toHaveAttribute("data-instalacao", "solicitada");
  await expect(fechar).toBeHidden();
});

test("é possível fechar o aviso mesmo com armazenamento restrito", async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(k => {
    const salvar = Storage.prototype.setItem;
    Storage.prototype.setItem = function (nome, valor) {
      if (nome === k) throw new DOMException("Sem espaço", "QuotaExceededError");
      salvar.call(this, nome, valor);
    };
  }, chave);
  await page.goto("/termos");
  await oferecerInstalacao(page);
  const fechar = page.getByRole("button", { name: "Fechar aviso de instalação" });
  await fechar.focus();
  await page.keyboard.press("Enter");
  await expect(fechar).toBeHidden();
  await oferecerInstalacao(page);
  await expect(fechar).toBeHidden();
});
