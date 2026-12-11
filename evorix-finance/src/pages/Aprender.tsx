import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  BookOpen,
  CheckCircle2,
  MessageCircle,
  ArrowDown,
  ArrowRight,
  Clock3,
  ArrowLeft,
  RotateCcw,
} from "lucide-react";
import { ApiError, apiRequest } from "../lib/api";
import { trackEvent } from "../lib/analytics";
import { authLink } from "../lib/authDestination";
import { useAuth } from "../context/authContext";
import { useVisitorLearningProgress } from "../lib/visitorLearningProgress";
import { AccountGate } from "../components/AccountGate";
import { assistantEnabled } from "../lib/features";
import { LearningVideo } from "../components/LearningVideo";
import { LearningPlaylist } from "../components/LearningPlaylist";
import { LearningCourseCarousel } from "../components/LearningCourseCarousel";
import { LearningJourney } from "../components/LearningJourney";
import { LearningQuiz } from "../components/LearningQuiz";
import { OrbitCoins } from "../components/OrbitCoins";
import "./aprender.css";
import {
  approvedVideoEmbed,
  learningChapters,
  learningCourses,
  openLessonId,
} from "../lib/learningCatalog";

type Lesson = {
  id: string;
  title: string;
  locked?: boolean;
  text?: string;
  question?: string;
  choices?: string[];
  answer?: number;
  explanation?: string;
  sections?: { title: string; text: string }[];
  takeaways?: string[];
  sources?: { title: string; url: string }[];
  // Visitors get only the opening and the first section (serializeLessons).
  preview?: boolean;
  // Only sent to signed-in members (GET /api/learning).
  videoEmbedUrl?: string;
};
export type LearningData = {
  lessons: Lesson[];
  glossary: string[][];
  access: "preview" | "full";
  completed: string[];
};
const learningTabs = [
  { id: "curso", label: "Curso" },
  { id: "testes", label: "Testes" },
] as const;
type LearningTab = (typeof learningTabs)[number]["id"];
const lessonIds: string[] = learningChapters.map((chapter) => chapter.id);
// Analytics receives only the lesson's position in the course (1, 2, 3…),
// never its id or title.
const lessonPosition = (id: string) => lessonIds.indexOf(id) + 1;
export function Aprender({
  initialContent,
}: {
  initialContent?: LearningData;
}) {
  const { user } = useAuth();
  const location = useLocation();
  const [sessionNotice, setSessionNotice] = useState("");
  return (
    <>
      {sessionNotice && !user && (
        <aside
          className="notice-error mx-auto mt-6 max-w-6xl px-5 py-4"
          role="alert"
        >
          <p>{sessionNotice}</p>
          <Link
            className="mt-2 inline-flex min-h-11 items-center underline underline-offset-4"
            to={authLink(
              "entrar",
              location.pathname + location.search + location.hash,
            )}
          >
            Entrar novamente para continuar
          </Link>
        </aside>
      )}
      <LearningSession
        key={user?.id || "visitor"}
        initialContent={initialContent}
        onSessionExpired={setSessionNotice}
      />
    </>
  );
}
function LearningSession({
  initialContent,
  onSessionExpired,
}: {
  initialContent?: LearningData;
  onSessionExpired: (message: string) => void;
}) {
  const { user, loading: authLoading, refreshSession } = useAuth();
  const userId = user?.id;
  const [content, setContent] = useState<LearningData | null>(
    initialContent ?? null,
  );
  const [revision, setRevision] = useState(0);
  const [loadedRevision, setLoadedRevision] = useState<number | null>(null);
  const loading = loadedRevision !== revision || authLoading;
  const loadingStatus = loading && (
    <div
      role="status"
      className="space-y-3 border-l-2 border-evo-accent pl-4 text-sm text-evo-textSec"
    >
      <p>{content ? "Atualizando aulas e progresso…" : "Carregando aulas…"}</p>
      {!content && <div aria-hidden="true" className="h-20 rounded-lg bg-evo-bgSec" />}
    </div>
  );
  // Public /aprender: one line in the slot of the visitor note that replaces
  // it, with the same type, so the carousel below does not jump when the
  // lessons arrive (the 80 px placeholder above caused a CLS of 0.227 at
  // 1920 px). The signed-in area keeps the fuller status.
  const publicLoadingStatus = loading && (
    <p role="status" className="text-sm text-evo-textSec">
      {content ? "Atualizando aulas e progresso…" : "Carregando aulas…"}
    </p>
  );
  const [error, setError] = useState("");
  const [progressError, setProgressError] = useState<{
    lessonId?: string;
    message: string;
  } | null>(null);
  const [accountCompleted, setCompleted] = useState<string[]>([]);
  const visitorProgress = useVisitorLearningProgress(!user);
  const completed = user ? accountCompleted : [];
  const [progressBusy, setProgressBusy] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [resetRequested, setResetRequested] = useState(false);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const location = useLocation();
  const navigate = useNavigate();
  const tabLocation =
    location.key + location.pathname + location.search + location.hash;
  // Na área da conta, o aviso de carregamento fica dentro do painel, onde
  // entra o cartão da trilha: não empurra o painel quando some. No público,
  // continua acima das abas, como antes.
  const inAccount = location.pathname.startsWith("/app");
  const [tabState, setTabState] = useState({
    key: tabLocation,
    tab: "curso" as LearningTab,
  });
  const activeTab = tabState.key === tabLocation ? tabState.tab : "curso";
  const tabButtons = useRef<(HTMLButtonElement | null)[]>([]);
  const selectTab = (tab: LearningTab) =>
    setTabState({ key: tabLocation, tab });
  const classroomRef = useRef<HTMLElement>(null);
  const classroomTitleRef = useRef<HTMLHeadingElement>(null);
  const selectionIntentRef = useRef<{
    destination: string;
    focusClassroom: boolean;
  } | null>(null);
  const handledLocationRef = useRef<string | null>(null);
  const queryLesson = new URLSearchParams(location.search).get("aula");
  const hashLesson = location.hash.slice(1).replace(/^leitura-/, "");
  // Quem tem conta começa pela primeira da ordem; o visitante, pela aula aberta.
  const defaultLessonId = user ? lessonIds[0] : openLessonId;
  const selectedId =
    queryLesson && lessonIds.includes(queryLesson)
      ? queryLesson
      : lessonIds.includes(hashLesson)
        ? hashLesson
        : defaultLessonId;

  function selectLesson(id: string, focusClassroom = false) {
    if (!lessonIds.includes(id)) return;
    trackEvent("start_lesson", { lesson_position: lessonPosition(id) });
    selectTab("curso");
    const params = new URLSearchParams(location.search);
    params.set("aula", id);
    selectionIntentRef.current = {
      destination:
        location.pathname + "?" + params.toString() + "#sala-de-aula",
      focusClassroom,
    };
    navigate({
      pathname: location.pathname,
      search: params.toString(),
      hash: "#sala-de-aula",
    });
  }

  function retryContent() {
    setError("");
    setRevision((current) => current + 1);
  }
  useEffect(() => {
    if (authLoading) return;
    const controller = new AbortController();
    apiRequest<LearningData>("/api/learning", { signal: controller.signal })
      .then(async (data) => {
        if (!controller.signal.aborted) {
          setContent(data);
          setError("");
          if (userId)
            setCompleted([
              ...new Set(data.completed.filter((id) => lessonIds.includes(id))),
            ]);
          if (userId && data.access === "preview") await refreshSession();
        }
      })
      .catch((reason) => {
        if (!controller.signal.aborted) {
          setError(
            reason instanceof Error
              ? reason.message
              : "Não foi possível carregar as aulas.",
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadedRevision(revision);
      });
    return () => controller.abort();
  }, [userId, authLoading, refreshSession, revision]);
  const lessons: Lesson[] = (content?.lessons || []).map((lesson) =>
    !user && lesson.id !== openLessonId
      ? { id: lesson.id, title: lesson.title, locked: true }
      : lesson,
  );
  useEffect(() => {
    if (
      !content ||
      !location.hash ||
      handledLocationRef.current === tabLocation
    )
      return;
    const frame = window.requestAnimationFrame(() => {
      const destination = location.pathname + location.search + location.hash;
      // A newer playlist selection must not be consumed by an older frame.
      if (
        selectionIntentRef.current &&
        selectionIntentRef.current.destination !== destination
      )
        return;
      const intent =
        selectionIntentRef.current?.destination === destination
          ? selectionIntentRef.current
          : null;
      selectionIntentRef.current = null;
      const hash = location.hash.slice(1);
      const target = lessonIds.includes(hash)
        ? classroomRef.current
        : document.getElementById(hash);
      handledLocationRef.current = tabLocation;
      // Playlist selection keeps document scroll and keyboard focus in place.
      // Direct links, history navigation and course CTAs still open the classroom.
      if (!intent || intent.focusClassroom) {
        target?.scrollIntoView({ block: "start", behavior: "instant" });
      }
      if (intent?.focusClassroom) {
        classroomTitleRef.current?.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [
    location.key,
    location.pathname,
    location.search,
    location.hash,
    content,
    tabLocation,
  ]);
  async function handleExpiredSession(message: string, lessonId?: string) {
    setSessionExpired(true);
    setProgressError({ lessonId, message });
    onSessionExpired(message);
    try {
      await refreshSession();
    } catch {
      setProgressError({
        lessonId,
        message:
          message +
          " Não foi possível verificar a sessão. Atualize esta página antes de entrar novamente.",
      });
    }
  }
  async function chooseAnswer(lesson: Lesson, answer: number) {
    if (!user || progressBusy || loading || sessionExpired || lesson.locked)
      return;
    setAnswers((current) => ({ ...current, [lesson.id]: answer }));
    setProgressError(null);
    if (answer !== lesson.answer) return;
    if (completed.includes(lesson.id)) return;
    setProgressBusy(true);
    try {
      if (user) {
        await apiRequest("/api/learning/progress/" + lesson.id, {
          method: "PUT",
          body: JSON.stringify({ answer }),
        });
        setCompleted((current) =>
          current.includes(lesson.id) ? current : [...current, lesson.id],
        );
      } else visitorProgress.complete(lesson.id);
      trackEvent("complete_lesson", {
        lesson_position: lessonPosition(lesson.id),
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await handleExpiredSession(
          "Sua sessão expirou. A conclusão deste exercício não foi salva. Entre novamente e responda para registrar o progresso.",
          lesson.id,
        );
        return;
      }
      setProgressError({
        lessonId: lesson.id,
        message:
          err instanceof Error
            ? err.message
            : "Não foi possível salvar o progresso.",
      });
    } finally {
      setProgressBusy(false);
    }
  }
  async function resetProgress() {
    if (progressBusy || loading || sessionExpired) return;
    setProgressBusy(true);
    setProgressError(null);
    try {
      if (user) {
        await apiRequest("/api/learning/progress", { method: "DELETE" });
        setCompleted([]);
      } else visitorProgress.reset();
      setAnswers({});
      setResetRequested(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await handleExpiredSession(
          "Sua sessão expirou. O progresso não foi reiniciado. Entre novamente para gerenciar as conclusões.",
        );
        return;
      }
      setProgressError({
        message:
          err instanceof Error ? err.message : "Não foi possível reiniciar.",
      });
    } finally {
      setProgressBusy(false);
    }
  }
  const selectedLesson =
    lessons.find((lesson) => lesson.id === selectedId) ??
    lessons.find((lesson) => lesson.id === defaultLessonId) ??
    lessons[0];
  const selectedChapter =
    learningChapters.find((chapter) => chapter.id === selectedLesson?.id) ??
    learningChapters.find((chapter) => chapter.id === defaultLessonId) ??
    learningChapters[0];
  const selectedCourse =
    learningCourses.find((course) =>
      course.chapterIds.some((id) => id === selectedLesson?.id),
    ) ?? learningCourses[0];
  const playlistItems = selectedCourse.chapterIds.flatMap((id) => {
    const lesson = lessons.find((item) => item.id === id);
    const chapter = learningChapters.find((item) => item.id === id);
    if (!lesson || !chapter) return [];
    return [
      {
        id,
        title: lesson.title,
        subtitle: chapter.subtitle,
        courseTitle: selectedCourse.title,
        readingMinutes: chapter.readingMinutes,
        videoAvailable:
          !lesson.locked &&
          Boolean(approvedVideoEmbed(lesson.videoEmbedUrl ?? null)),
        videoNeedsAccount: !user && chapter.hasVideo && !lesson.locked,
        locked: Boolean(lesson.locked),
        completed: completed.includes(id),
      },
    ];
  });
  const selectedIndex = playlistItems.findIndex(
    (item) => item.id === selectedLesson?.id,
  );
  const nextLesson = playlistItems[selectedIndex + 1];
  const previousLesson = playlistItems[selectedIndex - 1];
  const completedInCourse = playlistItems.filter(
    (item) => item.completed,
  ).length;
  const nextCourse =
    learningCourses[
      learningCourses.findIndex((course) => course.id === selectedCourse.id) + 1
    ];
  const nextCourseId =
    nextCourse?.chapterIds.find((id) => !completed.includes(id)) ??
    nextCourse?.chapterIds[0];
  return (
    <section
      id="pagina-conteudo"
      className="mx-auto max-w-6xl space-y-6 px-4 py-5 sm:space-y-9 sm:px-6 sm:py-8"
    >
      <header className="section-masthead section-masthead--sem-linha">
        <div className="learning-heading sm:flex sm:items-start sm:justify-between sm:gap-6">
          <div className="learning-heading-copy min-w-0 flex-1">
            <p className="edition-label">Escola do Dividendo / Aprender</p>
            <h1 className="display-title mt-3 max-w-3xl text-[1.75rem] sm:text-5xl">
              O que sustenta um dividendo?
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-evo-textSec">
              Aulas sobre análise de empresas e a distribuição de lucros.
            </p>
            <p className="mt-3 inline-flex items-center gap-2 text-xs font-medium text-evo-textSec">
              <BookOpen
                size={16}
                className="text-evo-accent"
                aria-hidden="true"
              />
              Aulas e exercícios
            </p>
          </div>
          <div className="learning-header-visual shrink-0 self-start sm:self-center">
            <OrbitCoins variant="learning" size="sm" />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-4 sm:mt-6">
          <p className="hidden text-sm text-evo-textSec sm:block">
            {user ? (
              <>
                <strong className="text-evo-textMain">
                  {completed.length} de {lessonIds.length} exercícios concluídos
                </strong>{" "}
                · progresso salvo na sua conta
              </>
            ) : (
              "Aula aberta. Entre para fazer os testes e salvar seu progresso."
            )}
          </p>
          <a
            className="inline-flex min-h-11 items-center gap-2 text-sm text-evo-accent"
            href="#cursos"
            onClick={() => selectTab("curso")}
          >
            Ver minicursos <ArrowDown size={16} aria-hidden="true" />
          </a>
        </div>
        {user && (
          <div
            className="mt-3 hidden h-1 bg-evo-border sm:block"
            role="progressbar"
            aria-label="Progresso dos exercícios"
            aria-valuenow={completed.length}
            aria-valuemin={0}
            aria-valuemax={lessonIds.length}
          >
            <div
              className="h-full bg-evo-accent transition-[width] motion-reduce:transition-none"
              style={{
                width: (completed.length / lessonIds.length) * 100 + "%",
              }}
            />
          </div>
        )}
      </header>
      <div
        role="tablist"
        aria-label="Áreas de aprendizado"
        className="flex max-w-full gap-2 overflow-x-auto border-b border-evo-border pb-2"
      >
        {learningTabs.map((item, index) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={"learning-tab-" + item.id}
            aria-controls={"learning-panel-" + item.id}
            aria-selected={activeTab === item.id}
            tabIndex={activeTab === item.id ? 0 : -1}
            ref={(node) => {
              tabButtons.current[index] = node;
            }}
            className={
              "min-h-11 shrink-0 rounded-lg border px-4 text-sm " +
              (activeTab === item.id
                ? "border-evo-accent bg-evo-bgMain text-evo-accent"
                : "border-evo-border text-evo-textSec")
            }
            onClick={() => selectTab(item.id)}
            onKeyDown={(event) => {
              let next: number;
              if (event.key === "ArrowRight")
                next = (index + 1) % learningTabs.length;
              else if (event.key === "ArrowLeft")
                next = (index + learningTabs.length - 1) % learningTabs.length;
              else if (event.key === "Home") next = 0;
              else if (event.key === "End") next = learningTabs.length - 1;
              else return;
              event.preventDefault();
              selectTab(learningTabs[next].id);
              tabButtons.current[next]?.focus();
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      {!inAccount && publicLoadingStatus}
      {error && (
        <div className="notice-error space-y-3">
          <p role="alert">{error}</p>
          {content && (
            <p className="text-sm">
              As aulas carregadas continuam disponíveis. Tente novamente para
              atualizar o progresso.
            </p>
          )}
          <button
            type="button"
            className="action-secondary"
            onClick={retryContent}
            disabled={loading}
          >
            <RotateCcw size={15} aria-hidden="true" /> Tentar novamente
          </button>
        </div>
      )}
      {!user && !loading && content && (
        <p className="text-sm text-evo-textSec">
          Uma aula e o glossário são abertos. A conta gratuita dá acesso
          às demais aulas e salva seu progresso.
        </p>
      )}
      <section
        role="tabpanel"
        id="learning-panel-curso"
        aria-labelledby="learning-tab-curso"
        hidden={activeTab !== "curso"}
        className="space-y-7"
      >
        <p className="rounded-xl border border-evo-border bg-evo-bgMain px-4 py-3 text-sm leading-6 text-evo-textSec">
          Os vídeos seguem a ordem do curso. Algumas falas citam aulas que ainda vão entrar no site.
        </p>
        {inAccount && loadingStatus}
        {content && !authLoading && user && (
          <LearningJourney
            persisted={Boolean(user) || visitorProgress.persisted}
            lessons={lessons}
            completed={completed}
            isAuthenticated={Boolean(user)}
            onSelect={(id) => selectLesson(id, true)}
          />
        )}
        <LearningCourseCarousel
          isAuthenticated={Boolean(user)}
          courses={learningCourses}
          chapters={learningChapters}
          completed={completed}
          selectedCourseId={selectedCourse.id}
          onSelect={(id) => selectLesson(id, true)}
        />
        {selectedLesson && (
          <section
            ref={classroomRef}
            id="sala-de-aula"
            className="scroll-mt-24"
            aria-labelledby="classroom-title"
          >
            <p className="text-xs uppercase tracking-[0.14em] text-evo-textSec">
              Sala de aula · {selectedCourse.title}
            </p>
            <h2
              ref={classroomTitleRef}
              tabIndex={-1}
              id="classroom-title"
              aria-live="polite"
              className="mt-2 text-2xl font-semibold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-evo-accent"
            >
              {selectedLesson.title}
            </h2>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-evo-textSec">
              <span>
                Aula {selectedIndex + 1} de {playlistItems.length}
              </span>
              {user && (
                <span>
                  {completedInCourse} de {playlistItems.length} exercícios
                  concluídos neste curso
                </span>
              )}
              <a
                className="inline-flex min-h-11 items-center gap-1 text-evo-accent underline underline-offset-4"
                href="#cursos"
              >
                <ArrowLeft size={13} aria-hidden="true" /> Todos os minicursos
              </a>
            </div>
            <div className="mt-6 overflow-hidden rounded-2xl border border-evo-border bg-evo-bgMain">
              <div className="grid min-w-0 grid-cols-1 items-start lg:grid-cols-[minmax(0,1fr)_20rem]">
                <div className="min-w-0 p-4 sm:p-5">
                  {selectedLesson.locked ? (
                    <AccountGate
                      title="Entre para estudar esta aula"
                      description="A conta gratuita dá acesso à aula completa e salva seu progresso."
                      next={
                        location.pathname +
                        location.search +
                        "#" +
                        selectedLesson.id
                      }
                    />
                  ) : !user ? (
                    <AccountGate
                      title="Crie sua conta para assistir à aula"
                      description="Os vídeos são para quem tem conta gratuita. Um trecho do texto desta aula está aberto mais abaixo nesta página."
                      next={
                        location.pathname +
                        location.search +
                        "#" +
                        selectedLesson.id
                      }
                    />
                  ) : (
                    <LearningVideo
                      key={selectedLesson.id}
                      title={selectedLesson.title}
                      embedUrl={selectedLesson.videoEmbedUrl ?? null}
                      readingTarget={"#leitura-" + selectedLesson.id}
                      onPlay={() =>
                        trackEvent("play_lesson_video", {
                          lesson_position: lessonPosition(selectedLesson.id),
                        })
                      }
                    />
                  )}
                </div>
                <LearningPlaylist
                  items={playlistItems}
                  selectedId={selectedLesson.id}
                  onSelect={selectLesson}
                />
              </div>
            </div>
            {!selectedLesson.locked && (
              <div className="mt-5 min-w-0 max-w-4xl">
                <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-evo-textSec">
                  <BookOpen size={15} aria-hidden="true" />
                  <span>Leitura</span>
                  {!selectedLesson.preview && (
                    <>
                      <Clock3 size={15} aria-hidden="true" />
                      <span>
                        {selectedChapter.readingMinutes} min de leitura estimada
                      </span>
                    </>
                  )}
                  {completed.includes(selectedLesson.id) && (
                    <span className="inline-flex items-center gap-1 text-evo-accent">
                      <CheckCircle2 size={15} aria-hidden="true" /> Exercício
                      concluído
                    </span>
                  )}
                </div>
                <article
                  id={"leitura-" + selectedLesson.id}
                  className="scroll-mt-24 py-7"
                  aria-labelledby="reading-title"
                >
                  <h3 id="reading-title" className="text-lg font-semibold">
                    Texto da aula
                  </h3>
                  <p className="mt-4 text-sm leading-7 text-evo-textSec">
                    {selectedLesson.text}
                  </p>
                  {selectedLesson.sections?.map((part) => (
                    <section key={part.title} className="mt-6">
                      <h4 className="font-semibold">{part.title}</h4>
                      <p className="mt-2 text-sm leading-7 text-evo-textSec">
                        {part.text}
                      </p>
                    </section>
                  ))}
                  {selectedLesson.preview && !user && (
                    <div className="learning-locked">
                      <div className="learning-locked-lines" aria-hidden="true">
                        <i />
                        <i />
                        <i />
                        <i />
                      </div>
                      <AccountGate
                        title="Continue a aula com a conta gratuita"
                        label="Continuar a aula com conta gratuita"
                        description="Você leu a abertura e a primeira parte. Com a conta, a aula completa, o vídeo, o exercício e o seu progresso ficam liberados."
                        next={
                          location.pathname +
                          location.search +
                          "#" +
                          selectedLesson.id
                        }
                      />
                    </div>
                  )}
                  {!!selectedLesson.takeaways?.length && (
                    <aside className="mt-7 border-l-2 border-evo-accent pl-5">
                      <h4 className="font-semibold">Pontos principais</h4>
                      <ul className="mt-3 list-disc space-y-2 pl-4 text-sm leading-relaxed text-evo-textSec">
                        {selectedLesson.takeaways.map((takeaway) => (
                          <li key={takeaway}>{takeaway}</li>
                        ))}
                      </ul>
                    </aside>
                  )}
                  {!!selectedLesson.sources?.length && (
                    <div className="mt-6 text-xs leading-relaxed text-evo-textSec">
                      <p className="font-semibold">Fontes da aula</p>
                      <ul className="mt-2 space-y-2">
                        {selectedLesson.sources.map((source) => (
                          <li key={source.url}>
                            <a
                              className="inline-flex min-h-11 items-center text-evo-accent underline underline-offset-4"
                              href={source.url}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {source.title}{" "}
                              <span className="sr-only">
                                (abre em nova guia)
                              </span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </article>

                {assistantEnabled && (
                  <button
                    className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm text-evo-accent"
                    onClick={() =>
                      window.dispatchEvent(
                        new CustomEvent("ediv-assistant-question", {
                          detail:
                            "Explique de forma educativa: " +
                            selectedLesson.title,
                        }),
                      )
                    }
                  >
                    <MessageCircle size={16} aria-hidden="true" /> Tirar uma
                    dúvida com o assistente
                  </button>
                )}
              </div>
            )}
            <nav
              aria-label="Continuar o aprendizado"
              className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-between"
            >
              {previousLesson ? (
                <button
                  type="button"
                  className="action-secondary justify-center font-semibold sm:order-none"
                  onClick={() => selectLesson(previousLesson.id, true)}
                >
                  <ArrowLeft size={15} aria-hidden="true" /> Aula anterior
                </button>
              ) : (
                <a
                  href="#cursos"
                  className="action-secondary justify-center font-semibold sm:order-none"
                >
                  Escolher outro curso
                </a>
              )}
              {nextLesson ? (
                <button
                  type="button"
                  className="action order-first justify-between sm:order-none sm:justify-center"
                  onClick={() => selectLesson(nextLesson.id, true)}
                >
                  Próxima aula: {nextLesson.title}{" "}
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              ) : nextCourseId ? (
                <button
                  type="button"
                  className="action order-first justify-between sm:order-none sm:justify-center"
                  onClick={() => selectLesson(nextCourseId, true)}
                >
                  Próximo curso: {nextCourse?.title}{" "}
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              ) : null}
            </nav>
          </section>
        )}
      </section>
      <section
        role="tabpanel"
        id="learning-panel-testes"
        aria-labelledby="learning-tab-testes"
        hidden={activeTab !== "testes"}
      >
        {inAccount && loadingStatus}
        {activeTab === "testes" &&
          (!user ? (
            <AccountGate
              title="Entre para fazer os testes"
              description="Os exercícios e seu progresso ficam na sua conta gratuita."
              next={location.pathname + location.search}
            />
          ) : selectedLesson && !selectedLesson.locked ? (
            <>
              <h2 className="text-2xl font-semibold">
                Exercício: {selectedLesson.title}
              </h2>
              <button
                type="button"
                className="mt-3 min-h-11 text-sm text-evo-accent underline"
                onClick={() => selectTab("curso")}
              >
                Escolher outra aula no curso
              </button>
              <LearningQuiz
                lesson={selectedLesson}
                selectedAnswer={answers[selectedLesson.id]}
                completed={completed.includes(selectedLesson.id)}
                busy={progressBusy}
                disabled={loading || sessionExpired}
                authenticated={Boolean(user)}
                persisted={Boolean(user) || visitorProgress.persisted}
                error={
                  progressError?.lessonId === selectedLesson.id
                    ? progressError.message
                    : undefined
                }
                onAnswer={(answer) => void chooseAnswer(selectedLesson, answer)}
              />
            </>
          ) : (
            <p className="text-sm text-evo-textSec">
              Escolha uma aula disponível no curso para fazer o exercício.
            </p>
          ))}
      </section>
      <footer className="flex flex-wrap items-center justify-between gap-3 pt-6">
        <Link to={user ? "/app/ranking" : "/ranking"} className="action">
          Abrir pesquisas do ranking <ArrowRight size={16} aria-hidden="true" />
        </Link>
        <Link
          to="/glossario"
          className="inline-flex min-h-11 items-center gap-2 text-sm text-evo-accent"
        >
          Glossário <ArrowRight size={15} aria-hidden="true" />
        </Link>
        {user && (
          <button
            type="button"
            className="action-secondary font-semibold"
            disabled={
              progressBusy ||
              loading ||
              sessionExpired ||
              completed.length === 0
            }
            onClick={() => setResetRequested(true)}
          >
            Reiniciar progresso
          </button>
        )}
        {resetRequested && (
          <section
            className="w-full rounded-lg border border-evo-border p-4"
            aria-labelledby="reset-progress-title"
          >
            <h3 id="reset-progress-title" className="font-semibold">
              Reiniciar os exercícios concluídos?
            </h3>
            <p className="mt-2 text-sm text-evo-textSec">
              Isso remove as conclusões dos exercícios. As aulas continuam
              disponíveis.
            </p>
            <div className="mt-3 flex flex-wrap gap-3">
              <button
                type="button"
                className="action-secondary"
                disabled={progressBusy}
                onClick={() => setResetRequested(false)}
              >
                Manter progresso
              </button>
              <button
                type="button"
                className="action"
                disabled={progressBusy || loading || sessionExpired}
                onClick={() => void resetProgress()}
              >
                {progressBusy ? "Reiniciando…" : "Confirmar reinício"}
              </button>
            </div>
          </section>
        )}
        {progressError && !progressError.lessonId && (
          <p role="alert" className="notice-error w-full">
            {progressError.message}
          </p>
        )}
        <p className="mt-3 w-full text-xs leading-relaxed text-evo-textSec">
          Aprofunde seus estudos no{" "}
          <a
            href="https://www.gov.br/investidor/pt-br"
            target="_blank"
            rel="noreferrer"
            className="inline! min-h-0! underline"
          >
            Portal do Investidor, da CVM
            <span className="sr-only"> (abre em nova guia)</span>
          </a>{" "}
          e nas fontes oficiais indicadas em cada aula.
        </p>
      </footer>
    </section>
  );
}
