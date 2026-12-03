import nodemailer from "nodemailer";
import { config } from "./config.js";

export const smtp = config.smtpUrl
  ? nodemailer.createTransport({
      url: config.smtpUrl,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    })
  : null;

const escapeHtml = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char],
  );

export function accountEmail({
  heading,
  introduction,
  link,
  action,
  showValidity = true,
  showIgnoreNote = true,
}) {
  const safeLink = escapeHtml(link);
  const validityLine = showValidity
    ? "O link vale por 30 minutos. Se o botão não abrir, copie o endereço abaixo para o navegador:"
    : "Se o botão não abrir, copie o endereço abaixo para o navegador:";
  const ignoreLine = showIgnoreNote
    ? "Se você não fez esta solicitação, ignore a mensagem. A Escola do Dividendo não pede senha da corretora ou dados bancários por e-mail."
    : "A Escola do Dividendo não pede senha da corretora ou dados bancários por e-mail.";
  return `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f4f5f7;font-family:Arial,sans-serif;color:#303641"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td style="padding:32px 16px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:auto;background:#fff;border-radius:16px"><tr><td style="padding:32px"><p style="color:#287f7d;font-weight:bold">Escola do Dividendo</p><h1 style="font-size:24px">${escapeHtml(heading)}</h1><p style="line-height:1.7">${escapeHtml(introduction)}</p><p style="margin:28px 0"><a href="${safeLink}" style="display:inline-block;background:#287f7d;color:#fff;padding:14px 20px;border-radius:8px;text-decoration:none;font-weight:bold">${escapeHtml(action)}</a></p><p style="font-size:14px;line-height:1.7">${validityLine}</p><p style="word-break:break-all;font-size:12px"><a href="${safeLink}" style="color:#287f7d">${safeLink}</a></p><hr style="border:0;border-top:1px solid #e5e7eb"><p style="font-size:12px;line-height:1.7;color:#606875">${ignoreLine}</p></td></tr></table></td></tr></table></body></html>`;
}

export function emailConfiguration() {
  // Credentials, SMTP URL and verification tokens never enter this response.
  const match = config.mailFrom?.match(/@([a-z0-9.-]+\.[a-z]{2,})(?:>|\s|$)/i);
  const senderDomain = match?.[1].toLowerCase() || null;
  return {
    configured: Boolean(smtp && match),
    senderDomain,
    testOnly: senderDomain === "resend.dev",
  };
}

// Só a parte de e-mail: true quando o envio de mensagens está configurado (ou em desenvolvimento).
export function emailDeliveryAvailable() {
  const email = emailConfiguration();
  return Boolean(
    config.allowDevelopmentEmailLinks || (email.configured && !email.testOnly),
  );
}

// Aviso ao e-mail atual: só o endereço mascarado, nunca o novo endereço inteiro nem o link de confirmação.
export function emailChangeNotice({ greeting, maskedAddress, reviewUrl }) {
  return {
    subject: "Pedido de troca de e-mail na Escola do Dividendo",
    text: `${greeting}\n\nRecebemos um pedido para trocar o e-mail da sua conta para ${maskedAddress}. Nada muda até o link enviado ao novo endereço ser aberto.\n\nSe não foi você, revise sua conta e troque a senha: ${reviewUrl}`,
    html: accountEmail({
      heading: "Pedido de troca de e-mail",
      introduction: `${greeting} Recebemos um pedido para trocar o e-mail da sua conta para ${maskedAddress}. Nada muda até o link enviado ao novo endereço ser aberto. Se não foi você, revise sua conta e troque a senha.`,
      link: reviewUrl,
      action: "Revisar minha conta",
      showValidity: false,
      showIgnoreNote: false,
    }),
  };
}

// Mascara o endereço para o aviso enviado ao e-mail atual: jo***@gmail.com.
export function maskEmailAddress(address) {
  const [local, domain] = String(address).split("@");
  const visible = local.length >= 4 ? 2 : 1;
  return `${local.slice(0, visible)}***@${domain}`;
}

export function registrationAvailability() {
  const challengeRequired = Boolean(
    config.turnstileSiteKey || config.turnstileSecretKey,
  );
  const challengeConfigured = Boolean(
    config.turnstileSiteKey && config.turnstileSecretKey,
  );
  const available =
    config.registrationEnabled &&
    (!challengeRequired || challengeConfigured) &&
    emailDeliveryAvailable();
  return {
    available,
    challenge: {
      required: challengeRequired,
      siteKey: config.turnstileSiteKey,
    },
    message: available
      ? ""
      : !config.registrationEnabled ||
          (challengeRequired && !challengeConfigured)
        ? "Novos cadastros estão temporariamente indisponíveis. Quem já confirmou a conta pode continuar entrando normalmente."
        : "Novos cadastros estão em preparação enquanto configuramos a confirmação por e-mail. Você já pode conhecer o ranking, a aula aberta e o glossário. Quem tem conta confirmada pode continuar entrando normalmente.",
  };
}

export async function verifyEmailConnection() {
  const configuration = emailConfiguration();
  const checkedAt = new Date().toISOString();
  if (!configuration.configured)
    return {
      status: "missing",
      checkedAt,
      message:
        "Configure SMTP_URL e um MAIL_FROM válido no ambiente correto da Vercel.",
    };
  try {
    await smtp.verify();
    return {
      status: "connected",
      checkedAt,
      message:
        "Conexão e autenticação SMTP confirmadas. Falta confirmar a entrega de um cadastro na caixa de entrada e a autorização do domínio no provedor.",
    };
  } catch (error) {
    const message =
      error.code === "EAUTH"
        ? "O provedor recusou a autenticação. Confira a credencial SMTP na Vercel."
        : "Não foi possível conectar ao serviço de e-mail. Confira host, porta, TLS e disponibilidade do provedor.";
    return { status: "error", checkedAt, message };
  }
}
