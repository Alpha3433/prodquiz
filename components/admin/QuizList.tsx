"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState } from "react";

interface QuizRow {
  id: string;
  title: string;
  handle: string;
  status: string;
  experimentGroup: string | null;
  variantKey: string;
  questionCount: number;
  sessionCount: number;
}

export default function QuizList({
  quizzes,
  appUrl,
  shopDomain,
}: {
  quizzes: QuizRow[];
  appUrl: string;
  shopDomain: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [embedFor, setEmbedFor] = useState<QuizRow | null>(null);
  const [showImport, setShowImport] = useState(false);

  async function createQuiz() {
    const title = window.prompt("Quiz name", "New product quiz");
    if (!title) return;
    setBusy("new");
    const res = await fetch("/api/quizzes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    });
    setBusy(null);
    if (res.ok) {
      const { quiz } = await res.json();
      router.push(`/admin/quizzes/${quiz.id}`);
    }
  }

  async function action(id: string, path: string, method = "POST", body?: unknown) {
    setBusy(id);
    await fetch(`/api/quizzes/${id}${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    setBusy(null);
    router.refresh();
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this quiz? This cannot be undone.")) return;
    await action(id, "", "DELETE");
  }

  // Only show the primary (variant A / standalone) quiz of each experiment group.
  const visible = quizzes.filter((q) => !q.experimentGroup || q.variantKey === "A");
  const variantCount = (g: string | null) =>
    g ? quizzes.filter((q) => q.experimentGroup === g).length : 1;

  return (
    <div>
      <div className="mb-4 flex justify-end gap-2">
        <button
          onClick={() => setShowImport(true)}
          className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
        >
          Import
        </button>
        <button
          onClick={createQuiz}
          disabled={busy === "new"}
          className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-50"
        >
          + New quiz
        </button>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 bg-white py-16 text-center">
          <p className="text-gray-500">No quizzes yet. Create your first one.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-card">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-4 py-3 font-medium">Quiz</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Questions</th>
                <th className="px-4 py-3 font-medium">Sessions</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {visible.map((q) => (
                <tr key={q.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <Link href={`/admin/quizzes/${q.id}`} className="font-semibold text-gray-900 hover:text-brand">
                      {q.title}
                    </Link>
                    <div className="text-xs text-gray-400">
                      /{q.handle}
                      {q.experimentGroup && (
                        <span className="ml-2 rounded bg-purple-50 px-1.5 py-0.5 text-purple-700">
                          A/B · {variantCount(q.experimentGroup)} variants
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={q.status} />
                  </td>
                  <td className="px-4 py-3 text-gray-600">{q.questionCount}</td>
                  <td className="px-4 py-3 text-gray-600">{q.sessionCount}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center justify-end gap-2 text-xs">
                      <Link href={`/admin/quizzes/${q.id}`} className="font-medium text-brand hover:underline">
                        Edit
                      </Link>
                      <a
                        href={`/quiz/${q.handle}?preview=1`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-gray-500 hover:underline"
                      >
                        Preview
                      </a>
                      <button
                        onClick={() =>
                          action(q.id, "/publish", "POST", {
                            status: q.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED",
                          })
                        }
                        disabled={busy === q.id}
                        className="text-gray-500 hover:underline disabled:opacity-50"
                      >
                        {q.status === "PUBLISHED" ? "Unpublish" : "Publish"}
                      </button>
                      <button onClick={() => setEmbedFor(q)} className="text-gray-500 hover:underline">
                        Embed
                      </button>
                      <button
                        onClick={() => action(q.id, "/variant")}
                        disabled={busy === q.id}
                        className="text-gray-500 hover:underline disabled:opacity-50"
                      >
                        A/B
                      </button>
                      <button
                        onClick={() => action(q.id, "/duplicate")}
                        disabled={busy === q.id}
                        className="text-gray-500 hover:underline disabled:opacity-50"
                      >
                        Duplicate
                      </button>
                      <button onClick={() => remove(q.id)} className="text-red-500 hover:underline">
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {embedFor && (
        <EmbedModal quiz={embedFor} appUrl={appUrl} shopDomain={shopDomain} onClose={() => setEmbedFor(null)} />
      )}

      {showImport && (
        <ImportModal
          onClose={() => setShowImport(false)}
          onImported={(id) => {
            setShowImport(false);
            router.push(`/admin/quizzes/${id}`);
          }}
        />
      )}
    </div>
  );
}

function ImportModal({
  onClose,
  onImported,
}: {
  onClose: () => void;
  onImported: (quizId: string) => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function submit() {
    setErr("");
    let payload: unknown;
    try {
      payload = JSON.parse(text);
    } catch {
      setErr("That isn't valid JSON. Paste the quiz definition exactly as provided.");
      return;
    }
    setBusy(true);
    const res = await fetch("/api/quizzes/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setBusy(false);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErr(data.error || "Import failed");
      return;
    }
    onImported(data.quiz.id);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-2xl rounded-xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-bold text-gray-900">Import a quiz</h3>
        <p className="mt-1 text-sm text-gray-500">
          Paste a quiz definition (JSON). It'll be created as a draft you can edit and publish.
        </p>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder='{ "title": "My quiz", "questions": [ ... ] }'
          className="mt-4 h-64 w-full rounded-lg border border-gray-300 p-3 font-mono text-xs focus:border-brand focus:outline-none"
        />
        {err && <p className="mt-2 text-sm text-red-600">{err}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium">
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={busy || !text.trim()}
            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-50"
          >
            {busy ? "Importing…" : "Import quiz"}
          </button>
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    PUBLISHED: "bg-green-50 text-green-700",
    DRAFT: "bg-gray-100 text-gray-600",
    ARCHIVED: "bg-gray-100 text-gray-400",
  };
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${map[status] ?? map.DRAFT}`}>
      {status.toLowerCase()}
    </span>
  );
}

function EmbedModal({
  quiz,
  appUrl,
  shopDomain,
  onClose,
}: {
  quiz: QuizRow;
  appUrl: string;
  shopDomain: string;
  onClose: () => void;
}) {
  const base = appUrl || (typeof window !== "undefined" ? window.location.origin : "");
  const inline = `<div id="prodquiz"></div>
<script src="${base}/widget.js"
  data-quiz="${quiz.handle}"
  data-shop="${shopDomain}"
  data-mode="inline"
  data-target="#prodquiz"></script>`;
  const popup = `<script src="${base}/widget.js"
  data-quiz="${quiz.handle}"
  data-shop="${shopDomain}"
  data-mode="popup"
  data-button-text="Take the quiz"></script>`;

  const [copied, setCopied] = useState("");
  function copy(text: string, key: string) {
    navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(""), 1500);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-2xl rounded-xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-bold text-gray-900">Embed “{quiz.title}”</h3>
        <p className="mt-1 text-sm text-gray-500">
          Paste into your Shopify theme (Online Store → Themes → Edit code, or a Custom Liquid section).
        </p>

        {[
          { key: "inline", label: "Inline (embed in a page/section)", code: inline },
          { key: "popup", label: "Popup (floating launcher button)", code: popup },
        ].map((s) => (
          <div key={s.key} className="mt-4">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">{s.label}</span>
              <button onClick={() => copy(s.code, s.key)} className="text-xs font-medium text-brand hover:underline">
                {copied === s.key ? "Copied!" : "Copy"}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-lg bg-gray-900 p-3 text-xs text-gray-100">{s.code}</pre>
          </div>
        ))}

        <div className="mt-6 text-right">
          <button onClick={onClose} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
