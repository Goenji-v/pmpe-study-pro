import { expect, test, type Request } from "@playwright/test";

test.use({ trace: "off", screenshot: "off", video: "off", serviceWorkers: "block" });

function ehLoginPorSenha(requisicao: Request) {
  const url = new URL(requisicao.url());
  return requisicao.method() === "POST" &&
    url.protocol === "https:" &&
    url.hostname === "kibnmdwabpiwyprkrhvq.supabase.co" &&
    url.pathname === "/auth/v1/token" &&
    url.searchParams.get("grant_type") === "password";
}

test("conta E2E dedicada autentica sem expor credenciais", async ({ page }) => {
  test.setTimeout(60_000);
  const email = process.env.E2E_TEST_EMAIL;
  const senha = process.env.E2E_TEST_PASSWORD;
  if (!email || !senha) {
    throw new Error("Segredos da conta E2E dedicada não configurados.");
  }

  // O preflight verifica apenas a autenticação. Não permite gravações de
  // histórico, materiais ou outros dados do aplicativo após o login.
  await page.route("**/*", async (route) => {
    const req = route.request();
    if (["GET", "HEAD", "OPTIONS"].includes(req.method()) || ehLoginPorSenha(req)) {
      await route.continue();
    } else {
      await route.abort();
    }
  });

  let status: number;
  let codigo = "desconhecido";
  try {
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await page.getByLabel("E-mail").fill(email);
    await page.locator('input[autocomplete="current-password"]').fill(senha);
    const [resposta] = await Promise.all([
      page.waitForResponse((r) => ehLoginPorSenha(r.request()), { timeout: 30_000 }),
      page.getByRole("button", { name: "Entrar", exact: true }).click(),
    ]);
    status = resposta.status();
    if (status >= 400) {
      // Extrair exclusivamente códigos conhecidos; nunca imprimir corpo,
      // URL com parâmetros, token, e-mail ou senha.
      const corpo = await resposta.json().catch(() => null) as { error_code?: unknown; code?: unknown } | null;
      const candidato = corpo?.error_code ?? corpo?.code;
      if (typeof candidato === "string" && [
        "invalid_credentials", "email_not_confirmed", "over_request_rate_limit",
        "captcha_failed", "user_banned", "user_not_found",
      ].includes(candidato)) codigo = candidato;
    }
  } catch {
    throw new Error("Preflight: não houve resposta de autenticação no prazo. Verifique formulário, rede e serviço de login.");
  } finally {
    await page.close();
  }

  if (status === 400 && codigo === "invalid_credentials") {
    throw new Error("Preflight: credenciais E2E inválidas. Atualize os Secrets da conta exclusiva de teste no GitHub.");
  }
  expect(status, `Preflight de autenticação: HTTP ${status}; código seguro: ${codigo}.`).toBe(200);
});
