import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { expect } from "playwright/test";
import { createFixture } from "./fixture.mjs";
import { lessons, openLessonId } from "../server/learning-content.js";
import { marketFixture } from "./market-fixture.mjs";
const lessonById = (id) => lessons.find((lesson) => lesson.id === id);
const openLesson = lessonById(openLessonId);
const market = marketFixture();

const fixture = await createFixture();
const root = "http://127.0.0.1:4180";
const checks = [];
const errors = [];
let vite;
let browser;
await mkdir(".test-artifacts", { recursive: true });
async function check(name, work) {
  try {
    await fixture.clearLimits();
    await work();
    checks.push({ name, status: "passed" });
    console.info("PASS:", name);
  } catch (error) {
    checks.push({ name, status: "failed", error: error.message });
    console.error("FAIL:", name, error.stack || error.message);
    for (const [index, page] of browser
      .contexts()
      .flatMap((context) => context.pages())
      .entries())
      await page
        .screenshot({
          path: `.test-artifacts/experience-failure-${checks.length}-${index}.png`,
          fullPage: true,
        })
        .catch(() => {});
  }
}
async function context(account, width = 1366) {
  const result = await browser.newContext({
    viewport: { width, height: 900 },
    reducedMotion: "reduce",
  });
  // Quotes never leave the machine: brapi.dev answers come from the fixture,
  // including the ranking market data and the price series (no publication
  // in the fixture: price and margin fall back to the research).
  const quotes = (route) => {
    const url = new URL(route.request().url());
    if (!market.handles(url) || url.pathname === "/api/market/assets")
      return route.fallback();
    const { status, data } = market.respond(url);
    return route.fulfill({ status, json: data });
  };
  await result.route("**/api/market/**", quotes);
  await result.route("**/api/rankings/market", quotes);
  await result.route("**/api/rankings/price-series/**", quotes);
  if (account) {
    const [name, value] = account.cookie.split("=");
    await result.addCookies([
      {
        name,
        value,
        domain: "127.0.0.1",
        path: "/",
        httpOnly: true,
        sameSite: "Strict",
      },
    ]);
  }
  result.on("page", (page) =>
    page.on("pageerror", (error) => errors.push(error.message)),
  );
  return result;
}
const progress = (page) =>
  page.getByRole("progressbar", {
    name: "Progresso dos exercícios",
    exact: true,
  });
