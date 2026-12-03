import { useEffect, useRef, useState } from "react";

import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, CheckCircle2 } from "lucide-react";

import { useAuth } from "../../context/authContext";
import { confirmEmailChange } from "../../lib/emailChange";
import { authLink, safeAuthDestination } from "../../lib/authDestination";

import { AuthShell, ErrorMessage } from "../../components/auth/AuthShell";
export function VerifyEmailPage() {
  const location = useLocation();
  const { user, refreshSession } = useAuth();
  const destination = safeAuthDestination(
    new URLSearchParams(location.search).get("next"),
  );
  // "?tipo=troca-email" marks the link sent for an e-mail change. The page
  // keeps it in the address bar after the token leaves the hash.
  const emailChange =
    new URLSearchParams(location.search).get("tipo") === "troca-email";
  const [token] = useState(() => window.location.hash.slice(1));
  const verification = useRef<Promise<string> | null>(null);
  // The latest session, read when the confirmation finishes.
  const session = useRef({ user, refreshSession });
  useEffect(() => {
    session.current = { user, refreshSession };
  }, [user, refreshSession]);
  const [state, setState] = useState<{
    loading: boolean;
    error: string;
    message: string;
  }>(() => ({
    loading: Boolean(token),
    error: token ? "" : "O link de confirmação está incompleto.",
    message: "",
  }));

  useEffect(() => {
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${window.location.search}`,
    );
    if (!token) return;

    let active = true;
    // Reuse this one-time mutation when StrictMode replays the effect.
    // Aborting a request does not undo a token already consumed by the server.
    if (!verification.current) {
      verification.current = emailChange
        ? confirmEmailChange(token).then(
            (result) => result.message || "E-mail alterado.",
          )
        : fetch("/api/auth/verify-email", {
            method: "POST",
            credentials: "same-origin",
            signal: AbortSignal.timeout(45_000),
            headers: {
              Accept: "application/json",
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ token }),
          }).then(async (response) => {
            const result = await response.json().catch(() => ({}));
            if (!response.ok)
              throw new Error(
                result.error || "Não foi possível confirmar o e-mail.",
              );
            return result.message || "E-mail confirmado.";
          });
    }
    verification.current
      .then((message) => {
        if (!active) return;
        setState({
          loading: false,
          error: "",
          message,
        });
        // The new address shows up in Settings and Profile without a reload.
        if (emailChange && session.current.user)
          session.current.refreshSession().catch(() => {});
      })
      .catch((reason) => {
        if (!active) return;
        setState({
          loading: false,
          error:
            reason instanceof Error
              ? reason.message
              : "Não foi possível confirmar o e-mail.",
          message: "",
        });
      });
    return () => {
      active = false;
    };
  }, [token, emailChange]);

  const backToSettings =
    emailChange && !state.loading && !state.error && Boolean(user);

  return (
    <AuthShell
      title={emailChange ? "Troca de e-mail" : "Confirmação de e-mail"}
      description={
        emailChange
          ? "Confirmamos o novo endereço antes de trocar o e-mail da conta."
          : "Confirmamos o endereço antes de liberar o acesso à conta."
      }
    >
      <div
        className="mt-6 rounded-xl border border-evo-border bg-evo-bgMain p-4"
        aria-live="polite"
      >
        {state.loading ? (
          <p className="text-sm text-evo-textSec">Confirmando…</p>
        ) : state.error ? (
          <ErrorMessage>{state.error}</ErrorMessage>
        ) : (
          <p className="flex items-start gap-2 text-sm text-evo-green">
            <CheckCircle2
              size={18}
              className="mt-0.5 shrink-0"
              aria-hidden="true"
            />
            {state.message}
          </p>
        )}
      </div>
      {backToSettings ? (
        <Link
          to="/app/config"
          className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-evo-accent hover:text-evo-accent"
        >
          <ArrowLeft size={16} aria-hidden="true" /> Voltar para Configurações
        </Link>
      ) : (
        <Link
          to={authLink("entrar", destination)}
          className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-evo-accent hover:text-evo-accent"
        >
          <ArrowLeft size={16} aria-hidden="true" /> Ir para entrar
        </Link>
      )}
    </AuthShell>
  );
}
