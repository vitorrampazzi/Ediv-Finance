import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  contactTopicFor,
  faqCategories,
  helpTopics,
  principalAnswerIds,
  searchSupportAnswers,
  supportAnswers,
} from "../src/lib/supportHelp.ts";
import {
  publicPages,
  pageMetadata,
  accountPaths,
  accountTitles,
  retiredPages,
  retiredPageDestination,
  siteOrigin,
  structuredData,
} from "../site-pages.mjs";

test("llms.txt contém somente links públicos canônicos e descreve o acesso restrito", async () => {
  const content = await readFile(
    new URL("../public/llms.txt", import.meta.url),
    "utf8",
  );
  assert.match(content, /^# Escola do Dividendo\r?\n/);
  assert.match(content, /exigem autenticação/);
  assert.match(content, /dados fictícios/);
  assert.match(content, /ranking real/);
  assert.match(content, /pesquisa publicada/);
  assert.match(content, /cotação da ação na bolsa/);
  assert.doesNotMatch(content, /atraso/);
  assert.match(content, /margem de segurança acompanha essa cotação/);
  assert.doesNotMatch(content, /tempo real/i);
  const links = [...content.matchAll(/\]\((https?:\/\/[^)]+)\)/g)];
  assert.ok(links.length >= 5);
  for (const [, href] of links) {
    const url = new URL(href);
    assert.equal(url.origin, siteOrigin);
    assert.ok(Object.hasOwn(publicPages, url.pathname));
    assert.equal(url.search, "");
    assert.equal(url.hash, "");
  }
});

test("home usa exatamente o nome público da marca no título", () => {
  const home = pageMetadata("/");
  assert.equal(home.title, "Escola do Dividendo");
  assert.ok(home.title.length <= 60);
  assert.ok(home.description.length <= 160);
  assert.equal(home.canonical, "https://escoladodividendo.com.br/");
});

test("aba começa pela marca; cada página pública tem título próprio", () => {
  for (const path of ["/", "/app", "/app/ranking", "/404"])
    assert.equal(pageMetadata(path).title, "Escola do Dividendo");
  // Account pages: not indexed, but the tab says what the page is for.
  assert.deepEqual(Object.keys(accountTitles).sort(), [...accountPaths].sort());
  assert.equal(pageMetadata("/entrar").title, "Escola do Dividendo | Entrar");
  assert.equal(
    pageMetadata("/cadastro/").title,
    "Escola do Dividendo | Criar conta",
  );
  for (const path of accountPaths)
    assert.equal(pageMetadata(path).noindex, true);
  const titles = new Set();
  for (const path of Object.keys(publicPages)) {
    const { title } = pageMetadata(path);
    assert.ok(title.startsWith("Escola do Dividendo"), path);
    assert.ok(title.length <= 60, path + ": " + title.length);
    assert.ok(!titles.has(title), "título repetido em " + path);
    titles.add(title);
  }
  assert.equal(
    pageMetadata("/ranking").title,
    "Escola do Dividendo | Ranking de Ações",
  );
  assert.equal(
    pageMetadata("/ranking").socialTitle,
    "Ranking de Ações | Escola do Dividendo",
  );
});

test("metadados públicos são únicos e contas/QA não são indexáveis", () => {
  assert.equal(
    new Set(Object.values(publicPages).map((p) => p.title)).size,
    Object.keys(publicPages).length,
  );
  for (const path of Object.keys(publicPages)) {
    assert.match(
      pageMetadata(path).canonical,
      /^https:\/\/escoladodividendo\.com\.br\//,
    );
    assert.equal(pageMetadata(path).noindex, false);
    assert.equal(pageMetadata(path, true).noindex, true);
  }
  for (const path of [...accountPaths, "/app/carteira", "/rota-inexistente"]) {
    assert.equal(pageMetadata(path).noindex, true);
    assert.equal(pageMetadata(path).canonical, null);
  }
});

