"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PlayerQuiz } from "@/lib/serialize";
import type { AnswerEntry, QuizSettings, QuizTheme } from "@/lib/types";

interface Recommendation {
  id: string;
  shopifyId: string;
  title: string;
  handle: string;
  imageUrl: string | null;
  price: number | null;
  url: string | null;
  vendor: string | null;
  score: number;
  matchedTags: string[];
}

interface LoadResponse {
  sessionId: string;
  variantKey: string;
  shopDomain: string;
  quiz: PlayerQuiz;
}

type Phase = "loading" | "error" | "start" | "question" | "capture" | "results";

interface Props {
  handle: string;
  shop?: string;
  embed?: boolean;
  preview?: boolean;
}

export default function QuizPlayer({ handle, shop, embed, preview }: Props) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [errorMsg, setErrorMsg] = useState("");
  const [data, setData] = useState<LoadResponse | null>(null);
  const [qIndex, setQIndex] = useState(0);
  // Answers live in a ref so submit() always sees the latest set, even when the
  // final answer is recorded in the same tick we trigger submission.
  const answersRef = useRef<AnswerEntry[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [textValue, setTextValue] = useState("");
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const quiz = data?.quiz;
  const settings = quiz?.settings as QuizSettings | undefined;
  const theme = quiz?.theme as QuizTheme | undefined;
  const captureBefore = settings?.capture.enabled && settings.capture.position === "before_results";

  // ---- load config ----
  useEffect(() => {
    const url = new URL("/api/public/quiz", window.location.origin);
    url.searchParams.set("handle", handle);
    if (shop) url.searchParams.set("shop", shop);
    if (preview) url.searchParams.set("preview", "1");

    fetch(url.toString())
      .then(async (r) => {
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Failed to load quiz");
        return r.json() as Promise<LoadResponse>;
      })
      .then((d) => {
        setData(d);
        setPhase(d.quiz.settings.startScreen.enabled ? "start" : "question");
      })
      .catch((e) => {
        setErrorMsg(e.message);
        setPhase("error");
      });
  }, [handle, shop, preview]);

  // ---- iframe auto-resize ----
  useEffect(() => {
    if (!embed || !containerRef.current) return;
    const post = () => {
      const h = containerRef.current?.scrollHeight ?? 0;
      window.parent?.postMessage({ type: "prodquiz:resize", height: h }, "*");
    };
    post();
    const ro = new ResizeObserver(post);
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, [embed, phase, recommendations.length]);

  const track = useCallback(
    (type: string, payload?: Record<string, unknown>, value?: number) => {
      if (!data || preview) return;
      fetch("/api/public/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: data.sessionId, type, payload, value }),
        keepalive: true,
      }).catch(() => {});
    },
    [data, preview]
  );

  const questions = quiz?.questions ?? [];
  const current = questions[qIndex];

  const totalSteps = questions.length + (captureBefore ? 1 : 0);
  const stepNumber =
    phase === "capture" ? questions.length + 1 : phase === "question" ? qIndex + 1 : 0;
  const progress = totalSteps > 0 ? Math.min(100, Math.round((stepNumber / totalSteps) * 100)) : 0;

  // ---- handlers ----
  function startQuiz() {
    track("quiz_start");
    setPhase("question");
    if (questions[0]) track("question_view", { questionTitle: questions[0].title });
  }

  function recordAnswer(entry: AnswerEntry) {
    const next = answersRef.current.filter((a) => a.questionId !== entry.questionId);
    next.push(entry);
    answersRef.current = next;
  }

  function goToStep(nextIndex: number) {
    if (nextIndex < questions.length) {
      setQIndex(nextIndex);
      setSelected([]);
      setTextValue("");
      setPhase("question");
      track("question_view", { questionTitle: questions[nextIndex].title });
    } else if (captureBefore) {
      setPhase("capture");
    } else {
      void submit();
    }
  }

  function chooseSingle(optionId: string, optionLabel: string) {
    if (!current) return;
    recordAnswer({ questionId: current.id, optionIds: [optionId] });
    track("question_answer", { questionTitle: current.title, optionLabel });
    goToStep(qIndex + 1);
  }

  function toggleMulti(optionId: string) {
    setSelected((prev) =>
      prev.includes(optionId) ? prev.filter((x) => x !== optionId) : [...prev, optionId]
    );
  }

  function continueMulti() {
    if (!current) return;
    if (current.required && selected.length === 0) return;
    recordAnswer({ questionId: current.id, optionIds: selected });
    for (const id of selected) {
      const opt = current.options.find((o) => o.id === id);
      if (opt) track("question_answer", { questionTitle: current.title, optionLabel: opt.label });
    }
    goToStep(qIndex + 1);
  }

  function continueText() {
    if (!current) return;
    if (current.required && !textValue.trim()) return;
    recordAnswer({ questionId: current.id, optionIds: [], text: textValue.trim() });
    goToStep(qIndex + 1);
  }

  function back() {
    if (phase === "capture") {
      setQIndex(questions.length - 1);
      setPhase("question");
      return;
    }
    if (qIndex > 0) goToStep(qIndex - 1);
    else if (settings?.startScreen.enabled) setPhase("start");
  }

  const submit = useCallback(async () => {
    if (!data) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/public/sessions/${data.sessionId}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: answersRef.current }),
      });
      const json = await res.json();
      setRecommendations(json.recommendations ?? []);
      setPhase("results");
    } catch {
      setErrorMsg("Could not load your results. Please try again.");
      setPhase("error");
    } finally {
      setSubmitting(false);
    }
  }, [data]);

  function navigateTo(url: string) {
    if (embed && window.top) window.top.location.href = url;
    else window.location.href = url;
  }

  function onProductClick(rec: Recommendation) {
    track("recommendation_click", { product: rec.title });
    track("add_to_cart", { product: rec.title }, rec.price ?? undefined);
    if (rec.url) navigateTo(rec.url);
  }

  // ---- styles from theme ----
  const t = theme;
  const cardStyle: React.CSSProperties = {
    background: t?.backgroundColor ?? "#fff",
    color: t?.textColor ?? "#101828",
    fontFamily: t?.fontFamily,
    borderRadius: (t?.cornerRadius ?? 12) + 4,
  };
  const btnStyle: React.CSSProperties = {
    background: t?.primaryColor ?? "#5b3df5",
    color: t?.buttonTextColor ?? "#fff",
    borderRadius: t?.cornerRadius ?? 12,
  };

  // ---- render ----
  if (phase === "loading") return <Centered embed={embed}><Spinner /></Centered>;
  if (phase === "error")
    return (
      <Centered embed={embed}>
        <div className="text-center text-gray-600">
          <p className="text-lg font-medium">Something went wrong</p>
          <p className="mt-1 text-sm">{errorMsg}</p>
        </div>
      </Centered>
    );

  return (
    <div ref={containerRef} className={embed ? "p-2" : "flex min-h-screen items-center justify-center p-4"}>
      <div
        className="w-full max-w-xl overflow-hidden shadow-card"
        style={cardStyle}
      >
        {/* progress + logo */}
        {(phase === "question" || phase === "capture") && t?.progressBar && (
          <div className="px-6 pt-6">
            {t.logoUrl && <img src={t.logoUrl} alt="" className="mb-4 h-7 w-auto" />}
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${progress}%`, background: t.primaryColor }}
              />
            </div>
          </div>
        )}

        <div className="px-6 py-8 sm:px-8">
          {phase === "start" && settings && (
            <div className="text-center">
              {t?.logoUrl && <img src={t.logoUrl} alt="" className="mx-auto mb-6 h-9 w-auto" />}
              {settings.startScreen.imageUrl && (
                <img
                  src={settings.startScreen.imageUrl}
                  alt=""
                  className="mx-auto mb-6 max-h-56 w-full rounded-xl object-cover"
                />
              )}
              <h1 className="text-2xl font-bold sm:text-3xl">{settings.startScreen.headline}</h1>
              <p className="mt-3 text-base opacity-70">{settings.startScreen.subtext}</p>
              <button
                onClick={startQuiz}
                className="mt-8 w-full px-6 py-3.5 text-base font-semibold transition hover:opacity-90"
                style={btnStyle}
              >
                {settings.startScreen.buttonText}
              </button>
            </div>
          )}

          {phase === "question" && current && (
            <div>
              {current.imageUrl && (
                <img src={current.imageUrl} alt="" className="mb-5 max-h-48 w-full rounded-xl object-cover" />
              )}
              <h2 className="text-xl font-bold sm:text-2xl">{current.title}</h2>
              {current.subtitle && <p className="mt-2 text-sm opacity-70">{current.subtitle}</p>}

              <div className="mt-6 space-y-3">
                {(current.type === "SINGLE" || current.type === "MULTI") &&
                  current.options.map((o) => {
                    const isSel = selected.includes(o.id);
                    return (
                      <button
                        key={o.id}
                        onClick={() =>
                          current.type === "SINGLE"
                            ? chooseSingle(o.id, o.label)
                            : toggleMulti(o.id)
                        }
                        className="flex w-full items-center gap-3 border-2 px-4 py-3.5 text-left text-base font-medium transition hover:border-current"
                        style={{
                          borderColor: isSel ? t?.primaryColor : "rgba(0,0,0,0.12)",
                          background: isSel ? `${t?.primaryColor}14` : "transparent",
                          borderRadius: t?.cornerRadius ?? 12,
                        }}
                      >
                        {o.imageUrl && (
                          <img src={o.imageUrl} alt="" className="h-10 w-10 rounded-lg object-cover" />
                        )}
                        <span className="flex-1">{o.label}</span>
                        {current.type === "MULTI" && (
                          <span
                            className="flex h-5 w-5 items-center justify-center rounded border-2 text-xs"
                            style={{
                              borderColor: isSel ? t?.primaryColor : "rgba(0,0,0,0.25)",
                              background: isSel ? t?.primaryColor : "transparent",
                              color: "#fff",
                            }}
                          >
                            {isSel ? "✓" : ""}
                          </span>
                        )}
                      </button>
                    );
                  })}

                {(current.type === "EMAIL" || current.type === "PHONE" || current.type === "TEXT") && (
                  <input
                    type={current.type === "EMAIL" ? "email" : current.type === "PHONE" ? "tel" : "text"}
                    value={textValue}
                    onChange={(e) => setTextValue(e.target.value)}
                    placeholder="Type your answer..."
                    className="w-full border-2 px-4 py-3 text-base outline-none"
                    style={{ borderColor: "rgba(0,0,0,0.12)", borderRadius: t?.cornerRadius ?? 12 }}
                  />
                )}
              </div>

              <div className="mt-7 flex items-center justify-between gap-3">
                <button onClick={back} className="text-sm font-medium opacity-60 hover:opacity-100">
                  ← Back
                </button>
                {current.type !== "SINGLE" && (
                  <button
                    onClick={current.type === "MULTI" ? continueMulti : continueText}
                    disabled={current.required && (current.type === "MULTI" ? selected.length === 0 : !textValue.trim())}
                    className="px-6 py-3 text-base font-semibold transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                    style={btnStyle}
                  >
                    Continue
                  </button>
                )}
              </div>
            </div>
          )}

          {phase === "capture" && settings && (
            <CaptureForm
              settings={settings}
              theme={t}
              onSkip={settings.capture.skippable ? () => void submit() : undefined}
              onBack={back}
              submitting={submitting}
              onSubmit={async (payload) => {
                if (data && !preview) {
                  await fetch("/api/public/leads", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ sessionId: data.sessionId, ...payload }),
                  }).catch(() => {});
                }
                await submit();
              }}
            />
          )}

          {phase === "results" && settings && (
            <div>
              <h2 className="text-center text-2xl font-bold">{settings.results.headline}</h2>
              <p className="mt-2 text-center text-sm opacity-70">{settings.results.subtext}</p>

              <div
                className={
                  settings.results.layout === "grid"
                    ? "mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2"
                    : "mt-6 space-y-4"
                }
              >
                {recommendations.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex flex-col overflow-hidden border"
                    style={{ borderColor: "rgba(0,0,0,0.1)", borderRadius: t?.cornerRadius ?? 12 }}
                  >
                    {rec.imageUrl && (
                      <img src={rec.imageUrl} alt={rec.title} className="aspect-square w-full object-cover" />
                    )}
                    <div className="flex flex-1 flex-col p-4">
                      <p className="text-sm font-semibold leading-snug">{rec.title}</p>
                      {settings.results.showPrice && rec.price != null && (
                        <p className="mt-1 text-sm opacity-70">${rec.price.toFixed(2)}</p>
                      )}
                      <button
                        onClick={() => onProductClick(rec)}
                        className="mt-3 w-full px-4 py-2.5 text-sm font-semibold transition hover:opacity-90"
                        style={btnStyle}
                      >
                        {settings.results.ctaText}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {settings.capture.enabled && settings.capture.position === "after_results" && data && !preview && (
                <div className="mt-8 border-t pt-6" style={{ borderColor: "rgba(0,0,0,0.1)" }}>
                  <CaptureForm
                    settings={settings}
                    theme={t}
                    inline
                    submitting={false}
                    onSubmit={async (payload) => {
                      await fetch("/api/public/leads", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ sessionId: data.sessionId, ...payload }),
                      }).catch(() => {});
                    }}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------------
function CaptureForm({
  settings,
  theme,
  onSubmit,
  onSkip,
  onBack,
  submitting,
  inline,
}: {
  settings: QuizSettings;
  theme?: QuizTheme;
  onSubmit: (payload: {
    email?: string;
    phone?: string;
    firstName?: string;
    consent: boolean;
  }) => Promise<void> | void;
  onSkip?: () => void;
  onBack?: () => void;
  submitting?: boolean;
  inline?: boolean;
}) {
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [firstName, setFirstName] = useState("");
  const [consent, setConsent] = useState(true);
  const [done, setDone] = useState(false);
  const fields = settings.capture.fields;
  const radius = theme?.cornerRadius ?? 12;
  const btnStyle: React.CSSProperties = {
    background: theme?.primaryColor ?? "#5b3df5",
    color: theme?.buttonTextColor ?? "#fff",
    borderRadius: radius,
  };

  const canSubmit = (!fields.includes("email") || email.includes("@")) &&
    (!fields.includes("phone") || phone.length >= 6);

  if (inline && done)
    return <p className="text-center text-sm opacity-70">Thanks! Check your inbox. ✉️</p>;

  return (
    <div className={inline ? "" : "text-center"}>
      <h2 className="text-xl font-bold sm:text-2xl">{settings.capture.headline}</h2>
      <p className="mt-2 text-sm opacity-70">{settings.capture.subtext}</p>

      <div className="mx-auto mt-5 max-w-sm space-y-3 text-left">
        {fields.includes("firstName") && (
          <input
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            placeholder="First name"
            className="w-full border-2 px-4 py-3 text-base outline-none"
            style={{ borderColor: "rgba(0,0,0,0.12)", borderRadius: radius }}
          />
        )}
        {fields.includes("email") && (
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full border-2 px-4 py-3 text-base outline-none"
            style={{ borderColor: "rgba(0,0,0,0.12)", borderRadius: radius }}
          />
        )}
        {fields.includes("phone") && (
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+1 555 000 0000"
            className="w-full border-2 px-4 py-3 text-base outline-none"
            style={{ borderColor: "rgba(0,0,0,0.12)", borderRadius: radius }}
          />
        )}
        <label className="flex items-start gap-2 text-xs opacity-70">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5" />
          <span>{settings.capture.consentText}</span>
        </label>
      </div>

      <button
        disabled={!canSubmit || submitting}
        onClick={async () => {
          await onSubmit({ email, phone, firstName, consent });
          if (inline) setDone(true);
        }}
        className="mx-auto mt-5 block w-full max-w-sm px-6 py-3.5 text-base font-semibold transition hover:opacity-90 disabled:opacity-40"
        style={btnStyle}
      >
        {settings.capture.buttonText}
      </button>

      <div className="mt-4 flex items-center justify-center gap-4 text-sm">
        {onBack && (
          <button onClick={onBack} className="opacity-60 hover:opacity-100">
            ← Back
          </button>
        )}
        {onSkip && (
          <button onClick={onSkip} className="opacity-60 hover:opacity-100">
            Skip
          </button>
        )}
      </div>
    </div>
  );
}

function Centered({ children, embed }: { children: React.ReactNode; embed?: boolean }) {
  return (
    <div className={embed ? "flex items-center justify-center p-8" : "flex min-h-screen items-center justify-center p-8"}>
      {children}
    </div>
  );
}

function Spinner() {
  return (
    <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand border-t-transparent" />
  );
}
