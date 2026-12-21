import { expect, test, type BrowserContext, type Page } from "@playwright/test";

test.use({ serviceWorkers: "block", trace: "off", screenshot: "off", video: "off" });

function nuvemSimulada() {
  const usuario = { id: "00000000-0000-4000-8000-000000000001", email: "aluno@example.invalid",
    aud: "authenticated", role: "authenticated", user_metadata: { nome: "Ana" }, app_metadata: {} };
  let estado: { syncRevision: number; materias: unknown[]; configuracoes: Record<string,unknown> } | null = null;
  let gravacoes = 0;
  async function conectar(context: BrowserContext, origem: string) {
    await context.route("**/*", async route => {
      const req = route.request();
      const { origin, hostname, pathname } = new URL(req.url());
      if (origin === origem && ["GET","HEAD"].includes(req.method())) return route.continue();
      if (hostname !== "estudo-local.invalid") return route.abort();
      const responder = (json: unknown) => route.fulfill({ json });
      if (pathname === "/auth/v1/token") return responder({
        access_token: "acesso-ficticio", token_type: "bearer", expires_in: 3600,
        refresh_token: "renovacao-ficticia", user: usuario,
      });
      if (pathname === "/auth/v1/signup") return responder({ ...usuario, identities: [{}] });
      if (pathname === "/auth/v1/user") return responder(usuario);
      if (pathname === "/rest/v1/rpc/meu_contexto_comercial") return responder({ papel: "aluno", status: "ativa", acesso_permitido: true });
      if (pathname === "/rest/v1/configuracoes" && req.method() === "GET") {
        return responder(estado ? [{ user_id: usuario.id, dados: { appState: estado } }] : []);
      }
      if (pathname === "/rest/v1/rpc/salvar_estado_app_cas") {
        const { p_expected_revision, p_estado } = req.postDataJSON();
        const revisao = estado?.syncRevision ?? 0;
        if (revisao !== p_expected_revision) return responder([{ok:false,revisao_atual:revisao}]);
        estado = p_estado;
        gravacoes++;
        return responder([{ok:true,revisao_atual:revisao+1}]);
      }
      return responder([]);
    });
  }
  return { conectar, ler: () => estado, total: () => gravacoes };
}
async function entrar(page: Page) {
  await page.goto("/login");
  await page.getByLabel("E-mail", { exact: true }).fill("aluno@example.invalid");
  await page.locator('input[autocomplete="current-password"]').fill("Somente-teste-2026");
  await page.getByRole("button",{ name:"Entrar", exact:true }).click();
  await expect(page.locator(".header .cloud-status")).toBeVisible({timeout:12000});
  await expect(page.locator(".sp-abertura-capa")).toHaveCount(0);
}

const origemLocal = "http://127.0.0.1:4187";
const nuvemBotao = (page: Page) => page.locator(".header .cloud-status");

async function alterarConcurso(page: Page, novo: string) {
  await page.locator("#concurso").fill(novo);
  await page.getByRole("button", { name: "Salvar configurações", exact: true }).click();
}

