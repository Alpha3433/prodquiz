import type { Option, Product, Question, Quiz } from "@prisma/client";
import { withDefaultSettings, withDefaultTheme } from "./types";

type QuizWithQuestions = Quiz & {
  questions: (Question & { options: Option[] })[];
};

/**
 * Shape sent to the quiz player. Recommendation weights are intentionally
 * omitted — the client never needs them and they shouldn't leak.
 */
export function toPlayerQuiz(quiz: QuizWithQuestions) {
  return {
    id: quiz.id,
    title: quiz.title,
    handle: quiz.handle,
    settings: withDefaultSettings(quiz.settings),
    theme: withDefaultTheme(quiz.theme),
    questions: quiz.questions
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((q) => ({
        id: q.id,
        type: q.type,
        title: q.title,
        subtitle: q.subtitle,
        imageUrl: q.imageUrl,
        required: q.required,
        settings: q.settings,
        options: q.options
          .slice()
          .sort((a, b) => a.order - b.order)
          .map((o) => ({
            id: o.id,
            label: o.label,
            value: o.value,
            imageUrl: o.imageUrl,
          })),
      })),
  };
}

export type PlayerQuiz = ReturnType<typeof toPlayerQuiz>;

export function serializeProduct(p: Product) {
  return {
    id: p.id,
    shopifyId: p.shopifyId,
    title: p.title,
    handle: p.handle,
    imageUrl: p.imageUrl,
    price: p.price,
    url: p.url,
    productType: p.productType,
    vendor: p.vendor,
  };
}
