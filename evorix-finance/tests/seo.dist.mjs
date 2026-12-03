// Checks the built site the way a crawler receives it. Run after `npm run build`.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import {
  accountPaths,
  crawlableApi,
  publicPages,
  retiredPages,
  siteOrigin,
} from "../site-pages.mjs";
import { lessons } from "../server/learning-content.js";

const dist = new URL("../dist/", import.meta.url);
const read = (file) => readFileSync(new URL(file, dist), "utf8");
const pageFile = (path) =>
  path === "/" ? "index.html" : `${path.slice(1)}/index.html`;
const meta = (html, attr, name) =>
  html.match(
    new RegExp(`<meta\\s+${attr}="${name}"\\s+content="([^"]*)"`),
  )?.[1];
const root = (html) => html.slice(html.indexOf('<div id="root">'));

test("páginas públicas chegam prontas para indexação", () => {
  const descriptions = new Set();
  const titles = new Set();
  for (const path of Object.keys(publicPages)) {
    const html = read(pageFile(path));
    const canonical = siteOrigin + path;
    const title = html.match(/<title>([^<]*)<\/title>/)?.[1];
    assert.ok(title?.startsWith("Escola do Dividendo"), path);
    assert.ok(!titles.has(title), `título repetido em ${path}`);
    titles.add(title);
    const description = meta(html, "name", "description");
    assert.ok(description && description.length >= 50, path);
    assert.ok(!descriptions.has(description), `descrição repetida em ${path}`);
    descriptions.add(description);
    assert.match(
      html,
      new RegExp(`<link rel="canonical" href="${canonical}"`),
      path,
    );
    assert.equal(meta(html, "property", "og:url"), canonical, path);
    assert.equal(meta(html, "name", "robots"), "index, follow", path);
    assert.equal(root(html).match(/<h1[\s>]/g)?.length, 1, `um h1 em ${path}`);
    const schemas = [
      ...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g),
    ].map(([, json]) => JSON.parse(json));
    assert.ok(schemas.length, `dados estruturados em ${path}`);
    for (const schema of schemas)
      assert.equal(schema["@context"], "https://schema.org", path);
  }
});

test("contas, área logada e 404 ficam fora do índice", () => {
  for (const file of [...accountPaths.map(pageFile), "app.html", "404.html"]) {
    const html = read(file);
    assert.equal(meta(html, "name", "robots"), "noindex, nofollow", file);
    assert.doesNotMatch(html, /rel="canonical"/, file);
    assert.equal(meta(html, "property", "og:url"), undefined, file);
    assert.doesNotMatch(html, /application\/ld\+json/, file);
  }
});

test("página de empresa: casca indexável, sem canonical próprio", () => {
  // The page sets its canonical for the three open companies, or noindex.
  const html = read("acao.html");
  assert.equal(meta(html, "name", "robots"), "index, follow");
  assert.doesNotMatch(html, /rel="canonical"/);
  assert.equal(meta(html, "property", "og:url"), undefined);
  assert.doesNotMatch(html, /application\/ld\+json/);
  const config = JSON.parse(
    readFileSync(new URL("../vercel.json", import.meta.url), "utf8"),
  );
  assert.ok(
    config.rewrites.some(
      (rule) =>
        rule.source === "/ranking/acao/:ticker" &&
        rule.destination === "/acao.html",
    ),
  );
});

test("sitemap lista só páginas públicas, com a data real de cada uma", () => {
  const sitemap = read("sitemap.xml");
  assert.match(sitemap, /^<\?xml version="1.0" encoding="UTF-8"\?><urlset /);
  const urls = [
    ...sitemap.matchAll(
      /<url><loc>([^<]+)<\/loc><lastmod>(\d{4}-\d{2}-\d{2})<\/lastmod><\/url>/g,
    ),
  ].map(([, loc, lastmod]) => [loc, lastmod]);
  assert.deepEqual(
    urls,
    Object.entries(publicPages).map(([path, page]) => [
      siteOrigin + path,
      page.updated,
    ]),
  );
});

test("robots.txt bloqueia só o que é privado e aponta o sitemap", () => {
  const robots = read("robots.txt");
  for (const rule of ["/api/", "/app", "/verificar", "/redefinir-senha"])
    assert.match(robots, new RegExp(`^Disallow: ${rule}$`, "m"));
  // Without these, Google renders the public pages with an error (soft 404).
  for (const path of crawlableApi)
    assert.ok(robots.split("\n").includes(`Allow: ${path}$`), path);
  for (const path of Object.keys(publicPages).filter((path) => path !== "/"))
    assert.doesNotMatch(robots, new RegExp(`^Disallow: ${path}$`, "m"));
  assert.match(robots, new RegExp(`^Sitemap: ${siteOrigin}/sitemap.xml$`, "m"));
});

