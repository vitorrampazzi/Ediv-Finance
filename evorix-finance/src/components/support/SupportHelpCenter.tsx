import { Tooltip } from "../Tooltip";
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  BookOpen,
  ChartNoAxesCombined,
  ChevronDown,
  CircleHelp,
  GraduationCap,
  MessageCircle,
  Search,
  Settings2,
  ShieldCheck,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  contactTopicFor,
  faqCategories,
  principalAnswerIds,
  searchSupportAnswers,
  supportAnswers,
  supportKeywords,
} from "../../lib/supportHelp";
import type {
  FaqCategoryId,
  SupportAnswer,
  SupportLink,
} from "../../lib/supportHelp";
import { authLink } from "../../lib/authDestination";

const categoryIcons: Record<FaqCategoryId, LucideIcon> = {
  comecar: BookOpen,
  pesquisa: ChartNoAxesCombined,
  aulas: GraduationCap,
  conta: ShieldCheck,
  atendimento: MessageCircle,
};

const usefulLinks: {
  title: string;
  description: string;
  to: string;
  icon: LucideIcon;
}[] = [
  {
    title: "Ranking",
    description: "Empresas ordenadas pela margem de segurança",
    to: "/app/ranking",
    icon: ChartNoAxesCombined,
  },
  {
    title: "Escola de dividendos",
    description: "Aulas em vídeo e exercícios",
    to: "/app/aprender",
    icon: GraduationCap,
  },
  {
    title: "Glossário",
    description: "Termos em linguagem simples",
    to: "/glossario",
    icon: BookOpen,
  },
  {
    title: "Conta e segurança",
    description: "Senha, sessões, e-mail e seus dados",
    to: "/app/config",
    icon: Settings2,
  },
  {
    title: "Meu perfil",
    description: "Informações da sua conta",
    to: "/app/perfil",
    icon: ShieldCheck,
  },
];

function helpDestination(to: string, publicView: boolean): string {
  if (!publicView) return to;
  if (to.startsWith("/app/ranking"))
    return to.replace("/app/ranking", "/ranking");
  if (to.startsWith("/app/aprender"))
    return to.replace("/app/aprender", "/aprender");
  if (to.startsWith("/app/")) return authLink("entrar", to);
  return to;
}