test("catálogo retirado não é indexável e links antigos redirecionam para ranking", async () => {
  const config = JSON.parse(
    await readFile(new URL("../vercel.json", import.meta.url), "utf8"),
  );
  for (const [source, destination] of Object.entries(retiredPages)) {
    assert.equal(publicPages[source], undefined);
    assert.equal(pageMetadata(source).noindex, true);
    assert.equal(retiredPageDestination(source + "/"), destination);
    assert.ok(
      config.redirects.some(
        (rule) =>
          rule.source === source &&
          rule.destination === destination &&
          rule.permanent,
      ),
    );
    assert.equal(
      config.rewrites.some((rule) => rule.source === source),
      false,
    );
  }
  assert.equal(retiredPageDestination("/ranking"), null);
  assert.equal(retiredPageDestination("/app/ranking/acao/DEMO1"), null);
});
test("rotas desconhecidas não são reescritas para HTML com status 200", async () => {
  const config = JSON.parse(
    await readFile(new URL("../vercel.json", import.meta.url), "utf8"),
  );
  assert.equal(
    config.rewrites.some((rule) => ["/(.*)", "/:path*"].includes(rule.source)),
    false,
  );
  for (const path of [
    ...Object.keys(publicPages).filter((p) => p !== "/"),
    ...accountPaths,
  ])
    assert.ok(config.rewrites.some((rule) => rule.source === path));
  const headers = Object.fromEntries(
    config.headers[0].headers.map((header) => [header.key, header.value]),
  );
  assert.match(headers["Content-Security-Policy"], /frame-ancestors 'none'/);
  const directives = Object.fromEntries(
    headers["Content-Security-Policy"]
      .split(";")
      .map((directive) => directive.trim().split(/\s+/))
      .filter(([name]) => name)
      .map(([name, ...sources]) => [name, sources]),
  );
  assert.deepEqual(directives["script-src"], [
    "'self'",
    "https://challenges.cloudflare.com",
    "https://www.googletagmanager.com",
  ]);
  assert.deepEqual(directives["object-src"], ["'none'"]);
  assert.equal(headers["X-Frame-Options"], "DENY");
  assert.equal(headers["X-Content-Type-Options"], "nosniff");
});

test("dados estruturados: marca na home e trilha nas páginas públicas", () => {
  const [organization, website] = structuredData("/");
  assert.equal(organization["@type"], "Organization");
  assert.equal(organization.url, siteOrigin + "/");
  assert.equal(website["@type"], "WebSite");
  assert.equal(website.name, "Escola do Dividendo");
  const crumbs = structuredData("/ranking/").find(
    (item) => item["@type"] === "BreadcrumbList",
  );
  assert.deepEqual(
    crumbs.itemListElement.map((item) => [item.name, item.item]),
    [
      ["Início", siteOrigin + "/"],
      ["Ranking de Ações", siteOrigin + "/ranking"],
    ],
  );
  for (const path of [...accountPaths, "/app", "/app/ranking", "/404"])
    assert.deepEqual(structuredData(path), []);
  assert.deepEqual(structuredData("/ranking", true), []);
});

test("cada página pública tem a data real da última mudança de conteúdo", () => {
  const today = new Date().toISOString().slice(0, 10);
  for (const [path, page] of Object.entries(publicPages)) {
    assert.match(page.updated, /^\d{4}-\d{2}-\d{2}$/, path);
    assert.ok(page.updated <= today, path);
  }
});

test("página de empresa só é indexável fora de QA e sem canonical na casca", () => {
  const shell = pageMetadata("/ranking/acao/TIMS3");
  assert.equal(shell.noindex, false);
  assert.equal(shell.canonical, null);
  assert.equal(shell.title, "Escola do Dividendo");
  assert.equal(pageMetadata("/ranking/acao/TIMS3", true).noindex, true);
  assert.equal(pageMetadata("/app/ranking/acao/TIMS3").noindex, true);
  assert.equal(pageMetadata("/ranking/acao/../x").noindex, true);
});

test("dados estruturados descrevem só o que a página mostra", () => {
  for (const path of Object.keys(publicPages)) {
    assert.deepEqual(structuredData(path, true), [], path);
    const data = structuredData(path);
    assert.ok(data.length, path);
    for (const item of data)
      assert.equal(item["@context"], "https://schema.org", path);
  }
  const page = structuredData("/metodologia").find(
    (item) => item["@type"] === "WebPage",
  );
  assert.equal(page.url, "https://escoladodividendo.com.br/metodologia");
  assert.equal(page.dateModified, publicPages["/metodologia"].updated);
  assert.equal(page.description, publicPages["/metodologia"].description);
  const glossary = [["Payout", "Parte do lucro distribuída aos acionistas."]];
  const terms = structuredData("/glossario", false, { glossary }).find(
    (item) => item["@type"] === "DefinedTermSet",
  );
  assert.deepEqual(terms.hasDefinedTerm, [
    {
      "@type": "DefinedTerm",
      name: "Payout",
      description: "Parte do lucro distribuída aos acionistas.",
    },
  ]);
  assert.equal(
    structuredData("/ranking", false, { glossary }).some(
      (item) => item["@type"] === "DefinedTermSet",
    ),
    false,
  );
  // Nothing invented: no ratings, reviews, authors or prices anywhere.
  assert.doesNotMatch(
    JSON.stringify(
      Object.keys(publicPages).map((path) => structuredData(path)),
    ),
    /aggregateRating|review|author|offers|price/i,
  );
});

