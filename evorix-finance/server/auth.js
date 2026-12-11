import { randomBytes, randomUUID, createHash } from "node:crypto";
import argon2 from "argon2";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { config } from "./config.js";
import {
  sessionPolicy,
  sessionExpiresAt,
  sessionCookieExpiresAt,
  sessionRenewalExpiry,
} from "./session-policy.js";
import { pool } from "./database.js";
import { MysqlLimitStore, sharedCache } from "./limit-store.js";
import { withPasswordWork } from "./password-work.js";
import { passwordPolicyHint, passwordMaxLength } from "../password-policy.mjs";
import { retiredPageDestination } from "../site-pages.mjs";
import {
  registerSchema,
  loginSchema,
  verificationSchema,
  resetPasswordSchema,
  changePasswordSchema,
} from "./password-schema.js";
import {
  smtp,
  accountEmail,
  registrationAvailability,
  emailDeliveryAvailable,
  emailChangeNotice,
  maskEmailAddress,
} from "./mail.js";
import {
  emailCooldown,
  emailRecipientLimiter,
  emailBurstBudget,
  emailDailyBudget,
} from "./security-limits.js";
import { emailGreeting } from "./mail-greeting.js";
import {
  permissionsForRole,
  lockAccessControl,
  activeAdministratorCount,
} from "./permissions.js";

const ARGON_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
};
const SESSION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
let dummyPasswordHash;
function getDummyPasswordHash() {
  // Lazily initialize so public requests do not start a costly password job.
  // Keep the same verification work for unknown addresses as existing users.
  if (!dummyPasswordHash) {
    dummyPasswordHash = withPasswordWork(() =>
      argon2.hash(randomBytes(32), ARGON_OPTIONS),
    ).catch((error) => {
      dummyPasswordHash = undefined;
      throw error;
    });
  }
  return dummyPasswordHash;
}
const REGISTRATION_MESSAGE =
  "Cadastro recebido. Se o endereço puder ser cadastrado, enviaremos um link de confirmação. Confira sua caixa de entrada e o spam; se necessário, use Reenviar confirmação.";
const router = Router();

const emailOnlySchema = z.object({
  next: z.string().max(1500).optional(),
  email: z
    .string()
    .trim()
    .email()
    .max(254)
    .transform((value) => value.toLowerCase()),
});

const registrationLimiter = rateLimit({
  store: new MysqlLimitStore("register"),
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    error:
      "Muitas tentativas. Aguarde alguns minutos antes de tentar novamente.",
  },
});
// One counter per action: resending links must not block confirming the
// e-mail itself (same 8 per 15 minutes each).
const verificationLimiter = (prefix) =>
  rateLimit({
    store: new MysqlLimitStore(prefix),
    windowMs: 15 * 60 * 1000,
    limit: 8,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: {
      error:
        "Muitas tentativas. Aguarde alguns minutos antes de tentar novamente.",
    },
  });
const verifyEmailLimiter = verificationLimiter("verify");
const resendLimiter = verificationLimiter("verification-resend");
const accountDeletionLimiter = rateLimit({
  store: new MysqlLimitStore("delete-account"),
  windowMs: 15 * 60 * 1000,
  limit: 3,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    error:
      "Muitas tentativas de exclusão. Aguarde alguns minutos e tente novamente.",
  },
});

const digest = (value) => createHash("sha256").update(value).digest("hex");
const makeOpaqueToken = () => randomBytes(32).toString("base64url");

function parseBody(schema, body) {
  const result = schema.safeParse(body);
  if (!result.success)
    return { error: "Confira os dados informados e tente novamente." };
  return { data: result.data };
}

function safeNext(value) {
  if (
    typeof value !== "string" ||
    value.length > 1500 ||
    !/^\/(?!\/)/.test(value) ||
    /[\\\u0000-\u001f]/.test(value)
  )
    return null;
  try {
    const url = new URL(value, config.appBaseUrl);
    if (url.origin !== new URL(config.appBaseUrl).origin) return null;
    const retired = retiredPageDestination(url.pathname);
    if (retired) return retired;
    if (
      !["/ranking", "/aprender", "/assessoria", "/suporte", "/app", "/"].some(
        (path) =>
          url.pathname === path ||
          (path === "/app" && url.pathname.startsWith("/app/")),
      )
    )
      return null;
    return url.pathname + url.search + url.hash;
  } catch {
    return null;
  }
}
function verificationUrl(token, next) {
  const url = new URL("/verificar", config.appBaseUrl);
  const destination = safeNext(next);
  if (destination) url.searchParams.set("next", destination);
  url.hash = token;
  return url.toString();
}

