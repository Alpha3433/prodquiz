import { PrismaClient, type Prisma } from "@prisma/client";
import { recommend, type EngineProduct } from "../lib/recommendation";
import { DEFAULT_SETTINGS, DEFAULT_THEME, EVENT_TYPES } from "../lib/types";

const prisma = new PrismaClient();

const DEMO_DOMAIN = "demo-shop.myshopify.com";

// ---------------------------------------------------------------------------
// Demo catalog (skincare). Tags drive the recommendation engine.
// ---------------------------------------------------------------------------
const PRODUCTS: { title: string; price: number; tags: string[] }[] = [
  { title: "Gentle Foaming Cleanser", price: 18, tags: ["cleanser", "oily", "combination", "acne"] },
  { title: "Hydrating Cream Cleanser", price: 20, tags: ["cleanser", "dry", "sensitive"] },
  { title: "Vitamin C Brightening Serum", price: 42, tags: ["serum", "dullness", "aging", "normal"] },
  { title: "Niacinamide Oil-Control Serum", price: 28, tags: ["serum", "oily", "acne", "combination"] },
  { title: "Hyaluronic Acid Serum", price: 32, tags: ["serum", "dry", "dryness", "sensitive"] },
  { title: "Retinol Renewal Serum", price: 48, tags: ["serum", "aging", "normal"] },
  { title: "Daily Gel Moisturizer", price: 26, tags: ["moisturizer", "oily", "combination"] },
  { title: "Rich Repair Moisturizer", price: 34, tags: ["moisturizer", "dry", "dryness", "aging"] },
  { title: "Soothing Redness Relief Cream", price: 30, tags: ["moisturizer", "sensitive", "redness"] },
  { title: "Mineral SPF 50", price: 24, tags: ["spf", "sensitive", "normal", "aging"] },
  { title: "Overnight Hydration Mask", price: 38, tags: ["mask", "dry", "dryness"] },
  { title: "Brightening Eye Cream", price: 36, tags: ["eye-cream", "aging", "dullness"] },
  { title: "Balancing Toner", price: 22, tags: ["toner", "oily", "combination", "acne"] },
  { title: "Clay Detox Mask", price: 29, tags: ["mask", "oily", "acne"] },
];

// Question/option tree (shared by both A/B variants).
function questionTree(): Prisma.QuestionCreateWithoutQuizInput[] {
  const o = (label: string, weights: Record<string, number>, order: number) => ({
    order,
    label,
    weights: weights as object,
  });
  return [
    {
      order: 0,
      type: "SINGLE",
      title: "What's your skin type?",
      subtitle: "This helps us match the right textures and formulas.",
      options: {
        create: [
          o("Oily", { oily: 30, cleanser: 5 }, 0),
          o("Dry", { dry: 30, dryness: 10 }, 1),
          o("Combination", { combination: 30 }, 2),
          o("Sensitive", { sensitive: 30, redness: 10 }, 3),
        ],
      },
    },
    {
      order: 1,
      type: "SINGLE",
      title: "What's your #1 skin concern?",
      options: {
        create: [
          o("Breakouts & acne", { acne: 30, serum: 10 }, 0),
          o("Fine lines & aging", { aging: 30, "eye-cream": 10 }, 1),
          o("Dryness & dullness", { dryness: 20, dullness: 20, moisturizer: 10 }, 2),
          o("Redness & sensitivity", { redness: 30, sensitive: 10 }, 3),
        ],
      },
    },
    {
      order: 2,
      type: "SINGLE",
      title: "How involved is your ideal routine?",
      options: {
        create: [
          o("Keep it minimal", { cleanser: 10, moisturizer: 10, spf: 10 }, 0),
          o("A few key steps", { serum: 12, toner: 6 }, 1),
          o("The full ritual", { mask: 15, "eye-cream": 10, serum: 10 }, 2),
        ],
      },
    },
    {
      order: 3,
      type: "MULTI",
      title: "Which textures do you love?",
      subtitle: "Pick all that apply.",
      required: false,
      options: {
        create: [
          o("Lightweight gel", { serum: 10, moisturizer: 5 }, 0),
          o("Rich cream", { moisturizer: 15, dry: 5 }, 1),
          o("Foaming", { cleanser: 12 }, 2),
          o("Nourishing oil", { dry: 8, dryness: 8 }, 3),
        ],
      },
    },
  ];
}