test("central de ajuda: os cinco temas mantêm ids e títulos (Conversas e o suporte dependem deles)", () => {
  assert.deepEqual(
    helpTopics.map((topic) => [topic.id, topic.title]),
    [
      ["pesquisa", "Ranking e pesquisas"],
      ["dividendos", "Aprender sobre dividendos"],
      ["conta", "Conta e acesso"],
      ["tecnico", "Algo não funcionou"],
      ["sugestao", "Ideias e sugestões"],
    ],
  );
});

test("central de ajuda: 27 respostas, ids únicos, na ordem do plano, categorias e temas válidos", () => {
  const planOrder = [
    "o-que-e", "recomendacao", "sem-conta",
    "ordem-ranking", "preco-teto", "margem", "margem-muda", "defasada", "indicadores", "nao-informado", "proventos",
    "como-funcionam", "concluir-aula", "aula-sem-conta", "video-nao-abre", "glossario",
    "criar-conta", "email-nao-chegou", "esqueci-senha", "alterar-email", "trocar-senha", "dados-conta", "seguranca-conta",
    "falar-equipe", "prazo-resposta", "erro-pagina", "sugestao",
  ];
  assert.equal(supportAnswers.length, 27);
  assert.deepEqual(supportAnswers.map((answer) => answer.id), planOrder);
  assert.equal(new Set(supportAnswers.map((answer) => answer.id)).size, 27);
  const categoryIds = faqCategories.map((category) => category.id);
  assert.deepEqual(categoryIds, ["comecar", "pesquisa", "aulas", "conta", "atendimento"]);
  const topicIds = helpTopics.map((topic) => topic.id);
  for (const answer of supportAnswers) {
    assert.ok(categoryIds.includes(answer.categoryId), answer.id + ": categoria");
    assert.ok(topicIds.includes(contactTopicFor(answer)), answer.id + ": tema de contato");
  }
  for (const category of faqCategories)
    assert.ok(topicIds.includes(category.contactTopic), category.id + ": tema");
});

test("central de ajuda: as sete perguntas principais aparecem nesta ordem", () => {
  assert.deepEqual(principalAnswerIds, [
    "sem-conta",
    "ordem-ranking",
    "margem",
    "preco-teto",
    "como-funcionam",
    "esqueci-senha",
    "falar-equipe",
  ]);
  for (const id of principalAnswerIds)
    assert.ok(supportAnswers.some((answer) => answer.id === id), id);
});

test("central de ajuda: nenhum texto visível traz travessão, tempo real, atraso, brapi, AGF, snapshot ou YouTube", () => {
  const banned = [/—/, /tempo real/i, /com atraso/i, /brapi/i, /\bAGF\b/, /snapshot/i, /youtube/i];
  const visible = [
    ...helpTopics.flatMap((topic) => [topic.title, topic.description, topic.suggestedSubject]),
    ...faqCategories.flatMap((category) => [category.title, category.description]),
    ...supportAnswers.flatMap((answer) => [
      answer.question,
      ...answer.paragraphs,
      ...answer.links.map((link) => link.label),
    ]),
  ];
  for (const text of visible)
    for (const pattern of banned) assert.doesNotMatch(text, pattern, text);
});

test("central de ajuda: a busca ignora acento e hífen nos dois lados", () => {
  const ids = (query, categoryId) =>
    searchSupportAnswers({ query, categoryId }).map((answer) => answer.id);
  assert.ok(ids("margem seguranca").includes("margem"));
  assert.ok(ids("email").includes("alterar-email"));
  assert.ok(ids("e-mail").includes("alterar-email"));
  assert.ok(ids("preco teto").includes("preco-teto"));
  assert.deepEqual(
    ids("", "conta"),
    [
      "criar-conta",
      "email-nao-chegou",
      "esqueci-senha",
      "alterar-email",
      "trocar-senha",
      "dados-conta",
      "seguranca-conta",
    ],
  );
});