async function makeVerificationToken(userId) {
  const token = makeOpaqueToken();
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    // Token creation and consumption use the same user -> token lock order.
    const [users] = await connection.execute(
      "SELECT id, email_verified_at FROM users WHERE id = ? FOR UPDATE",
      [userId],
    );
    if (!users[0] || users[0].email_verified_at) {
      await connection.rollback();
      return null;
    }
    await connection.execute(
      "DELETE FROM email_verification_tokens WHERE user_id = ? AND consumed_at IS NULL",
      [userId],
    );
    await connection.execute(
      `INSERT INTO email_verification_tokens (id, user_id, token_hash, expires_at)
       VALUES (?, ?, ?, DATE_ADD(UTC_TIMESTAMP(3), INTERVAL 30 MINUTE))`,
      [randomUUID(), userId, digest(token)],
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  return token;
}

async function sendVerification(email, name, token, next) {
  const link = verificationUrl(token, next);
  if (!smtp) {
    if (config.allowDevelopmentEmailLinks) return { developmentUrl: link };
    throw Object.assign(new Error("Verification email is not configured"), {
      code: "EMAIL_UNCONFIGURED",
    });
  }

  await smtp.sendMail({
    from: config.mailFrom,
    to: email,
    subject: "Confirme seu e-mail na Escola do Dividendo",
    text: `${emailGreeting(name)}\n\nPara confirmar seu endereço de e-mail, abra este link em até 30 minutos:\n${link}\n\nSe você não solicitou este cadastro, ignore esta mensagem.`,
    html: accountEmail({
      heading: "Confirme seu e-mail",
      introduction: `${emailGreeting(name)} Confirme seu endereço para acessar sua conta gratuita na Escola do Dividendo.`,
      link,
      action: "Confirmar meu e-mail",
    }),
  });
  return {};
}

function getCookie(req, name) {
  const prefix = `${name}=`;
  const entry = req.headers.cookie
    ?.split(";")
    .map((value) => value.trim())
    .find((value) => value.startsWith(prefix));
  return entry ? entry.slice(prefix.length) : null;
}

function clearSessionCookie(res) {
  res.clearCookie(config.sessionCookieName, {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: "strict",
    path: "/",
  });
}

function setSessionCookie(res, token, expiresAt) {
  res.cookie(config.sessionCookieName, token, {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: "strict",
    path: "/",
    maxAge: Math.max(0, expiresAt.getTime() - Date.now()),
  });
}

const publicUser = (row) => ({
  id: row.id,
  name: row.name,
  email: row.email,
  emailVerified: Boolean(row.email_verified_at),
  createdAt: row.created_at,
  role: row.role || "USER",
  permissions: permissionsForRole(row.role || "USER"),
});

export async function currentUser(req) {
  const token = getCookie(req, config.sessionCookieName);
  if (!token || !SESSION_TOKEN_PATTERN.test(token)) {
    return null;
  }

  const [rows] = await pool.execute(
    `SELECT u.id, u.name, u.email, u.email_verified_at, u.created_at, COALESCE(a.role,'USER') AS role,
     s.id AS session_id, s.created_at AS session_created_at, s.expires_at AS session_expires_at
     FROM user_sessions s
     INNER JOIN users u ON u.id = s.user_id
     LEFT JOIN user_access a ON a.user_id=u.id
     WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP(3)
       AND DATE_ADD(s.created_at, INTERVAL ? DAY) > UTC_TIMESTAMP(3)
       AND u.email_verified_at IS NOT NULL AND a.blocked_at IS NULL
     LIMIT 1`,
    [digest(token), sessionPolicy.maximumDays],
  );
  const session = rows[0];
  if (!session) return null;
  const renewedExpiry = sessionRenewalExpiry(session);
  if (renewedExpiry) {
    const [renewal] = await pool.execute(
      `UPDATE user_sessions
         SET expires_at = LEAST(DATE_ADD(UTC_TIMESTAMP(3), INTERVAL ? DAY), DATE_ADD(created_at, INTERVAL ? DAY))
         WHERE id = ? AND token_hash = ? AND expires_at > UTC_TIMESTAMP(3)
           AND DATE_ADD(created_at, INTERVAL ? DAY) > UTC_TIMESTAMP(3)`,
      [
        sessionPolicy.idleDays,
        sessionPolicy.maximumDays,
        session.session_id,
        digest(token),
        sessionPolicy.maximumDays,
      ],
    );
    if (!renewal.affectedRows) {
      return null;
    }
  }
  return publicUser(session);
}

export async function requireAuthenticatedUser(req, res, next) {
  // Upload and draft routes pass here twice (app.js, then their router); the
  // session read earlier in the same request is reused instead of repeated.
  if (req.authenticatedUser) return next();
  const user = await currentUser(req);
  if (!user)
    return res
      .status(401)
      .json({ error: "Entre na sua conta para continuar." });
  req.authenticatedUser = user;
  return next();
}

// Depends only on this deployment's configuration, so the CDN may share it.
router.get("/availability", (_req, res) => {
  sharedCache(
    res,
    "public, max-age=0, s-maxage=300, stale-while-revalidate=600",
  );
  return res.json(registrationAvailability());
});

router.post("/register", registrationLimiter, async (req, res) => {
  const availability = registrationAvailability();
  if (!availability.available)
    return res.status(503).json({ error: availability.message });
  const parsed = parseBody(registerSchema, req.body);
  if (parsed.error) return res.status(400).json(parsed);

  const { name, email, password } = parsed.data;
  const userId = randomUUID();
  const passwordHash = await withPasswordWork(() =>
    argon2.hash(password, ARGON_OPTIONS),
  );

  try {
    await pool.execute(
      "INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)",
      [userId, name, email, passwordHash],
    );
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(202).json({
        message: REGISTRATION_MESSAGE,
      });
    }
    throw error;
  }

  const token = await makeVerificationToken(userId);
  if (!token) return res.status(202).json({ message: REGISTRATION_MESSAGE });
  let delivery;
  try {
    delivery = await sendVerification(email, name, token, parsed.data.next);
  } catch (error) {
    console.error(
      "Verification email delivery failed:",
      error.code || "mail transport error",
    );
    return res.status(202).json({ message: REGISTRATION_MESSAGE });
  }

  return res.status(202).json({
    message: REGISTRATION_MESSAGE,
    ...(delivery.developmentUrl
      ? { verificationUrl: delivery.developmentUrl }
      : {}),
  });
});