test("cadastro, primeira sessão, cabeçalho, salvamento e reabertura", async ({ page, context }) => {
  const nuvem = nuvemSimulada();
  await nuvem.conectar(context, origemLocal);
  const erros: string[] = [];
  page.on("pageerror", erro => erros.push(erro.message));
  await page.goto("/login");
  await page.getByRole("button", { name:"Criar conta", exact:true }).click();
  await page.locator("#auth-nome").fill("Ana");
  await page.getByLabel("E-mail", { exact: true }).fill("aluno@example.invalid");
  await page.locator("#auth-senha").fill("Somente-teste-2026");
  await page.locator("#auth-confirmar-senha").fill("Somente-teste-2026");
  await page.getByRole("button", { name:"Criar conta", exact:true }).click();
  await expect(page.getByText(/Confira seu e-mail para confirmar/)).toBeVisible();
  await entrar(page);
  await expect(page.getByRole("heading", { name:"Comece por aqui" })).toBeVisible();
  expect(nuvem.ler()?.materias).toEqual([]);
  await expect(page.locator(".economia-login-overlay")).toHaveCount(0);
  await page.getByRole("button", { name:/Resgatar .* moedas de hoje/ }).click();
  await expect(nuvemBotao(page)).toHaveClass(/cloud-status-sincronizado/);
  await page.getByRole("button", { name:"Fechar primeiros passos" }).click();
  for (const width of [320, 360, 393, 430, 460, 600, 601, 700, 701, 768, 900, 901, 1060, 1181, 1300, 1366, 1501]) {
    await page.setViewportSize({ width, height: 800 });
    const botoes = await page.locator(".header button, .sidebar-mobile-toggle").evaluateAll(els => els.map(el => {
      const { left, right, width, top, bottom } = el.getBoundingClientRect();
      return { nome: el.classList[0], left, right, width, top, bottom };
    }).filter(item => item.width > 0).sort((a,b) => a.left - b.left));
    console.log(width, botoes.map(p=>p.nome+"="+Math.round(p.left)+"+"+Math.round(p.width)).join(" "));
    for (const [i, botao] of botoes.entries()) {
      expect.soft(botao.left, botao.nome+" em "+width).toBeGreaterThanOrEqual(-1);
      expect.soft(botao.right, botao.nome+" em "+width).toBeLessThanOrEqual(width+1);
      for (const outro of botoes.slice(i+1)) {
        if (botao.top < outro.bottom && botao.bottom > outro.top)
          expect.soft(botao.right, botao.nome+" e "+outro.nome+" em "+width).toBeLessThanOrEqual(outro.left+1);
      }
    }
  }
  await page.setViewportSize({ width: 360, height: 640 });
  await expect(nuvemBotao(page).locator(".cloud-status-curto")).toBeVisible();
  await expect(nuvemBotao(page).locator(".cloud-status-curto")).toHaveText("Salvo");
  await nuvemBotao(page).click();
  await expect(page.locator(".cloud-status-painel")).toBeVisible();
  await nuvemBotao(page).click();
  await page.locator('.header button[aria-label="Notificações"]').click();
  await expect(page.locator(".notificacoes-painel")).toBeVisible();
  await page.locator(".notificacoes-painel").getByRole("button",{name:"Fechar",exact:true}).click();
  await page.goto("/configuracoes");
  await alterarConcurso(page, "PMPE");
  await expect(nuvemBotao(page)).toHaveClass(/cloud-status-salvando/);
  await expect(nuvemBotao(page)).toHaveClass(/cloud-status-sincronizado/);
  expect(nuvem.ler()?.configuracoes.concurso).toBe("PMPE");
  await page.reload();
  await expect(page.locator("#concurso")).toHaveValue("PMPE");
  await expect(page.locator(".sp-abertura-capa")).toHaveCount(0);
  await context.setOffline(true);
  await expect(nuvemBotao(page)).toHaveClass(/cloud-status-offline/);
  const antes = nuvem.total();
  await alterarConcurso(page, "PMPE sem rede");
  await expect(nuvemBotao(page)).toHaveAccessibleName(/Offline.*pendente/);
  expect(nuvem.total()).toBe(antes);
  await context.setOffline(false);
  await expect(nuvemBotao(page)).toHaveClass(/cloud-status-sincronizado/);
  expect(nuvem.ler()?.configuracoes.concurso).toBe("PMPE sem rede");
  await page.reload();
  await expect(page.locator("#concurso")).toHaveValue("PMPE sem rede");
  expect(erros).toEqual([]);
});

test("dois aparelhos não substituem silenciosamente a edição um do outro", async ({browser, page,context})=>{
  const nuvem = nuvemSimulada();
  const segundo = await browser.newContext({baseURL:origemLocal,serviceWorkers:"block"});
  try {
    await nuvem.conectar(context,origemLocal);
    await nuvem.conectar(segundo,origemLocal);
    await entrar(page);
    await page.goto("/configuracoes");
    await expect(page.locator("#concurso")).toBeVisible();
    const outro = await segundo.newPage();
    await entrar(outro);
    await outro.goto("/configuracoes");
    await expect(outro.locator("#concurso")).toBeVisible();
    await alterarConcurso(page,"PMPE 2027");
    await expect.poll(()=>nuvem.ler()?.configuracoes.concurso).toBe("PMPE 2027");
    const total = nuvem.total();
    await alterarConcurso(outro,"Outra meta");
    await expect(nuvemBotao(outro)).toHaveClass(/cloud-status-conflito/);
    expect(nuvem.ler()?.configuracoes.concurso).toBe("PMPE 2027");
    expect(nuvem.total()).toBe(total);
    await expect(outro.locator("#concurso")).toHaveValue("Outra meta");
  } finally {
    await segundo.close();
  }
});