async function main() {
  console.log("Seeding demo data…");

  // Fresh start (cascades to all child records).
  await prisma.shop.deleteMany({ where: { domain: DEMO_DOMAIN } });

  const shop = await prisma.shop.create({
    data: {
      domain: DEMO_DOMAIN,
      name: "Demo Skincare Co.",
      klaviyoListId: process.env.KLAVIYO_LIST_ID || null,
      klaviyoApiKey: process.env.KLAVIYO_API_KEY || null,
    },
  });

  await prisma.product.createMany({
    data: PRODUCTS.map((p, i) => ({
      shopId: shop.id,
      shopifyId: `demo-${i + 1}`,
      title: p.title,
      handle: p.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
      imageUrl: `https://picsum.photos/seed/skin${i + 1}/600/600`,
      price: p.price,
      url: `https://${DEMO_DOMAIN}/products/${p.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      tags: p.tags,
      available: true,
    })),
  });

  const experimentGroup = "exp_demo";

  const quizA = await prisma.quiz.create({
    data: {
      shopId: shop.id,
      title: "Find your skincare routine",
      handle: "find-your-skincare-routine",
      description: "A personalized skincare quiz.",
      status: "PUBLISHED",
      settings: DEFAULT_SETTINGS as unknown as object,
      theme: DEFAULT_THEME as unknown as object,
      experimentGroup,
      variantKey: "A",
      trafficWeight: 50,
      questions: { create: questionTree() },
    },
  });

  // Variant B: same questions, different start copy + accent — a real A/B test.
  const variantBSettings = {
    ...DEFAULT_SETTINGS,
    startScreen: {
      ...DEFAULT_SETTINGS.startScreen,
      headline: "Build your perfect skincare routine in 60 seconds",
      buttonText: "Start now",
    },
  };
  const quizB = await prisma.quiz.create({
    data: {
      shopId: shop.id,
      title: "Find your skincare routine — Variant B",
      handle: "find-your-skincare-routine-variant-b",
      status: "PUBLISHED",
      settings: variantBSettings as unknown as object,
      theme: { ...DEFAULT_THEME, primaryColor: "#0ea5e9" } as unknown as object,
      experimentGroup,
      variantKey: "B",
      trafficWeight: 50,
      questions: { create: questionTree() },
    },
  });

  const products = await prisma.product.findMany({ where: { shopId: shop.id } });
  const engineProducts: EngineProduct[] = products.map((p) => ({
    id: p.id,
    shopifyId: p.shopifyId,
    tags: p.tags,
    available: p.available,
    title: p.title,
  }));

  await simulateTraffic(shop.id, quizA.id, "A", engineProducts, products, 38);
  await simulateTraffic(shop.id, quizB.id, "B", engineProducts, products, 34);

  console.log("✓ Seed complete.");
  console.log(`  Store:   ${DEMO_DOMAIN}`);
  console.log(`  Quiz:    /quiz/find-your-skincare-routine`);
  console.log(`  Admin:   /admin`);
}

// Generate realistic sessions + funnel events + leads over the last 30 days.
async function simulateTraffic(
  shopId: string,
  quizId: string,
  variantKey: string,
  engineProducts: EngineProduct[],
  products: { id: string; shopifyId: string; price: number | null }[],
  sessions: number
) {
  const quiz = await prisma.quiz.findUnique({
    where: { id: quizId },
    include: { questions: { include: { options: true } } },
  });
  if (!quiz) return;

  const engineQuestions = quiz.questions.map((q) => ({
    id: q.id,
    options: q.options.map((o) => ({
      id: o.id,
      weights: (o.weights ?? {}) as Record<string, number>,
      productIds: o.productIds,
      collectionHandles: o.collectionHandles,
    })),
  }));

  for (let i = 0; i < sessions; i++) {
    const daysAgo = Math.floor(Math.random() * 30);
    const base = new Date(Date.now() - daysAgo * 86400000 - Math.floor(Math.random() * 86400000));
    const at = (offsetSec: number) => new Date(base.getTime() + offsetSec * 1000);

    const session = await prisma.quizSession.create({
      data: { shopId, quizId, variantKey, startedAt: base, status: "IN_PROGRESS" },
    });

    const ev = (type: string, createdAt: Date, payload?: object, value?: number) =>
      prisma.event.create({
        data: { shopId, quizId, sessionId: session.id, variantKey, type, payload, value, createdAt },
      });

    await ev(EVENT_TYPES.QUIZ_VIEW, base);

    if (Math.random() > 0.15) {
      await ev(EVENT_TYPES.QUIZ_START, at(3));

      const answers: { questionId: string; optionIds: string[] }[] = [];
      let t = 5;
      for (const q of quiz.questions) {
        if (q.type !== "SINGLE" && q.type !== "MULTI") continue;
        const pick = q.options[Math.floor(Math.random() * q.options.length)];
        if (!pick) continue;
        answers.push({ questionId: q.id, optionIds: [pick.id] });
        await ev(EVENT_TYPES.QUESTION_ANSWER, at(t), {
          questionTitle: q.title,
          optionLabel: pick.label,
        });
        t += 4;
      }

      // ~30% capture a lead
      if (Math.random() < 0.3) {
        await prisma.lead.create({
          data: {
            shopId,
            quizId,
            sessionId: session.id,
            email: `shopper${i}@example.com`,
            marketingConsent: true,
            syncedToKlaviyo: false,
            data: {},
            createdAt: at(t),
          },
        });
        await ev(EVENT_TYPES.LEAD_CAPTURE, at(t));
        t += 2;
      }

      // ~70% complete and view results
      if (Math.random() < 0.7) {
        const ranked = recommend(engineQuestions, answers, engineProducts, 3);
        await prisma.quizSession.update({
          where: { id: session.id },
          data: {
            status: "COMPLETED",
            completedAt: at(t),
            answers: answers as unknown as object,
            recommendedProductIds: ranked.map((r) => r.productId),
          },
        });
        await ev(EVENT_TYPES.COMPLETE, at(t));
        await ev(EVENT_TYPES.RESULTS_VIEW, at(t + 1));

        // ~45% click through / add to cart
        if (ranked[0] && Math.random() < 0.45) {
          const prod = products.find((p) => p.id === ranked[0].productId);
          await ev(EVENT_TYPES.RECOMMENDATION_CLICK, at(t + 5), { productId: ranked[0].productId });
          await ev(EVENT_TYPES.ADD_TO_CART, at(t + 6), { productId: ranked[0].productId }, prod?.price ?? 0);
        }
      } else {
        await prisma.quizSession.update({ where: { id: session.id }, data: { status: "ABANDONED" } });
      }
    }
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