router.post("/verification/resend", resendLimiter, async (req, res) => {
  const availability = registrationAvailability();
  if (!availability.available)
    return res.status(503).json({ error: availability.message });
  const parsed = parseBody(emailOnlySchema, req.body);
  if (parsed.error) return res.status(400).json(parsed);

  const [rows] = await pool.execute(
    "SELECT id, name, email FROM users WHERE email = ? AND email_verified_at IS NULL LIMIT 1",
    [parsed.data.email],
  );
  let developmentUrl;
  if (rows[0]) {
    const token = await makeVerificationToken(rows[0].id);
    if (token) {
      try {
        ({ developmentUrl } = await sendVerification(
          rows[0].email,
          rows[0].name,
          token,
          parsed.data.next,
        ));
      } catch (error) {
        console.error(
          "Verification email delivery failed:",
          error.code || "mail transport error",
        );
        // Do not reveal whether a pending account exists when delivery fails.
      }
    }
  }

  return res.status(202).json({
    message:
      "Se houver um cadastro pendente para esse endereço, enviaremos um novo link.",
    ...(developmentUrl ? { verificationUrl: developmentUrl } : {}),
  });
});

router.post("/verify-email", verifyEmailLimiter, async (req, res) => {
  const parsed = parseBody(verificationSchema, req.body);
  if (parsed.error) return res.status(400).json(parsed);

  const tokenHash = digest(parsed.data.token);
  const [candidates] = await pool.execute(
    `SELECT user_id FROM email_verification_tokens
     WHERE token_hash = ? AND consumed_at IS NULL AND expires_at > UTC_TIMESTAMP(3)
     LIMIT 1`,
    [tokenHash],
  );
  if (!candidates[0])
    return res.status(400).json({
      error:
        "O link expirou ou já foi usado. Solicite um novo link de confirmação.",
    });
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute("SELECT id FROM users WHERE id = ? FOR UPDATE", [
      candidates[0].user_id,
    ]);
    const [rows] = await connection.execute(
      `SELECT id, user_id FROM email_verification_tokens
       WHERE token_hash = ? AND consumed_at IS NULL AND expires_at > UTC_TIMESTAMP(3)
       LIMIT 1 FOR UPDATE`,
      [tokenHash],
    );
    if (!rows[0]) {
      await connection.rollback();
      return res.status(400).json({
        error:
          "O link expirou ou já foi usado. Solicite um novo link de confirmação.",
      });
    }

    await connection.execute(
      "UPDATE users SET email_verified_at = UTC_TIMESTAMP(3) WHERE id = ?",
      [rows[0].user_id],
    );
    await connection.execute(
      "UPDATE email_verification_tokens SET consumed_at = UTC_TIMESTAMP(3) WHERE id = ?",
      [rows[0].id],
    );
    await connection.commit();
    return res.status(200).json({
      message: "E-mail confirmado. Agora você pode entrar na sua conta.",
    });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
});

