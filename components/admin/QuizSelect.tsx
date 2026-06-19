"use client";

import { useRouter, useSearchParams } from "next/navigation";

export default function QuizSelect({
  quizzes,
}: {
  quizzes: { id: string; title: string }[];
}) {
  const router = useRouter();
  const params = useSearchParams();
  const current = params.get("quiz") ?? "all";

  return (
    <select
      value={current}
      onChange={(e) => {
        const v = e.target.value;
        router.push(v === "all" ? "/admin/analytics" : `/admin/analytics?quiz=${v}`);
      }}
      className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand focus:outline-none"
    >
      <option value="all">All quizzes</option>
      {quizzes.map((q) => (
        <option key={q.id} value={q.id}>
          {q.title}
        </option>
      ))}
    </select>
  );
}