// Visitors see the links for everyone and the ones for visitors; members
// see the links for everyone and the ones for accounts.
function linkVisible(link: SupportLink, publicView: boolean): boolean {
  if (link.audience === "todos") return true;
  return publicView ? link.audience === "visitante" : link.audience === "conta";
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function SupportHelpCenter({
  onContact,
  publicView = false,
}: {
  onContact?: (topicId: string) => void;
  publicView?: boolean;
}) {
  const searchId = useId();
  const headingId = useId();
  const answersId = useId();
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<FaqCategoryId | "">("");
  const [showAll, setShowAll] = useState(false);
  // Answer id from "#duvida-<id>", waiting to be opened and scrolled to. The
  // counter re-renders even when the filters already show the answer.
  const pendingHashRef = useRef("");
  const [hashRequest, setHashRequest] = useState(0);
  const hasFilters = Boolean(activeCategory || query.trim());
  const matchingAnswers = searchSupportAnswers({
    query,
    categoryId: activeCategory,
  });
  const visibleAnswers: SupportAnswer[] =
    showAll || hasFilters
      ? matchingAnswers
      : principalAnswerIds
          .map((id) => matchingAnswers.find((answer) => answer.id === id))
          .filter((answer): answer is SupportAnswer => Boolean(answer));
  const selectedCategory = faqCategories.find(
    (category) => category.id === activeCategory,
  );
  const showContact = Boolean(onContact && !publicView);

  // "#duvida-<id>" opens that answer, even if a filter hid it. Effects, not
  // render: /suporte is prerendered, and the hash only exists in the browser.
  useEffect(() => {
    const openFromHash = () => {
      const id = safeDecode(window.location.hash.slice(1));
      if (!id.startsWith("duvida-")) return;
      const answerId = id.slice("duvida-".length);
      if (!supportAnswers.some((answer) => answer.id === answerId)) return;
      pendingHashRef.current = answerId;
      setQuery("");
      setActiveCategory("");
      setShowAll(true);
      setHashRequest((count) => count + 1);
    };
    // The first read waits one tick, so the state update is not made
    // synchronously inside the effect.
    const initial = window.setTimeout(openFromHash, 0);
    window.addEventListener("hashchange", openFromHash);
    return () => {
      window.clearTimeout(initial);
      window.removeEventListener("hashchange", openFromHash);
    };
  }, []);

  useEffect(() => {
    const answerId = pendingHashRef.current;
    if (!answerId) return;
    const element = document.getElementById("duvida-" + answerId);
    if (!element) return;
    pendingHashRef.current = "";
    if (element instanceof HTMLDetailsElement) element.open = true;
    const reduceMotion = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    element.scrollIntoView({
      block: "start",
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }, [hashRequest, showAll, hasFilters, query, activeCategory]);

  return (
    <section aria-labelledby={headingId} className="min-w-0 space-y-7">
      <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] md:items-end">
        <div className="min-w-0">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-evo-accent">
            <CircleHelp size={16} aria-hidden="true" /> Respostas e caminhos
          </div>
          <h2 id={headingId} className="text-xl font-semibold">
            Como podemos ajudar?
          </h2>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-evo-textSec">
            {publicView
              ? "Busque uma resposta pelo assunto ou escolha uma categoria."
              : "Busque uma resposta ou fale com a equipe."}
          </p>
        </div>
        <div className="min-w-0">
          <label htmlFor={searchId} className="mb-2 block text-sm font-medium">
            Buscar uma dúvida
          </label>
          <div className="relative min-w-0">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-evo-textSec"
              size={18}
              aria-hidden="true"
            />
            <input
              id={searchId}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Ex.: senha, margem de segurança, e-mail"
              className="field pl-10 pr-12 [&::-webkit-search-cancel-button]:appearance-none"
              maxLength={160}
            />
            {query && (
              <Tooltip content={"Limpar busca"}>
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Limpar busca"
                  className="absolute right-0 top-0 flex min-h-11 w-11 items-center justify-center rounded-r-lg text-evo-textSec hover:text-evo-textMain"
                >
                  <X size={17} aria-hidden="true" />
                </button>
              </Tooltip>
            )}
          </div>
        </div>
      </div>

      <div
        role="group"
        aria-label="Buscas frequentes"
        className="flex min-w-0 flex-wrap gap-2"
      >
        {supportKeywords.map((keyword) => (
          <button
            key={keyword}
            type="button"
            onClick={() => setQuery(keyword)}
            className="min-h-11 rounded-full border border-evo-border bg-evo-bgSec/40 px-4 text-xs font-medium text-evo-textMain hover:border-evo-accent/40 hover:bg-evo-bgSec"
          >
            {keyword}
          </button>
        ))}
      </div>

      <div
        className="flex min-w-0 gap-2 overflow-x-auto overscroll-x-contain pb-2 sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0 xl:grid-cols-5"
        role="group"
        aria-label="Categorias de ajuda"
      >
        {faqCategories.map((category) => {
          const Icon = categoryIcons[category.id];
          const active = activeCategory === category.id;
          return (
            <button
              key={category.id}
              type="button"
              aria-pressed={active}
              onClick={() => setActiveCategory(active ? "" : category.id)}
              className={`group flex min-h-11 shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-left transition-colors sm:block sm:min-w-0 sm:shrink sm:p-4 ${active ? "border-evo-accent/60 bg-evo-primary/20" : "border-evo-border bg-evo-bgSec/40 hover:border-evo-accent/40 hover:bg-evo-bgSec"}`}
            >
              <Icon
                size={20}
                className="shrink-0 text-evo-accent sm:mb-3"
                aria-hidden="true"
              />
              <span className="block whitespace-nowrap text-sm font-semibold leading-snug sm:whitespace-normal">
                {category.title}
              </span>
              <span className="mt-2 hidden text-xs leading-relaxed text-evo-textSec sm:block">
                {category.description}
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid min-w-0 grid-cols-1 items-start gap-7 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-semibold">
              {selectedCategory?.title || "Perguntas frequentes"}
            </h3>
            <p
              role="status"
              aria-live="polite"
              className="text-xs text-evo-textSec"
            >
              {visibleAnswers.length}{" "}
              {hasFilters
                ? visibleAnswers.length === 1
                  ? "resposta encontrada"
                  : "respostas encontradas"
                : showAll
                  ? "respostas disponíveis"
                  : "perguntas principais"}
            </p>
          </div>
          {visibleAnswers.length ? (
            <div id={answersId} className="space-y-3">
              {visibleAnswers.map((answer) => {
                const links = answer.links.filter((link) =>
                  linkVisible(link, publicView),
                );
                return (
                  <details
                    key={answer.id}
                    id={"duvida-" + answer.id}
                    className="group min-w-0 scroll-mt-24 rounded-xl border border-evo-border bg-evo-bgSec/40 px-4"
                  >
                    <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
                      <span className="min-w-0">{answer.question}</span>
                      <ChevronDown
                        size={17}
                        className="shrink-0 text-evo-textSec transition-transform group-open:rotate-180 motion-reduce:transition-none"
                        aria-hidden="true"
                      />
                    </summary>
                    <div className="space-y-3 pb-5 pr-4 text-sm leading-relaxed text-evo-textSec">
                      {answer.paragraphs.map((paragraph) => (
                        <p key={paragraph}>{paragraph}</p>
                      ))}
                      {(links.length > 0 || showContact) && (
                        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1">
                          {links.map((link) => (
                            <Link
                              key={link.label + link.to}
                              to={helpDestination(link.to, publicView)}
                              className="inline-flex min-h-11 items-center gap-1.5 font-medium text-evo-accent underline underline-offset-4 hover:text-evo-textMain"
                            >
                              {link.label}
                              <ArrowUpRight size={15} aria-hidden="true" />
                            </Link>
                          ))}
                          {showContact && onContact && (
                            <button
                              type="button"
                              onClick={() =>
                                onContact(contactTopicFor(answer))
                              }
                              className="min-h-11 font-medium text-evo-textMain underline underline-offset-4 hover:text-evo-accent"
                            >
                              Perguntar à equipe
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </details>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-evo-border p-6">
              <h4 className="font-medium">Não encontramos essa dúvida</h4>
              <p className="mt-2 text-sm leading-relaxed text-evo-textSec">
                {publicView
                  ? "Não encontramos essa dúvida. Tente uma palavra mais curta ou escolha uma categoria."
                  : "Não encontramos essa dúvida. Tente uma palavra mais curta ou escolha uma categoria, ou fale com a equipe."}
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setActiveCategory("");
                    setShowAll(true);
                  }}
                  className="action-secondary"
                >
                  Ver todas as respostas
                </button>
                {showContact && onContact && (
                  <button
                    type="button"
                    onClick={() =>
                      onContact(selectedCategory?.contactTopic ?? "pesquisa")
                    }
                    className="action-secondary"
                  >
                    Falar com a equipe
                  </button>
                )}
              </div>
            </div>
          )}
          {hasFilters && visibleAnswers.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setActiveCategory("");
                setShowAll(true);
              }}
              className="mt-3 min-h-11 text-sm text-evo-textSec underline underline-offset-4 hover:text-evo-textMain"
            >
              Limpar filtros e ver tudo
            </button>
          )}
          {!hasFilters && (
            <button
              type="button"
              aria-expanded={showAll}
              aria-controls={answersId}
              onClick={() => setShowAll((expanded) => !expanded)}
              className="action-secondary mt-4"
            >
              {showAll
                ? "Mostrar perguntas principais"
                : `Ver todas as ${supportAnswers.length} respostas`}
              <ChevronDown
                size={16}
                className={`shrink-0 ${showAll ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </button>
          )}
        </div>

        <section className="min-w-0 space-y-5" aria-label="Atalhos de ajuda">
          <div className="rounded-xl border border-evo-border bg-evo-bgSec/40 p-5">
            <h3 className="font-semibold">Vá direto ao que precisa</h3>
            <div className="mt-3 space-y-1">
              {usefulLinks
                .filter(
                  (link) =>
                    !publicView ||
                    !["/app/config", "/app/perfil"].includes(link.to),
                )
                .map((link) => {
                  const Icon = link.icon;
                  return (
                    <Link
                      key={link.to}
                      to={helpDestination(link.to, publicView)}
                      className="group flex min-h-16 items-center gap-3 py-3"
                    >
                      <Icon
                        size={18}
                        className="shrink-0 text-evo-accent"
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium group-hover:text-evo-accent">
                          {link.title}
                        </span>
                        <span className="mt-0.5 block text-xs text-evo-textSec">
                          {link.description}
                        </span>
                      </span>
                      <ArrowUpRight
                        size={15}
                        className="shrink-0 text-evo-textSec"
                        aria-hidden="true"
                      />
                    </Link>
                  );
                })}
              {publicView && (
                <Link
                  to="/recuperar-senha"
                  className="group flex min-h-16 items-center gap-3 py-3"
                >
                  <ShieldCheck
                    size={18}
                    className="shrink-0 text-evo-accent"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium group-hover:text-evo-accent">
                      Recuperar acesso
                    </span>
                    <span className="mt-0.5 block text-xs text-evo-textSec">
                      Esqueceu sua senha?
                    </span>
                  </span>
                  <ArrowUpRight
                    size={15}
                    className="shrink-0 text-evo-textSec"
                    aria-hidden="true"
                  />
                </Link>
              )}
            </div>
          </div>
          {showContact && onContact && (
            <div className="rounded-xl border border-evo-border bg-evo-bgSec/40 p-5">
              <MessageCircle
                size={22}
                className="mb-3 text-evo-accent"
                aria-hidden="true"
              />
              <h3 className="font-semibold">Sua dúvida merece contexto</h3>
              <p className="mt-2 text-sm leading-relaxed text-evo-textSec">
                Não encontrou a resposta? Abra uma conversa e explique o que
                você quer entender. Você acompanha o retorno por aqui.
              </p>
              <button
                type="button"
                onClick={() => onContact(selectedCategory?.contactTopic ?? "pesquisa")}
                className="action-secondary mt-4 w-full"
              >
                Falar com a equipe
                <ArrowUpRight size={16} aria-hidden="true" />
              </button>
              <p className="mt-3 text-xs leading-relaxed text-evo-textSec">
                Envie perguntas a qualquer hora. O atendimento segue a
                disponibilidade da equipe.
              </p>
            </div>
          )}
        </section>
      </div>
    </section>
  );
}