// Per-IP and per-account login limits run in app.js before this handler.
router.post("/login", async (req, res) => {
  const parsed = parseBody(loginSchema, req.body);
  if (parsed.error) return res.status(400).json(parsed);

  const { email, password } = parsed.data;
  const [rows] = await pool.execute(
    "SELECT u.id, u.name, u.email, u.password_hash, u.email_verified_at, u.created_at, COALESCE(a.role,'USER') AS role, a.blocked_at FROM users u LEFT JOIN user_access a ON a.user_id=u.id WHERE u.email = ? LIMIT 1",
    [email],
  );
  const user = rows[0];
  const storedHash = user ? user.password_hash : await getDummyPasswordHash();
  const isValidPassword = await withPasswordWork(() =>
    argon2.verify(storedHash, password),
  );

  if (!user || !isValidPassword || user.blocked_at) {
    return res.status(401).json({
      error: "E-mail ou senha incorretos.",
    });
  }
  // Only disclose the pending confirmation after checking the password.
  if (!user.email_verified_at) {
    return res.status(401).json({
      code: "EMAIL_NOT_VERIFIED",
      error:
        "Confirme seu e-mail antes de entrar. Abra o link enviado para o endereço informado no cadastro.",
    });
  }

  const rawSession = makeOpaqueToken();
  const expiresAt = sessionExpiresAt();
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [locked] = await connection.execute(
      "SELECT u.password_hash, u.email_verified_at, COALESCE(a.role,'USER') AS role, a.blocked_at FROM users u LEFT JOIN user_access a ON a.user_id=u.id WHERE u.id = ? FOR UPDATE",
      [user.id],
    );
    if (
      !locked[0] ||
      locked[0].password_hash !== storedHash ||
      !locked[0].email_verified_at ||
      locked[0].blocked_at
    ) {
      await connection.rollback();
      return res.status(401).json({
        error: "O acesso mudou. Entre novamente com sua senha atual.",
      });
    }
    user.role = locked[0].role;
    await connection.execute(
      "INSERT INTO user_sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)",
      [randomUUID(), user.id, digest(rawSession), expiresAt],
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  // Only login writes the persistent token. Session reads renew the database
  // expiry, so a late response cannot overwrite a newer account's cookie.
  setSessionCookie(res, rawSession, sessionCookieExpiresAt());
  return res.status(200).json({ user: publicUser(user) });
});

router.get("/me", async (req, res) => {
  const user = await currentUser(req);
  if (!user)
    return res
      .status(401)
      .json({ error: "Entre na sua conta para continuar." });
  return res.status(200).json({ user });
});

// Same name rule as registration; only the session's own account is updated.
const profileSchema = z.object({ name: registerSchema.shape.name }).strict();

router.patch("/me", requireAuthenticatedUser, async (req, res) => {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success)
    return res
      .status(400)
      .json({ error: "Informe um nome com 2 a 100 caracteres." });
  await pool.execute("UPDATE users SET name = ? WHERE id = ?", [
    parsed.data.name,
    req.authenticatedUser.id,
  ]);
  return res
    .status(200)
    .json({ user: { ...req.authenticatedUser, name: parsed.data.name } });
});

router.delete(
  "/me",
  accountDeletionLimiter,
  requireAuthenticatedUser,
  async (req, res) => {
    const parsed = z
      .object({
        password: z.string().min(1).max(128),
        confirmation: z.literal("EXCLUIR"),
      })
      .safeParse(req.body);
    if (!parsed.success)
      return res.status(400).json({
        error:
          "Confirme a exclusão digitando EXCLUIR e informe sua senha atual.",
      });

    const [users] = await pool.execute(
      "SELECT password_hash FROM users WHERE id = ? LIMIT 1",
      [req.authenticatedUser.id],
    );
    if (
      !users[0] ||
      !(await withPasswordWork(() =>
        argon2.verify(users[0].password_hash, parsed.data.password),
      ))
    ) {
      return res.status(401).json({
        error: "Senha incorreta. Confira a senha atual da sua conta.",
      });
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      await lockAccessControl(connection);
      const [locked] = await connection.execute(
        "SELECT password_hash FROM users WHERE id = ? FOR UPDATE",
        [req.authenticatedUser.id],
      );
      if (!locked[0] || locked[0].password_hash !== users[0].password_hash) {
        await connection.rollback();
        return res
          .status(401)
          .json({ error: "Sua senha mudou. Confirme a senha atual." });
      }
      const [accessRows] = await connection.execute(
        "SELECT role,blocked_at FROM user_access WHERE user_id=?",
        [req.authenticatedUser.id],
      );
      if (
        accessRows[0]?.role === "ADMIN" &&
        !accessRows[0].blocked_at &&
        (await activeAdministratorCount(connection)) <= 1
      ) {
        await connection.rollback();
        return res.status(409).json({
          error:
            "Antes de excluir a conta, conceda o perfil Administrador a outra conta confirmada. O site precisa manter um administrador ativo.",
        });
      }
      const [result] = await connection.execute(
        "DELETE FROM users WHERE id = ?",
        [req.authenticatedUser.id],
      );
      if (result.affectedRows !== 1) {
        await connection.rollback();
        return res.status(401).json({
          error:
            "Não foi possível confirmar sua conta. Entre novamente e tente de novo.",
        });
      }
      await connection.commit();
      clearSessionCookie(res);
      return res.status(204).end();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  },
);

// One counter per action: requesting links must not block the reset itself,
// a password change or revoking sessions (same 5 per 15 minutes each).
const recoveryLimiter = (prefix) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    store: new MysqlLimitStore(prefix),
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: {
      error: "Aguarde alguns minutos antes de solicitar outro link.",
    },
  });
