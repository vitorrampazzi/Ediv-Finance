import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import argon2 from "argon2";
import { createFixture } from "./fixture.mjs";
import { zipSync, strToU8 } from "fflate";
import { lessons, glossary, openLessonId } from "../server/learning-content.js";
const fixture = await createFixture();
const { accounts, pool, request, password, state } = fixture;
const { admin, analyst, a, b } = accounts;
const op = {
  side: "BUY",
  ticker: "PETR4",
  assetName: "Empresa de teste",
  assetType: "ACAO",
  quantity: "10",
  unitPrice: "10",
  fees: "0",
  tradedAt: "2026-01-01",
};
const csv =
  "ticker;empresa;potencial_percentual;preco_alvo;horizonte_meses;tese;riscos\nPETR4;Empresa A;20;12;12;Tese;Risco\nITUB4;Empresa B;10;22;6;Outra tese;Outro risco";
const meta = encodeURIComponent(
  JSON.stringify({ title: "Pesquisa de teste", authorName: "Autor fictício" }),
);
const upload = (raw = csv) => ({
  method: "POST",
  raw,
  headers: {
    "Content-Type": "text/csv",
    "X-Publication-Meta": meta,
    "X-File-Name": "pesquisa.csv",
  },
});
let first, second, thread, draftId;
try {
  await test("API real e MySQL em schema isolado", async (t) => {
    t.beforeEach(() => fixture.clearLimits());
    await t.test("visitantes e origens externas são bloqueados", async () => {
      for (const path of [
        "/api/portfolio",
        "/api/rankings",
        "/api/support/team",
        "/api/admin/users",
        "/api/rankings/drafts",
        "/api/notifications",
      ])
        assert.equal((await request(null, path)).status, 401, path);
      assert.equal(
        (
          await request(a, "/api/support", {
            method: "POST",
            originHeader: "https://outside.test",
            body: { subject: "Assunto", body: "Mensagem" },
          })
        ).status,
        403,
      );
    });
    await t.test(
      "cadastro exige confirmação e não aceita perfil privilegiado",
      async () => {
        assert.equal(
          (
            await request(null, "/api/auth/register", {
              method: "POST",
              body: {
                name: "Teste",
                email: "role@ediv.test",
                password,
                role: "ADMIN",
              },
            })
          ).status,
          400,
        );
        const account = { email: "new@ediv.test", password, cookie: "" };
        const result = await request(account, "/api/auth/register", {
          method: "POST",
          body: { name: "Novo teste", email: account.email, password },
        });
        assert.equal(result.status, 202);
        assert.ok(result.body.verificationUrl);
        assert.equal(
          (
            await request(account, "/api/auth/login", {
              method: "POST",
              body: { email: account.email, password },
            })
          ).status,
          401,
        );
        const token = new URL(result.body.verificationUrl).hash.slice(1);
        assert.equal(
          (
            await request(account, "/api/auth/verify-email", {
              method: "POST",
              body: { token },
            })
          ).status,
          200,
        );
        assert.equal(
          (
            await request(account, "/api/auth/verify-email", {
              method: "POST",
              body: { token },
            })
          ).status,
          400,
        );
        const login = await request(account, "/api/auth/login", {
          method: "POST",
          body: { email: account.email, password },
        });
        assert.equal(login.status, 200);
        assert.equal(login.body.user.role, "USER");
        assert.match(login.headers.get("set-cookie"), /HttpOnly/i);
        assert.match(login.headers.get("set-cookie"), /SameSite=Strict/i);
      },
    );
    await fixture.clearLimits();
    await t.test("conta edita só o próprio nome", async () => {
      const rename = (account, body) =>
        request(account, "/api/auth/me", { method: "PATCH", body });
      assert.equal((await rename(null, { name: "Sem sessão" })).status, 401);
      for (const body of [
        { name: "A" },
        { name: "x".repeat(101) },
        { name: "Outro", id: b.id },
      ])
        assert.equal((await rename(a, body)).status, 400, JSON.stringify(body));
      const updated = await rename(a, { name: "  Nome Editado  " });
      assert.equal(updated.status, 200);
      assert.equal(updated.body.user.id, a.id);
      assert.equal(updated.body.user.name, "Nome Editado");
      assert.equal(updated.body.user.email, a.email);
      assert.deepEqual(
        updated.body.user,
        (await request(a, "/api/auth/me")).body.user,
      );
      assert.equal((await request(b, "/api/auth/me")).body.user.name, "Teste b");
      const [[other]] = await pool.execute(
        "SELECT name FROM users WHERE id = ?",
        [b.id],
      );
      assert.equal(other.name, "Teste b");
      assert.equal((await rename(a, { name: "Teste a" })).status, 200);
    });
    await fixture.clearLimits();
    await t.test(
      "Usuário e Analista não administram contas; Usuário não atende",
      async () => {
        for (const person of [a, analyst])
          assert.equal((await request(person, "/api/admin/users")).status, 403);
        assert.equal((await request(a, "/api/support/team")).status, 403);
        assert.equal(
          (await request(a, "/api/rankings/preview", upload())).status,
          403,
        );
        const users = await request(admin, "/api/admin/users?q=qa-");
        assert.equal(users.status, 200);
        assert.ok(users.body.users.length >= 4);
        assert.ok(
          users.body.users.every(
            (u) => !("password_hash" in u) && !("password" in u),
          ),
        );
      },
    );
    await t.test(
      "SQL metacharacters remain literal filters and forged XLSX returns only a safe JSON error",
      async () => {
        const filtered = await request(
          admin,
          "/api/admin/users?q=" + encodeURIComponent("' OR 1=1 --"),
        );
        assert.equal(filtered.status, 200);
        assert.equal(filtered.body.total, 0);
        assert.deepEqual(filtered.body.users, []);
        const payload = Buffer.from(
          zipSync({
            "xl/worksheets/sheet1.xml": strToU8("x".repeat(5_000_001)),
          }),
        );
        for (let offset = 0; offset + 46 < payload.length; offset++) {
          const signature = payload.readUInt32LE(offset);
          if (signature === 0x04034b50)
            payload.writeUInt32LE(1024, offset + 22);
          if (signature === 0x02014b50)
            payload.writeUInt32LE(1024, offset + 24);
        }
        for (const [account, path, status] of [
          [analyst, "/api/rankings/preview", 400],
          [a, "/api/portfolio/import/preview", 409],
        ]) {
          const result = await request(account, path, {
            method: "POST",
            raw: payload,
            headers: {
              "Content-Type":
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
              "X-File-Name": "size-check.xlsx",
              "X-Publication-Meta": meta,
            },
          });
          assert.equal(result.status, status);
          assert.deepEqual(result.body, {
            error: "A planilha descompactada excede o limite permitido.",
          });
        }
      },
    );
    await t.test(
      "operações: cálculo, correção, exclusão e isolamento",
      async () => {
        assert.equal(
          (
            await request(a, "/api/portfolio/transactions", {
              method: "POST",
              body: op,
            })
          ).status,
          201,
        );
        assert.equal(
          (
            await request(a, "/api/portfolio/transactions", {
              method: "POST",
              body: {
                ...op,
                side: "SELL",
                quantity: "4",
                unitPrice: "12",
                tradedAt: "2026-01-02",
              },
            })
          ).status,
          201,
        );
        let result = await request(a, "/api/portfolio");
        assert.equal(result.body.positions[0].quantity, "6.00000000");
        assert.equal(result.body.summary.realizedPnl, "8.00000000");
        const [rows] = await pool.execute(
          "SELECT id,side FROM portfolio_transactions WHERE user_id=?",
          [a.id],
        );
        const buy = rows.find((r) => r.side === "BUY").id;
        const sell = rows.find((r) => r.side === "SELL").id;
        assert.equal(
          (
            await request(b, "/api/portfolio/transactions/" + buy, {
              method: "DELETE",
            })
          ).status,
          409,
        );
        assert.equal(
          (
            await request(a, "/api/portfolio/transactions/" + buy, {
              method: "PUT",
              body: { ...op, quantity: "3" },
            })
          ).status,
          409,
        );
        assert.equal(
          (
            await request(a, "/api/portfolio/transactions/" + buy, {
              method: "DELETE",
            })
          ).status,
          409,
        );
        assert.equal(
          (
            await request(a, "/api/portfolio/transactions/" + sell, {
              method: "DELETE",
            })
          ).status,
          204,
        );
        assert.equal(
          (
            await request(a, "/api/portfolio/transactions/" + buy, {
              method: "PUT",
              body: { ...op, quantity: "12", fees: "1" },
            })
          ).status,
          200,
        );
        assert.equal(
          (await request(a, "/api/portfolio")).body.positions[0].costBasis,
          "121.00000000",
        );
        assert.equal(
          (
            await request(a, "/api/portfolio/transactions/" + buy, {
              method: "DELETE",
            })
          ).status,
          204,
        );
        assert.equal(
          (await request(a, "/api/portfolio")).body.positions.length,
          0,
        );
        await request(a, "/api/portfolio/transactions", {
          method: "POST",
          body: op,
        });
        await request(a, "/api/portfolio/transactions", {
          method: "POST",
          body: { ...op, ticker: "NOQUOTE3" },
        });
        result = await request(a, "/api/portfolio");
        assert.equal(
          result.body.positions.find((p) => p.ticker === "NOQUOTE3")
            .marketValue,
          null,
        );
        assert.equal(
          (await request(b, "/api/portfolio")).body.positions.length,
          0,
        );
      },
    );
    await t.test(
      "atendimento: equipe, conversas privadas e consentimento",
      async () => {
        const created = await request(a, "/api/support", {
          method: "POST",
          body: {
            subject: "Pergunta de teste",
            body: "Como funciona?",
            sharePortfolio: false,
          },
        });
        assert.equal(created.status, 201);
        thread = created.body.id;
        assert.equal((await request(b, "/api/support/" + thread)).status, 404);
        assert.equal(
          (await request(analyst, "/api/support/" + thread)).status,
          404,
        );
        assert.equal(
          (await request(analyst, "/api/support/team/" + thread)).body
            .portfolio,
          null,
        );
        assert.equal(
          (
            await request(a, "/api/support/team/" + thread + "/messages", {
              method: "POST",
              body: { body: "Resposta" },
            })
          ).status,
          403,
        );
        assert.equal(
          (
            await request(a, "/api/support/" + thread + "/messages", {
              method: "POST",
              body: { body: "Mensagem", status: "ANSWERED" },
            })
          ).status,
          403,
        );
        assert.equal(
          (
            await request(
              analyst,
              "/api/support/team/" + thread + "/messages",
              {
                method: "POST",
                body: { body: "Resposta da equipe", status: "ANSWERED" },
              },
            )
          ).status,
          201,
        );
        assert.equal(
          (await request(a, "/api/support/" + thread)).body.messages.at(-1)
            .is_staff,
          1,
        );
        await request(a, "/api/support/" + thread + "/consent", {
          method: "PATCH",
          body: { sharePortfolio: true },
        });
        assert.ok(
          (await request(analyst, "/api/support/team/" + thread)).body.portfolio
            .length > 0,
        );
        await request(a, "/api/support/" + thread + "/consent", {
          method: "PATCH",
          body: { sharePortfolio: false },
        });
        assert.equal(
          (await request(analyst, "/api/support/team/" + thread)).body
            .portfolio,
          null,
        );
      },
    );
    await t.test(
      "prévia não publica; versões e comparação preservam dados",
      async () => {
        assert.equal(
          (
            await request(
              analyst,
              "/api/rankings/preview",
              upload(csv + "\nPETR4;Repetida;10"),
            )
          ).status,
          400,
        );
        assert.equal(
          (
            await request(
              analyst,
              "/api/rankings/preview",
              upload(csv.replace(";20;12;", ";erro;12;")),
            )
          ).status,
          400,
        );
        assert.equal(
          (await request(analyst, "/api/rankings/preview", upload())).status,
          200,
        );
        assert.equal(
          (await request(a, "/api/rankings")).body.entries.length,
          0,
        );
        const created = await request(analyst, "/api/rankings", upload());
        assert.equal(created.status, 201);
        first = created.body.publicationId;
        await request(a, "/api/favorites/PETR4", { method: "PUT" });
        const next = await request(
          analyst,
          "/api/rankings",
          upload(
            csv
              .replace(";20;12;", ";30;13;")
              .split("\n")
              .slice(0, 2)
              .join("\n"),
          ),
        );
        assert.equal(next.status, 201);
        second = next.body.publicationId;
        const diff = await request(
          a,
          `/api/rankings/compare?from=${first}&to=${second}`,
        );
        assert.equal(diff.status, 200);
        assert.equal(diff.body.removed[0].ticker, "ITUB4");
        assert.ok(diff.body.changed[0].fields.includes("targetPrice"));
        assert.equal(
          (await request(a, "/api/rankings?publication=" + first)).body.entries
            .length,
          2,
        );
        assert.equal(
          (
            await request(
              a,
              "/api/rankings/compare?from=" + second + "&to=" + first,
            )
          ).status,
          400,
        );
      },
    );
    await t.test(
      "notificações e leitura ficam isoladas por conta",
      async () => {
        const n = await request(a, "/api/notifications");
        assert.equal(n.status, 200);
        assert.equal(n.body.unreadCount, 2);
        assert.ok(n.body.notifications[0].favoriteTickers.includes("PETR4"));
        await request(a, "/api/notifications/read", {
          method: "POST",
          body: { publicationId: second },
        });
        assert.equal(
          (await request(a, "/api/notifications")).body.unreadCount,
          1,
        );
        assert.equal(
          (await request(b, "/api/notifications")).body.unreadCount,
          2,
        );
        await request(a, "/api/notifications/read-all", { method: "POST" });
        assert.equal(
          (await request(a, "/api/notifications")).body.unreadCount,
          0,
        );
      },
    );
    await t.test(
      "rascunho privado, persistência e conflito entre janelas",
      async () => {
        const keys = [
          "ticker",
          "empresa",
          "potencial_percentual",
          "preco_alvo",
          "horizonte_meses",
          "setor",
          "tese",
          "riscos",
          "balanco_patrimonial",
          "dre",
          "fluxo_de_caixa",
          "informacoes_da_empresa",
          "divida_liquida",
          "estatisticas",
          "periodo_referencia",
          "fonte_dados",
        ];
        const row = Object.fromEntries(keys.map((k) => [k, ""]));
        const payload = {
          metadata: {
            title: "Rascunho privado",
            authorName: "",
            professionalCategory: "",
            professionalRegistration: "",
          },
          entries: [],
          working: {
            ...row,
            ticker: "PETR4",
            balanco_patrimonial: "A".repeat(5000),
            dre: "B".repeat(5000),
            fluxo_de_caixa: "C".repeat(5000),
            divida_liquida: "D".repeat(5000),
          },
          editing: null,
        };
        assert.equal(
          (
            await request(a, "/api/rankings/drafts", {
              method: "POST",
              body: { payload },
            })
          ).status,
          403,
        );
        const created = await request(analyst, "/api/rankings/drafts", {
          method: "POST",
          body: { payload },
        });
        assert.equal(created.status, 201);
        draftId = created.body.id;
        assert.equal(
          (await request(admin, "/api/rankings/drafts/" + draftId)).status,
          404,
        );
        assert.equal(
          (await request(analyst, "/api/rankings/drafts/" + draftId)).body
            .payload.working.ticker,
          "PETR4",
        );
        assert.equal(
          (
            await request(analyst, "/api/rankings/drafts/" + draftId, {
              method: "PUT",
              body: { payload, version: 1 },
            })
          ).status,
          200,
        );
        assert.equal(
          (
            await request(analyst, "/api/rankings/drafts/" + draftId, {
              method: "PUT",
              body: { payload, version: 1 },
            })
          ).status,
          409,
        );
      },
    );
    await t.test(
      "progresso sincronizado é pessoal e valida a resposta",
      async () => {
        const guest = await request(null, "/api/learning");
        assert.equal(guest.status, 200);
        assert.equal(guest.body.access, "preview");
        assert.deepEqual(guest.body.completed, []);
        assert.deepEqual(guest.body.glossary, glossary);
        const guestOpen = guest.body.lessons.find(
          (lesson) => lesson.id === openLessonId,
        );
        const source = lessons.find((lesson) => lesson.id === openLessonId);
        for (const key of ["id", "title", "text"])
          assert.deepEqual(guestOpen[key], source[key]);
        assert.deepEqual(guestOpen.sections, source.sections.slice(0, 1));
        assert.equal(guestOpen.preview, true);
        for (const key of ["takeaways", "sources", "videoEmbedUrl"])
          assert.equal(Object.hasOwn(guestOpen, key), false, key);
        for (const lesson of guest.body.lessons)
          for (const key of ["question", "choices", "answer", "explanation"])
            assert.equal(Object.hasOwn(lesson, key), false);
        assert.deepEqual(
          guest.body.lessons.filter((lesson) => lesson.id !== openLessonId),
          lessons
            .filter((lesson) => lesson.id !== openLessonId)
            .map(({ id, title }) => ({ id, title, locked: true })),
        );
        assert.equal(
          (
            await request(null, "/api/learning/progress/ranking", {
              method: "PUT",
              body: { answer: 1 },
            })
          ).status,
          401,
        );
        const member = await request(a, "/api/learning");
        assert.equal(member.status, 200);
        assert.equal(member.body.access, "full");
        assert.deepEqual(
          member.body.lessons,
          lessons.map((lesson) => ({ ...lesson, locked: false })),
        );
        assert.deepEqual(member.body.glossary, glossary);
        assert.equal(
          (
            await request(a, "/api/learning/progress/corretora", {
              method: "PUT",
              body: { answer: 0 },
            })
          ).status,
          400,
        );
        assert.equal(
          (
            await request(a, "/api/learning/progress/corretora", {
              method: "PUT",
              body: { answer: 2 },
            })
          ).status,
          200,
        );
        assert.deepEqual((await request(a, "/api/learning")).body.completed, [
          "corretora",
        ]);
        assert.deepEqual(
          (await request(b, "/api/learning")).body.completed,
          [],
        );
        assert.equal(
          (await request(null, "/api/learning")).body.lessons.find(
            (lesson) => lesson.id === "corretora",
          ).locked,
          true,
        );
        await request(a, "/api/learning/progress", { method: "DELETE" });
        assert.deepEqual(
          (await request(a, "/api/learning")).body.completed,
          [],
        );
      },
    );
    await fixture.clearLimits();
    await t.test(
      "IA: validação, privacidade, recuperação, falha e limites",
      async () => {
        const chat = {
          messages: [{ role: "user", text: "O que é diversificação?" }],
        };
        assert.equal(
          (
            await request(null, "/api/assistant/chat", {
              method: "POST",
              body: chat,
            })
          ).status,
          401,
        );
        assert.equal(
          (
            await request(a, "/api/assistant/chat", {
              method: "POST",
              body: {
                messages: [
                  { role: "user", text: "email: pessoa@example.test" },
                ],
              },
            })
          ).status,
          400,
        );
        state.ai = "retry";
        state.aiCalls = 0;
        assert.equal(
          (
            await request(a, "/api/assistant/chat", {
              method: "POST",
              body: chat,
            })
          ).status,
          200,
        );
        assert.equal(state.aiCalls, 2);
        state.ai = "down";
        assert.equal(
          (
            await request(a, "/api/assistant/chat", {
              method: "POST",
              body: chat,
            })
          ).status,
          503,
        );
        state.ai = "quota";
        assert.equal(
          (
            await request(a, "/api/assistant/chat", {
              method: "POST",
              body: chat,
            })
          ).status,
          429,
        );
        state.ai = "ok";
        for (let i = 0; i < 10; i++)
          await request(a, "/api/assistant/chat", {
            method: "POST",
            body: chat,
          });
        assert.equal(
          (
            await request(a, "/api/assistant/chat", {
              method: "POST",
              body: chat,
            })
          ).status,
          429,
        );
      },
    );
    await fixture.clearLimits();
    await t.test(
      "bloquear conta revoga sessões; promover exige confirmação",
      async () => {
        assert.equal(
          (
            await request(admin, "/api/admin/users/" + b.id + "/access", {
              method: "PATCH",
              body: { blocked: true },
            })
          ).status,
          200,
        );
        assert.equal((await request(b, "/api/auth/me")).status, 401);
        assert.equal(
          (
            await request(b, "/api/auth/login", {
              method: "POST",
              body: { email: b.email, password },
            })
          ).status,
          401,
        );
        await request(admin, "/api/admin/users/" + b.id + "/access", {
          method: "PATCH",
          body: { blocked: false, role: "ANALYST" },
        });
        assert.equal(
          (
            await request(b, "/api/auth/login", {
              method: "POST",
              body: { email: b.email, password },
            })
          ).body.user.role,
          "ANALYST",
        );
        await request(admin, "/api/admin/users/" + b.id + "/access", {
          method: "PATCH",
          body: { role: "USER" },
        });
        assert.equal((await request(b, "/api/auth/me")).status, 401);
        assert.equal(
          (
            await request(admin, "/api/admin/users/" + admin.id + "/access", {
              method: "PATCH",
              body: { role: "USER" },
            })
          ).status,
          409,
        );
        assert.equal((await request(admin, "/api/admin/audit")).status, 200);
      },
    );
    await t.test(
      "exportação é própria e exclusão mantém último Administrador",
      async () => {
        const exported = await request(a, "/api/auth/export");
        assert.equal(exported.status, 200);
        assert.equal(exported.body.profile.id, a.id);
        assert.ok(!JSON.stringify(exported.body).includes("password_hash"));
        assert.equal(
          (
            await request(admin, "/api/auth/me", {
              method: "DELETE",
              body: { password, confirmation: "EXCLUIR" },
            })
          ).status,
          409,
        );
        await request(b, "/api/auth/login", {
          method: "POST",
          body: { email: b.email, password },
        });
        assert.equal(
          (
            await request(b, "/api/auth/me", {
              method: "DELETE",
              body: { password, confirmation: "EXCLUIR" },
            })
          ).status,
          204,
        );
        assert.equal((await request(b, "/api/auth/me")).status, 401);
        const [rows] = await pool.execute("SELECT id FROM users WHERE id=?", [
          b.id,
        ]);
        assert.equal(rows.length, 0);
      },
    );
    await fixture.clearLimits();
    await t.test(
      "recuperação, troca de senha e revogação de sessões",
      async () => {
        const oldCookie = a.cookie;
        const forgot = await request(a, "/api/auth/password/forgot", {
          method: "POST",
          body: { email: a.email },
        });
        assert.equal(forgot.status, 202);
        const token = new URL(forgot.body.developmentUrl).hash.slice(1);
        const next = password + "-new";
        assert.equal(
          (
            await request(a, "/api/auth/password/reset", {
              method: "POST",
              body: { token, password: next },
            })
          ).status,
          200,
        );
        assert.equal(
          (await request({ cookie: oldCookie }, "/api/auth/me")).status,
          401,
        );
        assert.equal(
          (
            await request(a, "/api/auth/password/reset", {
              method: "POST",
              body: { token, password: next },
            })
          ).status,
          400,
        );
        assert.equal(
          (
            await request(a, "/api/auth/login", {
              method: "POST",
              body: { email: a.email, password },
            })
          ).status,
          401,
        );
        assert.equal(
          (
            await request(a, "/api/auth/login", {
              method: "POST",
              body: { email: a.email, password: next },
            })
          ).status,
          200,
        );
        await fixture.clearLimits();
        assert.equal(
          (
            await request(a, "/api/auth/password/change", {
              method: "POST",
              body: { currentPassword: next, password: password + "-changed" },
            })
          ).status,
          200,
        );
        assert.equal((await request(a, "/api/auth/me")).status, 401);
        await request(a, "/api/auth/login", {
          method: "POST",
          body: { email: a.email, password: password + "-changed" },
        });
        assert.equal(
          (await request(a, "/api/auth/sessions/revoke", { method: "POST" }))
            .status,
          204,
        );
        assert.equal((await request(a, "/api/auth/me")).status, 401);
      },
    );
    await fixture.clearLimits();
    await t.test(
      "conta pendente não pode receber perfil de equipe",
      async () => {
        const email = "pending@ediv.test";
        assert.equal(
          (
            await request(null, "/api/auth/register", {
              method: "POST",
              body: { name: "Pendente", email, password },
            })
          ).status,
          202,
        );
        const [rows] = await pool.execute(
          "SELECT id FROM users WHERE email=?",
          [email],
        );
        assert.equal(
          (
            await request(admin, "/api/admin/users/" + rows[0].id + "/access", {
              method: "PATCH",
              body: { role: "ANALYST" },
            })
          ).status,
          409,
        );
      },
    );
    await fixture.clearLimits();
    await t.test(
      "IA distingue limites de conta e projeto e exige histórico válido",
      async () => {
        const { MysqlLimitStore } = await import("../server/limit-store.js");
        const limiter = new MysqlLimitStore("assistant-account-daily");
        limiter.init({ windowMs: 86400000 });
        await request(a, "/api/auth/login", {
          method: "POST",
          body: { email: a.email, password: password + "-changed" },
        });
        const chat = { messages: [{ role: "user", text: "O que é risco?" }] };
        assert.equal(
          (
            await request(a, "/api/assistant/chat", {
              method: "POST",
              body: {
                messages: [
                  { role: "model", text: "Texto" },
                  { role: "user", text: "Pergunta" },
                ],
              },
            })
          ).status,
          400,
        );
        await pool.execute(
          "INSERT INTO request_limits(bucket,hits,expires_at) VALUES(?,20,DATE_ADD(UTC_TIMESTAMP(3),INTERVAL 1 DAY))",
          [limiter.bucket(a.id)],
        );
        const limited = await request(a, "/api/assistant/chat", {
          method: "POST",
          body: chat,
        });
        assert.equal(limited.status, 429);
        assert.match(limited.body.error, /20 perguntas/);
        await fixture.clearLimits();
        const project = new MysqlLimitStore("assistant-project");
        project.init({ windowMs: 86400000 });
        await pool.execute(
          "INSERT INTO request_limits(bucket,hits,expires_at) VALUES(?,100,DATE_ADD(UTC_TIMESTAMP(3),INTERVAL 1 DAY))",
          [project.bucket("all")],
        );
        const global = await request(a, "/api/assistant/chat", {
          method: "POST",
          body: chat,
        });
        assert.equal(global.status, 429);
        assert.match(global.body.error, /limite diário/);
      },
    );
    await t.test(
      "limites de produção continuam ativos e o próximo cenário é isolado",
      async () => {
        assert.equal(
          (
            await request(a, "/api/auth/login", {
              method: "POST",
              body: { email: a.email, password: password + "-changed" },
            })
          ).status,
          200,
        );
        await fixture.clearLimits();
        for (let i = 0; i < 40; i++) {
          assert.equal(
            (await request(a, "/api/favorites/RATE3", { method: "PUT" }))
              .status,
            204,
          );
        }
        const writeLimit = await request(a, "/api/favorites/RATE3", {
          method: "PUT",
        });
        assert.equal(writeLimit.status, 429);
        assert.equal(writeLimit.body.code, "RATE_LIMITED");
        assert.ok(writeLimit.headers.has("ratelimit"));
        await fixture.clearLimits();
        assert.equal(
          (await request(a, "/api/favorites/RATE3", { method: "PUT" })).status,
          204,
        );
        await fixture.clearLimits();
        for (let i = 0; i < 60; i++) {
          assert.equal(
            (await request(null, "/api/auth/availability")).status,
            200,
          );
        }
        const burst = await request(null, "/api/auth/availability", {
          retryAdmission: false,
        });
        assert.equal(burst.status, 429);
        assert.equal(burst.body.code, "RATE_LIMITED");
        await fixture.clearLimits();
        assert.equal(
          (await request(null, "/api/auth/availability")).status,
          200,
        );
      },
    );
    // Troca de e-mail (migração 010). Cada subteste tem limites limpos pelo beforeEach acima.
    const sha = (value) => createHash("sha256").update(value).digest("hex");
    const emailChangeMessage =
      "Se o novo endereço estiver disponível, ele recebe um link de confirmação em instantes. A troca só acontece depois do clique no link.";
    const expiredMessage =
      "O link expirou ou já foi usado. Peça a troca de novo em Configurações.";
    const change = (account, newEmail, currentPassword = password, extra = {}) =>
      request(account, "/api/auth/email/change", {
        method: "POST",
        body: { newEmail, currentPassword, ...extra },
      });
    // Contador do cooldown por destinatário (prefixo email-recipient-minute), lido direto da tabela.
    const cooldownHits = async (email) => {
      const [rows] = await pool.execute(
        "SELECT hits FROM request_limits WHERE bucket = ?",
        [sha(`email-recipient-minute:${email}`)],
      );
      return rows[0]?.hits ?? 0;
    };
    const confirm = (token) =>
      request(null, "/api/auth/email/confirm", {
        method: "POST",
        body: { token },
      });
    const tokenFrom = (result) => new URL(result.body.verificationUrl).hash.slice(1);
    const pendingCount = async (userId) => {
      const [[row]] = await pool.execute(
        "SELECT COUNT(*) AS n FROM email_change_tokens WHERE user_id = ?",
        [userId],
      );
      return row.n;
    };
    // Cópia de conta verificada, com sessão própria. Os testes de troca não dependem das contas a e b,
    // que outros testes da suíte alteram ou excluem.
    const sharedHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 19_456,
      timeCost: 2,
      parallelism: 1,
    });
    const clone = async (name, email) => {
      const account = { id: randomUUID(), email, password, cookie: "" };
      await pool.execute(
        "INSERT INTO users (id, name, email, password_hash, email_verified_at) VALUES (?, ?, ?, ?, UTC_TIMESTAMP(3))",
        [account.id, name, email, sharedHash],
      );
      const login = await request(account, "/api/auth/login", {
        method: "POST",
        body: { email, password },
      });
      assert.equal(login.status, 200, "conta clonada entra");
      return account;
    };

    await t.test("troca de e-mail: visitante 401 e senha errada não criam pedido", async () => {
      const u = await clone("Conta visitante", "visitante-troca@ediv.test");
      assert.equal((await change(null, "sem-sessao@ediv.test")).status, 401);
      // O 401 não gastou o orçamento: o mesmo endereço, logado, ainda passa.
      const logged = await change(u, "sem-sessao@ediv.test");
      assert.equal(logged.status, 202);
      assert.equal(await pendingCount(u.id), 1);
      await fixture.clearLimits();
      const wrong = await change(u, "senha-errada@ediv.test", "Senha-errada-2026!");
      assert.equal(wrong.status, 401);
      assert.equal(wrong.body.error, "Senha atual incorreta.");
      // Senha errada responde antes da transação: o pedido pendente continua o mesmo.
      assert.equal(await pendingCount(u.id), 1, "senha errada não mexe no pedido");
    });

    await t.test("troca de e-mail: senha errada não gasta o cooldown do novo endereço", async () => {
      const u = await clone("Conta cooldown", "cooldown-troca@ediv.test");
      const wrong = await change(u, "cooldown-senha@ediv.test", "Senha-errada-2026!");
      assert.equal(wrong.status, 401);
      assert.equal(await cooldownHits("cooldown-senha@ediv.test"), 0, "401 não gasta cooldown");
      // Corrigir a senha logo depois não pode cair em 429.
      const right = await change(u, "cooldown-senha@ediv.test");
      assert.equal(right.status, 202);
      assert.equal(await cooldownHits("cooldown-senha@ediv.test"), 1, "pedido válido gasta cooldown");
    });

    await t.test("troca de e-mail: validação do corpo e mesmo endereço", async () => {
      const u = await clone("Conta validação", "validacao-troca@ediv.test");
      const same = await change(u, u.email.toUpperCase());
      assert.equal(same.status, 400);
      assert.equal(same.body.error, "Esse já é o e-mail da sua conta.");
      assert.equal(await cooldownHits(u.email), 0, "mesmo e-mail não gasta cooldown");
      await fixture.clearLimits();
      const invalid = await change(u, "nao-e-email");
      assert.equal(invalid.status, 400);
      assert.equal(invalid.body.error, "Informe um e-mail válido.");
      assert.equal(await cooldownHits("nao-e-email"), 0, "e-mail inválido não gasta cooldown");
      await fixture.clearLimits();
      const extra = await change(u, "extra-troca@ediv.test", password, { role: "ADMIN" });
      assert.equal(extra.status, 400);
      assert.equal(extra.body.error, "Confira os dados informados e tente novamente.");
    });

    await t.test("troca de e-mail: pedido feliz grava só o hash e não troca o e-mail", async () => {
      const u = await clone("Conta feliz", "feliz-troca@ediv.test");
      const sent = await change(u, "nova.a@ediv.test");
      assert.equal(sent.status, 202);
      assert.equal(sent.body.message, emailChangeMessage);
      const link = new URL(sent.body.verificationUrl);
      assert.equal(link.pathname, "/verificar");
      assert.equal(link.searchParams.get("tipo"), "troca-email");
      const token = link.hash.slice(1);
      const [[pending]] = await pool.execute(
        "SELECT new_email, token_hash FROM email_change_tokens WHERE user_id = ?",
        [u.id],
      );
      assert.equal(await pendingCount(u.id), 1);
      assert.equal(pending.new_email, "nova.a@ediv.test");
      assert.notEqual(pending.token_hash, token);
      assert.equal(pending.token_hash, sha(token));
      const [[current]] = await pool.execute("SELECT email FROM users WHERE id = ?", [u.id]);
      assert.equal(current.email, u.email);
    });

    await t.test("troca de e-mail: endereço de outra conta responde igual e apaga o pedido anterior", async () => {
      const u = await clone("Conta outra", "outra-troca@ediv.test");
      const sent = await change(u, "outro-pedido.a@ediv.test");
      assert.equal(sent.status, 202);
      assert.equal(await pendingCount(u.id), 1);
      await fixture.clearLimits();
      // Conta ocupada própria: a conta b é excluída mais cedo na suíte, então não serve de endereço ocupado.
      const other = await clone("Conta ocupada", "ocupada-troca@ediv.test");
      const taken = await change(u, other.email);
      assert.equal(taken.status, 202);
      assert.equal(taken.body.message, emailChangeMessage);
      assert.equal(taken.body.verificationUrl, undefined);
      assert.equal(await pendingCount(u.id), 0);
    });

    await t.test("troca de e-mail: novo pedido invalida o anterior", async () => {
      const u = await clone("Conta invalida", "invalida-troca@ediv.test");
      const first = await change(u, "primeiro.a@ediv.test");
      const firstToken = tokenFrom(first);
      await fixture.clearLimits();
      const second = await change(u, "segundo.a@ediv.test");
      assert.equal(second.status, 202);
      await fixture.clearLimits();
      const stale = await confirm(firstToken);
      assert.equal(stale.status, 400);
      assert.equal(stale.body.error, expiredMessage);
    });

    await t.test("troca de e-mail: confirmação troca o e-mail, mantém a sessão e limpa os outros tokens", async () => {
      const c = await clone("Conta troca", "troca-c@ediv.test");
      await fixture.clearLimits();
      const sent = await change(c, "troca-c-nova@ediv.test");
      assert.equal(sent.status, 202);
      const token = tokenFrom(sent);
      await pool.execute(
        "INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, DATE_ADD(UTC_TIMESTAMP(3), INTERVAL 30 MINUTE))",
        [randomUUID(), c.id, sha(randomUUID())],
      );
      await pool.execute(
        "INSERT INTO email_verification_tokens (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, DATE_ADD(UTC_TIMESTAMP(3), INTERVAL 30 MINUTE))",
        [randomUUID(), c.id, sha(randomUUID())],
      );
      await fixture.clearLimits();
      const confirmed = await confirm(token);
      assert.equal(confirmed.status, 200);
      assert.equal(confirmed.body.message, "E-mail alterado. Use o novo endereço para entrar.");
      const [[user]] = await pool.execute(
        "SELECT email, email_verified_at FROM users WHERE id = ?",
        [c.id],
      );
      assert.equal(user.email, "troca-c-nova@ediv.test");
      assert.ok(user.email_verified_at);
      const [[used]] = await pool.execute(
        "SELECT consumed_at FROM email_change_tokens WHERE user_id = ?",
        [c.id],
      );
      assert.ok(used.consumed_at, "token marcado como usado");
      for (const table of ["password_reset_tokens", "email_verification_tokens"]) {
        const [[left]] = await pool.execute(
          `SELECT COUNT(*) AS n FROM ${table} WHERE user_id = ?`,
          [c.id],
        );
        assert.equal(left.n, 0, `${table} limpa`);
      }
      await fixture.clearLimits();
      const withNew = await request(null, "/api/auth/login", {
        method: "POST",
        body: { email: "troca-c-nova@ediv.test", password },
      });
      assert.equal(withNew.status, 200);
      await fixture.clearLimits();
      const withOld = await request(null, "/api/auth/login", {
        method: "POST",
        body: { email: "troca-c@ediv.test", password },
      });
      assert.equal(withOld.status, 401);
      await fixture.clearLimits();
      const me = await request(c, "/api/auth/me");
      assert.equal(me.status, 200, "a sessão anterior continua válida");
      assert.equal(me.body.user.email, "troca-c-nova@ediv.test");
      await fixture.clearLimits();
      const reused = await confirm(token);
      assert.equal(reused.status, 400);
      assert.equal(reused.body.error, expiredMessage);
    });

    await t.test("troca de e-mail: token vencido responde 400", async () => {
      const c = await clone("Conta vencida", "vencida-troca@ediv.test");
      await fixture.clearLimits();
      const sent = await change(c, "vencida-nova@ediv.test");
      const token = tokenFrom(sent);
      await pool.execute(
        "UPDATE email_change_tokens SET expires_at = DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 1 MINUTE) WHERE token_hash = ?",
        [sha(token)],
      );
      await fixture.clearLimits();
      const expired = await confirm(token);
      assert.equal(expired.status, 400);
      assert.equal(expired.body.error, expiredMessage);
    });

    await t.test("troca de e-mail: conflito na confirmação responde 409 e não consome o token", async () => {
      const c = await clone("Conta conflito", "conflito-origem@ediv.test");
      await fixture.clearLimits();
      const sent = await change(c, "conflito-troca@ediv.test");
      assert.equal(sent.status, 202);
      const token = tokenFrom(sent);
      await pool.execute(
        "INSERT INTO users (id, name, email, password_hash, email_verified_at) VALUES (?, ?, ?, ?, UTC_TIMESTAMP(3))",
        [randomUUID(), "Outra conta", "conflito-troca@ediv.test", sharedHash],
      );
      await fixture.clearLimits();
      const clash = await confirm(token);
      assert.equal(clash.status, 409);
      assert.equal(
        clash.body.error,
        "Esse e-mail passou a ser usado por outra conta. Peça a troca com outro endereço.",
      );
      const [[unchanged]] = await pool.execute("SELECT email FROM users WHERE id = ?", [c.id]);
      assert.equal(unchanged.email, "conflito-origem@ediv.test");
      const [[notConsumed]] = await pool.execute(
        "SELECT consumed_at FROM email_change_tokens WHERE token_hash = ?",
        [sha(token)],
      );
      assert.equal(notConsumed.consumed_at, null);
    });

    await t.test("troca de e-mail: limites por destinatário e por conta", async () => {
      const d = await clone("Conta limite", "limite-troca@ediv.test");
      await fixture.clearLimits();
      assert.equal((await change(d, "repetido-troca@ediv.test")).status, 202);
      const cooldown = await change(d, "repetido-troca@ediv.test");
      assert.equal(cooldown.status, 429, "mesmo destinatário em 1 minuto");
      // O 429 do cooldown também conta na conta (o limitador de conta roda antes): o 6º pedido é o 429.
      for (const email of ["r2-troca@ediv.test", "r3-troca@ediv.test", "r4-troca@ediv.test"])
        assert.equal((await change(d, email)).status, 202, email);
      const sixth = await request(d, "/api/auth/email/change", {
        method: "POST",
        retryAdmission: false,
        body: { newEmail: "r5-troca@ediv.test", currentPassword: password },
      });
      assert.equal(sixth.status, 429, "sexto pedido em 15 minutos");
    });

    await t.test("troca de e-mail: exportação sem hash e exclusão da conta apaga os pedidos", async () => {
      const e = await clone("Conta exporta", "exporta-troca@ediv.test");
      await fixture.clearLimits();
      assert.equal((await change(e, "exportada-troca@ediv.test")).status, 202);
      await fixture.clearLimits();
      const exported = await request(e, "/api/auth/export");
      assert.equal(exported.status, 200);
      assert.equal(exported.body.emailChangeRequests.length, 1);
      assert.equal(exported.body.emailChangeRequests[0].new_email, "exportada-troca@ediv.test");
      assert.equal(JSON.stringify(exported.body).includes("token_hash"), false);
      await fixture.clearLimits();
      const removed = await request(e, "/api/auth/me", {
        method: "DELETE",
        body: { password, confirmation: "EXCLUIR" },
      });
      assert.equal(removed.status, 204);
      assert.equal(await pendingCount(e.id), 0);
    });

    await t.test("troca de e-mail: migração 010 registrada", async () => {
      const [[row]] = await pool.execute(
        "SELECT COUNT(*) AS n FROM schema_migrations WHERE name = '010_email_change.sql'",
      );
      assert.equal(row.n, 1);
    });
  });
} finally {
  await fixture.cleanup();
}
