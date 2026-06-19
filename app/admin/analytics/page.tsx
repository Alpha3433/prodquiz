import { prisma } from "@/lib/prisma";
import { getCurrentShop } from "@/lib/session";
import { getQuizAnalytics } from "@/lib/analytics";
import QuizSelect from "@/components/admin/QuizSelect";

export const dynamic = "force-dynamic";

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: { quiz?: string };
}) {
  const shop = (await getCurrentShop())!;

  const quizzes = await prisma.quiz.findMany({
    where: { shopId: shop.id },
    orderBy: { updatedAt: "desc" },
  });
  const primaryQuizzes = quizzes.filter((q) => !q.experimentGroup || q.variantKey === "A");

  // Resolve which quiz ids to aggregate over.
  let quizIds: string[];
  const selected = searchParams.quiz ? quizzes.find((q) => q.id === searchParams.quiz) : null;
  if (selected) {
    quizIds = selected.experimentGroup
      ? quizzes.filter((q) => q.experimentGroup === selected.experimentGroup).map((q) => q.id)
      : [selected.id];
  } else {
    quizIds = quizzes.map((q) => q.id);
  }

  const a = await getQuizAnalytics(shop.id, quizIds, 30);
  const maxFunnel = Math.max(1, ...a.funnel.map((f) => f.count));
  const maxDaily = Math.max(1, ...a.daily.map((d) => d.starts));

  const cards = [
    { label: "Views", value: a.totals.views },
    { label: "Starts", value: a.totals.starts },
    { label: "Completions", value: a.totals.completions },
    { label: "Completion rate", value: pct(a.totals.completionRate) },
    { label: "Leads", value: a.totals.leads },
    { label: "Revenue (attr.)", value: `$${a.totals.revenue.toFixed(0)}` },
  ];

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Analytics</h1>
          <p className="text-sm text-gray-500">Last 30 days</p>
        </div>
        <QuizSelect quizzes={primaryQuizzes.map((q) => ({ id: q.id, title: q.title }))} />
      </div>

      <div className="mb-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl border border-gray-200 bg-white p-4 shadow-card">
            <p className="text-2xl font-bold text-gray-900">{c.value}</p>
            <p className="mt-1 text-xs text-gray-500">{c.label}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Funnel */}
        <Panel title="Conversion funnel">
          <div className="space-y-3">
            {a.funnel.map((f) => (
              <div key={f.type}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="text-gray-600">{f.label}</span>
                  <span className="font-semibold text-gray-900">{f.count}</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-gray-100">
                  <div
                    className="h-full rounded-full bg-brand"
                    style={{ width: `${(f.count / maxFunnel) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Panel>

        {/* Daily starts */}
        <Panel title="Daily starts">
          <div className="flex h-40 items-end gap-1">
            {a.daily.map((d) => (
              <div key={d.date} className="group relative flex-1" title={`${d.date}: ${d.starts}`}>
                <div
                  className="w-full rounded-t bg-brand-300 transition group-hover:bg-brand"
                  style={{ height: `${(d.starts / maxDaily) * 100}%`, minHeight: d.starts ? 2 : 0 }}
                />
              </div>
            ))}
          </div>
        </Panel>

        {/* A/B variants */}
        {a.variants.length > 0 && (
          <Panel title="A/B test variants">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-gray-400">
                <tr>
                  <th className="py-1">Variant</th>
                  <th className="py-1">Starts</th>
                  <th className="py-1">Compl.</th>
                  <th className="py-1">Rate</th>
                  <th className="py-1">Leads</th>
                  <th className="py-1">Rev.</th>
                </tr>
              </thead>
              <tbody>
                {a.variants.map((v) => (
                  <tr key={v.variantKey} className="border-t border-gray-100">
                    <td className="py-2 font-semibold">{v.variantKey}</td>
                    <td className="py-2">{v.starts}</td>
                    <td className="py-2">{v.completions}</td>
                    <td className="py-2">{pct(v.completionRate)}</td>
                    <td className="py-2">{v.leads}</td>
                    <td className="py-2">${v.revenue.toFixed(0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        )}

        {/* Top answers */}
        <Panel title="Most popular answers">
          {a.topAnswers.length === 0 ? (
            <p className="text-sm text-gray-400">No answer data yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {a.topAnswers.map((t, i) => (
                <li key={i} className="flex items-center justify-between">
                  <span className="text-gray-700">
                    <span className="text-gray-400">{t.questionTitle}: </span>
                    {t.optionLabel}
                  </span>
                  <span className="font-semibold text-gray-900">{t.count}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-card">
      <h2 className="mb-4 text-sm font-semibold text-gray-700">{title}</h2>
      {children}
    </div>
  );
}

function pct(x: number): string {
  return `${Math.round(x * 100)}%`;
}