const forgotLimiter = recoveryLimiter("password-recovery");
const resetLimiter = recoveryLimiter("password-reset");
const changeLimiter = recoveryLimiter("password-change");
const revokeLimiter = recoveryLimiter("sessions-revoke");

router.post("/password/forgot", forgotLimiter, async (req, res) => {
  const parsed = emailOnlySchema.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: "Informe um e-mail válido." });
  const [rows] = await pool.execute(
    "SELECT id, email FROM users WHERE email = ? AND email_verified_at IS NOT NULL",
    [parsed.data.email],
  );
  let developmentUrl;
  if (rows[0]) {
    const token = makeOpaqueToken();
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      await connection.execute("SELECT id FROM users WHERE id = ? FOR UPDATE", [
        rows[0].id,
      ]);
      await connection.execute(
        "DELETE FROM password_reset_tokens WHERE user_id = ?",
        [rows[0].id],
      );
      await connection.execute(
        "INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, DATE_ADD(UTC_TIMESTAMP(3), INTERVAL 30 MINUTE))",
        [randomUUID(), rows[0].id, digest(token)],
      );
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
    const url = new URL("/redefinir-senha", config.appBaseUrl);
    url.hash = token;
    if (smtp) {
      try {
        await smtp.sendMail({
          from: config.mailFrom,
          to: rows[0].email,
          subject: "Redefina sua senha na Escola do Dividendo",
          text: `Use o link em até 30 minutos: ${url}\nSe não solicitou, ignore. Sua senha não mudou.`,
          html: accountEmail({
            heading: "Redefina sua senha",
            introduction:
              "Recebemos um pedido para redefinir sua senha. Ela só será alterada após você abrir o link e escolher uma nova senha.",
            link: String(url),
            action: "Escolher nova senha",
          }),
        });
      } catch (error) {
        console.error(
          "Password recovery delivery failed:",
          error.code || "transport error",
        );
      }
    } else if (config.allowDevelopmentEmailLinks) developmentUrl = String(url);
  }
  return res.status(202).json({
    message:
      "Se houver uma conta confirmada para esse e-mail, enviaremos um link de recuperação.",
    ...(developmentUrl ? { developmentUrl } : {}),
  });
});

router.post("/password/reset", resetLimiter, async (req, res) => {
  const parsed = resetPasswordSchema.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({
      error: `Confira o link. ${passwordPolicyHint}`,
    });
  const tokenHash = digest(parsed.data.token);
  const [tokenRows] = await pool.execute(
    "SELECT user_id FROM password_reset_tokens WHERE token_hash = ? AND consumed_at IS NULL AND expires_at > UTC_TIMESTAMP(3) LIMIT 1",
    [tokenHash],
  );
  if (!tokenRows[0])
    return res
      .status(400)
      .json({ error: "O link expirou ou já foi usado. Solicite outro." });
  // Reject random, consumed and expired tokens before scheduling Argon2.
  // The token is checked again under a lock before any password is changed.
  const hash = await withPasswordWork(() =>
    argon2.hash(parsed.data.password, ARGON_OPTIONS),
  );
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute("SELECT id FROM users WHERE id = ? FOR UPDATE", [
      tokenRows[0].user_id,
    ]);
    const [tokens] = await connection.execute(
      "SELECT id, user_id FROM password_reset_tokens WHERE token_hash = ? AND consumed_at IS NULL AND expires_at > UTC_TIMESTAMP(3) FOR UPDATE",
      [tokenHash],
    );
    if (!tokens[0]) {
      await connection.rollback();
      return res
        .status(400)
        .json({ error: "O link expirou ou já foi usado. Solicite outro." });
    }
    await connection.execute(
      "UPDATE users SET password_hash = ? WHERE id = ?",
      [hash, tokens[0].user_id],
    );
    await connection.execute("DELETE FROM user_sessions WHERE user_id = ?", [
      tokens[0].user_id,
    ]);
    await connection.execute(
      "DELETE FROM password_reset_tokens WHERE user_id = ?",
      [tokens[0].user_id],
    );
    // A pending address change may have been asked by whoever knew the old
    // password; its link must not survive the new one.
    await connection.execute(
      "DELETE FROM email_change_tokens WHERE user_id = ? AND consumed_at IS NULL",
      [tokens[0].user_id],
    );
    await connection.commit();
    clearSessionCookie(res);
    return res.json({
      message:
        "Senha atualizada. Entre novamente; as sessões anteriores foram encerradas.",
    });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
});

