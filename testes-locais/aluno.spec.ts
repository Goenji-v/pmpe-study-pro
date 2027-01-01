import { chromium, devices, expect, test, type BrowserContext, type Page } from "@playwright/test";

test.use({ serviceWorkers: "block", trace: "off", screenshot: "off", video: "off" });

function nuvemSimulada(novaConta = false) {
  const usuario = { created_at: novaConta ? "2026-12-26T01:00:00Z" : "2026-09-25T18:00:00Z", id: "00000000-0000-4000-8000-000000000001", email: "aluno@example.invalid",
    aud: "authenticated", role: "authenticated", user_metadata: { nome: "Ana" }, app_metadata: {} };
  let estado: { syncRevision: number; materias: unknown[]; sessoes: unknown[]; questoes: unknown[]; revisoes: unknown[]; configuracoes: Record<string,unknown> } | null = null;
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
      if (pathname === "/auth/v1/user" && req.method() === "PUT") {
        Object.assign(usuario.user_metadata, req.postDataJSON().data);
      }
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
  // O formulário pode estar montado, mas ainda inerte sob a tela de abertura.
  await expect(page.locator(".sp-abertura-capa")).toHaveCount(0);
  await page.locator("#concurso").fill(novo);
  await expect(page.locator("#concurso")).toHaveValue(novo.toUpperCase());
  await page.getByRole("button", { name: "Salvar configurações", exact: true }).click();
}

test("cadastro, primeira sessão, cabeçalho, salvamento e reabertura", async ({ page, context }) => {
  const nuvem = nuvemSimulada();
  await nuvem.conectar(context, origemLocal);
  const erros: string[] = [];
  page.on("pageerror", erro => erros.push(erro.message));
  await page.goto("/login");
  await page.getByRole("button", { name:"Criar conta", exact:true }).click();
  const nomeCadastro = page.locator("#auth-nome");
  await nomeCadastro.pressSequentially("aa");
  await nomeCadastro.press("ArrowLeft");
  await nomeCadastro.press("n");
  await expect(nomeCadastro).toHaveValue("ANA");
  expect(await nomeCadastro.evaluate((e: HTMLInputElement) => e.selectionStart)).toBe(2);
  await page.getByRole("button", { name: "Mostrar senha", exact: true }).click();
  await page.getByLabel("E-mail", { exact: true }).fill("aluno@example.invalid");
  await page.locator("#auth-senha").fill("1234567890123456");
  await page.locator("#auth-confirmar-senha").fill("1234567890123456");
  await page.getByRole("button",{name:"Criar conta",exact:true}).click();
  await expect(page.getByRole("alert")).toContainText("fácil de adivinhar");
  await page.locator("#auth-senha").fill("Somente-teste-2026");
  await page.locator("#auth-confirmar-senha").fill("Somente-teste-2026");
  await expect(page.locator("#auth-senha")).toHaveValue("Somente-teste-2026");
  await expect(page.locator("#auth-email")).toHaveValue("aluno@example.invalid");
  await page.getByRole("button", { name:"Criar conta", exact:true }).click();
  await expect(page.getByRole("alert")).toContainText("Leia e aceite");
  const aceite = page.getByRole("checkbox",{name:/Li e concordo/});
  await expect(aceite).toBeDisabled();
  await page.getByRole("button",{name:"Ler os Termos de Uso"}).click();
  await expect(page.getByRole("button",{name:/Role até o fim/})).toBeDisabled();
  await page.getByRole("region",{name:"Texto dos termos"}).evaluate(el => el.scrollTop = el.scrollHeight);
  await page.getByRole("button",{name:"Concluir leitura"}).click();
  await expect(aceite).not.toBeChecked();
  await aceite.check();
  const envio = page.waitForRequest(r => r.url().includes("/auth/v1/signup"));
  await page.getByRole("button", { name:"Criar conta", exact:true }).click();
  expect((await envio).postDataJSON().data.termos_versao).toBe("2026-09-27");
  await expect(page.getByText(/Confira seu e-mail para confirmar/)).toBeVisible();
  await entrar(page);
  await expect(page.getByRole("heading", { name:"Comece por aqui" })).toBeVisible();
  expect(nuvem.ler()?.materias).toEqual([]);
  await expect(page.locator(".economia-login-overlay")).toHaveCount(0);
  await page.getByRole("button", { name:/Resgatar .* moedas de hoje/ }).click();
  await expect(nuvemBotao(page)).toHaveClass(/cloud-status-sincronizado/);
  await page.getByRole("button", { name:"Fechar primeiros passos" }).click();
  await expect(page.locator(".header .header-brand, .header .header-brand-mark-shell")).toHaveCount(0);
  await expect(page.locator(".sidebar-logo-oficial")).toHaveAttribute("src", "/assets/study-pro-wordmark-v7.png");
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
  await alterarConcurso(page, " ");
  await expect(page.locator("#erro-concurso")).toBeVisible();
  await expect(page.locator("#concurso")).toBeFocused();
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
  await expect(page.locator(".configuracoes-retorno")).toContainText("Sem internet");
  expect(nuvem.total()).toBe(antes);
  await context.setOffline(false);
  await expect(nuvemBotao(page)).toHaveClass(/cloud-status-sincronizado/);
  expect(nuvem.ler()?.configuracoes.concurso).toBe("PMPE SEM REDE");
  await page.reload();
  await expect(page.locator("#concurso")).toHaveValue("PMPE SEM REDE");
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
    await expect(outro.locator("#concurso")).toHaveValue("OUTRA META");
  } finally {
    await segundo.close();
  }
});

