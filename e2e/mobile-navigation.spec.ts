import { expect, test, type Page } from "@playwright/test";

const email = process.env.E2E_TEST_EMAIL;
const senha = process.env.E2E_TEST_PASSWORD;

async function fecharRecompensaDiariaSeAberta(page: Page) {
  const overlay = page.locator(".economia-login-overlay");

  try {
    await overlay.waitFor({ state: "visible", timeout: 5_000 });
  } catch {
    return;
  }

  await expect(page.getByRole("dialog")).toBeVisible();

  const fechar = page.getByRole("button", {
    name: "Fechar recompensa de login",
    exact: true,
  });

  await expect(fechar).toBeVisible();
  await fechar.click();
  await expect(overlay).toHaveCount(0);
}

async function entrar(page: Page) {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await page.getByLabel("E-mail").fill(email!);
  await page.locator('input[autocomplete="current-password"]').fill(senha!);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).not.toHaveURL(/\/login(?:$|\?)/, { timeout: 15_000 });
  await expect(page.locator(".layout")).toBeVisible({ timeout: 15_000 });
  await fecharRecompensaDiariaSeAberta(page);
}

async function verificarSemOverflowHorizontal(page: Page) {
  const dimensoes = await page.evaluate(() => ({
    viewport: window.innerWidth,
    pagina: Math.max(
      document.documentElement.scrollWidth,
      document.body.scrollWidth
    ),
  }));

  expect(dimensoes.pagina).toBeLessThanOrEqual(dimensoes.viewport + 2);
}

async function navegarPeloMenu(
  page: Page,
  grupo: string,
  item: string,
  destino: RegExp
) {
  const toggle = page.locator(".sidebar-mobile-toggle");

  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-label", "Abrir menu");
  await toggle.click();

  await expect(toggle).toHaveAttribute("aria-label", "Fechar menu");
  await expect(page.locator(".sidebar-mobile-overlay")).toBeVisible();
  await expect(page.locator("body")).toHaveClass(/menu-mobile-aberto/);

  // Com o body bloqueado, quem deve rolar é a área interna do drawer.
  // Verificar na viewport de 360px, sobretudo os grupos após Planejamento.
  const navegacao = page.locator(".sidebar-menu");
  await expect(navegacao).toHaveCSS("overflow-y", "auto");
  const botaoGrupo = page.getByRole("button", { name: grupo, exact: true });
  await botaoGrupo.scrollIntoViewIfNeeded();
  await expect(botaoGrupo).toBeInViewport();
  await botaoGrupo.click();
  const link = page.getByRole("link", { name: item, exact: true });
  await link.scrollIntoViewIfNeeded();
  await expect(link).toBeInViewport();
  await link.click();

  await expect(page).toHaveURL(destino, { timeout: 15_000 });
  await expect(page.locator(".layout")).toBeVisible({ timeout: 15_000 });
  await expect(toggle).toHaveAttribute("aria-label", "Abrir menu");
  await expect(page.locator(".sidebar-mobile-overlay")).toHaveCount(0);
  await expect(page.locator("body")).not.toHaveClass(/menu-mobile-aberto/);

  await verificarSemOverflowHorizontal(page);
}

async function navegarPeloPerfil(
  page: Page,
  item: string,
  destino: RegExp
) {
  const trigger = page.locator(".user-profile-trigger");

  await expect(trigger).toBeVisible();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await trigger.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");

  const dropdown = page.locator(".user-profile-dropdown");
  await expect(dropdown).toBeVisible();

  const opcao = dropdown.getByRole("menuitem", {
    name: item,
    exact: true,
  });
  await expect(opcao).toBeVisible();

  // O header pode renderizar novamente quando a sincronização termina.
  // Se isso acontecer entre abrir o perfil e clicar, reabre uma vez em vez
  // de transformar a atualização de estado em falso negativo da auditoria.
  try {
    await opcao.click({ timeout: 4_000 });
  } catch {
    await expect(trigger).toBeVisible();
    await trigger.click();
    const opcaoRetomada = page
      .locator(".user-profile-dropdown")
      .getByRole("menuitem", { name: item, exact: true });
    await expect(opcaoRetomada).toBeVisible();
    await opcaoRetomada.click();
  }

  await expect(page).toHaveURL(destino, { timeout: 15_000 });
  await expect(page.locator(".layout")).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(".user-profile-dropdown")).toHaveCount(0);

  await verificarSemOverflowHorizontal(page);
}