router.post(
  "/password/change",
  changeLimiter,
  requireAuthenticatedUser,
  async (req, res) => {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success)
      return res.status(400).json({
        error: `Confira a senha atual. ${passwordPolicyHint}`,
      });
    const [users] = await pool.execute(
      "SELECT password_hash FROM users WHERE id = ? LIMIT 1",
      [req.authenticatedUser.id],
    );
    if (
      !users[0] ||
      !(await withPasswordWork(() =>
        argon2.verify(users[0].password_hash, parsed.data.currentPassword),
      ))
    ) {
      return res.status(401).json({ error: "Senha atual incorreta." });
    }
    // Do expensive password work without holding a database connection/lock.
    const hash = await withPasswordWork(() =>
      argon2.hash(parsed.data.password, ARGON_OPTIONS),
    );
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [rows] = await connection.execute(
        "SELECT password_hash FROM users WHERE id = ? FOR UPDATE",
        [req.authenticatedUser.id],
      );
      if (!rows[0] || rows[0].password_hash !== users[0].password_hash) {
        await connection.rollback();
        return res.status(401).json({
          error: "Sua senha mudou. Entre novamente com sua senha atual.",
        });
      }
      await connection.execute(
        "UPDATE users SET password_hash = ? WHERE id = ?",
        [hash, req.authenticatedUser.id],
      );
      await connection.execute("DELETE FROM user_sessions WHERE user_id = ?", [
        req.authenticatedUser.id,
      ]);
      await connection.execute(
        "DELETE FROM password_reset_tokens WHERE user_id = ?",
        [req.authenticatedUser.id],
      );
      // Same rule as the reset: a new password cancels pending address changes.
      await connection.execute(
        "DELETE FROM email_change_tokens WHERE user_id = ? AND consumed_at IS NULL",
        [req.authenticatedUser.id],
      );
      await connection.commit();
      clearSessionCookie(res);
      return res.json({
        message: "Senha alterada e sessões encerradas. Entre novamente.",
      });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  },
);

// Troca de e-mail: o novo endereço recebe um link e a troca só acontece ao abri-lo.
const EMAIL_CHANGE_MESSAGE =
  "Se o novo endereço estiver disponível, ele recebe um link de confirmação em instantes. A troca só acontece depois do clique no link.";
const EMAIL_CHANGE_EXPIRED =
  "O link expirou ou já foi usado. Peça a troca de novo em Configurações.";
const newEmailSchema = z
  .string()
  .trim()
  .email()
  .max(254)
  .transform((value) => value.toLowerCase());
const emailChangeBodySchema = z
  .object({
    newEmail: z.string().max(1000),
    currentPassword: z.string().min(1).max(passwordMaxLength),
  })
  .strict();
const emailChangeConfirmSchema = z
  .object({ token: verificationSchema.shape.token })
  .strict();
const emailChangeIpLimiter = recoveryLimiter("email-change");
const emailChangeAccountLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  store: new MysqlLimitStore("email-change-account"),
  keyGenerator: (req) => req.authenticatedUser.id,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    error: "Aguarde alguns minutos antes de solicitar outro link.",
  },
});
const emailChangeConfirmLimiter = verificationLimiter("email-change-confirm");

function emailChangeUrl(token) {
  const url = new URL("/verificar", config.appBaseUrl);
  url.searchParams.set("tipo", "troca-email");
  url.hash = token;
  return url.toString();
}

// Each message is sent on its own. A failed send is logged and the answer stays the same.
async function deliverEmailChange({ user, newEmail, token }) {
  if (!smtp)
    return { developmentUrl: token ? emailChangeUrl(token) : undefined };
  // Os dois envios saem em paralelo: o tempo da resposta fica parecido com e sem conta
  // no novo endereço. Cada falha vira um log só com o código do erro.
  const send = (message) => Promise.resolve().then(() => smtp.sendMail(message));
  const sends = [];
  if (token) {
    const link = emailChangeUrl(token);
    sends.push(
      send({
        from: config.mailFrom,
        to: newEmail,
        subject: "Confirme seu novo e-mail na Escola do Dividendo",
        text: `${emailGreeting(user.name)}\n\nRecebemos um pedido para usar este endereço na sua conta da Escola do Dividendo. A troca só acontece depois que você abrir o link.\n\nO link vale por 30 minutos:\n${link}\n\nSe você não fez este pedido, ignore esta mensagem.`,
        html: accountEmail({
          heading: "Confirme seu novo e-mail",
          introduction: `${emailGreeting(user.name)} Recebemos um pedido para usar este endereço na sua conta da Escola do Dividendo. A troca só acontece depois que você abrir o link.`,
          link,
          action: "Confirmar novo e-mail",
        }),
      }),
    );
  }
  const notice = emailChangeNotice({
    greeting: emailGreeting(user.name),
    maskedAddress: maskEmailAddress(newEmail),
    reviewUrl: new URL("/app/config", config.appBaseUrl).toString(),
  });
  sends.push(send({ from: config.mailFrom, to: user.email, ...notice }));
  const results = await Promise.allSettled(sends);
  for (const result of results)
    if (result.status === "rejected")
      console.error(
        "Email change delivery failed:",
        result.reason?.code || "mail transport error",
      );
  return {};
}

