import { prisma } from "@/lib/prisma";
import { getCurrentShop } from "@/lib/session";
import QuizList from "@/components/admin/QuizList";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const shop = (await getCurrentShop())!; // layout guarantees a shop

  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const [quizzes, sessions30, completed30, leads30, productCount] = await Promise.all([
    prisma.quiz.findMany({
      where: { shopId: shop.id },
      orderBy: { updatedAt: "desc" },
      include: { _count: { select: { questions: true, sessions: true } } },
    }),
    prisma.quizSession.count({ where: { shopId: shop.id, startedAt: { gte: since } } }),
    prisma.quizSession.count({
      where: { shopId: shop.id, status: "COMPLETED", startedAt: { gte: since } },
    }),
    prisma.lead.count({ where: { shopId: shop.id, createdAt: { gte: since } } }),
    prisma.product.count({ where: { shopId: shop.id } }),
  ]);

  const completionRate = sessions30 ? Math.round((completed30 / sessions30) * 100) : 0;
  const published = quizzes.filter((q) => q.status === "PUBLISHED").length;

  const stats = [
    { label: "Published quizzes", value: published },
    { label: "Sessions (30d)", value: sessions30 },
    { label: "Completion rate", value: `${completionRate}%` },
    { label: "Leads captured (30d)", value: leads30 },
  ];

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Quizzes</h1>
          <p className="text-sm text-gray-500">{productCount} products synced</p>
        </div>
      </div>

      <div className="mb-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-gray-200 bg-white p-4 shadow-card">
            <p className="text-2xl font-bold text-gray-900">{s.value}</p>
            <p className="mt-1 text-xs text-gray-500">{s.label}</p>
          </div>
        ))}
      </div>

      <QuizList
        appUrl={process.env.APP_URL ?? ""}
        shopDomain={shop.domain}
        quizzes={quizzes.map((q) => ({
          id: q.id,
          title: q.title,
          handle: q.handle,
          status: q.status,
          experimentGroup: q.experimentGroup,
          variantKey: q.variantKey,
          questionCount: q._count.questions,
          sessionCount: q._count.sessions,
        }))}
      />
    </div>
  );
}