test.describe("navegação mobile autenticada", () => {
  test.skip(!email || !senha, "Configure a conta E2E dedicada.");

  test("menu lateral abre, navega e fecha nas rotas principais", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-chrome", "Teste exclusivo do projeto mobile.");

    const errosDePagina: Error[] = [];
    page.on("pageerror", (erro) => errosDePagina.push(erro));

    await page.setViewportSize({ width: 360, height: 740 });
    await entrar(page);

    const salvamento = page.locator(".header .cloud-status");
    const notificacoes = page.getByRole("button", { name: "Notificações", exact: true });
    await expect(salvamento).toBeVisible();
    await expect(salvamento.locator(".cloud-status-curto")).toBeVisible();
    await expect(salvamento).toHaveAttribute("aria-label", /^Salvamento:/);
    await expect(notificacoes).toBeVisible();

    const areas = await page.locator(".header").evaluate((header) => {
      const seletores = [".header-search", ".cloud-status", ".header-notification-button", ".user-profile-trigger"];
      const elementos = seletores.flatMap((seletor) => Array.from(header.querySelectorAll(seletor)));
      return elementos.map((elemento) => {
        const { left, right, top, bottom, width } = elemento.getBoundingClientRect();
        return { left, right, top, bottom, width };
      });
    });
    expect(areas).toHaveLength(5);
    for (const [i, area] of areas.entries()) {
      expect(area.width).toBeGreaterThan(20);
      expect(area.left).toBeGreaterThanOrEqual(0);
      expect(area.right).toBeLessThanOrEqual(361);
      for (const outra of areas.slice(i + 1)) {
        const sobrepoe = area.left < outra.right - 1 && area.right > outra.left + 1 && area.top < outra.bottom - 1 && area.bottom > outra.top + 1;
        expect(sobrepoe, "Controles do cabeçalho não podem se sobrepor").toBe(false);
      }
    }

    await salvamento.click();
    await expect(page.locator(".cloud-status-painel")).toBeVisible();
    await expect(page.getByText("Última sincronização", { exact: true })).toBeVisible();
    await salvamento.click();

    await navegarPeloMenu(
      page,
      "Planejamento",
      "Cronograma IA",
      /\/cronograma-ia(?:$|\?)/
    );

    await navegarPeloMenu(
      page,
      "Prática",
      "Simulados",
      /\/simulados(?:$|\?)/
    );

    await navegarPeloPerfil(
      page,
      "Configurações",
      /\/configuracoes(?:$|\?)/
    );

    expect(errosDePagina).toEqual([]);
  });

  test("menu móvel nunca deixa o body travado ao fechar por Escape ou mudar viewport", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-chrome", "Teste exclusivo do projeto mobile.");

    await page.setViewportSize({ width: 360, height: 740 });
    await entrar(page);

    const toggle = page.locator(".sidebar-mobile-toggle");
    await expect(toggle).toHaveAttribute("aria-controls", "sidebar-principal");

    await toggle.click();
    await expect(page.locator("body")).toHaveClass(/menu-mobile-aberto/);
    await expect(page.locator(".sidebar-mobile-overlay")).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(toggle).toHaveAttribute("aria-label", "Abrir menu");
    await expect(page.locator(".sidebar-mobile-overlay")).toHaveCount(0);
    await expect(page.locator("body")).not.toHaveClass(/menu-mobile-aberto/);

    await toggle.click();
    await expect(page.locator("body")).toHaveClass(/menu-mobile-aberto/);

    await page.setViewportSize({ width: 1024, height: 768 });
    await expect(page.locator(".sidebar-mobile-overlay")).toHaveCount(0);
    await expect(page.locator("body")).not.toHaveClass(/menu-mobile-aberto/);

    await page.setViewportSize({ width: 360, height: 740 });
    await expect(toggle).toBeVisible();
    await toggle.click();
    await expect(page.locator(".sidebar-mobile-overlay")).toBeVisible();

    // O centro do backdrop fica coberto pela própria sidebar. Toca na faixa
    // direita realmente visível, como um usuário faria no celular.
    await page.mouse.click(350, 370);

    await expect(toggle).toHaveAttribute("aria-label", "Abrir menu");
    await expect(page.locator("body")).not.toHaveClass(/menu-mobile-aberto/);
  });
});