// Ordem da rota: IP, sessão, conta, validação, orçamento de e-mail, envio.
// O orçamento de e-mail só é gasto depois que o pedido passou pelas checagens.
async function validateEmailChange(req, res, next) {
  if (!emailDeliveryAvailable())
    return res.status(503).json({
      error:
        "A troca de e-mail está indisponível no momento. Tente novamente mais tarde.",
    });
  const newEmail = newEmailSchema.safeParse(req.body?.newEmail);
  if (!newEmail.success)
    return res.status(400).json({ error: "Informe um e-mail válido." });
  const parsed = emailChangeBodySchema.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({
      error: "Confira os dados informados e tente novamente.",
    });
  const user = req.authenticatedUser;
  if (newEmail.data === user.email.toLowerCase())
    return res
      .status(400)
      .json({ error: "Esse já é o e-mail da sua conta." });
  // A senha é conferida antes de consultar se o endereço existe.
  const [users] = await pool.execute(
    "SELECT password_hash FROM users WHERE id = ? LIMIT 1",
    [user.id],
  );
  if (
    !users[0] ||
    !(await withPasswordWork(() =>
      argon2.verify(users[0].password_hash, parsed.data.currentPassword),
    ))
  ) {
    return res.status(401).json({ error: "Senha atual incorreta." });
  }
  // Chave dos limitadores de e-mail (cooldown, destinatário, orçamento).
  req.securityEmail = newEmail.data;
  return next();
}

async function issueEmailChange(req, res) {
  const user = req.authenticatedUser;
  const newEmail = req.securityEmail;
  const token = makeOpaqueToken();
  let issued = false;
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute("SELECT id FROM users WHERE id = ? FOR UPDATE", [
      user.id,
    ]);
    // A newer request replaces the pending ones, even when it cannot be sent.
    await connection.execute(
      "DELETE FROM email_change_tokens WHERE user_id = ? AND consumed_at IS NULL",
      [user.id],
    );
    const [taken] = await connection.execute(
      "SELECT id FROM users WHERE email = ? LIMIT 1",
      [newEmail],
    );
    if (!taken[0]) {
      await connection.execute(
        `INSERT INTO email_change_tokens (id, user_id, new_email, token_hash, expires_at)
         VALUES (?, ?, ?, ?, DATE_ADD(UTC_TIMESTAMP(3), INTERVAL 30 MINUTE))`,
        [randomUUID(), user.id, newEmail, digest(token)],
      );
      issued = true;
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  const delivery = await deliverEmailChange({
    user,
    newEmail,
    token: issued ? token : null,
  });
  return res.status(202).json({
    message: EMAIL_CHANGE_MESSAGE,
    ...(delivery.developmentUrl
      ? { verificationUrl: delivery.developmentUrl }
      : {}),
  });
}

router.post(
  "/email/change",
  emailChangeIpLimiter,
  requireAuthenticatedUser,
  emailChangeAccountLimiter,
  validateEmailChange,
  emailCooldown,
  emailRecipientLimiter,
  emailBurstBudget,
  emailDailyBudget,
  issueEmailChange,
);

router.post("/email/confirm", emailChangeConfirmLimiter, async (req, res) => {
  const parsed = parseBody(emailChangeConfirmSchema, req.body);
  if (parsed.error) return res.status(400).json(parsed);

  const tokenHash = digest(parsed.data.token);
  const [candidates] = await pool.execute(
    `SELECT user_id FROM email_change_tokens
     WHERE token_hash = ? AND consumed_at IS NULL AND expires_at > UTC_TIMESTAMP(3)
     LIMIT 1`,
    [tokenHash],
  );
  if (!candidates[0])
    return res.status(400).json({ error: EMAIL_CHANGE_EXPIRED });
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute("SELECT id FROM users WHERE id = ? FOR UPDATE", [
      candidates[0].user_id,
    ]);
    // A blocked account cannot move to another address through an old link;
    // it gets the same answer as an invalid token.
    const [access] = await connection.execute(
      "SELECT blocked_at FROM user_access WHERE user_id = ?",
      [candidates[0].user_id],
    );
    const [rows] = access[0]?.blocked_at
      ? [[]]
      : await connection.execute(
          `SELECT id, user_id, new_email FROM email_change_tokens
       WHERE token_hash = ? AND consumed_at IS NULL AND expires_at > UTC_TIMESTAMP(3)
       LIMIT 1 FOR UPDATE`,
          [tokenHash],
        );
    if (!rows[0]) {
      await connection.rollback();
      return res.status(400).json({ error: EMAIL_CHANGE_EXPIRED });
    }
    try {
      await connection.execute(
        "UPDATE users SET email = ?, email_verified_at = UTC_TIMESTAMP(3) WHERE id = ?",
        [rows[0].new_email, rows[0].user_id],
      );
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") {
        // O rollback desfaz tudo: o token continua sem uso e a conta mantém o endereço antigo.
        await connection.rollback();
        return res.status(409).json({
          error:
            "Esse e-mail passou a ser usado por outra conta. Peça a troca com outro endereço.",
        });
      }
      throw error;
    }
    await connection.execute(
      "UPDATE email_change_tokens SET consumed_at = UTC_TIMESTAMP(3) WHERE id = ?",
      [rows[0].id],
    );
    await connection.execute(
      "DELETE FROM email_change_tokens WHERE user_id = ? AND id <> ?",
      [rows[0].user_id, rows[0].id],
    );
    await connection.execute(
      "DELETE FROM email_verification_tokens WHERE user_id = ?",
      [rows[0].user_id],
    );
    await connection.execute(
      "DELETE FROM password_reset_tokens WHERE user_id = ?",
      [rows[0].user_id],
    );
    await connection.commit();
    return res.status(200).json({
      message: "E-mail alterado. Use o novo endereço para entrar.",
    });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
});