test("links internos das páginas públicas levam a rotas existentes", () => {
  const known = new Set([
    ...Object.keys(publicPages),
    ...accountPaths,
    ...Object.keys(retiredPages),
  ]);
  const broken = [];
  for (const path of Object.keys(publicPages)) {
    for (const [, href] of root(read(pageFile(path))).matchAll(
      /href="(\/[^"#]*)/g,
    )) {
      const target = href.split("?")[0].replace(/(.)\/$/, "$1");
      const ok =
        known.has(target) ||
        target.startsWith("/app") ||
        /^\/ranking\/acao\/[A-Za-z0-9]+$/.test(target) ||
        existsSync(new URL(target.slice(1), dist));
      if (!ok) broken.push(`${path} → ${href}`);
    }
  }
  assert.deepEqual(broken, []);
});

test("home pré-renderizada carrega a folha que traz os cards e a marca", () => {
  const html = read("index.html");
  const sheets = [
    ...html.matchAll(/<link rel="stylesheet"[^>]*href="\/assets\/([^"]+\.css)"/g),
  ].map(([, name]) => name);
  const hasCards = sheets.some((name) => {
    const css = read(`assets/${name}`);
    return css.includes(".home-areas") && css.includes(".ph-brand");
  });
  assert.ok(
    hasCards,
    `nenhum <link rel="stylesheet"> de index.html traz .home-areas e .ph-brand: ${sheets.join(", ")}`,
  );
});

test("home pré-renderizada traz os três cards das áreas, o ranking primeiro", () => {
  const html = root(read("index.html"));
  // Attribute order is React's; read each one from the tag.
  const cards = [...html.matchAll(/<a [^>]*class="home-area-link"[^>]*>/g)].map(
    ([tag]) => [
      tag.match(/data-home-area="([a-z]+)"/)?.[1],
      tag.match(/href="([^"]+)"/)?.[1],
    ],
  );
  assert.deepEqual(cards, [
    ["ranking", "/ranking"],
    ["aulas", "/aprender"],
    ["glossario", "/glossario"],
  ]);
  assert.match(html, /class="home-area home-area--primary"/);
  assert.match(html, /aria-label="Áreas da Escola do Dividendo"/);
});

test("glossário pré-renderizado embute a lista fora do #root, com o mesmo número de termos", () => {
  const html = read("glossario/index.html");
  const embedded = html.match(
    /<script type="application\/json" id="ediv-glossario">([^<]*)<\/script>/,
  );
  assert.ok(embedded, "script#ediv-glossario ausente em glossario/index.html");
  assert.equal(html.match(/id="ediv-glossario"/g)?.length, 1);
  const rootStart = html.indexOf('<div id="root">');
  assert.ok(rootStart >= 0, "#root ausente");
  assert.ok(embedded.index > rootStart, "script antes do #root");
  // The script must come after #root closes, so createRoot cannot clear it.
  const insideRoot = html.slice(rootStart, embedded.index);
  assert.equal(
    insideRoot.match(/<div[\s>]/g)?.length,
    insideRoot.match(/<\/div>/g)?.length,
    "#root não está fechado antes do script",
  );
  const terms = JSON.parse(embedded[1]);
  assert.ok(Array.isArray(terms) && terms.length > 0, "lista vazia");
  for (const pair of terms)
    assert.ok(
      Array.isArray(pair) &&
        pair.length === 2 &&
        pair.every((text) => typeof text === "string" && text.trim() !== ""),
      `par inválido: ${JSON.stringify(pair)}`,
    );
  const rendered = insideRoot.match(/<dt[\s>]/g)?.length ?? 0;
  assert.equal(terms.length, rendered, "termos do JSON diferem do HTML visível");
});

// The video ids come from the server's lesson content, so this test never
// writes them: none may reach the built HTML, JavaScript or data files.
test("o site publicado não carrega nenhum id de vídeo das aulas", () => {
  const ids = lessons.flatMap((lesson) =>
    lesson.videoEmbedUrl
      ? [new URL(lesson.videoEmbedUrl).pathname.split("/").pop()]
      : [],
  );
  assert.ok(ids.length > 0, "as aulas devem trazer o vídeo no servidor");
  const files = readdirSync(dist, { recursive: true }).filter((file) =>
    /\.(html|js|json|txt|xml)$/.test(file),
  );
  assert.ok(files.length > 0, "dist/ sem arquivos de texto");
  for (const file of files) {
    const text = read(file);
    for (const id of ids)
      assert.ok(!text.includes(id), `${file} traz o id de um vídeo`);
  }
});

// The public support page must not offer a contact channel to visitors: no
// mailto link and no "Falar com a equipe" or "Perguntar à equipe" text.
test("/suporte pré-renderizado não tem contato com a equipe para visitantes", () => {
  const html = read("suporte/index.html");
  assert.doesNotMatch(html, /mailto:/i);
  assert.doesNotMatch(html, /Falar com a equipe/i);
  assert.doesNotMatch(html, /Perguntar à equipe/i);
});
