import { prisma } from "./prisma";
import { EVENT_TYPES, type EventType } from "./types";

export interface RecordEventInput {
  shopId: string;
  type: EventType;
  quizId?: string | null;
  sessionId?: string | null;
  variantKey?: string | null;
  value?: number | null;
  payload?: Record<string, unknown> | null;
}

export async function recordEvent(input: RecordEventInput) {
  return prisma.event.create({
    data: {
      shopId: input.shopId,
      type: input.type,
      quizId: input.quizId ?? null,
      sessionId: input.sessionId ?? null,
      variantKey: input.variantKey ?? null,
      value: input.value ?? null,
      payload: (input.payload ?? undefined) as object | undefined,
    },
  });
}

export interface VariantStats {
  variantKey: string;
  views: number;
  starts: number;
  completions: number;
  leads: number;
  revenue: number;
  completionRate: number;
  leadRate: number;
}

export interface FunnelStep {
  type: string;
  label: string;
  count: number;
}

export interface QuizAnalytics {
  totals: {
    views: number;
    starts: number;
    completions: number;
    leads: number;
    revenue: number;
    completionRate: number;
    leadRate: number;
  };
  funnel: FunnelStep[];
  variants: VariantStats[];
  daily: { date: string; starts: number; completions: number }[];
  topAnswers: { questionTitle: string; optionLabel: string; count: number }[];
}

const FUNNEL_ORDER: { type: EventType; label: string }[] = [
  { type: EVENT_TYPES.QUIZ_VIEW, label: "Viewed" },
  { type: EVENT_TYPES.QUIZ_START, label: "Started" },
  { type: EVENT_TYPES.LEAD_CAPTURE, label: "Captured lead" },
  { type: EVENT_TYPES.RESULTS_VIEW, label: "Saw results" },
  { type: EVENT_TYPES.ADD_TO_CART, label: "Added to cart" },
];

/** Aggregate the analytics dashboard for one quiz (or experiment group). */
export async function getQuizAnalytics(
  shopId: string,
  quizIds: string[],
  days = 30
): Promise<QuizAnalytics> {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const events = await prisma.event.findMany({
    where: { shopId, quizId: { in: quizIds }, createdAt: { gte: since } },
    select: { type: true, variantKey: true, value: true, createdAt: true },
  });

  const count = (t: string) => events.filter((e) => e.type === t).length;
  const sumValue = (t: string) =>
    events.filter((e) => e.type === t).reduce((acc, e) => acc + (e.value ?? 0), 0);

  const views = count(EVENT_TYPES.QUIZ_VIEW);
  const starts = count(EVENT_TYPES.QUIZ_START);
  const completions = count(EVENT_TYPES.COMPLETE);
  const leads = count(EVENT_TYPES.LEAD_CAPTURE);
  const revenue = sumValue(EVENT_TYPES.ADD_TO_CART);

  // Per-variant breakdown (A/B testing).
  const variantKeys = Array.from(
    new Set(events.map((e) => e.variantKey).filter((v): v is string => Boolean(v)))
  ).sort();

  const variants: VariantStats[] = variantKeys.map((vk) => {
    const ve = events.filter((e) => e.variantKey === vk);
    const vViews = ve.filter((e) => e.type === EVENT_TYPES.QUIZ_VIEW).length;
    const vStarts = ve.filter((e) => e.type === EVENT_TYPES.QUIZ_START).length;
    const vComp = ve.filter((e) => e.type === EVENT_TYPES.COMPLETE).length;
    const vLeads = ve.filter((e) => e.type === EVENT_TYPES.LEAD_CAPTURE).length;
    const vRev = ve
      .filter((e) => e.type === EVENT_TYPES.ADD_TO_CART)
      .reduce((acc, e) => acc + (e.value ?? 0), 0);
    return {
      variantKey: vk,
      views: vViews,
      starts: vStarts,
      completions: vComp,
      leads: vLeads,
      revenue: vRev,
      completionRate: vStarts ? vComp / vStarts : 0,
      leadRate: vStarts ? vLeads / vStarts : 0,
    };
  });

  // Daily time series.
  const dayMap = new Map<string, { starts: number; completions: number }>();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    dayMap.set(d.toISOString().slice(0, 10), { starts: 0, completions: 0 });
  }
  for (const e of events) {
    const key = e.createdAt.toISOString().slice(0, 10);
    const bucket = dayMap.get(key);
    if (!bucket) continue;
    if (e.type === EVENT_TYPES.QUIZ_START) bucket.starts++;
    if (e.type === EVENT_TYPES.COMPLETE) bucket.completions++;
  }
  const daily = Array.from(dayMap.entries()).map(([date, v]) => ({ date, ...v }));

  // Top answers from the question_answer payloads.
  const answerEvents = await prisma.event.findMany({
    where: {
      shopId,
      quizId: { in: quizIds },
      type: EVENT_TYPES.QUESTION_ANSWER,
      createdAt: { gte: since },
    },
    select: { payload: true },
  });
  const answerCounts = new Map<string, { q: string; o: string; n: number }>();
  for (const ev of answerEvents) {
    const p = (ev.payload ?? {}) as { questionTitle?: string; optionLabel?: string };
    if (!p.questionTitle || !p.optionLabel) continue;
    const k = `${p.questionTitle}::${p.optionLabel}`;
    const cur = answerCounts.get(k) ?? { q: p.questionTitle, o: p.optionLabel, n: 0 };
    cur.n++;
    answerCounts.set(k, cur);
  }
  const topAnswers = Array.from(answerCounts.values())
    .sort((a, b) => b.n - a.n)
    .slice(0, 10)
    .map((x) => ({ questionTitle: x.q, optionLabel: x.o, count: x.n }));

  const funnel: FunnelStep[] = FUNNEL_ORDER.map((f) => ({
    type: f.type,
    label: f.label,
    count: count(f.type),
  }));

  return {
    totals: {
      views,
      starts,
      completions,
      leads,
      revenue,
      completionRate: starts ? completions / starts : 0,
      leadRate: starts ? leads / starts : 0,
    },
    funnel,
    variants,
    daily,
    topAnswers,
  };
}