router.post(
  "/sessions/revoke",
  revokeLimiter,
  requireAuthenticatedUser,
  async (req, res) => {
    await pool.execute("DELETE FROM user_sessions WHERE user_id = ?", [
      req.authenticatedUser.id,
    ]);
    clearSessionCookie(res);
    return res.status(204).end();
  },
);

router.get("/export", requireAuthenticatedUser, async (req, res) => {
  const userId = req.authenticatedUser.id;
  const queries = [
    [
      "researchDrafts",
      "SELECT id,title,payload,version,updated_at FROM research_drafts WHERE user_id=?",
    ],
    [
      "learningProgress",
      "SELECT lesson_id,completed_at FROM learning_progress WHERE user_id=?",
    ],
    [
      "notificationReads",
      "SELECT publication_id,read_at FROM notification_reads WHERE user_id=?",
    ],
    [
      "notificationEventReads",
      "SELECT CAST(r.notification_id AS CHAR) AS notification_id,r.read_at,e.type,e.source_id,e.editorial_version,e.title,e.description,e.href,e.created_at FROM notification_event_reads r JOIN notification_events e ON e.id=r.notification_id WHERE r.user_id=?",
    ],
    [
      "transactions",
      "SELECT id, side, ticker, asset_name, asset_type, quantity, unit_price, fees, traded_at FROM portfolio_transactions WHERE user_id = ? ORDER BY traded_at, created_at, id",
    ],
    [
      "events",
      "SELECT id, ticker, kind, amount, factor, occurred_at, status, note FROM portfolio_events WHERE user_id = ? ORDER BY occurred_at",
    ],
    [
      "favorites",
      "SELECT ticker, created_at FROM user_favorites WHERE user_id = ?",
    ],
    [
      "preferences",
      "SELECT risk_profile, email_notifications, whatsapp_notifications FROM user_preferences WHERE user_id = ?",
    ],
    [
      "financialSummary",
      "SELECT declared_invested_amount FROM user_financial_summaries WHERE user_id = ?",
    ],
    [
      "conversations",
      "SELECT id, subject, status, share_portfolio, created_at FROM support_threads WHERE user_id = ?",
    ],
    [
      "messages",
      "SELECT m.thread_id, m.is_staff, m.body, m.created_at FROM support_messages m JOIN support_threads t ON t.id = m.thread_id WHERE t.user_id = ? ORDER BY m.created_at, m.id",
    ],
    [
      "emailChangeRequests",
      "SELECT new_email, created_at, expires_at, consumed_at FROM email_change_tokens WHERE user_id = ? ORDER BY created_at",
    ],
  ];
  const data = {
    exportedAt: new Date().toISOString(),
    profile: req.authenticatedUser,
  };
  for (const [name, query] of queries) {
    const [rows] = await pool.execute(query, [userId]);
    data[name] = rows;
  }
  res.setHeader(
    "Content-Disposition",
    'attachment; filename="escola-do-dividendo-meus-dados.json"',
  );
  return res.json(data);
});

router.post("/logout", async (req, res) => {
  const token = getCookie(req, config.sessionCookieName);
  if (token && SESSION_TOKEN_PATTERN.test(token)) {
    await pool.execute("DELETE FROM user_sessions WHERE token_hash = ?", [
      digest(token),
    ]);
  }
  clearSessionCookie(res);
  return res.status(204).end();
});

export const authRouter = router;
