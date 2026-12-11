import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { uploadFileName } from "../server/upload-file-name.js";

test("upload file name survives malformed percent-encoding", () => {
  // decodeURIComponent("%E0") throws URIError; the import must not answer 500.
  assert.equal(uploadFileName("planilha%E0.xlsx"), "planilha%E0.xlsx");
  assert.equal(uploadFileName("%"), "%");
});

test("upload file name decodes, strips path and control characters", () => {
  assert.equal(
    uploadFileName(encodeURIComponent("Ranking dezembro.xlsx")),
    "Ranking dezembro.xlsx",
  );
  assert.equal(
    uploadFileName(encodeURIComponent("../../etc/passwd")),
    ".._.._etc_passwd",
  );
  assert.equal(uploadFileName("a%0Db%0Ac.csv"), "a_b_c.csv");
  // Right-to-left override could disguise the extension in the team screens.
  assert.equal(
    uploadFileName(encodeURIComponent("relatorio\u202exslx.exe")),
    "relatorio_xslx.exe",
  );
  assert.equal(uploadFileName("x".repeat(400)).length, 255);
});

test("upload file name keeps the previous fallbacks", () => {
  assert.equal(uploadFileName(undefined), null);
  assert.equal(uploadFileName(""), null);
  assert.equal(uploadFileName(undefined, "ranking.csv"), "ranking.csv");
});

test("a new password cancels pending e-mail changes", async () => {
  const source = await readFile(
    new URL("../server/auth.js", import.meta.url),
    "utf8",
  );
  const handler = (route) => {
    const start = source.indexOf(route);
    assert.notEqual(start, -1, route);
    const end = source.indexOf("\nrouter.", start + route.length);
    return source.slice(start, end === -1 ? undefined : end);
  };
  const cancel =
    /DELETE FROM email_change_tokens WHERE user_id = \? AND consumed_at IS NULL/;
  // Whoever knew the old password could have asked to move the account to an
  // address they control; that link must die with the password.
  assert.match(handler('router.post("/password/reset"'), cancel);
  assert.match(handler('"/password/change"'), cancel);
  // Confirming a new address already discards reset links sent to the old one.
  const confirm = handler('router.post("/email/confirm"');
  assert.match(confirm, /DELETE FROM password_reset_tokens WHERE user_id = \?/);
  // A blocked account is answered like an invalid link, before the token row.
  const blocked = confirm.indexOf("SELECT blocked_at FROM user_access");
  assert.notEqual(blocked, -1);
  assert.ok(blocked < confirm.indexOf("SELECT id, user_id, new_email"));
});

test("account-only stock history is cached by the browser, never the CDN", async () => {
  const source = await readFile(
    new URL("../server/rankings.js", import.meta.url),
    "utf8",
  );
  const start = source.indexOf('router.get("/history/:ticker"');
  assert.notEqual(start, -1);
  const route = source.slice(start, source.indexOf("\n});", start));
  assert.match(route, /requireAuthenticatedUser/);
  assert.match(route, /"Cache-Control", "private, max-age=3600"/);
  assert.doesNotMatch(route, /s-maxage|sharedCache|public,/);
});

test("static pages isolate the browsing context from cross-origin openers", async () => {
  const vercel = JSON.parse(
    await readFile(new URL("../vercel.json", import.meta.url), "utf8"),
  );
  const site = vercel.headers.find((entry) => entry.source === "/(.*)");
  const headers = Object.fromEntries(
    site.headers.map(({ key, value }) => [key, value]),
  );
  assert.equal(headers["Cross-Origin-Opener-Policy"], "same-origin");
  // O valor é idêntico ao que a API já envia pelo helmet (max-age e includeSubDomains);
  // preload fica com o dono.
  assert.equal(
    headers["Strict-Transport-Security"],
    "max-age=31536000; includeSubDomains",
  );
  assert.equal(headers["X-Frame-Options"], "DENY");
  assert.match(headers["Content-Security-Policy"], /frame-ancestors 'none'/);
  assert.match(headers["Content-Security-Policy"], /object-src 'none'/);
});
