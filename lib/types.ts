// Shared types + config shapes for the JSON blobs stored on Quiz.settings/theme.

export const EVENT_TYPES = {
  QUIZ_VIEW: "quiz_view",
  QUIZ_START: "quiz_start",
  QUESTION_VIEW: "question_view",
  QUESTION_ANSWER: "question_answer",
  LEAD_CAPTURE: "lead_capture",
  RESULTS_VIEW: "results_view",
  RECOMMENDATION_CLICK: "recommendation_click",
  ADD_TO_CART: "add_to_cart",
  COMPLETE: "complete",
} as const;

export type EventType = (typeof EVENT_TYPES)[keyof typeof EVENT_TYPES];

export type CaptureField = "email" | "phone" | "firstName";

export interface QuizSettings {
  startScreen: {
    enabled: boolean;
    headline: string;
    subtext: string;
    buttonText: string;
    imageUrl?: string;
  };
  capture: {
    enabled: boolean;
    position: "before_results" | "after_results";
    fields: CaptureField[];
    required: boolean;
    skippable: boolean;
    headline: string;
    subtext: string;
    consentText: string;
    buttonText: string;
  };
  results: {
    count: number;
    headline: string;
    subtext: string;
    ctaText: string;
    showPrice: boolean;
    showAddToCart: boolean;
    layout: "grid" | "list";
  };
  /** Optional per-quiz Klaviyo list override. */
  klaviyoListId?: string;
}

export interface QuizTheme {
  primaryColor: string;
  backgroundColor: string;
  textColor: string;
  buttonTextColor: string;
  fontFamily: string;
  cornerRadius: number;
  logoUrl?: string;
  progressBar: boolean;
}

export interface AnswerEntry {
  questionId: string;
  optionIds: string[];
  text?: string;
}

export interface ScoredProduct {
  productId: string;
  shopifyId: string;
  score: number;
  matchedTags: string[];
}

export const DEFAULT_SETTINGS: QuizSettings = {
  startScreen: {
    enabled: true,
    headline: "Find your perfect match",
    subtext: "Answer a few quick questions and we'll recommend products made for you.",
    buttonText: "Take the quiz",
  },
  capture: {
    enabled: true,
    position: "before_results",
    fields: ["email"],
    required: false,
    skippable: true,
    headline: "Want your results?",
    subtext: "Drop your email and we'll send your personalized recommendations.",
    consentText: "I agree to receive marketing emails. Unsubscribe anytime.",
    buttonText: "Show my results",
  },
  results: {
    count: 3,
    headline: "Your personalized picks",
    subtext: "Based on your answers, here's what we recommend.",
    ctaText: "Add to cart",
    showPrice: true,
    showAddToCart: true,
    layout: "grid",
  },
};

export const DEFAULT_THEME: QuizTheme = {
  primaryColor: "#5b3df5",
  backgroundColor: "#ffffff",
  textColor: "#101828",
  buttonTextColor: "#ffffff",
  fontFamily:
    "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  cornerRadius: 12,
  progressBar: true,
};

/** Merge stored JSON with defaults so the player always has a complete config. */
export function withDefaultSettings(raw: unknown): QuizSettings {
  const s = (raw ?? {}) as Partial<QuizSettings>;
  return {
    startScreen: { ...DEFAULT_SETTINGS.startScreen, ...(s.startScreen ?? {}) },
    capture: { ...DEFAULT_SETTINGS.capture, ...(s.capture ?? {}) },
    results: { ...DEFAULT_SETTINGS.results, ...(s.results ?? {}) },
    klaviyoListId: s.klaviyoListId,
  };
}

export function withDefaultTheme(raw: unknown): QuizTheme {
  const t = (raw ?? {}) as Partial<QuizTheme>;
  return { ...DEFAULT_THEME, ...t };
}
