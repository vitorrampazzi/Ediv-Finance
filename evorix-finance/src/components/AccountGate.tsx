import { Link, useLocation } from "react-router-dom";
import { LockKeyhole, ArrowRight } from "lucide-react";
import { trackEvent } from "../lib/analytics";
import { authLink } from "../lib/authDestination";

export function AccountGate({
  title = "Continue sua pesquisa",
  description = "Crie sua conta gratuita para explorar o ranking completo, consultar a pesquisa das empresas e continuar as aulas sobre dividendos.",
  next,
  compact = false,
  label = "Acesso com conta gratuita",
}: {
  title?: string;
  description?: string;
  label?: string;
  next?: string;
  compact?: boolean;
}) {
  const location = useLocation();
  const destination =
    next || location.pathname + location.search + location.hash;
  return (
    <section
      className={`rounded-xl border border-evo-accent/25 bg-evo-accent/5 ${compact ? "p-4" : "p-5 sm:p-7"}`}
      aria-label={label}
    >
      <div className="flex items-start gap-3">
        <span className="rounded-lg bg-evo-accent/10 p-2 text-evo-accent">
          <LockKeyhole size={18} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-evo-accent">
            Conta gratuita
          </p>
          <h2 className="mt-1 font-semibold">{title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-evo-textSec">
            {description}
          </p>
        </div>
      </div>
      <div className="mt-4 grid gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
        <Link
          className="action"
          to={authLink("cadastro", destination)}
          onClick={() =>
            trackEvent("click_signup", { cta_location: "account_gate" })
          }
        >
          Criar conta grátis <ArrowRight size={16} aria-hidden="true" />
        </Link>
        <Link
          className="inline-flex min-h-11 items-center justify-center text-sm text-evo-accent underline"
          to={authLink("entrar", destination)}
          onClick={() =>
            trackEvent("click_login", { cta_location: "account_gate" })
          }
        >
          Já tenho conta
        </Link>
      </div>
      {!compact && (
        <p className="mt-3 text-xs text-evo-textSec">
          Cadastro gratuito. A assessoria é um serviço separado.
        </p>
      )}
    </section>
  );
}