test("materiais exibe o nome completo e só conclui após confirmar a biblioteca", async ({page,context}, info) => {
  const nuvem = nuvemSimulada();
  await nuvem.conectar(context, origemLocal);
  await entrar(page);
  await page.goto("/estudos");
  await expect(nuvemBotao(page)).toHaveClass(/cloud-status-sincronizado/);
  await page.getByRole("button", { name: "Adicionar", exact: true }).click();
  await expect(page.locator(".conteudos-aviso")).toHaveText("Informe o nome da matéria.");
  await page.getByPlaceholder("Ex.: Direito Administrativo").fill("História de Pernambuco");
  await page.getByRole("button", { name: "Adicionar", exact: true }).click();
  await page.getByRole("button", { name:"Adicionar primeiro assunto" }).click();
  await expect(page.getByPlaceholder("Ex.: Artigo 5º")).toBeFocused();
  await page.getByPlaceholder("Ex.: Artigo 5º").fill("Guerra dos Mascates");
  await page.getByRole("button", { name: "Adicionar assunto", exact: true }).click();
  await expect.poll(() => JSON.stringify(nuvem.ler()?.materias)).toContain("GUERRA DOS MASCATES");

  const nome = "MAPA MENTAL";
  const arquivo = "História_de_Pernambuco_Guerra_dos_Mascates_1710_1711_versao_completa_para_revisao.pdf";
  const lista: unknown[] = [];
  let envios = 0;
  let cadastros = 0;
  const confirmar = Promise.withResolvers<void>();
  await page.route("https://estudo-local.invalid/storage/v1/object/materiais/**", async rota => {
    envios++;
    await rota.fulfill({ json:{ Id:"simulado", Key:"materiais/mascates.pdf" } });
  });
  await page.route("https://estudo-local.invalid/rest/v1/materiais**", async rota => {
    const req = rota.request();
    if (req.method() === "GET") return rota.fulfill({json:lista});
    cadastros++;
    const registro = req.postDataJSON();
    if (registro.tipo === "link") return rota.fulfill({status:400,json:{code:"22000",message:"Falha de teste"}});
    await confirmar.promise;
    lista.push(registro);
    return rota.fulfill({status:201,json:registro});
  });
  await page.getByRole("button", {name:"Ver perfil", exact:true}).click();
  const perfil = page.getByRole("dialog", {name:"GUERRA DOS MASCATES"});
  await expect(perfil).toBeVisible();
  await perfil.getByRole("button", {name:"Adicionar material"}).click();
  await expect(page.locator(".materiais-cadastro")).toBeVisible();
  const preenchidos = page.locator(".materiais-cadastro select option:checked");
  await expect(preenchidos.nth(0)).toHaveText("HISTÓRIA DE PERNAMBUCO");
  await expect(preenchidos.nth(2)).toHaveText("GUERRA DOS MASCATES");
  const botao = page.locator(".materiais-salvar");
  const cadastro = page.locator(".materiais-cadastro");
  const campo = cadastro.getByPlaceholder("Ex.: Resumo Governo de Nassau");
  async function preencher() {
    await campo.fill("Mapa mental");
    const selecoes = cadastro.locator("select");
    await expect(selecoes.nth(0)).toContainText("HISTÓRIA DE PERNAMBUCO");
    await selecoes.nth(0).selectOption({label:"HISTÓRIA DE PERNAMBUCO"});
    await expect(selecoes.nth(1)).toBeDisabled();
    await selecoes.nth(2).selectOption({index:1});
  }
  await preencher();
  await page.locator("#material-arquivo").setInputFiles({
    name:arquivo,mimeType:"application/pdf",buffer:Buffer.from("%PDF-1.5\n%%EOF"),
  });
  const selecionado = page.locator("#material-selecionado");
  await expect(selecionado).toContainText(arquivo);
  const tamanhos = info.project.name === "desktop"
    ? [[1051,590],[1280,600],[1366,768],[1920,1080],[1366,660]] : [[320,620],[393,780]];
  for (const [width,height] of tamanhos) {
    await page.setViewportSize({width,height});
    if (width<=1050) await botao.scrollIntoViewIfNeeded();
    await expect(botao).toBeInViewport({ratio:1});
    const medidas = await botao.evaluate(b => {
      const {left,top,width,height}=b.getBoundingClientRect();
      return [b.scrollHeight-b.clientHeight, document.elementFromPoint(left+width/2,top+height-3)===b];
    });
    expect(medidas, "botão inteiro em "+width).toEqual([0,true]);
    expect(await selecionado.evaluate(e=>e.scrollWidth<=e.clientWidth+1), "nome em "+width).toBe(true);
  }
  const modal = page.getByRole("dialog");
  const barra = modal.getByRole("progressbar");
  try {
    await botao.click();
    await expect(modal).toBeVisible();
    await expect(modal).toHaveAccessibleName("Carregando");
    await expect(modal.locator(".materiais-giro")).toBeVisible();
    expect(await modal.evaluate(e=>getComputedStyle(e,"::backdrop").backdropFilter)).toContain("blur");
    await expect(barra).toHaveAttribute("aria-valuenow","90");
    await expect.poll(()=>cadastros).toBe(1);
    await page.keyboard.press("Escape");
    await expect(modal).toBeVisible();
    await expect(botao).toBeDisabled();
    const ocultar = modal.getByRole("button", {name:"Ocultar e continuar o envio"});
    await ocultar.click({timeout:6500});
    await expect(modal).toHaveCount(0);
    const mini = page.getByRole("button", {name:/Reabrir envio de mapa mental/i});
    await expect(mini).toBeInViewport();
    await expect(mini.locator("progress")).toHaveAttribute("value","90");
    await mini.click();
    await expect(barra).toHaveAttribute("aria-valuenow","90");
    await ocultar.click();
    await expect(mini).toBeVisible();
    expect(envios).toBe(1);
    expect(lista).toHaveLength(0);
  } finally {
    confirmar.resolve();
  }
  await expect(barra).toHaveAttribute("aria-valuenow","100");
  await expect(page.locator(".materiais-envio-compacto")).toHaveCount(0);
  await expect(modal).toHaveAccessibleName("Concluído");
  await expect(modal).toHaveAccessibleDescription(/Seu arquivo foi carregado na nuvem/);
  await expect(modal).toHaveCSS("background-color","rgba(0, 0, 0, 0)");
  await expect(modal).toHaveCSS("box-shadow","none");
  await expect(modal.locator(".materiais-confirmado")).toBeVisible();
  await expect(modal.getByText("100%",{exact:true})).toBeVisible();
  await expect(modal.locator(".materiais-etapa, h2, p")).toHaveCount(0);
  await expect(modal.getByRole("button",{name:"OK"})).toBeFocused();
  await modal.getByRole("button", {name:"OK",exact:true}).click();
  await expect(perfil).toBeVisible();
  await expect(perfil.locator(".materiais-assunto-info strong")).toHaveText(nome);
  await expect(perfil.locator(".materiais-assunto-info span")).toContainText(arquivo);
  await perfil.getByRole("button",{name:"Fechar perfil do assunto"}).click();
  await page.goto("/materiais");
  await expect(campo).toHaveValue("");
  await expect(page.locator(".material-card")).toHaveCount(1);
  await cadastro.getByRole("button",{name:/Link/}).click();
  await preencher();
  await cadastro.getByPlaceholder("https://...").fill("https://example.invalid/material");
  await botao.click();
  await expect(cadastro.getByRole("alert")).toContainText("Falha de teste");
  await expect(modal).toHaveCount(0);
  await expect(campo).toHaveValue(nome);
  await expect(botao).toBeEnabled();
  await expect(page.locator(".material-card")).toHaveCount(1);
  expect(cadastros).toBe(2);
  await page.reload();
  await expect(page.locator(".material-info strong")).toHaveText(nome);
  await expect(page.locator(".material-info span")).toContainText(arquivo);
  expect(await page.locator(".material-info span").evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
});


test("conta nova sem aceite só abre a área de estudos depois da leitura e da confirmação", async ({page,context}) => {
  const nuvem = nuvemSimulada(true);
  await nuvem.conectar(context,origemLocal);
  await page.goto("/login");
  await page.getByLabel("E-mail", { exact:true }).fill("aluno@example.invalid");
  await page.locator("#auth-senha").fill("Somente-teste-2026");
  await page.getByRole("button",{name:"Entrar",exact:true}).click();
  const confirmar = page.getByRole("button",{name:"Entrar no Study Pro"});
  await expect(confirmar).toBeDisabled();
  await expect(nuvemBotao(page)).toHaveCount(0);
  await page.getByRole("button",{name:"Ler os Termos de Uso"}).click();
  await page.getByRole("region",{name:"Texto dos termos"}).evaluate(el => el.scrollTop = el.scrollHeight);
  await page.getByRole("button",{name:"Concluir leitura"}).click();
  await page.getByRole("checkbox",{name:/Li e concordo/}).check();
  await confirmar.click();
  await expect(nuvemBotao(page)).toBeVisible();
  await expect(page.getByRole("dialog", { name: /Boas-vindas/ })).toBeVisible();
  await page.getByRole("button", { name: "Quero o tutorial" }).click();
  await expect(page.locator("#guia-titulo")).toHaveText("Missão de hoje");
  await page.getByRole("button", { name: "Pular tutorial" }).click();
  await expect.poll(() => nuvem.ler()?.configuracoes.tutorialPendente).toBe(false);
  await page.goto("/plano");
  await expect(page.locator(".plano-edital-switch")).toBeVisible();
  await page.getByRole("button",{name:"Tutorial do Study Pro"}).click();
  for (const titulo of ["Importar edital", "Importar curso", "Cadastrar assuntos"]) {
    await expect(page.locator("#guia-titulo")).toHaveText(titulo);
    await page.locator(".guia-avancar").click();
  }
  await expect(page.locator("#guia-titulo")).toHaveText("Navegue pelas datas");
  await page.locator(".guia-study").getByRole("button",{ name: "Voltar" }).click();
  await expect(page.locator("#guia-titulo")).toHaveText("Cadastrar assuntos");
  await page.locator(".guia-avancar").click();
  await expect(page.locator("#guia-titulo")).toHaveText("Navegue pelas datas");
  await page.locator(".guia-pular").click();
  await expect(page.locator(".guia-study")).toHaveCount(0);
  await expect(page.locator(".plano-edital-switch")).toBeVisible();
  await page.goto("/configuracoes#config-planejamento");
  await expect(page.locator(".configuracoes-nav")).toBeVisible();
  await expect(page.locator(".guia-study")).toHaveCount(0);
  const edital = page.locator("#fonte-edital");
  const curso = page.locator("#fonte-curso");
  await expect(edital).toBeChecked();
  await curso.check();
  await expect(edital).not.toBeChecked();
  await page.locator(".configuracoes-salvar").click();
  await expect.poll(() => nuvem.ler()?.configuracoes.fontesModulos).toEqual({curso:true,edital:false});
  await page.reload();
  await expect(edital).not.toBeChecked();
  await expect(curso).toBeChecked();
});

test("a loja aplica o fundo no perfil e explica a conquista exclusiva",async ({page,context}) => {
  const nuvem = nuvemSimulada();
  await nuvem.conectar(context,origemLocal);
  await entrar(page);
  await expect(nuvemBotao(page)).toHaveClass(/cloud-status-sincronizado/);
  // A conta de teste só existe dentro do simulador da suíte.
  const estado = nuvem.ler()!;
  estado.configuracoes.economia = {moedas:500,recompensasRecebidas:[]};
  estado.syncRevision++;
  await page.goto("/loja");
  const aco = page.locator(".loja-preview-moldura.moldura-aco");
  const tatica = page.locator(".loja-preview-moldura.moldura-tatica");
  await expect(aco).toHaveCSS("border-top-left-radius","15px");
  await expect(tatica).toHaveCSS("border-top-left-radius","4px");
  await expect(aco).toHaveCSS("border-left-color","rgb(56, 154, 239)");
  await expect(tatica).toHaveCSS("border-left-color","rgb(83, 220, 149)");
  const recife = page.locator(".loja-card").filter({hasText:"Recife ao Entardecer"});
  await recife.getByRole("button",{name:"Comprar",exact:true}).click();
  await recife.getByRole("button",{name:"Equipar",exact:true}).click();
  await expect.poll(() => JSON.stringify(nuvem.ler()?.configuracoes.economia)).toContain('"fundoPerfilEquipado":"fundo-recife"');
  await page.goto("/perfil");
  const faixa = page.locator(".id-card-brand.fundo-perfil-recife");
  await expect(faixa).toBeVisible();
  await expect(faixa).toHaveCSS("background-image", /radial-gradient/);
  await expect(page.locator(".id-account-code")).toHaveText(/^SP-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
  await expect(page.locator(".id-information")).not.toContainText("00000000-0000-4000");
  await expect(page.locator(".id-information")).toContainText("25/09/2026");
  await expect(page.locator(".id-patente")).toContainText("Soldado");
  await page.locator("summary").filter({hasText:"Segurança da conta"}).click();
  await expect(page.getByRole("button",{name:"Esqueci minha senha"})).toBeVisible();
  await page.locator("summary").filter({hasText:"Dados pessoais e objetivo"}).click();
  await page.locator('input[name="nome"]').fill("  ");
  await page.locator(".id-save").click();
  await expect(page.locator(".id-feedback")).toContainText("Preencha seu nome");
  await page.getByRole("link",{name:"Adicionar matéria",exact:true}).click();
  await expect(page.locator("#nova-materia")).toBeFocused();
  await page.getByPlaceholder("Pesquisar matéria, módulo ou assunto").fill("pesquisa anterior");
  await page.locator("#nova-materia").fill("Direito Municipal");
  await page.getByLabel("Primeiro assunto (opcional)").fill("Lei orgânica");
  await page.locator(".sp-nova-materia select").selectOption("alta");
  await page.getByRole("button", {name:"Adicionar",exact:true}).click();
  const novoCartao = page.locator(".sp-cartao").filter({hasText:"LEI ORGÂNICA"});
  await expect(novoCartao).toContainText("Prioridade alta");
  await expect(novoCartao).toBeInViewport();
  await expect.poll(() => JSON.stringify(nuvem.ler()?.materias)).toContain("LEI ORGÂNICA");
  await page.reload();
  await page.getByRole("button", {name:"Expandir Assuntos",exact:true}).click();
  await novoCartao.getByRole("button",{name:"Adicionar material"}).click();
  await expect(page.locator(".materiais-cadastro select option:checked").nth(2)).toHaveText("LEI ORGÂNICA");
  await page.locator("#material-arquivo").setInputFiles({name:"Resumo.pdf", mimeType:"application/pdf",buffer:Buffer.from("%PDF-1.5\n%%EOF")});
  await expect(page.getByPlaceholder("Ex.: Resumo Governo de Nassau")).toHaveValue("Resumo");
  await page.goto("/conquistas");
  await expect(page.getByRole("heading",{name:"Ritmo de Prova",exact:true})).toBeVisible();
  await expect(page.getByText(/Fundo exclusivo · Eclipse/)).toBeVisible();
});

test("amostra separa aulas de acertos e permite explorar o perfil sem conta", async ({page}) => {
  const chamadas: string[] = [];
  page.on("request", req => { if (/\/(auth|rest|storage)\/v1/.test(req.url())) chamadas.push(req.method()); });
  await page.goto("/amostra-conteudos");
  const cartao = page.locator(".sp-cartao");
  await expect(cartao).toContainText("3h 13min");
  await expect(cartao).toContainText("49%");
  await expect(cartao).toContainText("0 de 1 aula");
  await expect(cartao.getByRole("progressbar")).toHaveAttribute("value","0");
  await expect(cartao.getByRole("button",{name:/Excluir Teoria/})).toBeVisible();
  expect(await cartao.evaluate(e => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
  await cartao.getByRole("button",{name:"Ver perfil"}).click();
  const painel = page.getByRole("dialog");
  await expect(painel.locator(".pa-legenda dd")).toHaveText(["54","38","19"]);
  expect(await painel.evaluate(e => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
  await painel.getByRole("button",{name:"Adicionar material"}).click();
  await painel.getByLabel("Nome do material").fill("Resumo");
  await painel.getByRole("button",{name:"Adicionar à amostra"}).click();
  await expect(painel.getByRole("alert")).toContainText("Selecione o arquivo");
  const arquivo = "Resumo_de_Direitos_Humanos.pdf";
  await painel.locator('input[type="file"]').setInputFiles({name:arquivo,mimeType:"application/pdf",buffer:Buffer.from("%PDF-1.5\n%%EOF")});
  await painel.getByRole("button",{name:"Adicionar à amostra"}).click();
  await expect(painel.getByText("RESUMO",{exact:true})).toBeVisible();
  await expect(painel.getByRole("link",{name:"Baixar"})).toHaveAttribute("download",arquivo);
  await expect(painel.getByRole("link",{name:"Baixar"})).toHaveAttribute("href",/^blob:/);
  await painel.getByRole("button",{name:"Adicionar material"}).click();
  await painel.getByRole("button",{name:"Link",exact:true}).click();
  await painel.getByLabel("Endereço do link").fill("https://example.invalid/revisao");
  await painel.getByRole("button",{name:"Adicionar à amostra"}).click();
  await expect(painel.getByRole("link",{name:"Abrir"})).toHaveAttribute("href","https://example.invalid/revisao");
  await painel.getByRole("button",{name:"Fechar perfil do assunto"}).click();
  await cartao.getByRole("checkbox").check();
  await expect(cartao.getByRole("progressbar")).toHaveAttribute("value","1");
  await expect(cartao).toContainText("49%");
  await page.getByRole("button",{name:"Meu perfil"}).click();
  await expect(page.locator(".id-patente")).toHaveText("Cabo");
  await expect(page.locator(".id-stats")).toContainText("Questões feitas");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await page.getByRole("button",{name:"Adicionar matéria",exact:true}).click();
  await page.locator("#nova-materia").fill("História");
  await page.getByLabel("Primeiro assunto (opcional)").fill("Mascates");
  await page.getByRole("button",{name:"Adicionar",exact:true}).click();
  const historia = page.getByRole("region",{name:"HISTÓRIA",exact:true});
  await expect(historia).toContainText("MASCATES");
  await historia.getByRole("button",{name:"Adicionar material"}).click();
  await expect(painel.getByLabel("Nome do material")).toBeVisible();
  await expect(painel.getByRole("link",{name:"Baixar"})).toHaveCount(0);
  await painel.getByRole("button",{name:"Fechar perfil do assunto"}).click();
  await page.getByRole("region",{name:"Direitos Humanos",exact:true}).getByRole("button",{name:"Ver perfil"}).click();
  await expect(painel.getByRole("link",{name:"Baixar"})).toHaveAttribute("download",arquivo);
  await page.reload();
  await expect(page.getByRole("region",{name:"Direitos Humanos",exact:true})).toBeVisible();
  await expect(historia).toHaveCount(0);
  expect(chamadas).toEqual([]);
});

test("Notas acompanha o tema de Conteúdos e preserva aulas, tarefas e links", async ({ page, context }) => {
  const nuvem = nuvemSimulada();
  await nuvem.conectar(context, origemLocal);
  await entrar(page);
  await page.goto("/estudos");
  await expect(nuvemBotao(page)).toHaveClass(/cloud-status-sincronizado/);
  await page.locator("#nova-materia").fill("Direito Constitucional");
  await page.getByLabel("Primeiro assunto (opcional)").fill("Princípios fundamentais");
  await page.getByRole("button", { name: "Adicionar", exact: true }).click();
  const notas = page.getByRole("button", { name: "Notas", exact: true });
  await notas.click();
  const editor = page.getByRole("dialog", { name: "Anotações e materiais" });
  await expect(editor).toBeVisible();
  await expect(editor).toHaveCSS("background-color", "rgb(21, 21, 21)");
  await expect(editor.locator("header small")).toHaveCSS("color", "rgb(255, 194, 14)");
  await expect(editor.locator(".conteudos-editor-bloco").first()).toHaveCSS("background-color", "rgb(17, 17, 17)");
  const salvar = editor.getByRole("button", { name: "Salvar alterações" });
  await expect(salvar).toHaveCSS("background-color", "rgb(192, 35, 59)");
  await editor.getByLabel("Resumo").fill("Fundamentos da República");
  await expect(editor.getByLabel("Resumo")).toHaveValue("FUNDAMENTOS DA REPÚBLICA");
  await editor.getByLabel("Bizus e anotações").fill("Revisar o art. 1º em https://example.invalid/Alt?x=aB");
  await editor.getByPlaceholder("Nome da aula ou parte").fill("Princípios fundamentais");
  await editor.getByRole("button", { name: "Adicionar aula" }).click();
  await editor.getByPlaceholder("Nome da tarefa").fill("Resolver 10 questões");
  await editor.getByRole("button", { name: "Adicionar tarefa" }).click();
  await editor.getByPlaceholder("Nome do material").fill("Apostila");
  await editor.getByPlaceholder("Link do PDF, imagem, vídeo ou site").fill("https://example.invalid/estudo.pdf");
  await expect(editor.getByPlaceholder("Link do PDF, imagem, vídeo ou site")).toHaveValue("https://example.invalid/estudo.pdf");
  await editor.getByRole("button", { name: "Adicionar link" }).click();
  expect(await editor.evaluate(e => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
  await salvar.click();
  await expect(editor).toHaveCount(0);
  await expect.poll(() => JSON.stringify(nuvem.ler()?.materias)).toContain("RESOLVER 10 QUESTÕES");
  await notas.click();
  await expect(editor.getByLabel("Resumo")).toHaveValue("FUNDAMENTOS DA REPÚBLICA");
  await expect(editor.getByLabel("Bizus e anotações")).toHaveValue("REVISAR O ART. 1º EM https://example.invalid/Alt?x=aB");
  await expect(editor.locator(".conteudos-editor-item")).toHaveCount(2);
  await expect(editor.getByRole("link", { name: "APOSTILA" })).toBeVisible();
  await editor.getByRole("button", { name: "Fechar anotações" }).click();
  await expect(editor).toHaveCount(0);
});

test("treino avulso registra 8 de 15 sem alterar a revisão da aula após sincronizar", async ({ page, context }) => {
  const nuvem = nuvemSimulada();
  await nuvem.conectar(context, origemLocal);
  await entrar(page);
  await page.goto("/estudos");
  await expect(nuvemBotao(page)).toHaveClass(/cloud-status-sincronizado/);
  await page.locator("#nova-materia").fill("DIREITO CONSTITUCIONAL");
  await page.getByLabel("Primeiro assunto (opcional)").fill("NACIONALIDADE");
  await page.getByRole("button", { name: "Adicionar", exact: true }).click();
  await page.getByRole("checkbox", { name: "Concluir DIREITO DE NACIONALIDADE" }).check();
  await expect.poll(() => nuvem.ler()?.revisoes?.length).toBe(1);
  const agenda = structuredClone(nuvem.ler()!.revisoes);
  const { assuntoId } = agenda[0] as { assuntoId: string };
  expect(assuntoId).toBeTruthy();
  await page.goto("/registrar-questoes");
  await page.locator("#materia").selectOption({ label: "DIREITO CONSTITUCIONAL" });
  await expect(page.locator("#modulo")).toBeDisabled();
  await page.locator("#assunto").selectOption({ label: "NACIONALIDADE" });
  await page.locator("#certas").fill("1.5");
  await page.locator("#erradas").fill("7");
  await page.getByRole("button", { name: "Salvar registro" }).click();
  await expect(page.getByText(/Use números inteiros/).first()).toBeVisible();
  await page.locator("#certas").fill("8");
  await page.getByRole("button", { name: "Salvar registro" }).click();
  await expect.poll(() => nuvem.ler()?.questoes).toEqual([
    expect.objectContaining({ assuntoId, certas: 8, erradas: 7 }),
  ]);
  expect(nuvem.ler()?.revisoes).toEqual(agenda);
  await page.reload();
  await expect(page.locator(".historico-item").first()).toContainText("53%");
  await conferirPaleta(page, ".historico-item");
  await expect(nuvemBotao(page)).toHaveClass(/cloud-status-sincronizado/);
  expect(nuvem.ler()?.revisoes).toEqual(agenda);
});

test("dividir assuntos, desfazer vínculos e recuperar matéria depois de recarregar", async ({page,context})=>{
  const nuvem=nuvemSimulada();
  await nuvem.conectar(context,origemLocal);
  await entrar(page);
  await page.goto("/estudos");
  await page.locator("#nova-materia").fill("Lógica de teste");
  await page.getByLabel("Primeiro assunto (opcional)").fill("Bloco de lógica");
  await page.getByRole("button",{name:"Adicionar",exact:true}).click();
  await page.getByRole("button",{name:"Notas",exact:true}).click();
  const editor=page.getByRole("dialog",{name:"Anotações e materiais"});
  await editor.getByPlaceholder("Nome do material").fill("Apostila comum");
  await editor.getByPlaceholder("Link do PDF, imagem, vídeo ou site").fill("https://example.invalid/guia.pdf");
  await editor.getByRole("button",{name:"Adicionar link"}).click();
  await editor.getByRole("button",{name:"Salvar alterações"}).click();
  const painel=page.locator(".associacoes-conteudo");
  await expect(painel).toHaveCount(0);
  await expect.poll(()=>JSON.stringify(nuvem.ler()?.materias)).toContain("APOSTILA COMUM");
  await page.goto("/configuracoes");
  await page.locator(".configuracoes-nav-item").filter({hasText:"Organização"}).click();
  await expect(painel.getByText("Organizar assuntos e vincular materiais")).toBeVisible();
  await expect(page.locator(".configuracoes-salvar")).toHaveCount(0);
  await painel.locator("select").first().selectOption({index:1});
  await painel.getByLabel("Como organizar?").selectOption("dividir");
  for (const nome of ["Analogias","Equivalências"]) {
    await painel.getByLabel("Novo assunto").fill(nome);
    await painel.getByRole("button",{name:"Incluir na prévia"}).click();
  }
  await expect(painel.locator(".associacao-previa")).toContainText("EQUIVALÊNCIAS");
  const opcoes=painel.getByRole("checkbox",{name:"APOSTILA COMUM"});
  await expect(opcoes).toHaveCount(2);
  await opcoes.nth(0).check();
  await opcoes.nth(1).check();
  await painel.getByRole("button",{name:"Salvar associação"}).click();
  await expect.poll(()=>JSON.stringify(nuvem.ler()?.configuracoes.associacoesConteudo??{})).toContain("distribuicao");
  await page.goto("/estudos");
  await page.getByRole("button",{name:"Expandir Assuntos",exact:true}).click();
  for(const nome of ["ANALOGIAS","EQUIVALÊNCIAS"]){
    await page.getByRole("button",{name:nome,exact:true}).click();
    await expect(page.locator("dialog .materiais-assunto-curso")).toContainText("APOSTILA COMUM");
    await page.getByRole("button",{name:"Fechar perfil do assunto"}).click();
  }
  await page.goto("/configuracoes#config-organizacao");
  await painel.getByText(/Associações salvas/).click();
  await painel.getByRole("button",{name:"Desfazer associação"}).click();
  await expect.poll(()=>Object.keys(nuvem.ler()?.configuracoes.associacoesConteudo??{})).toHaveLength(0);
  await page.goto("/estudos");
  await page.getByRole("button",{name:"Expandir Assuntos",exact:true}).click();
  await expect(page.getByRole("button",{name:"Notas",exact:true})).toHaveCount(3);
  page.once("dialog",dialog=>dialog.accept());
  await page.getByRole("button",{name:"Excluir matéria",exact:true}).click();
  await expect.poll(()=>nuvem.ler()?.materias.length).toBe(0);
  await page.reload();
  await page.locator(".sp-lixeira summary").click();
  await expect(page.locator(".sp-lixeira").getByRole("button",{name:"Restaurar"})).toBeVisible();
  const menu = page.locator(".sidebar-mobile-toggle");
  if (await menu.isVisible()) await menu.click();
  await page.locator('.sidebar-menu > a[href="/lixeira"]').click();
  await expect(page.getByRole("heading",{name:"Lixeira",exact:true})).toBeVisible();
  await page.locator(".lixeira-page").getByRole("button",{name:"Restaurar"}).click();
  await expect(page.locator(".lixeira-page")).toContainText("Nenhum item para restaurar");
  await expect.poll(()=>nuvem.ler()?.materias.length).toBe(1);
  await page.goto("/estudos");
  await page.getByRole("button",{name:"Expandir Assuntos",exact:true}).click();
  await expect(page.getByRole("button",{name:"Notas",exact:true})).toHaveCount(3);
  await expect.poll(()=>nuvem.ler()?.materias.length).toBe(1);
});

test("modo foco mantém o cronômetro, esconde o menu e leva as notas para a finalização",async ({page,context})=>{
  const nuvem=nuvemSimulada();
  await nuvem.conectar(context,origemLocal);
  await entrar(page);
  await page.goto("/estudos");
  await expect(nuvemBotao(page)).toHaveClass(/cloud-status-sincronizado/);
  await expect(page.locator(".sp-abertura-capa")).toHaveCount(0);
  await page.locator("#nova-materia").fill("Foco de teste");
  const primeiro = page.getByLabel("Primeiro assunto (opcional)");
  await primeiro.fill("Aula de teste");
  await expect(primeiro).toHaveValue(/aula de teste/i);
  await page.locator(".sp-nova-materia").getByRole("button",{name:"Adicionar",exact:true}).click();
  await page.getByRole("button",{name:"Estudar",exact:true}).click();
  await page.locator(".central-botao-iniciar").click();
  await page.getByRole("button",{name:"Modo foco"}).click();
  await expect(page.locator(".header")).toBeHidden();
  await page.locator(".central-foco-notas textarea").fill("DETALHE DA AULA");
  await page.locator(".central-botao-pausar").click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".header")).toBeVisible();
  await expect(page.locator(".central-botao-continuar")).toBeVisible();
  await page.locator(".central-botao-finalizar").click();
  await expect(page.locator(".finalizacao-overlay textarea").first()).toHaveValue("DETALHE DA AULA");
});

test("termômetro sem tarefas adicionais, missões e uma única oferta semanal",async ({page,context})=>{
  const nuvem=nuvemSimulada();
  await nuvem.conectar(context,origemLocal);
  await entrar(page);
  await page.goto("/inteligencia");
  await expect(page.getByRole("heading",{name:"Termômetro por matéria"})).toBeVisible();
  const explicacao = page.locator("#termometro-explicacao");
  const ocultar = page.getByRole("button", {name:"Ocultar explicação do índice"});
  await expect(explicacao).toBeVisible();
  await ocultar.click();
  await expect(explicacao).toBeHidden();
  await expect.poll(() => nuvem.ler()?.configuracoes.ocultarExplicacaoTermometro).toBe(true);
  await page.reload();
  const consultar = page.getByRole("button", {name:"Como o índice é calculado?"});
  await expect(consultar).toBeVisible();
  await expect(explicacao).toBeHidden();
  await consultar.click();
  await expect(explicacao.getByText(/acertos nas questões respondidas/i)).toBeVisible();
  await ocultar.click();
  await expect(page.locator(".inteligencia-opcional, .inteligencia-container")).toHaveCount(0);
  const abas = page.locator(".inteligencia-hub-abas");
  await expect(abas.getByRole("button")).toHaveCount(4);
  const colunas = await abas.evaluate(el => getComputedStyle(el).gridTemplateColumns.split(" ").length);
  expect(colunas).toBe(page.viewportSize()!.width > 800 ? 4 : 2);
  for (const [aba, titulo] of [
    ["Central Inteligente", "Desempenho por banca"], ["Relatórios", "Resumo executivo"],
    ["IA Coach", "Evolução recente"], ["Visão geral", "Termômetro por matéria"]
  ]) {
    const botao = abas.getByRole("button", { name: new RegExp(aba) });
    await botao.click();
    await expect(botao).toHaveAttribute("aria-current","page");
    await expect(page.getByRole("heading", { name: new RegExp(titulo) })).toBeVisible();
    await expect(page.locator(".inteligencia-hub-conteudo > section")).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    if (aba === "Central Inteligente") {
      await expect(page.getByRole("heading", { name: "Desempenho por matéria" })).toBeVisible();
    }
  }
  await expect(consultar).toBeVisible();
  await expect(explicacao).toBeHidden();
  await page.goto("/conquistas");
  await expect(page.locator(".jornada-sp progress")).toHaveCount(4);
  await expect(page.locator(".jornada-sp li[aria-current=step]")).toHaveCount(1);
  await page.goto("/loja");
  await expect(page.locator(".loja-oferta")).toHaveCount(1);
});

test("ocultar e reativar o aviso de retornos preserva a agenda", async ({page, context}) => {
  const nuvem = nuvemSimulada();
  await nuvem.conectar(context, origemLocal);
  await entrar(page);
  await page.goto("/estudos");
  await page.locator("#nova-materia").fill("DIREITO CONSTITUCIONAL");
  await page.getByLabel("Primeiro assunto (opcional)").fill("NACIONALIDADE");
  await page.getByRole("button", { name: "Adicionar", exact: true }).click();
  await page.getByRole("checkbox", { name: "Concluir DIREITO DE NACIONALIDADE" }).check();
  await expect.poll(() => nuvem.ler()?.revisoes.length).toBe(1);
  // Simula uma aula já concluída cuja próxima revisão está ausente.
  const estado = nuvem.ler()!;
  estado.revisoes = [];
  estado.syncRevision++;
  await page.goto("/");
  const fecharPremio = page.getByRole("button", { name: "Fechar recompensa de login" });
  await page.addLocatorHandler(fecharPremio, async () => { await fecharPremio.click(); });
  const ocultar = page.getByRole("button", { name: "Ocultar aviso do Dashboard" });
  await expect(page.locator(".aviso-continuidade")).toContainText("sem próximo retorno");
  await ocultar.click();
  await expect.poll(() => nuvem.ler()?.configuracoes.ocultarAvisoRetornosNoPainel).toBe(true);
  await page.reload();
  await expect(nuvemBotao(page)).toHaveClass(/cloud-status-sincronizado/);
  await expect(ocultar).toHaveCount(0);
  await page.goto("/revisoes");
  await expect(page.locator(".revisoes-resumo")).toBeVisible();
  await expect(page.locator(".aviso-continuidade")).toHaveCount(0);
  await page.goto("/configuracoes#config-organizacao");
  await expect(page.getByText(/Após a etapa 5/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Recuperar revisões desses assuntos" })).toBeVisible();
  await page.getByRole("button", { name: "Voltar a mostrar o aviso de retornos no Dashboard" }).click();
  await expect.poll(() => nuvem.ler()?.configuracoes.ocultarAvisoRetornosNoPainel).toBe(false);
  await page.goto("/");
  await expect(ocultar).toBeVisible();
  expect(nuvem.ler()?.revisoes).toEqual([]);
});

test("Cronograma IA usa o tema grafite e dourado da missão ao histórico", async ({ page, context }) => {
  const nuvem = nuvemSimulada();
  await nuvem.conectar(context, origemLocal);
  await entrar(page);
  await page.goto("/cronograma-ia");
  const tela = page.locator(".tatico-container");
  const estrategia = tela.locator(".tatico-botao-estrategia");
  await expect(estrategia).toBeVisible();
  if (await estrategia.getAttribute("aria-expanded") === "false") await estrategia.click();
  await expect(tela.locator(".tatico-estrategia")).toBeVisible();
  for (const classe of ["missao-atual", "estrategia", "plano-semana", "diagnostico", "ajustes-ia", "historico"]) {
    const painel = tela.locator(".tatico-" + classe);
    await expect(painel).toHaveCSS("background-color", "rgb(21, 21, 21)");
    await expect(painel).toHaveCSS("background-image", "none");
  }
  for (const campo of ["input", "select", "textarea"]) {
    await expect(tela.locator(".tatico-estrategia-grid " + campo).first()).toHaveCSS("background-color", "rgb(17, 17, 17)");
  }
  for (const area of ["missao-acoes", "estrategia-acoes"]) {
    const botao = tela.locator(".tatico-" + area + " .tatico-botao-principal");
    await expect(botao).toHaveCSS("background-color", "rgb(255, 194, 14)");
    await expect(botao).toHaveCSS("background-image", "none");
    await expect(botao).toHaveCSS("color", "rgb(21, 16, 0)");
  }
  await tela.locator(".tatico-historico-toggle").click();
  await expect(tela.locator(".tatico-relatorio-mensal")).toHaveCSS("background-color", "rgb(17, 17, 17)");
  expect(await tela.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
});

test("Calendário destaca hoje e a seleção separadamente e mantém a grade nos dois formatos", async ({page, context}) => {
  const nuvem = nuvemSimulada();
  await nuvem.conectar(context, origemLocal);
  await entrar(page);
  await page.goto("/calendario");
  const tela = page.locator(".calendario-container");
  const grade = tela.locator(".calendario-grade");
  const hoje = grade.locator('[aria-current="date"]');
  const titulo = tela.locator(".calendario-detalhes-topo h2");
  const mes = tela.locator(".calendario-controles strong");
  const ouro = "rgb(255, 194, 14)";
  await expect(hoje).toHaveAttribute("aria-pressed", "true");
  const dataInicial = await titulo.innerText();
  const mesInicial = await mes.innerText();
  for (const classe of ["horizonte","painel","detalhes","resumo-card"]) {
    const painel = tela.locator(".calendario-" + classe).first();
    await expect(painel).toHaveCSS("background-color", "rgb(21, 21, 21)");
    await expect(painel).toHaveCSS("background-image", "none");
  }
  const outro = grade.locator('.calendario-dia:not(.calendario-dia-fora):not([aria-current])').first();
  await expect(outro).toHaveCSS("background-color", "rgb(17, 17, 17)");
  await outro.click();
  await expect(outro).toHaveAttribute("aria-pressed", "true");
  await expect(outro).toHaveCSS("border-top-color", ouro);
  await expect(outro).toHaveCSS("background-image", "none");
  await expect(hoje).toHaveAttribute("aria-pressed", "false");
  await expect(hoje.locator("strong")).toHaveCSS("background-color", ouro);
  await expect(titulo).not.toHaveText(dataInicial);
  await tela.getByRole("button",{name:"Próximo mês"}).click();
  await expect(mes).not.toHaveText(mesInicial);
  await tela.getByRole("button",{name:"Mês anterior"}).click();
  await expect(mes).toHaveText(mesInicial);
  const voltar = tela.getByRole("button",{name:"Hoje", exact:true});
  await expect(voltar).toHaveCSS("background-color", ouro);
  await voltar.click();
  await expect(hoje).toHaveAttribute("aria-pressed", "true");
  expect(await titulo.innerText()).toBe(dataInicial);
  for (const largura of [page.viewportSize()!.width, 320, 768, 1366]) {
    await page.setViewportSize({width:largura, height:820});
    const medidas = await grade.evaluate(el => ({
      colunas: getComputedStyle(el).gridTemplateColumns.split(" ").length,
      excesso: el.scrollWidth - el.clientWidth,
      pagina: document.documentElement.scrollWidth - innerWidth
    }));
    expect(medidas.colunas).toBe(7);
    expect(medidas.excesso).toBeLessThanOrEqual(1);
    expect(medidas.pagina).toBeLessThanOrEqual(1);
  }
});

test("Plano de Estudos mantém o tema na semana, nos dias e no simulado de domingo", async ({page, context}) => {
  const nuvem = nuvemSimulada();
  await nuvem.conectar(context, origemLocal);
  await entrar(page);
  await expect(nuvemBotao(page)).toHaveClass(/cloud-status-sincronizado/);
  // Reproduz uma conta com plano PMPE e apenas o simulado no domingo.
  const estado = nuvem.ler()!;
  Object.assign(estado.configuracoes, {planoPadraoAtivo:true, redacaoIndependente:true, diaSimuladoSemanal:"dom"});
  estado.syncRevision++;
  await page.goto("/plano");
  const plano = page.locator(".plano-container");
  const ouro = "rgb(255, 194, 14)";
  const grafite = "rgb(21, 21, 21)";
  const semana = plano.locator(".plano-semana-botao").filter({hasText:"Semana 08"});
  await semana.click();
  await expect(semana).toHaveAttribute("aria-pressed", "true");
  await expect(semana).toHaveCSS("border-top-color", ouro);
  await expect(plano.locator(".plano-missao-card").first()).toHaveCSS("background-color", grafite);
  const domingo = plano.locator(".plano-dia-botao").filter({hasText:"Domingo"});
  await domingo.click();
  await expect(domingo).toHaveAttribute("aria-pressed", "true");
  await expect(domingo).toHaveCSS("color", ouro);
  for (const seletor of [".plano-semana-botao", ".plano-dia-botao"]) {
    const inativo = plano.locator(seletor + '[aria-pressed="false"]').first();
    await expect(inativo).toHaveCSS("background-image", "none");
    await expect(inativo).toHaveCSS("background-color", "rgb(17, 17, 17)");
  }
  const painel = plano.locator(".plano-rotina-domingo");
  await expect(painel).toHaveCSS("background-image", "none");
  await expect(painel).toHaveCSS("background-color", grafite);
  await expect(painel.locator("article")).toHaveCount(1);
  await expect(painel.locator("article")).toHaveCSS("background-color", "rgb(17, 17, 17)");
  await expect(painel.getByLabel("Nome do simulado")).toHaveCSS("background-color", grafite);
  await expect(painel.getByLabel("Quantidade de questões")).toHaveCSS("background-color", grafite);
  await expect(painel.locator(".plano-domingo-upload")).toHaveCount(2);
  await expect(painel.getByRole("button", {name:"Analisar e começar simulado"})).toHaveCSS("background-color", ouro);
  for (const largura of [page.viewportSize()!.width, 320, 768, 1366]) {
    await page.setViewportSize({width:largura, height:820});
    const medidas = await painel.locator(".plano-rotina-blocos").evaluate(el => ({
      sobra: el.clientWidth - el.querySelector("article")!.getBoundingClientRect().width,
      excesso: el.scrollWidth - el.clientWidth,
      pagina: document.documentElement.scrollWidth - innerWidth
    }));
    expect(Math.abs(medidas.sobra)).toBeLessThanOrEqual(1);
    expect(medidas.excesso).toBeLessThanOrEqual(1);
    expect(medidas.pagina).toBeLessThanOrEqual(1);
  }
});

// Inspeciona o resultado da cascata, incluindo gradientes e estilos inline de componentes internos.
async function conferirPaleta(page: Page, seletor: string) {
  const alvo = page.locator(seletor).first();
  await expect(alvo).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-study-theme", "padrao");
  await expect.poll(() => page.locator("main.page-interna").evaluate(raiz => {
    const antigos = new Set<string>();
    for (const item of raiz.querySelectorAll<HTMLElement>("section, article, header, nav, div, button, a, span, input, select, label, textarea, summary, p, h1, h2, h3")) {
      if (!item.getClientRects().length) continue;
      const estilo = getComputedStyle(item);
      for (const valor of [estilo.backgroundColor, estilo.backgroundImage, estilo.color,
        ...(estilo.borderTopStyle === "none" ? [] : [estilo.borderTopColor])]) {
        for (const cor of valor.matchAll(/rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/g)) {
          const [, r, g, b, alfa = 1] = cor.map(Number);
          if (alfa > 0.05 && b - r > 15 && b - g > 8) antigos.add(item.tagName + "." + item.className + " " + cor[0]);
        }
      }
    }
    return Array.from(antigos).slice(0, 8);
  }), { message: "Paleta antiga em " + seletor }).toEqual([]);
}

test("tema padrão em Meu Edital, cursos e modalidades de simulado", async ({ page, context }) => {
  test.setTimeout(90000);
  await nuvemSimulada().conectar(context, origemLocal);
  await entrar(page);
  for (const [rota, painel] of [
    ["/meu-edital", ".meu-edital-hero"], ["/cursos", ".cursos-hero"],
    ["/simulados", ".simulados-central-acao"], ["/simulados-oficiais", ".estado-oficial"],
    ["/simulado-pdf", ".simulado-pdf-setup"], ["/gerar-simulado-ia", ".gerar-ia-card"],
    ["/caderno-questoes", ".cadernos-ia-vazio"], ["/estatisticas-simulado-ia", ".estatisticas-ia-vazio"],
  ]) {
    await page.goto(rota);
    const cartao = page.locator(painel).first();
    await expect(cartao).toHaveCSS("background-color", "rgb(21, 21, 21)");
    await expect(cartao).toHaveCSS("background-image", "none");
    await conferirPaleta(page, painel);
    if (rota === "/cursos") {
      await page.locator(".cursos-metodos-avancados > summary").click();
      await conferirPaleta(page, ".cursos-tabs");
    }
  }
});

test("tema padrão nas cinco abas de questões e nas quatro áreas de desempenho", async ({ page, context }) => {
  test.setTimeout(90000);
  await nuvemSimulada().conectar(context, origemLocal);
  await entrar(page);
  await page.goto("/questoes");
  for (const [nome, seletor] of [
    ["Visão geral", ".cq-vazio"], ["Registrar", ".questoes-card"], ["Histórico", ".historico-questoes"],
    ["Banco", ".banco-biblioteca-filtros"], ["Estatísticas", ".estatisticas-filtros-card"],
  ]) {
    const aba = page.locator(".central-questoes-aba").filter({hasText: nome});
    await aba.click();
    await expect(aba).toHaveAttribute("aria-pressed", "true");
    await expect(aba).toHaveCSS("color", "rgb(255, 194, 14)");
    await conferirPaleta(page, seletor);
  }
  await page.goto("/desempenho");
  for (const [nome, seletor] of [
    ["Visão geral", ".estatisticas-filtros-card"], ["Histórico", ".historico-sessoes-filtros"],
    ["Sessões", ".estatisticas-sessoes-container"], ["Simulados IA", ".estatisticas-ia-vazio"],
  ]) {
    const aba = page.locator(".central-desempenho-aba").filter({hasText: nome});
    await aba.click();
    await expect(aba).toHaveAttribute("aria-selected", "true");
    await conferirPaleta(page, seletor);
  }
});

test("tema padrão nos atalhos diretos de prática, cadernos e relatórios", async ({ page, context }) => {
  test.setTimeout(90000);
  await nuvemSimulada().conectar(context, origemLocal);
  await entrar(page);
  for (const [rota, seletor] of [
    ["/registrar-questoes", ".questoes-card"], ["/historico", ".historico-questoes"],
    ["/banco-questoes", ".banco-biblioteca-filtros"], ["/estatisticas", ".estatisticas-filtros-card"],
    ["/historico-sessoes", ".historico-sessoes-filtros"], ["/estatisticas-sessoes", ".estatisticas-sessoes-container"],
    ["/resumo-semanal", ".resumo-semanal-pagina"], ["/resolver-simulado-ia", ".cadernos-ia-vazio"],
    ["/resolver-simulado-ia/prova", ".resolver-ia-vazio h1"],
    ["/resolver-simulado-ia/revisao/sem-tentativas", ".revisao-caderno-aviso"],
  ]) {
    await page.goto(rota);
    await conferirPaleta(page, seletor);
  }
});

async function simularPermissao(page: Page, worker: boolean) {
  await page.addInitScript(({ worker }) => {
    let permissao = "default";
    let pedidos = 0;
    const avisos: string[] = [];
    const painel = () => document.documentElement.dataset;
    Object.defineProperty(window, "Notification", { configurable: true, value: class {
      static get permission() { return permissao; }
      static async requestPermission() {
        painel().pedidos = String(++pedidos);
        painel().gesto = String(navigator.userActivation.isActive);
        permissao = painel().resposta || "granted";
        return permissao;
      }
      onshow?: () => void;
      onerror?: () => void;
      constructor(_titulo: string, opcoes: NotificationOptions) {
        const modo = painel().modo;
        if (modo === "recusar") throw new TypeError("Sem suporte direto");
        painel().gestoTeste = String(navigator.userActivation.isActive);
        avisos.push("direto-" + (opcoes.tag ?? "sem-etiqueta"));
        painel().avisos = avisos.join(",");
        if (modo !== "silencio") queueMicrotask(() => modo === "erro" ? this.onerror?.() : this.onshow?.());
      }
    }});
    Object.defineProperty(navigator.serviceWorker, "getRegistration", { value: async () =>
      worker ? {
        active: {},
        async showNotification(_titulo: string, opcoes: NotificationOptions) {
          if (painel().modo === "falha-servico") throw new Error("Serviço indisponível");
          avisos.push("worker-" + (opcoes.tag ?? "sem-etiqueta"));
          painel().avisos = avisos.join(",");
        },
      } : undefined
    });
  }, {worker});
  const premio = page.getByRole("button", { name: "Fechar recompensa de login" });
  await page.addLocatorHandler(premio, async () => { await premio.click(); });
}

test("convite por aparelho, teste, avisos novos sem duplicação e pausa pelo sino", async ({ page, context, isMobile }) => {
  await nuvemSimulada().conectar(context, origemLocal);
  await simularPermissao(page, true);
  let novo = false;
  await page.route("**/rest/v1/notificacoes?*", route => route.fulfill({json:
    (novo ? [2, 1] : [1]).map(n => ({
      id: String(n), user_id: "00000000-0000-4000-8000-000000000001", titulo: "Aviso local " + n,
      mensagem: "Mensagem de teste", created_at: "2026-12-2" + n + "T10:00:00Z", lida: false,
    }))
  }));
  await entrar(page);
  const html = page.locator("html");
  const convite = page.locator(".dashboard-pro-v3 .permissao-avisos");
  await expect(convite).toBeVisible();
  expect(await convite.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await expect(html).not.toHaveAttribute("data-pedidos", /.+/);
  await convite.getByText("Ativar notificações").click();
  await expect(html).toHaveAttribute("data-gesto", "true");
  await expect(html).toHaveAttribute("data-pedidos", "1");
  await expect(convite).toContainText("Notificações ativas");
  await page.locator('.header button[aria-label="Notificações"]').click();
  const painel = page.locator(".notificacoes-painel");
  await expect(painel).toContainText("Aviso local 1");
  await expect(html).not.toHaveAttribute("data-avisos", /.+/);
  await painel.getByText("Enviar teste").click();
  const via = isMobile ? "worker-" : "direto-";
  await expect(html).toHaveAttribute("data-avisos", via + "sem-etiqueta");
  if (!isMobile) await expect(html).toHaveAttribute("data-gesto-teste", "true");
  await expect(painel.getByRole("status").filter({hasText: isMobile ? "aceitou o teste" : "informou que exibiu"})).toBeVisible();
  await painel.getByText("Enviar teste").click();
  await expect(html).toHaveAttribute("data-avisos", (via + "sem-etiqueta,").repeat(2).slice(0, -1));
  novo = true;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(painel).toContainText("Aviso local 2");
  const esperado = (via + "sem-etiqueta,").repeat(2) + via + "study-pro-central";
  await expect(html).toHaveAttribute("data-avisos", esperado);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await painel.getByRole("button", {name:"Desativar", exact:true}).click();
  await expect(painel.getByText("Ativar notificações")).toBeVisible();
  await expect(html).toHaveAttribute("data-avisos", esperado);
  await page.reload();
  await expect(page.locator(".dashboard-pro-v3")).toBeVisible();
  await expect(convite).toHaveCount(0);
});

test("adiar, fechar o pedido e reconhecer bloqueio sem insistir", async ({page, context}) => {
  await nuvemSimulada().conectar(context, origemLocal);
  await simularPermissao(page, true);
  await entrar(page);
  await page.locator(".permissao-avisos").getByText("Agora não").click();
  await page.reload();
  await expect(page.locator(".dashboard-pro-v3")).toBeVisible();
  await expect(page.locator(".permissao-avisos")).toHaveCount(0);
  await page.locator('.header button[aria-label="Notificações"]').click();
  const painel = page.locator(".notificacoes-painel");
  const ativar = painel.getByText("Ativar notificações");
  await page.evaluate(() => { document.documentElement.dataset.resposta = "default"; });
  await ativar.click();
  await expect(painel).toContainText("Pedido fechado");
  await page.evaluate(() => { document.documentElement.dataset.resposta = "denied"; });
  await ativar.click();
  await expect(painel).toContainText("Nas permissões deste site");
  await expect(ativar).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-pedidos", "2");
});

test("teste de aviso diferencia erro, falta de confirmação e envio alternativo", async ({page, context, isMobile}) => {
  await nuvemSimulada().conectar(context, origemLocal);
  await simularPermissao(page, true);
  await entrar(page);
  const convite = page.locator(".dashboard-pro-v3 .permissao-avisos");
  await convite.getByText("Ativar notificações").click();
  const enviar = convite.getByRole("button", { name: "Enviar teste" });
  const modo = (valor: string) => page.evaluate(v => { document.documentElement.dataset.modo = v; }, valor);
  const html = page.locator("html");
  if (isMobile) {
    await modo("falha-servico");
    await enviar.click();
    await expect(convite).toContainText("não conseguiu enviar");
    await expect(html).not.toHaveAttribute("data-avisos", /.+/);
    await modo("normal");
    await enviar.click();
    await expect(convite).toContainText("aceitou o teste");
    await expect(html).toHaveAttribute("data-avisos", "worker-sem-etiqueta");
    return;
  }
  await modo("silencio");
  await enviar.click();
  await expect(convite).toContainText("não confirmou a exibição");
  await expect(html).toHaveAttribute("data-avisos", "direto-sem-etiqueta");
  await convite.getByText("O aviso não apareceu?").click();
  await convite.getByText("Testar pelo serviço do navegador").click();
  await expect(convite).toContainText("aceitou o teste");
  await expect(html).toHaveAttribute("data-avisos", "direto-sem-etiqueta,worker-sem-etiqueta");
  await modo("recusar");
  await enviar.click();
  await expect(html).toHaveAttribute("data-avisos", "direto-sem-etiqueta,worker-sem-etiqueta,worker-sem-etiqueta");
  await modo("erro");
  await enviar.click();
  await expect(html).toHaveAttribute("data-avisos", "direto-sem-etiqueta,worker-sem-etiqueta,worker-sem-etiqueta,direto-sem-etiqueta,worker-sem-etiqueta");
});

// O Chrome completo inclui a integração com notificações que pode faltar no Headless Shell.
test("API nativa do Chrome com permissão concedida e sem serviço ativo", async ({isMobile}) => {
  const browser = await chromium.launch({channel: "chromium"});
  try {
    const context = await browser.newContext({
      ...devices[isMobile ? "Pixel 5" : "Desktop Chrome"],
      baseURL: origemLocal, serviceWorkers: "block",
    });
    await nuvemSimulada().conectar(context, origemLocal);
    await context.grantPermissions(["notifications"], {origin: origemLocal});
    const page = await context.newPage();
    await entrar(page);
    const capacidades = await page.evaluate(() => ({
      seguro: isSecureContext, api: typeof Notification,
      permissao: window.Notification?.permission, pedido: typeof window.Notification?.requestPermission,
    }));
    console.log("API de avisos", JSON.stringify(capacidades));
    expect(capacidades).toEqual({seguro:true, api:"function", permissao:"granted", pedido:"function"});
    const convite = page.locator(".dashboard-pro-v3 .permissao-avisos");
    await expect(convite).toBeVisible();
    await convite.getByText("Ativar notificações").click();
    await expect(convite).toContainText("Notificações ativas");
    await convite.getByText("Enviar teste").click();
    const resposta = convite.getByRole("status");
    if (isMobile) await expect(resposta).toHaveText(/não confirmou|não conseguiu/);
    else await expect(resposta).toHaveText(/informou que exibiu|não confirmou a exibição/);
    console.log("Retorno do aviso", await resposta.textContent());
    await expect(convite.getByText("Enviar teste")).toBeEnabled();
  } finally {
    await browser.close();
  }
});

test("Central reúne as aulas de Segurança da Informação em uma revisão com links individuais", async ({page,context}) => {
  const nuvem = nuvemSimulada();
  await nuvem.conectar(context,origemLocal);
  await entrar(page);
  await expect(nuvemBotao(page)).toHaveClass(/cloud-status-sincronizado/);
  const estado = nuvem.ler()!;
  const assuntos = ["Segurança da Informação — Conceitos", "Política de senhas"].map((nome,i) => ({
    id:"seg-" + i, nome, prioridade:"media", concluido:false, ordem:i+1,
    aulas:[{id:"aula-"+i, nome, ordem:1, concluida:false, url:"https://example.invalid/aula-"+i}]
  }));
  estado.materias = [{id:"inf-teste",nome:"Informática",assuntos,modulos:[{id:"mod-teste",nome:"Geral",ordem:1,assuntos}]}];
  estado.syncRevision++;
  await page.goto("/central-estudos");
  const premio = page.getByRole("button",{name:"Fechar recompensa de login"});
  await page.addLocatorHandler(premio,async()=>{await premio.click();});
  await page.locator(".central-estudos-tipos button").filter({hasText:"Revisão"}).click();
  const seletores = page.locator(".central-estudos-formulario select");
  await seletores.first().selectOption({label:"Informática"});
  const opcao = seletores.nth(1).locator("option").filter({hasText:/^Segurança da informação$/i});
  await expect(opcao).toHaveCount(1);
  await seletores.nth(1).selectOption(await opcao.getAttribute("value") as string);
  await page.locator(".central-revisao-opcoes button").filter({hasText:"Teoria"}).click();
  await expect(page.locator(".associacoes-conteudo")).toHaveCount(0);
  const lista = page.locator(".central-topicos");
  await expect(lista.locator("summary")).toContainText("0 de 2 vistas");
  await expect(lista.locator("li")).toHaveCount(2);
  for(const [i,a] of assuntos.entries()){
    await expect(lista.locator("li").filter({hasText:a.nome}).locator("a")).toHaveAttribute("href","https://example.invalid/aula-"+i);
  }
  await expect(lista).toHaveCSS("text-align","left");
  expect(await lista.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await lista.locator("summary").click();
  await expect(lista.locator("li").first()).not.toBeVisible();
  const iniciar = page.locator(".central-botao-iniciar");
  await expect(iniciar).toContainText("Escolher aula");
  await iniciar.click();
  const radios = lista.getByRole("radio");
  await expect(radios.first()).toBeVisible();
  await expect(page.locator(".central-botao-aula")).toHaveCount(0);
  await radios.first().check();
  await expect(page.locator(".central-botao-aula")).toContainText(assuntos[0].nome);
  await page.locator(".central-revisao-opcoes button").filter({hasText:"Questões"}).click();
  await radios.last().check();
  await expect(radios.first()).not.toBeChecked();
  const titulo = "Aula 02 · Política de senhas";
  await expect(page.locator(".central-assunto-escolhido output")).toHaveText(/Segurança da informação — Aula 02 · Política de senhas/i);
  await expect(page.locator(".central-aula-atual")).toHaveText(titulo);
  for (const tipo of ["Questões","Aula"]) {
    await page.locator(".central-estudos-tipos button").filter({hasText:tipo}).click();
    await expect(radios.last()).toBeChecked();
  }
  await iniciar.click();
  await expect(lista).toHaveCount(0);
  await expect(page.locator(".central-aula-atual")).toHaveText(titulo);
  await page.locator(".central-botao-finalizar").click();
  await expect(page.locator(".finalizacao-cabecalho")).toContainText(titulo);
  await page.locator(".finalizacao-concluir input").check();
  await page.locator(".finalizacao-confirmar").click();
  await expect.poll(()=>nuvem.ler()?.sessoes).toContainEqual(expect.objectContaining({
    tipo:"aula", aulaId:"aula-1", aulaNome:titulo,
  }));
  expect(nuvem.ler()?.revisoes).toHaveLength(0);

  await page.reload();
  await seletores.first().selectOption({label:"Informática"});
  await seletores.nth(1).selectOption(await opcao.getAttribute("value") as string);
  await expect(lista.locator("summary")).toContainText("1 de 2 vistas");
  await expect(lista.locator("li").last().getByText("Vista",{exact:true})).toBeVisible();
  await expect(lista.locator("li").first().locator(".central-topico-feito")).toHaveCount(0);
  await radios.last().check();
  await page.locator(".central-estudos-tipos button").filter({hasText:"Revisão"}).click();
  await expect(lista.locator("input:checked")).toHaveCount(0);
  await expect(lista.locator("summary")).toContainText("1 de 2 vistas");
  await radios.last().check();
  await expect(page.locator(".central-aula-atual")).toHaveText(titulo);
  await page.getByRole("button",{name:"Digitar outro assunto"}).click();
  await expect(page.getByPlaceholder("Ou digite um assunto personalizado")).toHaveValue("");
});

test("questão pessoal com duas alternativas permanece no treino após recarregar", async ({page,context}) => {
  const nuvem = nuvemSimulada();
  await nuvem.conectar(context, origemLocal);
  await entrar(page);
  await page.goto("/banco-questoes");
  const cadastro = page.locator(".banco-cadastro-manual");
  await cadastro.locator("summary").click();
  await cadastro.getByPlaceholder("Ex.: Língua Portuguesa").fill("Informática");
  await cadastro.getByPlaceholder("Ex.: Morfologia").fill("Geral");
  await cadastro.getByPlaceholder("Ex.: Substantivos").fill("Backup");
  await cadastro.getByPlaceholder("Digite o enunciado da questão.").fill("Backup é uma cópia de segurança.");
  await cadastro.locator(".banco-form-group").filter({hasText:"Alternativa A"}).locator("input").fill("Certo");
  await cadastro.locator(".banco-form-group").filter({hasText:"Alternativa B"}).locator("input").fill("Errado");
  await cadastro.getByRole("button", {name:"Salvar questão"}).click();
  await page.locator("button.treinar").first().click();
  const alternativas = page.locator(".resolver-ia-alternativa");
  await expect(alternativas).toHaveCount(2);
  await page.reload();
  await expect(alternativas).toHaveCount(2);
  await page.getByRole("button", { name: /Começar agora/ }).click();
  await alternativas.first().click();
  await expect(alternativas.first()).toHaveClass(/selecionada/);
});

test("missão de reforço abre o gerador com a matéria e o assunto selecionados", async ({page,context}) => {
  const nuvem = nuvemSimulada();
  await nuvem.conectar(context, origemLocal);
  await entrar(page);
  await page.goto("/estudos");
  await page.locator("#nova-materia").fill("INFORMÁTICA");
  await page.getByLabel("Primeiro assunto (opcional)").fill("BACKUP");
  await page.getByRole("button", {name:"Adicionar",exact:true}).click();
  await expect.poll(() => nuvem.ler()?.materias?.length).toBe(1);
  await page.goto("/registrar-questoes");
  await page.locator("#materia").selectOption({index:1});
  await expect(page.locator("#modulo")).toBeDisabled();
  await page.locator("#assunto").selectOption({index:1});
  await page.locator("#certas").fill("3");
  await page.locator("#erradas").fill("7");
  await page.getByRole("button", {name:"Salvar registro"}).click();
  await expect.poll(() => nuvem.ler()?.questoes?.length).toBe(1);
  await page.goto("/inteligencia?aba=central");
  const missao = page.locator(".inteligencia-item-missao").filter({hasText:/Reforçar .*backup/i});
  await missao.getByRole("button",{name:"Abrir"}).click();
  await expect(page.locator("#gerar-ia-materia")).toHaveValue(/informática/i);
  await expect(page.locator(".gerar-ia-assunto-chip.selecionado")).toHaveText(/backup/i);
  expect(nuvem.ler()?.revisoes).toHaveLength(0);
});

test("o registro substitui o zero e respeita a única fonte escolhida", async ({page,context})=>{
  const nuvem = nuvemSimulada();
  await nuvem.conectar(context,origemLocal);
  await entrar(page);
  await expect(nuvemBotao(page)).toHaveClass(/cloud-status-sincronizado/);
  const estado = nuvem.ler()!;
  const modulos = ["Geral","Aulas do RDC"].map((nome,i) => ({
    id:i === 0 ? "modulo-geral-inf" : "rdc",nome,ordem:i,
    assuntos:[{id:"ass-"+i,nome:i ? "Backup" : "Redes",prioridade:"media",concluido:false}],
  }));
  estado.materias=[{id:"inf",nome:"Informática",assuntos:modulos.flatMap(m=>m.assuntos),modulos}];
  estado.configuracoes.fontesModulos = {curso:true,edital:false};
  estado.syncRevision++;
  await page.goto("/registrar-questoes");
  await page.locator("#materia").selectOption({index:1});
  await expect(page.locator("#modulo option:not([value=''])")).toHaveText(["Aulas do RDC"]);
  await expect(page.locator("#assunto")).toContainText(/backup/i);
  for (const id of ["certas","erradas","minutos"]) {
    const campo = page.locator("#"+id);
    await expect(campo).toHaveValue("0");
    await campo.click();
    await campo.pressSequentially("20");
    await expect(campo).toHaveValue("20");
  }
  await page.goto("/gerar-simulado-ia");
  await page.locator("#gerar-ia-materia").selectOption({index:1});
  await expect(page.locator(".gerar-ia-modulos-assuntos article strong")).toHaveText(["Aulas do RDC"]);
  await page.goto("/configuracoes#config-planejamento");
  await page.locator("#fonte-edital").check();
  await expect(page.locator("#fonte-curso")).not.toBeChecked();
  await page.locator(".configuracoes-salvar").click();
  await expect.poll(()=>nuvem.ler()?.configuracoes.fontesModulos).toEqual({curso:false,edital:true});
  await page.goto("/registrar-questoes");
  await page.locator("#materia").selectOption({index:1});
  await expect(page.locator("#modulo option:not([value=''])")).toHaveText(["Geral"]);
  await expect(page.locator("#assunto")).toContainText(/redes/i);
});

test("notificações salvam por categoria e o navegador só pede a permissão uma vez", async ({page,context})=>{
  await nuvemSimulada().conectar(context,origemLocal);
  await simularPermissao(page,true);
  let quantidade = 0;
  await page.route("**/rest/v1/notificacoes?*",route=>route.fulfill({json:Array.from({length:quantidade},(_,i)=>({
    id:String(quantidade-i),user_id:"00000000-0000-4000-8000-000000000001",titulo:"Mensagem "+(quantidade-i),
    mensagem:"Teste",created_at:"2026-12-01T12:00:00Z",lida:false
  }))}));
  await entrar(page);
  await page.goto("/configuracoes#config-notificacoes");
  await page.locator(".configuracoes-grid-notificacoes").getByRole("button",{name:"Ativar notificações"}).click();
  await expect(page.locator("html")).toHaveAttribute("data-pedidos","1");

  const painel = page.locator(".configuracoes-grid-notificacoes");
  const mensagens = painel.getByLabel("Novas mensagens da central");
  await mensagens.uncheck();
  await painel.getByLabel("Revisões atrasadas").uncheck();
  await page.reload();
  await expect(mensagens).not.toBeChecked();
  await expect(painel.getByLabel("Revisões atrasadas")).not.toBeChecked();
  await painel.getByRole("button",{name:"Ativar notificações"}).click();
  await painel.getByRole("button",{name:"Desativar"}).click();
  await painel.getByRole("button",{name:"Ativar notificações"}).click();
  await expect(page.locator("html")).toHaveAttribute("data-pedidos","1");
  quantidade++;
  await page.locator(".header button[aria-label='Notificações']").click();
  await expect(page.locator(".notificacoes-painel")).toContainText("Mensagem 1");
  await expect(page.locator("html")).not.toHaveAttribute("data-avisos",/study-pro-central/);
  await page.locator(".notificacoes-painel").getByRole("button",{name:"Fechar",exact:true}).click();
  await mensagens.check();
  quantidade++;
  await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await expect(page.locator("html")).toHaveAttribute("data-avisos",/study-pro-central/);
});

test("tutorial contextual, configurações e backups preservam a página e a sessão", async ({page, context, isMobile}) => {
  const nuvem = nuvemSimulada();
  await nuvem.conectar(context, origemLocal);
  await entrar(page);
  test.setTimeout(90_000);
  for (const icone of await page.locator(".header .header-notification-button svg").all()) {
    const caixa = await icone.boundingBox();
    expect(caixa?.width).toBeGreaterThanOrEqual(26);
    expect(caixa?.height).toBeGreaterThanOrEqual(26);
  }
  const inicio = await page.evaluate(() => performance.timeOrigin);
  const recargas: string[] = [];
  page.on("request", r => {
    if (r.isNavigationRequest() || new URL(r.url()).pathname === "/rest/v1/configuracoes") recargas.push(r.url());
  });
  const guia = page.locator(".guia-study");
  const ajudaPagina = page.getByRole("button", {name:"Tutorial do Study Pro"});
  await ajudaPagina.click();
  await expect(guia).toContainText("Missão de hoje");
  await guia.getByRole("button",{ name: "Próximo" }).click();
  await expect(guia).toContainText("Cronômetro da sessão");
  await guia.getByText("Voltar").click();
  await expect(guia).toContainText("Missão de hoje");
  const alvos = [
    ".dashboard-pro-mission", ".dashboard-pro-timer", ".dashboard-pro-stat.azul", ".dashboard-pro-stat.roxo",
    ".dashboard-pro-review-counts", ".dashboard-pro-weekly", ".cloud-status",
    ".edital-fluxo", ".plano-edital-switch", ".calendario-controles", ".tatico-botao-estrategia",
    ".central-estudos-tipos", ".central-estudos-acoes", ".cursos-hero", ".conteudos-cabecalho",
    ".materiais-modos", ".revisoes-resumo", ".central-questoes-abas", ".simulados-central-acoes",
    ".central-desempenho-abas", ".sp-lixeira > p:first-of-type", ".termometro-titulo", ".inteligencia-hub-abas",
    '[data-secao="planejamento"]', ".ajuda-pagina"
  ];
  const tamanho = page.viewportSize();
  for (const [i, seletor] of alvos.entries()) {
    if (isMobile && seletor === ".materiais-modos") await page.setViewportSize({width:320, height:620});
    if (isMobile && tamanho && seletor === ".revisoes-resumo") await page.setViewportSize(tamanho);
    await expect(guia.locator(".guia-etapa")).toContainText("Passo " + (i + 1) + " de " + alvos.length);
    await expect(guia.locator("progress")).toHaveAttribute("value", String(i + 1));
    await expect(page.locator(seletor)).toBeVisible();
    if (seletor === ".cloud-status") {
      await expect(guia.locator(".guia-destino")).toHaveText("A seguir → Planejamento › Meu Edital");
    }
    if (seletor === ".edital-fluxo") {
      await expect(guia.locator(".guia-etapa")).toContainText("Planejamento › Meu Edital");
      await expect(guia.locator(".guia-destino")).toContainText("Plano de Estudos");
    }
    await expect.poll(async () => page.evaluate(seletor => {
      const botao = document.querySelector<HTMLElement>(".sidebar-mobile-toggle");
      const item = (botao?.offsetWidth ? botao : document.querySelector('#sidebar-principal [aria-current="page"]'))?.getBoundingClientRect();
      const menu = document.querySelector(".guia-menu")?.getBoundingClientRect();
      const alvo = document.querySelector(seletor)?.getBoundingClientRect();
      const caixa = document.querySelector(".guia-moldura")?.getBoundingClientRect();
      const cartao = document.querySelector(".guia-cartao")?.getBoundingClientRect();
      return Boolean(menu && item && menu.top >= 0 && menu.bottom <= innerHeight &&
        Math.abs(menu.top - item.top) < 2 && Math.abs(menu.left - item.left) < 2 &&
        cartao && (cartao.top >= menu.bottom || cartao.bottom <= menu.top || cartao.left >= menu.right || cartao.right <= menu.left) &&
        alvo && caixa && caixa.top < alvo.bottom && caixa.bottom > alvo.top &&
        caixa.left < alvo.right && caixa.right > alvo.left && cartao.top >= 0 && cartao.bottom <= innerHeight &&
        (cartao.bottom <= caixa.top || caixa.bottom <= cartao.top || cartao.right <= caixa.left || caixa.right <= cartao.left));
    }, seletor), {message:seletor}).toBe(true);
    await guia.getByRole("button",{name:seletor === ".ajuda-pagina" ? "Concluir" : "Próximo"}).click();
  }
  await expect(guia).toHaveCount(0);
  await expect(page.locator(".dashboard-pro-mission")).toBeVisible();
  const menu = page.locator(".sidebar-mobile-toggle");
  if (await menu.isVisible()) await menu.click();
  await page.locator('.sidebar-link[href="/configuracoes"]').click();
  await page.locator('[data-secao="tutorial"]').click();
  await page.getByRole("button",{name:"Iniciar tutorial completo"}).click();
  await expect(guia).toContainText("Missão de hoje");
  await page.keyboard.press("Escape");
  await expect(guia).toHaveCount(0);
  await nuvemBotao(page).click();
  await page.getByText("Ver backups e segurança").click();
  await expect(page.locator(".backup-title")).toBeVisible();
  await expect(page.locator(".cloud-status-painel")).toHaveCount(0);
  await ajudaPagina.click();
  await expect(guia).toContainText("Sincronização");
  await guia.getByText("Pular tutorial").click();
  await page.locator(".user-profile-trigger").click();
  await page.getByRole("menuitem",{name:"Configurações"}).click();
  await expect(page.locator(".configuracoes-nav")).toBeVisible();
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(inicio);
  expect(recargas).toEqual([]);
});

test("Central mostra seleção e progresso também na revisão com uma única aula", async ({page, context}) => {
  const nuvem = nuvemSimulada();
  await nuvem.conectar(context, origemLocal);
  await entrar(page);
  await expect(nuvemBotao(page)).toHaveClass(/cloud-status-sincronizado/);
  const estado = nuvem.ler()!;
  const assuntos = ["Sílaba", "Acentuação gráfica"].map((nome, i) => ({
    id: "individual:teste-" + i, nome, prioridade: "media", concluido: i === 0,
    aulas: [{id: "unica-" + i, nome, ordem: 1, concluida: i === 0}]
  }));
  estado.materias = [{id:"pt-teste",nome:"Língua Portuguesa",assuntos,
    modulos:[{id:"meus-assuntos",nome:"Meus assuntos",ordem:1,assuntos}]}];
  estado.syncRevision++;
  await page.goto("/central-estudos");
  const premio = page.getByRole("button",{name:"Fechar recompensa de login"});
  await page.addLocatorHandler(premio,async()=>{await premio.click();});
  await page.locator(".central-estudos-tipos button").filter({hasText:"Revisão"}).click();
  const campos = page.locator(".central-estudos-formulario select");
  await campos.first().selectOption({label:"Língua Portuguesa"});
  const lista = page.locator(".central-topicos");
  for (const [i, assunto] of assuntos.entries()) {
    await campos.nth(1).selectOption({label:assunto.nome});
    await expect(lista.getByRole("radio")).toBeChecked();
    await expect(lista.locator("summary")).toContainText((1-i)+" de 1 vista");
    await expect(lista.getByText(i === 0 ? "Vista" : "Ainda não vista",{exact:true})).toBeVisible();
    expect(await lista.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  }
});

test("salvamento confirmado não espera o backup e a falha permite repetir só a cópia", async ({ page, context }) => {
  const nuvem = nuvemSimulada();
  await nuvem.conectar(context, origemLocal);
  await entrar(page);
  await page.goto("/configuracoes");
  await expect(nuvemBotao(page)).toHaveClass(/cloud-status-sincronizado/);
  let liberar!: () => void;
  const espera = new Promise<void>(resolver => { liberar = resolver; });
  let copias = 0;
  await page.route("https://estudo-local.invalid/rest/v1/backups**", async rota => {
    if (rota.request().method() !== "POST") return rota.fallback();
    if (++copias === 1) {
      await espera;
      return rota.fulfill({status:500,json:{message:"cópia indisponível"}});
    }
    return rota.fulfill({status:201,json:[]});
  });
  await alterarConcurso(page, "PMPE RECUPERACAO");
  try {
    await expect.poll(() => copias).toBe(1);
    await expect(nuvemBotao(page)).toHaveAccessibleName(/Salvo na nuvem/);
    expect(nuvem.ler()?.configuracoes.concurso).toBe("PMPE RECUPERACAO");
  } finally { liberar(); }
  await expect(nuvemBotao(page)).toHaveAccessibleName(/Backup pendente/);
  await expect(page.locator(".configuracoes-retorno")).toContainText("Backup pendente");
  const total = nuvem.total();
  await nuvemBotao(page).click();
  await page.getByRole("button",{name:"Tentar backup novamente",exact:true}).click();
  await expect(nuvemBotao(page)).toHaveAccessibleName(/Salvo na nuvem/);
  await expect.poll(() => copias).toBe(2);
  await expect(page.locator(".cloud-status-mensagem")).toContainText("Último salvamento confirmado");
  expect(nuvem.total()).toBe(total);
});

test("sino diferencia falha de lista vazia e permite tentar de novo", async ({ page, context }) => {
  const nuvem = nuvemSimulada();
  await nuvem.conectar(context, origemLocal);
  let indisponivel = true;
  await page.route("https://estudo-local.invalid/rest/v1/notificacoes**", async rota =>
    indisponivel ? rota.fulfill({ status:503,json:{ message:"teste" } }) : rota.fulfill({ json:[] }));
  await entrar(page);
  await page.locator('.header button[aria-label="Notificações"]').click();
  const painel = page.locator(".notificacoes-painel");
  await expect(painel.getByRole("alert")).toContainText("Não foi possível atualizar");
  await expect(painel.getByText(/Nenhuma outra notificação/)).toHaveCount(0);
  indisponivel = false;
  await painel.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(painel.getByText(/Nenhuma outra notificação/)).toBeVisible();
  await expect(painel.getByRole("alert")).toHaveCount(0);
});

test("retoma a cópia incompleta após recarregar sem duplicar o salvamento", async ({page,context}) => {
  const nuvem = nuvemSimulada();
  await nuvem.conectar(context,origemLocal);
  await entrar(page);
  await page.goto("/configuracoes");
  await expect(nuvemBotao(page)).toHaveClass(/cloud-status-sincronizado/);
  let copias = 0;
  await page.route("https://estudo-local.invalid/rest/v1/backups**",async rota => {
    if (rota.request().method() !== "POST") return rota.fallback();
    copias++;
    return rota.fulfill({status:copias === 1 ? 500 : 201, json:[]});
  });
  await alterarConcurso(page, "PMPE CONTINUAR");
  await expect(nuvemBotao(page)).toHaveAccessibleName(/Backup pendente/);
  const total = nuvem.total();
  await page.reload();
  await expect.poll(() => copias).toBe(2);
  await expect(page.locator("#concurso")).toHaveValue("PMPE CONTINUAR");
  await expect(nuvemBotao(page)).toHaveAccessibleName(/Salvo na nuvem/);
  expect(nuvem.total()).toBe(total);
});

test("segunda alteração atualiza a janela existente e respeita a versão de outro aparelho",async({page,context})=>{
  const nuvem = nuvemSimulada();
  await nuvem.conectar(context,origemLocal);
  await entrar(page);
  await page.goto("/configuracoes");
  await expect(nuvemBotao(page)).toHaveClass(/cloud-status-sincronizado/);
  let anterior: {id:string; nome:string; created_at:string; revisao:string; resumo:unknown} | undefined;
  const metodos: string[] = [];
  await page.route("https://estudo-local.invalid/rest/v1/backups**",async rota=>{
    const req = rota.request();
    if(req.method()==="GET") return rota.fulfill({json:anterior ? [anterior] : []});
    metodos.push(req.method());
    const registro = req.postDataJSON();
    if(req.method()==="PATCH"){
      const filtros = new URL(req.url()).searchParams;
      expect(filtros.get("id")).toBe("eq.copia");
      expect(filtros.get("created_at")).toBe("eq."+anterior?.created_at);
    }
    anterior = {id:"copia",nome:registro.nome,created_at:registro.created_at,
      revisao:String(registro.dados.syncRevision),resumo:registro.dados.resumo};
    return rota.fulfill({json:{id:"copia"}});
  });
  for (const valor of ["PRIMEIRA","SEGUNDA","TERCEIRA"]) {
    if (valor === "TERCEIRA") anterior!.revisao = String(nuvem.ler()!.syncRevision + 2);
    await alterarConcurso(page,valor);
    await expect.poll(()=>nuvem.ler()?.configuracoes.concurso).toBe(valor);
    await nuvemBotao(page).click();
    await expect(page.locator(".cloud-status-mensagem")).toContainText("Último salvamento confirmado");
    await nuvemBotao(page).click();
  }
  expect(metodos).toEqual(["POST","PATCH"]);
});

test("biblioteca após mudança de grade mantém os links, o módulo pessoal e o filtro da matéria", async ({page,context}) => {
  const nuvem = nuvemSimulada();
  await nuvem.conectar(context, origemLocal);
  await entrar(page);
  await expect(nuvemBotao(page)).toHaveClass(/cloud-status-sincronizado/);
  const estado = nuvem.ler()!;
  const assunto = {id:"individual:historico-portugues-silaba",nome:"Sílaba",idsLegados:["portugues-silaba"],
    origemConteudo:"manual",prioridade:"media",concluido:true,
    aulas:[1,2].map(n=>({id:"pt-"+n,nome:"Parte "+n,ordem:n,concluida:true}))};
  estado.materias = [{id:"curso-pt",nome:"Língua Portuguesa",idsLegados:["portugues"],assuntos:[assunto],
    modulos:[{id:"modulo-pessoal-curso-pt",nome:"Meus assuntos",ordem:0,assuntos:[assunto]}]},
    {id:"outra",nome:"Outra matéria",assuntos:[]}];
  estado.syncRevision++;
  await page.route("https://estudo-local.invalid/rest/v1/materiais**", rota=>rota.fulfill({json:[
    {id:"link-antigo",tipo:"link",nome:"Questões",materia:"Português",assunto:"Sílaba",
      dados:{materiaId:"portugues",assuntoId:"portugues-silaba",modulo:"Fonologia"},
      url_externa:"https://example.invalid/questoes",created_at:"2026-01-01"},
    {id:"outro-link",tipo:"link",nome:"Outra lista",materia:"Outra matéria",assunto:"Outro",
      dados:{materiaId:"outra",modulo:"Geral"},url_externa:"https://example.invalid/outro",created_at:"2026-01-02"}
  ]}));
  const premio = page.getByRole("button",{name:"Fechar recompensa de login"});
  await page.addLocatorHandler(premio,async()=>{await premio.click();});
  await page.goto("/central-estudos");
  await page.locator(".central-estudos-tipos button").filter({hasText:"Revisão"}).click();
  const campos = page.locator(".central-estudos-formulario select");
  await campos.first().selectOption({label:"Língua Portuguesa"});
  await campos.nth(1).selectOption({label:"Sílaba"});
  await expect(page.locator(".central-topicos summary")).toContainText("2 de 2 vistas");
  await expect(page.locator(".materiais-assunto-info strong")).toHaveText("Questões");
  await page.goto("/estudos");
  await page.getByPlaceholder("Pesquisar matéria, módulo ou assunto").fill("SÍLABAS");
  await page.getByRole("button",{name:"Ver perfil",exact:true}).click();
  await expect(page.locator(".materiais-assunto-info strong")).toHaveText("Questões");
  await page.goto("/materiais");
  const filtro = page.getByLabel("Filtrar por matéria",{exact:true});
  await filtro.selectOption({label:"Língua Portuguesa"});
  const modulo = page.getByLabel("Filtrar por módulo",{exact:true});
  await modulo.selectOption({label:"Fonologia"});
  await expect(page.locator(".material-info strong")).toHaveText("Questões");
  await filtro.selectOption({label:"Outra matéria"});
  await expect(modulo).toHaveValue("");
  await expect(page.locator(".material-info strong")).toHaveText("Outra lista");
});

test("Fonologia agrupa as aulas da Rota sem mudar revisões nem esconder o curso RDC", async ({page,context})=>{
  const nuvem = nuvemSimulada();
  await nuvem.conectar(context,origemLocal);
  await entrar(page);
  await expect(nuvemBotao(page)).toHaveClass(/cloud-status-sincronizado/);
  const estado = nuvem.ler()!;
  const nomes = ["Sílaba","Fonemas, letras e sons da fala","Dígrafo e encontro consonantal","Encontros vocálicos"];
  const assuntos = [...nomes,"Verbos"].map((nome,i)=>({
    nome, id:"individual:historico-"+i, prioridade:"media", concluido:i<4, origemConteudo:"manual",
    aulas:[1,2].map(n=>({id:"aula-"+i+"-"+n,nome:"Parte "+n,ordem:n,concluida:i<4,
      url:"https://"+(i<4?"rotapolicial.curseduca.pro":"app.resumodoconcurseiro.com.br")+"/m/"+i+"/"+n}))
  }));
  estado.materias=[{id:"pt",nome:"Língua Portuguesa",assuntos,
    modulos:[{id:"modulo-pessoal-pt",nome:"Meus assuntos",ordem:1,assuntos}]}];
  estado.syncRevision++;
  const revisoes = structuredClone(estado.revisoes);
  const premio = page.getByRole("button",{name:"Fechar recompensa de login"});
  await page.addLocatorHandler(premio,async()=>{await premio.click()});
  await page.goto("/estudos");
  const busca = page.getByPlaceholder("Pesquisar matéria, módulo ou assunto");
  await busca.fill("Fonologia");
  const grupo = page.locator(".conteudos-grupo-agregado");
  await expect(grupo.locator(".conteudos-grupo-progresso")).toContainText("4 assuntos · 8 de 8 aulas vistas");
  await expect(grupo.locator(".sp-nome")).toHaveCount(4);
  await busca.fill("Rota do Policial");
  await expect(grupo.locator(".sp-nome")).toHaveCount(4);
  const silaba = grupo.locator(".sp-assunto").filter({hasText:"Sílaba"});
  await silaba.getByRole("button",{name:/Ver 2 aulas/}).click();
  await expect(silaba.locator(".sp-origem-aula")).toHaveText(["Rota do Policial","Rota do Policial"]);
  await silaba.getByRole("button",{name:"Ver perfil",exact:true}).click();
  await expect(page.locator(".perfil-assunto-links .sp-origem-aula")).toHaveCount(2);
  await page.goto("/central-estudos");
  await page.locator(".central-estudos-tipos button").filter({hasText:"Revisão"}).click();
  const campos = page.locator(".central-estudos-formulario select");
  await campos.first().selectOption({label:"Língua Portuguesa"});
  await expect(campos.nth(1).locator('optgroup[label="Fonologia"] option')).toHaveCount(4);
  for (const nome of [...nomes,"Verbos"]) {
    await campos.nth(1).selectOption({label:nome});
    const origem = nome==="Verbos"?"RDC":"Rota do Policial";
    await expect(page.locator(".central-topicos .sp-origem-aula")).toHaveText([origem,origem]);
    await page.locator(".central-topicos").getByRole("radio").last().check();
    await expect(page.locator(".central-assunto-escolhido .sp-origem-aula")).toHaveText(origem);
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  expect(nuvem.ler()?.revisoes).toEqual(revisoes);
});

test("ícones de estudo em 40 px usam branco grátis e uma única compra persistente", async ({page,context}) => {
  const nuvem = nuvemSimulada();
  await nuvem.conectar(context, origemLocal);
  await entrar(page);
  await expect(nuvemBotao(page)).toHaveClass(/cloud-status-sincronizado/);
  const estado = nuvem.ler()!;
  estado.configuracoes.economia = {moedas:600,recompensasRecebidas:[]};
  estado.syncRevision++;
  const recompensa = page.getByRole("button", { name: "Fechar recompensa de login" });
  await page.addLocatorHandler(recompensa, () => recompensa.click());
  const filtrar = () => page.getByRole("button", {name:"Cores dos ícones",exact:true}).click();
  const card = (nome:string) => page.locator(".loja-card").filter({has:page.getByRole("heading",{name:nome,exact:true})});
  const branco = card("Branco");
  const azul = card("Azul Elétrico");
  const salvo = () => nuvem.ler()?.configuracoes.economia as { iconeEquipado?:string; compras?:unknown[] };
  await page.goto("/loja");
  await filtrar();
  await expect(branco).toContainText("Grátis");
  await expect(branco.locator(".icone-estudo")).toHaveCount(6);
  await expect(branco.locator(".icone-estudo").first()).toHaveCSS("color","rgb(255, 255, 255)");
  await expect(azul.locator(".icone-estudo").first()).toHaveCSS("color","rgb(104, 183, 255)");
  expect(await page.locator(".loja-preview-icones").evaluateAll(cards => cards.every(card =>
    card.scrollWidth <= card.clientWidth + 1 && [...card.querySelectorAll("svg")].every(svg =>
      getComputedStyle(svg).width === "40px" && getComputedStyle(svg).height === "40px")))).toBeTruthy();
  await azul.getByRole("button",{name:"Comprar"}).click();
  await azul.getByRole("button",{name:"Equipar",exact:true}).click();
  await expect.poll(() => salvo()?.iconeEquipado).toBe("icones-azul-eletrico");
  await page.goto("/materiais");
  await page.locator(".materiais-modos button").filter({hasText:"Link"}).click();
  await page.locator(".materiais-nome-opcoes button").filter({hasText:"Aula"}).click();
  await page.getByPlaceholder("https://...", {exact:true}).fill("https://youtu.be/exemplo");
  const youtube = page.locator(".materiais-nome-opcoes .icone-estudo-youtube");
  await expect(youtube).toHaveCSS("color","rgb(104, 183, 255)");
  await expect(youtube).toHaveCSS("width","40px");
  await page.getByPlaceholder("https://...", {exact:true}).fill("https://youtube.com.example.org/video");
  await expect(page.locator(".materiais-nome-opcoes .icone-estudo-aula_curso")).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await page.goto("/loja");
  await filtrar();
  await branco.getByRole("button",{name:"Equipar",exact:true}).click();
  await expect.poll(() => salvo()?.iconeEquipado).toBe("icones-prata-tatica");
  await expect(azul.getByRole("button",{name:"Equipar",exact:true})).toBeVisible();
  expect(salvo()?.compras).toHaveLength(1);
  await page.goto("/central-estudos");
  await expect(page.locator(".central-estudos-tipos .icone-estudo-questoes")).toHaveCSS("color","rgb(255, 255, 255)");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
});

test("módulo automático de Português mantém os vínculos pessoais e importados", async ({page,context})=>{
  const nuvem = nuvemSimulada();
  await nuvem.conectar(context,origemLocal);
  await entrar(page);
  await expect(nuvemBotao(page)).toHaveClass(/cloud-status-sincronizado/);
  const estado = nuvem.ler()!;
  const modulos = ["Geral","Meus assuntos","Curso importado","Aulas do RDC"].map((nome,i) => ({
    id:["modulo-geral-pt","modulo-pessoal-pt","curso-visao:rdc::pt","rdc"][i],nome,ordem:i,
    assuntos:[{id:"ass-"+i,nome:["Redação","Sílaba","Acentuação","Ortografia"][i],prioridade:"media",concluido:false,origemConteudo:"manual"}],
  }));
  estado.materias=[{id:"pt",nome:"Língua Portuguesa",assuntos:modulos.flatMap(m=>m.assuntos),modulos}];
  estado.configuracoes.fontesModulos = {curso:true,edital:false};
  estado.syncRevision++;
  const premio = page.getByRole("button",{name:"Fechar recompensa de login"});
  await page.addLocatorHandler(premio,async()=>{await premio.click();});
  const lista: {dados:unknown}[] = [];
  await page.route("https://estudo-local.invalid/rest/v1/materiais**", async rota => {
    const req = rota.request();
    if (req.method() === "GET") return rota.fulfill({json:lista});
    const registro = req.postDataJSON();
    lista.push(registro);
    return rota.fulfill({status:201,json:registro});
  });
  await page.goto("/materiais");
  const cadastro = page.locator(".materiais-cadastro");
  await cadastro.locator(".materiais-modos button").filter({hasText:"Link"}).click();
  await cadastro.locator(".materiais-nome-opcoes button").filter({hasText:"Aula"}).click();
  await cadastro.locator("select").first().selectOption({label:"Língua Portuguesa"});
  const modulo = cadastro.getByLabel("Módulo automático");
  await expect(modulo).toBeDisabled();
  await expect(modulo.locator("option")).toHaveText(["Aulas do RDC"]);
  const assuntos = cadastro.getByLabel("Assunto do material");
  await expect(assuntos).toContainText("Acentuação");
  await expect(assuntos).toContainText("Ortografia");
  await expect(assuntos).not.toContainText("Redação");
  await assuntos.selectOption({label:"Sílaba"});
  await cadastro.getByPlaceholder("https://...",{exact:true}).fill("https://example.invalid/silaba");
  await cadastro.locator(".materiais-salvar").click();
  await expect.poll(()=>lista[0]?.dados).toMatchObject({assuntoId:"ass-1",moduloId:"modulo-pessoal-pt"});

  await page.goto("/configuracoes#config-planejamento");
  await page.locator("#fonte-edital").check();
  await page.locator(".configuracoes-salvar").click();
  await expect.poll(()=>nuvem.ler()?.configuracoes.fontesModulos).toEqual({curso:false,edital:true});
  await page.goto("/materiais");
  await cadastro.locator("select").first().selectOption({label:"Língua Portuguesa"});
  await expect(modulo.locator("option")).toHaveText(["Geral"]);
  await expect(assuntos).toContainText("Redação");
  await expect(assuntos).toContainText("Sílaba");
  await expect(assuntos).not.toContainText("Acentuação");
  await expect(assuntos).not.toContainText("Ortografia");
});

test("Português reúne três pendências em uma manutenção, inclusive após sincronizar", async ({page,context})=>{
  const nuvem=nuvemSimulada();
  await nuvem.conectar(context,origemLocal);
  await entrar(page);
  await expect(nuvemBotao(page)).toHaveClass(/cloud-status-sincronizado/);
  const estado=nuvem.ler()!;
  const nomes=["Fonologia e Sílaba","Fundamentos da morfologia","Sílaba"];
  const assuntos=nomes.map((nome,i)=>({nome,id:"individual:historico-portugues-"+i,prioridade:"media",concluido:true,origemConteudo:"manual",
    aulas:[{id:"aula"+i,nome:"Parte "+i,concluida:true,ordem:1,url:"https://example.invalid/"+i}]}));
  const modulo={nome:"Meus assuntos",id:"modulo-pessoal-pt",ordem:1,assuntos};
  estado.materias=[{id:"pt",nome:"Língua Portuguesa",assuntos,modulos:[modulo]}];
  const data=new Date(Date.now()-86400000).toISOString();
  estado.revisoes=assuntos.map((a,i)=>({
    id:"pt-"+i,materiaId:"pt",materia:"Língua Portuguesa",assunto:a.nome,assuntoId:a.id,
    modulo:modulo.nome,moduloId:modulo.id,etapa:i===2?5:2,dataCriacao:data,dataPrevista:data,
    concluida:false,revisaoIndividualDoAssunto:true,...(i===2?{manutencao:true,certas:4,erradas:6}:{})
  }));
  estado.syncRevision++;
  const premio=page.getByRole("button",{name:"Fechar recompensa de login"});
  await page.addLocatorHandler(premio,async()=>{await premio.click()});
  await page.goto("/revisoes");
  const cartao=page.locator("article.revisao-card");
  await expect(cartao).toHaveCount(1);
  await expect(cartao.locator(".revisao-topicos li")).toHaveText(nomes);
  await expect(cartao).toContainText("Manutenção após etapa 5");
  await expect(cartao).toContainText("4 acerto(s) de 10 (40%)");
  await cartao.locator(".revisao-historico-toggle").click();
  await expect(cartao.locator(".revisao-historico-item")).toHaveCount(3);
  await cartao.locator(".revisao-iniciar").click();
  await expect(page).toHaveURL(/central-estudos/);
  await expect(page.getByText(/Objetivo.*Fundamentos da morfologia/i)).toBeVisible();
  const apoio=page.locator(".central-apoio-ciclo");
  await apoio.getByRole("button",{name:"Fundamentos da morfologia"}).click();
  await expect(apoio).toContainText("Parte 1");
  await expect(apoio).not.toContainText("Parte 2");
  await page.goto("/revisoes");
  await cartao.locator(".revisao-concluir-toggle").click();
  page.once("dialog",async d=>{await d.accept()});
  await cartao.locator(".avaliacao-dificil").click();
  await expect.poll(()=>nuvem.ler()?.revisoes.length).toBe(4);
  await page.reload();
  await expect(cartao).toHaveCount(1);
  await expect(cartao.locator(".revisao-topicos li")).toHaveCount(3);
  await expect(cartao).toContainText("Manutenção após etapa 5");
  await expect(page.locator(".revisao-concluida")).toHaveCount(1);
  await expect(page.locator(".revisoes-historico-integracao")).toContainText("vinculados (2)");
});