try {
  vite = spawn(
    process.execPath,
    [
      "node_modules/vite/bin/vite.js",
      "--host",
      "127.0.0.1",
      "--port",
      "4180",
      "--strictPort",
    ],
    {
      env: { ...process.env, EDIV_API_PROXY_TARGET: fixture.origin },
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("Vite não iniciou.")),
      30000,
    );
    vite.stdout.on("data", (chunk) => {
      if (chunk.toString().includes("4180")) {
        clearTimeout(timer);
        resolve();
      }
    });
    vite.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error("Vite encerrou: " + code));
    });
  });
  try {
    browser = await chromium.launch({ headless: true });
  } catch {
    browser = await chromium.launch({ headless: true, channel: "chrome" });
  }
  const guest = await context(null, 360);
  const publicPage = await guest.newPage();
  const member = await context(fixture.accounts.a);
  const page = await member.newPage();
  const staff = await context(fixture.accounts.analyst);
  const staffPage = await staff.newPage();
  const csv =
    "ticker;empresa;potencial_percentual;preco_alvo;horizonte_meses;tese;riscos;periodo_referencia;fonte_dados\nPETR4;Empresa de teste A;20;12;12;Tese de teste;Risco de teste;2026;https://example.com/relatorio\nITUB4;Empresa de teste B;10;22;6;Outra tese;Outros riscos;2026;Relatório de teste";
  const publication = await fixture.request(
    fixture.accounts.analyst,
    "/api/rankings",
    {
      method: "POST",
      raw: csv,
      headers: {
        "Content-Type": "text/csv",
        "X-File-Name": "experiencia.csv",
        "X-Publication-Meta": encodeURIComponent(
          JSON.stringify({ title: "Pesquisa fictícia de experiência" }),
        ),
      },
    },
  );
  assert.equal(publication.status, 201);
  const publicationId = publication.body.publicationId;

  await check("Menu público móvel abre, navega e fecha", async () => {
    await publicPage.goto(root);
    await publicPage
      .getByRole("button", { name: "Abrir menu", exact: true })
      .click();
    await expect(publicPage.locator("#public-mobile-menu")).toBeVisible();
    await publicPage
      .locator("#public-mobile-menu")
      .getByRole("link", { name: "Aprender", exact: true })
      .click();
    await publicPage.waitForURL("**/aprender");
    await expect(publicPage.locator("#public-mobile-menu")).toHaveCount(0);
  });
  // E-mail change: the answers of /api/auth/email/* are simulated, so the real
  // account is not changed. The field ids are used because the password
  // field of the security form has the same label.
  const emailChangeMessage =
    "Se o novo endereço estiver disponível, ele recebe um link de confirmação em instantes. A troca só acontece depois do clique no link.";
  let emailChangeReply = { status: 202, contentType: "application/json", body: JSON.stringify({ message: emailChangeMessage }) };
  await page.route("**/api/auth/email/change", (route) =>
    route.fulfill(emailChangeReply),
  );
  await check("Configurações: Alterar e-mail abre o formulário, senha errada mantém o formulário e sucesso fecha", async () => {
    await page.goto(root + "/app/config");
    await page.getByRole("button", { name: "Alterar e-mail", exact: true }).click();
    await expect(page.locator("#settings-new-email")).toBeFocused();
    emailChangeReply = { status: 401, contentType: "application/json", body: JSON.stringify({ error: "Senha atual incorreta." }) };
    await page.locator("#settings-new-email").fill("novo.teste@example.com");
    await page.locator("#settings-email-password").fill("senha-errada-123");
    await page.getByRole("button", { name: "Enviar link de confirmação" }).click();
    await expect(page.getByRole("alert")).toContainText("Senha atual incorreta.");
    await expect(page.locator("#settings-new-email")).toHaveValue("novo.teste@example.com");
    await expect(page.locator("#settings-email-password")).toHaveValue("");
    emailChangeReply = { status: 202, contentType: "application/json", body: JSON.stringify({ message: emailChangeMessage }) };
    await page.locator("#settings-email-password").fill("senha-certa-123");
    await page.getByRole("button", { name: "Enviar link de confirmação" }).click();
    await expect(page.getByText(emailChangeMessage, { exact: true })).toBeVisible();
    await expect(page.locator("#settings-new-email")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Alterar e-mail", exact: true })).toBeVisible();
  });
  await page.unroute("**/api/auth/email/change");
  const confirmReply = { status: 200, contentType: "application/json", body: JSON.stringify({ message: "E-mail alterado. Use o novo endereço para entrar." }) };
  await page.route("**/api/auth/email/confirm", (route) => route.fulfill(confirmReply));
  await check("Verificar: link de troca de e-mail confirma e limpa o hash; link vencido e e-mail em uso mostram a mensagem da API", async () => {
    await page.goto(root + "/verificar?tipo=troca-email#abc");
    await expect(page.getByText("E-mail alterado. Use o novo endereço para entrar.", { exact: true })).toBeVisible();
    await expect(page).toHaveURL(/tipo=troca-email/);
    await expect(page).not.toHaveURL(/#abc/);
    // With a session in this browser, the way back goes to Settings.
    await expect(page.getByRole("link", { name: "Voltar para Configurações" })).toBeVisible();
    // Replace the 200 handler (no stacking). about:blank forces a real load,
    // because a hash-only change would not run the confirmation again.
    await page.unroute("**/api/auth/email/confirm");
    await page.route("**/api/auth/email/confirm", (route) =>
      route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ error: "O link expirou ou já foi usado. Peça a troca de novo em Configurações." }) }),
    );
    await page.goto("about:blank");
    await page.goto(root + "/verificar?tipo=troca-email#def");
    await expect(page.getByText("O link expirou ou já foi usado. Peça a troca de novo em Configurações.", { exact: true })).toBeVisible();
    await page.unroute("**/api/auth/email/confirm");
    await page.route("**/api/auth/email/confirm", (route) =>
      route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ error: "Esse e-mail passou a ser usado por outra conta. Peça a troca com outro endereço." }) }),
    );
    await page.goto("about:blank");
    await page.goto(root + "/verificar?tipo=troca-email#ghi");
    await expect(page.getByText("Esse e-mail passou a ser usado por outra conta. Peça a troca com outro endereço.", { exact: true })).toBeVisible();
    await page.unroute("**/api/auth/email/confirm");
    // Without "tipo", the account verification endpoint is still the one called.
    await page.route("**/api/auth/verify-email", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ message: "E-mail confirmado." }) }),
    );
    await page.goto("about:blank");
    const [verifyRequest] = await Promise.all([
      page.waitForRequest("**/api/auth/verify-email"),
      page.goto(root + "/verificar#jkl"),
    ]);
    assert.equal(verifyRequest.method(), "POST");
    await page.unroute("**/api/auth/verify-email");
  });
  await page.unroute("**/api/auth/email/confirm");
  await check("Visitante em /suporte: sem mailto nem contato com a equipe, com a frase da conta", async () => {
    await publicPage.goto(root + "/suporte");
    await expect(publicPage.locator('a[href^="mailto:"]')).toHaveCount(0);
    for (const name of ["Perguntar à equipe", "Falar com a equipe", "Abrir minhas conversas"]) {
      await expect(publicPage.locator("a,button").filter({ hasText: name })).toHaveCount(0);
    }
    await expect(
      publicPage.getByText("O atendimento com a equipe é exclusivo para quem tem conta.", { exact: true }),
    ).toBeVisible();
  });
  await check("Membro em /suporte vê Abrir minhas conversas e Perguntar à equipe", async () => {
    // The hash opens this answer (its details are closed otherwise), so the
    // hash itself is part of the check.
    await page.goto(root + "/suporte#duvida-falar-equipe");
    await expect(page.locator("#duvida-falar-equipe")).toHaveAttribute("open", "");
    await expect(
      page.locator("#duvida-falar-equipe").locator("a,button").filter({ hasText: "Perguntar à equipe" }).first(),
    ).toBeVisible();
    await expect(page.locator("a,button").filter({ hasText: "Abrir minhas conversas" }).first()).toBeVisible();
  });
  await check("Membro vê a aula acoes completa, sem o bloco limitado", async () => {
    await page.goto(root + "/app/aprender#acoes");
    const sala = page.locator("#sala-de-aula");
    await expect(sala).toContainText(openLesson.text);
    for (const section of openLesson.sections)
      await expect(sala).toContainText(section.title);
    assert.ok(openLesson.takeaways?.length, "a aula acoes precisa ter pontos principais");
    for (const takeaway of openLesson.takeaways)
      await expect(sala).toContainText(takeaway);
    assert.ok(openLesson.sources?.length, "a aula acoes precisa ter fontes");
    for (const source of openLesson.sources)
      await expect(sala).toContainText(source.title);
    await expect(page.locator(".learning-locked")).toHaveCount(0);
  });
  await check(
    "Visitante lê a aula aberta e o catálogo bloqueado, sem testes públicos",
    async () => {
      await publicPage.goto(root + "/aprender#acoes");
      await expect(publicPage.locator("#sala-de-aula")).toContainText(
        openLesson.text,
      );
      // The video waits for an account: an invitation, no player, no id.
      await expect(publicPage.locator("#sala-de-aula")).toContainText(
        "Crie sua conta para assistir à aula",
      );
      await expect(publicPage.locator("#sala-de-aula iframe")).toHaveCount(0);
      await expect(
        publicPage.getByRole("button", { name: "Carregar vídeo", exact: true }),
      ).toHaveCount(0);
      const guestLearning = await publicPage.request.get(root + "/api/learning");
      assert.doesNotMatch(await guestLearning.text(), /videoEmbedUrl/);
      // Limited open lesson: opening, first section and the blurred block only.
      const sala = publicPage.locator("#sala-de-aula");
      await expect(sala).toContainText(openLesson.sections[0].title);
      for (const section of openLesson.sections.slice(1))
        await expect(sala).not.toContainText(section.title);
      for (const takeaway of openLesson.takeaways ?? [])
        await expect(sala).not.toContainText(takeaway);
      for (const source of openLesson.sources ?? [])
        await expect(sala).not.toContainText(source.title);
      const blurredLines = sala.locator(".learning-locked-lines");
      await expect(blurredLines).toHaveCount(1);
      await expect(blurredLines).toHaveAttribute("aria-hidden", "true");
      assert.equal((await blurredLines.textContent()).trim(), "");
      // Two gates show these links (video and limited text); either one counts.
      await expect(sala.getByRole("link", { name: "Criar conta grátis" }).first()).toBeVisible();
      await expect(sala.getByRole("link", { name: "Já tenho conta" }).first()).toBeVisible();
      const salaHtml = await sala.innerHTML();
      assert.doesNotMatch(salaHtml, /takeaways|sources/);
      assert.doesNotMatch(await guestLearning.text(), /"takeaways"|"sources"/);
      await publicPage.locator('[data-playlist-item="corretora"]').click();
      await expect(publicPage.locator("#sala-de-aula")).toContainText(
        /conta gratuita|criar conta/i,
      );
      await expect(publicPage.locator("#sala-de-aula")).not.toContainText(
        lessonById("corretora").text,
      );
      await publicPage
        .getByRole("tab", { name: "Testes", exact: true })
        .click();
      await expect(
        publicPage.getByRole("heading", { name: "Entre para fazer os testes" }),
      ).toBeVisible();
      for (const lesson of lessons)
        for (const choice of lesson.choices)
          await expect(
            publicPage.getByRole("button", { name: choice, exact: true }),
          ).toHaveCount(0);
      const payload = await publicPage.evaluate(async () =>
        (await fetch("/api/learning")).json(),
      );
      for (const lesson of payload.lessons)
        for (const key of ["question", "choices", "answer", "explanation"])
          assert.equal(Object.hasOwn(lesson, key), false);
      await expect(progress(publicPage)).toHaveCount(0);
    },
  );
  for (const failure of ["quota", "blocked"]) {
    await check(
      `Visitante com storage ${failure} mantém gate e não recebe exercícios`,
      async () => {
        const isolated = await context(null);
        try {
          await isolated.addInitScript((mode) => {
            const get = Storage.prototype.getItem,
              set = Storage.prototype.setItem;
            Storage.prototype.getItem = function (key) {
              if (
                this === localStorage &&
                key === "ediv-learning-v1" &&
                mode === "blocked"
              )
                throw new DOMException("Teste leitura", "SecurityError");
              return get.call(this, key);
            };
            Storage.prototype.setItem = function (key, value) {
              if (this === localStorage && key === "ediv-learning-v1")
                throw new DOMException("Teste escrita", "QuotaExceededError");
              return set.call(this, key, value);
            };
          }, failure);
          const learner = await isolated.newPage();
          await learner.goto(root + "/aprender#acoes");
          await learner
            .getByRole("tab", { name: "Testes", exact: true })
            .click();
          await expect(
            learner.getByRole("heading", {
              name: "Entre para fazer os testes",
            }),
          ).toBeVisible();
          await expect(progress(learner)).toHaveCount(0);
          for (const choice of openLesson.choices)
            await expect(
              learner.getByRole("button", { name: choice, exact: true }),
            ).toHaveCount(0);
        } finally {
          await isolated.close();
        }
      },
    );
  }
  await check(
    "Visitante clica em Abrir minicurso de Primeiros passos e cai na aula aberta",
    async () => {
      await publicPage.goto(root + "/aprender");
      await publicPage
        .getByRole("button", {
          name: "Abrir minicurso: Primeiros passos na bolsa",
          exact: true,
        })
        .click();
      await expect(publicPage).toHaveURL(/aula=acoes/);
      await expect(publicPage.locator("#classroom-title")).toContainText(
        openLesson.title,
      );
    },
  );
  await check("Ranking filtra e limpar filtros recupera a lista", async () => {
    await page.goto(root + "/app/ranking?visual=real");
    await expect(
      page.getByRole("link", {
        name: /^PETR4 Empresa de teste A\s*\. Abrir pesquisa$/,
        exact: true,
      }),
    ).toBeVisible();
    await page
      .getByPlaceholder("Empresa ou ticker")
      .fill("SEM_RESULTADO_TESTE");
    await expect(
      page.getByRole("heading", {
        name: "Nenhuma ação corresponde à busca",
        exact: true,
      }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Limpar filtros", exact: true })
      .first()
      .click();
    await expect(
      page.getByRole("link", {
        name: /^PETR4 Empresa de teste A\s*\. Abrir pesquisa$/,
        exact: true,
      }),
    ).toBeVisible();
  });
  await check(
    "Caderno começa no topo, abre fonte segura e preserva a publicação",
    async () => {
      await page.goto(
        root +
          `/app/ranking/acao/PETR4?visual=real&publication=${publicationId}`,
      );
      await expect(
        page.getByRole("heading", { name: "Empresa de teste A", exact: true }),
      ).toBeVisible();
      assert.ok(await page.evaluate(() => window.scrollY < 5));
      await page
        .getByRole("navigation", { name: "Seções da pesquisa" })
        .getByRole("link", { name: "Fontes e versão", exact: true })
        .click();
      const source = page.getByRole("link", {
        name: /https:\/\/example.com\/relatorio/,
      });
      await expect(source).toHaveAttribute("rel", "noopener noreferrer");
      await expect(source).toHaveAttribute("target", "_blank");
      const next = page.getByRole("link", { name: /Próxima pesquisa.*ITUB4/i });
      await next.click();
      await expect(page).toHaveURL(
        new RegExp(`ITUB4.*publication=${publicationId}`),
      );
      await expect(
        page.getByRole("heading", { name: "Empresa de teste B", exact: true }),
      ).toBeVisible();
      assert.ok(await page.evaluate(() => window.scrollY < 5));
    },
  );
  await check(
    "Navegação da pesquisa aceita viewport mínimo e recupera a leitura após resize",
    async () => {
      const isolated = await context(fixture.accounts.a);
      try {
        const smallPage = await isolated.newPage();
        const observerErrors = [];
        smallPage.on("pageerror", (error) =>
          observerErrors.push(error.message),
        );
        await smallPage.setViewportSize({ width: 360, height: 1 });
        await smallPage.goto(
          root +
            `/app/ranking/acao/PETR4?visual=real&publication=${publicationId}`,
        );
        const navigation = smallPage.getByRole("navigation", {
          name: "Seções da pesquisa",
          exact: true,
        });
        await navigation.waitFor({ state: "attached" });
        await smallPage.evaluate(
          () =>
            new Promise((resolve) => {
              requestAnimationFrame(() => requestAnimationFrame(resolve));
            }),
        );
        assert.deepEqual(observerErrors, []);
        await smallPage.setViewportSize({ width: 1366, height: 900 });
        const sources = navigation.getByRole("link", {
          name: "Fontes e versão",
          exact: true,
        });
        await sources.click();
        await expect(smallPage).toHaveURL(/#fontes$/);
        await expect(smallPage.locator("#fontes")).toBeVisible();
        assert.deepEqual(observerErrors, []);
      } finally {
        await isolated.close();
      }
    },
  );
  await check(
    "MVP preserva ranking e aulas, sem catálogo nem chamadas de destaques",
    async () => {
      const catalogueRequests = [];
      const record = (request) => {
        if (request.url().includes("/api/market/assets"))
          catalogueRequests.push(request.url());
      };
      page.on("request", record);
      try {
        await page.goto(root + "/app");
        await expect(
          page.getByRole("heading", { name: "Sua mesa de pesquisa." }),
        ).toBeVisible();
        await expect(
          page.getByRole("link", { name: "Análises", exact: true }),
        ).toHaveCount(0);
        await expect(
          page.getByRole("heading", { name: "Ações em destaque" }),
        ).toHaveCount(0);
        await page.goto(root + "/app/analises");
        await expect(page).toHaveURL(root + "/app/ranking");
        await expect(
          page.getByRole("link", { name: "Análises", exact: true }),
        ).toHaveCount(0);
        assert.deepEqual(catalogueRequests, []);
      } finally {
        page.off("request", record);
      }
    },
  );
  await check(
    "Aulas recuperam erro de carregamento com uma nova consulta",
    async () => {
      await page.route("**/api/learning", (route) =>
        route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ error: "Falha simulada de aulas" }),
        }),
      );
      try {
        await page.goto(root + "/app/aprender");
        await expect(page.getByRole("alert")).toContainText(
          "Falha simulada de aulas",
        );
      } finally {
        await page.unroute("**/api/learning");
      }
      await page
        .getByRole("button", { name: "Tentar novamente", exact: true })
        .click();
      await expect(page.locator("#classroom-title")).toContainText(
        lessons[0].title,
      );
      await expect(progress(page)).toHaveAttribute("aria-valuenow", "0");
      // Member: the video is a button until the click; no iframe before it.
      await expect(
        page.getByRole("button", { name: "Carregar vídeo", exact: true }).first(),
      ).toBeVisible();
      await expect(page.locator("iframe")).toHaveCount(0);
    },
  );
  await check(
    "Resposta errada não conclui; falha ao salvar oferece retry sem progresso falso",
    async () => {
      await page.goto(root + "/app/aprender#acoes");
      await page.getByRole("tab", { name: "Testes", exact: true }).click();
      await page
        .getByRole("button", { name: openLesson.choices[0], exact: true })
        .click();
      await expect(progress(page)).toHaveAttribute("aria-valuenow", "0");
      await page.route("**/api/learning/progress/acoes", (route) =>
        route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ error: "Falha simulada ao salvar" }),
        }),
      );
      try {
        await page
          .getByRole("button", {
            name: openLesson.choices[openLesson.answer],
            exact: true,
          })
          .click();
        await expect(page.getByRole("alert")).toContainText(
          "Falha simulada ao salvar",
        );
        await expect(progress(page)).toHaveAttribute("aria-valuenow", "0");
      } finally {
        await page.unroute("**/api/learning/progress/acoes");
      }
      await page
        .getByRole("button", { name: "Tentar salvar novamente", exact: true })
        .click();
      await expect(progress(page)).toHaveAttribute("aria-valuenow", "1");
    },
  );
  await check(
    "Reiniciar exercícios pede confirmação; cancelar preserva e confirmar apaga",
    async () => {
      await page
        .getByRole("button", { name: "Reiniciar progresso", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Manter progresso", exact: true })
        .click();
      await expect(progress(page)).toHaveAttribute("aria-valuenow", "1");
      await page
        .getByRole("button", { name: "Reiniciar progresso", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Confirmar reinício", exact: true })
        .click();
      await expect(progress(page)).toHaveAttribute("aria-valuenow", "0");
      await page.reload();
      await expect(progress(page)).toHaveAttribute("aria-valuenow", "0");
    },
  );
  await check(
    "Playlist no celular mantém foco e posição; Voltar restaura a aula",
    async () => {
      await page.setViewportSize({ width: 360, height: 900 });
      await page.goto(root + "/app/aprender?aula=corretora#sala-de-aula");
      const first = page.locator('[data-playlist-item="corretora"]');
      await first.click();
      const before = await page.evaluate(() => window.scrollY);
      await first.press("ArrowRight");
      await expect(page).toHaveURL(/aula=acoes/);
      await expect(page.locator('[data-playlist-item="acoes"]')).toBeFocused();
      const after = await page.evaluate(() => window.scrollY);
      assert.ok(
        Math.abs(after - before) <= 4,
        `Playlist scroll: ${before} -> ${after}`,
      );
      await page.goBack();
      await expect(page.locator("#classroom-title")).toContainText(
        lessons[0].title,
      );
      await page
        .getByRole("button", {
          name: "Abrir minicurso: Inflação, juros e ciclos",
          exact: true,
        })
        .click();
      await expect(page).toHaveURL(/aula=inflacao/);
      await expect(page.locator("#classroom-title")).toBeFocused();
    },
  );
  await check("Sessão expirada ao concluir aula retorna ao login", async () => {
    const expired = await context(fixture.accounts.b);
    const expiredPage = await expired.newPage();
    await expiredPage.goto(root + "/app/aprender#acoes");
    await expect(expiredPage.locator("#classroom-title")).toBeVisible();
    await expiredPage.getByRole("tab", { name: "Testes", exact: true }).click();
    await fixture.pool.execute("DELETE FROM user_sessions WHERE user_id=?", [
      fixture.accounts.b.id,
    ]);
    await expiredPage
      .getByRole("button", {
        name: openLesson.choices[openLesson.answer],
        exact: true,
      })
      .click();
    await expiredPage.waitForURL((url) => url.pathname === "/entrar");
    const [rows] = await fixture.pool.execute(
      "SELECT lesson_id FROM learning_progress WHERE user_id=?",
      [fixture.accounts.b.id],
    );
    assert.equal(rows.length, 0);
    await expired.close();
  });
  await check(
    "Editor invalida prévia quando uma empresa ou autoria muda",
    async () => {
      await staffPage.goto(root + "/app/ranking#publicar-pesquisa");
      await staffPage
        .getByText("Criar pesquisa pelo site · editor guiado", { exact: true })
        .click();
      await staffPage.getByLabel("Ticker *", { exact: true }).fill("VALE3");
      await staffPage
        .getByLabel("Empresa *", { exact: true })
        .fill("Empresa de teste C");
      await staffPage.getByRole("button", { name: /2\.\s*Cenário/ }).click();
      await staffPage
        .getByLabel("Potencial (%) *", { exact: true })
        .fill("12,5");
      await staffPage
        .getByRole("button", { name: "Adicionar empresa à lista", exact: true })
        .click();
      async function preview() {
        await staffPage
          .getByRole("button", {
            name: "Preparar lista para validar e ver prévia",
            exact: true,
          })
          .click();
        await staffPage
          .getByRole("button", { name: "Validar e ver prévia", exact: true })
          .click();
        await expect(
          staffPage.getByRole("heading", {
            name: "Prévia · 1 ações",
            exact: true,
          }),
        ).toBeVisible();
      }
      await preview();
      await staffPage
        .getByLabel("Nome profissional (opcional)", { exact: true })
        .fill("Autor fictício de teste");
      await expect(
        staffPage.getByRole("button", {
          name: "Confirmar e publicar esta versão",
          exact: true,
        }),
      ).toHaveCount(0);
      await staffPage
        .getByRole("button", { name: "Validar e ver prévia", exact: true })
        .click();
      await expect(
        staffPage.getByRole("heading", {
          name: "Prévia · 1 ações",
          exact: true,
        }),
      ).toBeVisible();
      await staffPage
        .getByRole("button", { name: "Editar VALE3", exact: true })
        .click();
      await staffPage
        .getByLabel("Empresa *", { exact: true })
        .fill("Empresa de teste C corrigida");
      await expect(
        staffPage.getByRole("button", {
          name: "Confirmar e publicar esta versão",
          exact: true,
        }),
      ).toHaveCount(0);
      await expect(
        staffPage.getByRole("button", {
          name: "Preparar lista para validar e ver prévia",
          exact: true,
        }),
      ).toBeDisabled();
      const current = await fixture.request(
        fixture.accounts.analyst,
        "/api/rankings",
      );
      assert.equal(current.body.id, String(publicationId));
    },
  );
  await check(
    "Importação recusa extensão, tamanho, Excel corrompido e ticker repetido",
    async () => {
      await staffPage.goto(root + "/app/ranking?visual=real#publicar-pesquisa");
      const picker = staffPage.getByLabel("Planilha CSV ou Excel", {
        exact: true,
      });
      const validate = staffPage.getByRole("button", {
        name: "Validar e ver prévia",
        exact: true,
      });
      for (const file of [
        {
          name: "pesquisa.exe",
          mimeType: "application/octet-stream",
          buffer: Buffer.from("teste"),
        },
        {
          name: "grande.csv",
          mimeType: "text/csv",
          buffer: Buffer.alloc(1_048_577, 65),
        },
      ]) {
        await picker.setInputFiles(file);
        await validate.click();
        await expect(staffPage.getByRole("alert")).toContainText(
          "Use CSV UTF-8 ou .xlsx de até 1 MB.",
        );
        await expect(
          staffPage.getByRole("button", {
            name: "Confirmar e publicar esta versão",
            exact: true,
          }),
        ).toHaveCount(0);
      }
      await picker.setInputFiles({
        name: "corrompido.xlsx",
        mimeType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        buffer: Buffer.from("arquivo inválido"),
      });
      await validate.click();
      await expect(staffPage.getByRole("alert")).toContainText(
        "Não foi possível ler o Excel",
      );
      await picker.setInputFiles({
        name: "repetida.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(
          csv + "\nPETR4;Repetida;10;10;6;Tese;Risco;2026;Teste",
        ),
      });
      await validate.click();
      await expect(staffPage.getByRole("alert")).toContainText(
        /repetid|duplicad/i,
      );
      const current = await fixture.request(
        fixture.accounts.analyst,
        "/api/rankings",
      );
      assert.equal(current.body.id, String(publicationId));
    },
  );
  await check(
    "CSV passa pela prévia; trocar por Excel invalida a prévia anterior",
    async () => {
      const picker = staffPage.getByLabel("Planilha CSV ou Excel", {
        exact: true,
      });
      await picker.setInputFiles({
        name: "pesquisa.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(csv),
      });
      await staffPage
        .getByRole("button", { name: "Validar e ver prévia", exact: true })
        .click();
      await expect(
        staffPage.getByRole("heading", {
          name: "Prévia · 2 ações",
          exact: true,
        }),
      ).toBeVisible();
      const current = await fixture.request(
        fixture.accounts.analyst,
        "/api/rankings",
      );
      assert.equal(current.body.id, String(publicationId));
      await picker.setInputFiles(
        fileURLToPath(
          new URL("./fixtures/import-ranking.xlsx", import.meta.url),
        ),
      );
      await expect(
        staffPage.getByRole("heading", {
          name: "Prévia · 2 ações",
          exact: true,
        }),
      ).toHaveCount(0);
      await expect(
        staffPage.getByRole("button", {
          name: "Confirmar e publicar esta versão",
          exact: true,
        }),
      ).toHaveCount(0);
    },
  );
  await check(
    "Excel preserva decimais, publica após confirmação e mantém o histórico",
    async () => {
      await staffPage
        .getByLabel("Título da publicação", { exact: true })
        .fill("Importação Excel fictícia de teste");
      const response = staffPage.waitForResponse(
        (response) =>
          response.url().endsWith("/api/rankings/preview") &&
          response.request().method() === "POST",
      );
      await staffPage
        .getByRole("button", { name: "Validar e ver prévia", exact: true })
        .click();
      const preview = await response;
      assert.equal(preview.status(), 200);
      await expect(
        staffPage.getByRole("heading", {
          name: "Prévia · 1 ações",
          exact: true,
        }),
      ).toBeVisible();
      const table = staffPage.getByRole("table", {
        name: "Ativos a publicar",
        exact: true,
      });
      await expect(
        table.getByRole("cell", { name: "VALE3", exact: true }),
      ).toBeVisible();
      assert.equal(
        Number(
          (await table.getByRole("cell").nth(1).innerText()).replace("%", ""),
        ),
        27.5,
      );
      await staffPage
        .getByRole("button", {
          name: "Confirmar e publicar esta versão",
          exact: true,
        })
        .click();
      await expect(
        staffPage.getByRole("status").filter({ hasText: "Publicação salva" }),
      ).toBeVisible();
      const current = await fixture.request(
        fixture.accounts.analyst,
        "/api/rankings",
      );
      assert.notEqual(current.body.id, String(publicationId));
      assert.equal(current.body.history.length, 2);
      assert.equal(current.body.title, "Importação Excel fictícia de teste");
      assert.equal(current.body.entries.length, 1);
      assert.equal(current.body.entries[0].ticker, "VALE3");
      assert.equal(Number(current.body.entries[0].expectedReturnPercent), 27.5);
      assert.equal(Number(current.body.entries[0].targetPrice), 42.75);
      await page.goto(root + "/app/ranking?visual=real");
      await page
        .getByRole("link", {
          name: /^VALE3 Empresa fictícia Excel\s*\. Abrir pesquisa$/,
          exact: true,
        })
        .click();
      await expect(
        page.getByRole("heading", {
          name: "Empresa fictícia Excel",
          exact: true,
        }),
      ).toBeVisible();
      await expect(page.getByText("27,5%", { exact: true })).toBeVisible();
      await expect(
        page.locator("header dl dd").filter({ hasText: /^R\$\s*42,75$/ }),
      ).toBeVisible();
    },
  );
  await check(
    "Nenhuma exceção JavaScript nos cenários complementares",
    async () => assert.deepEqual(errors, []),
  );
} finally {
  console.info("PAGE_ERRORS", JSON.stringify(errors));
  await writeFile(
    ".test-artifacts/experience-report.json",
    JSON.stringify(
      {
        date: new Date().toISOString(),
        checks,
        pageErrors: errors,
        services:
          "API e MySQL reais temporários; provedores e falhas simulados",
      },
      null,
      2,
    ),
  );
  if (browser) await browser.close();
  if (vite) {
    vite.kill();
    await new Promise((resolve) => {
      if (vite.exitCode !== null) resolve();
      else {
        vite.once("exit", resolve);
        setTimeout(resolve, 5000);
      }
    });
  }
  await fixture.cleanup();
}
console.info(
  "Resultado experiência:",
  checks.filter((check) => check.status === "passed").length,
  "/",
  checks.length,
);
if (checks.some((check) => check.status === "failed")) process.exitCode = 1;
