"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useCallback, useState } from "react";
import type { QuizSettings, QuizTheme } from "@/lib/types";

interface WeightRow {
  tag: string;
  value: number;
}
interface EditableOption {
  label: string;
  value: string;
  imageUrl: string;
  weights: WeightRow[];
  productIds: string[];
  collectionHandles: string[];
}
interface EditableQuestion {
  type: "SINGLE" | "MULTI" | "EMAIL" | "PHONE" | "TEXT" | "CONTENT" | "LOADING";
  title: string;
  subtitle: string;
  imageUrl: string;
  required: boolean;
  settings: Record<string, unknown>;
  options: EditableOption[];
}
interface InitialQuiz {
  id: string;
  title: string;
  handle: string;
  description: string;
  status: string;
  settings: QuizSettings;
  theme: QuizTheme;
  questions: EditableQuestion[];
}

type Tab = "questions" | "capture" | "results" | "theme";

export default function QuizBuilder({
  initial,
  availableTags,
  products,
}: {
  initial: InitialQuiz;
  availableTags: string[];
  products: { id: string; title: string }[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("questions");
  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description);
  const [settings, setSettings] = useState<QuizSettings>(initial.settings);
  const [theme, setTheme] = useState<QuizTheme>(initial.theme);
  const [questions, setQuestions] = useState<EditableQuestion[]>(initial.questions);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [previewKey, setPreviewKey] = useState(0);

  const patchSettings = (p: Partial<QuizSettings>) => setSettings((s) => ({ ...s, ...p }));
  const patchTheme = (p: Partial<QuizTheme>) => setTheme((t) => ({ ...t, ...p }));

  const updateQuestion = (qi: number, patch: Partial<EditableQuestion>) =>
    setQuestions((qs) => qs.map((q, i) => (i === qi ? { ...q, ...patch } : q)));

  const updateOption = (qi: number, oi: number, patch: Partial<EditableOption>) =>
    setQuestions((qs) =>
      qs.map((q, i) =>
        i === qi ? { ...q, options: q.options.map((o, j) => (j === oi ? { ...o, ...patch } : o)) } : q
      )
    );

  function addQuestion() {
    setQuestions((qs) => [
      ...qs,
      {
        type: "SINGLE",
        title: "New question",
        subtitle: "",
        imageUrl: "",
        required: true,
        settings: {},
        options: [
          { label: "Option A", value: "", imageUrl: "", weights: [], productIds: [], collectionHandles: [] },
          { label: "Option B", value: "", imageUrl: "", weights: [], productIds: [], collectionHandles: [] },
        ],
      },
    ]);
  }
  function removeQuestion(qi: number) {
    setQuestions((qs) => qs.filter((_, i) => i !== qi));
  }
  function moveQuestion(qi: number, dir: -1 | 1) {
    setQuestions((qs) => {
      const next = [...qs];
      const target = qi + dir;
      if (target < 0 || target >= next.length) return qs;
      [next[qi], next[target]] = [next[target], next[qi]];
      return next;
    });
  }
  function addOption(qi: number) {
    setQuestions((qs) =>
      qs.map((q, i) =>
        i === qi
          ? {
              ...q,
              options: [
                ...q.options,
                { label: `Option ${q.options.length + 1}`, value: "", imageUrl: "", weights: [], productIds: [], collectionHandles: [] },
              ],
            }
          : q
      )
    );
  }
  function removeOption(qi: number, oi: number) {
    setQuestions((qs) =>
      qs.map((q, i) => (i === qi ? { ...q, options: q.options.filter((_, j) => j !== oi) } : q))
    );
  }

  const save = useCallback(async () => {
    setSaving(true);
    setSaved(false);
    const payload = {
      title,
      description,
      settings,
      theme,
      questions: questions.map((q) => ({
        type: q.type,
        title: q.title,
        subtitle: q.subtitle || null,
        imageUrl: q.imageUrl || null,
        required: q.required,
        settings: q.settings,
        options: q.options.map((o) => ({
          label: o.label,
          value: o.value || null,
          imageUrl: o.imageUrl || null,
          weights: Object.fromEntries(
            o.weights.filter((w) => w.tag.trim()).map((w) => [w.tag.trim(), Number(w.value) || 0])
          ),
          productIds: o.productIds,
          collectionHandles: o.collectionHandles,
        })),
      })),
    };
    const res = await fetch(`/api/quizzes/${initial.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setSaving(false);
    if (res.ok) {
      setSaved(true);
      setPreviewKey((k) => k + 1);
      router.refresh();
      setTimeout(() => setSaved(false), 2000);
    }
  }, [title, description, settings, theme, questions, initial.id, router]);

  const tabs: { key: Tab; label: string }[] = [
    { key: "questions", label: "Questions" },
    { key: "capture", label: "Capture" },
    { key: "results", label: "Results" },
    { key: "theme", label: "Design" },
  ];

  return (
    <div>
      {/* header */}
      <div className="mb-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/admin" className="text-sm text-gray-400 hover:text-gray-600">
            ← Quizzes
          </Link>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="rounded-lg border border-transparent px-2 py-1 text-2xl font-bold text-gray-900 hover:border-gray-200 focus:border-brand focus:outline-none"
          />
          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-500">/{initial.handle}</span>
        </div>
        <div className="flex items-center gap-3">
          {saved && <span className="text-sm text-green-600">Saved ✓</span>}
          <a
            href={`/quiz/${initial.handle}?preview=1`}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Open preview
          </a>
          <button
            onClick={save}
            disabled={saving}
            className="rounded-lg bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_380px]">
        {/* editor */}
        <div>
          <div className="mb-4 flex gap-1 rounded-lg border border-gray-200 bg-white p-1">
            {tabs.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition ${
                  tab === t.key ? "bg-brand text-white" : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === "questions" && (
            <div className="space-y-4">
              {questions.map((q, qi) => (
                <QuestionCard
                  key={qi}
                  q={q}
                  qi={qi}
                  total={questions.length}
                  availableTags={availableTags}
                  products={products}
                  onChange={(patch) => updateQuestion(qi, patch)}
                  onChangeOption={(oi, patch) => updateOption(qi, oi, patch)}
                  onAddOption={() => addOption(qi)}
                  onRemoveOption={(oi) => removeOption(qi, oi)}
                  onRemove={() => removeQuestion(qi)}
                  onMove={(dir) => moveQuestion(qi, dir)}
                />
              ))}
              <button
                onClick={addQuestion}
                className="w-full rounded-xl border-2 border-dashed border-gray-300 py-4 text-sm font-medium text-gray-500 hover:border-brand hover:text-brand"
              >
                + Add question
              </button>
            </div>
          )}

          {tab === "capture" && <CaptureTab settings={settings} patch={patchSettings} />}
          {tab === "results" && <ResultsTab settings={settings} patch={patchSettings} />}
          {tab === "theme" && <ThemeTab theme={theme} patchTheme={patchTheme} settings={settings} patch={patchSettings} />}
        </div>

        {/* live preview */}
        <div className="hidden lg:block">
          <div className="sticky top-6">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">Live preview</p>
            <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-card">
              <iframe
                key={previewKey}
                src={`/quiz/${initial.handle}?preview=1`}
                className="h-[600px] w-full"
                title="Quiz preview"
              />
            </div>
            <p className="mt-2 text-xs text-gray-400">Save to refresh the preview.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-gray-600">{label}</span>
      {children}
    </label>
  );
}
const inputCls =
  "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand focus:outline-none";

function QuestionCard({
  q,
  qi,
  total,
  availableTags,
  products,
  onChange,
  onChangeOption,
  onAddOption,
  onRemoveOption,
  onRemove,
  onMove,
}: {
  q: EditableQuestion;
  qi: number;
  total: number;
  availableTags: string[];
  products: { id: string; title: string }[];
  onChange: (patch: Partial<EditableQuestion>) => void;
  onChangeOption: (oi: number, patch: Partial<EditableOption>) => void;
  onAddOption: () => void;
  onRemoveOption: (oi: number) => void;
  onRemove: () => void;
  onMove: (dir: -1 | 1) => void;
}) {
  const [open, setOpen] = useState(true);
  const isChoice = q.type === "SINGLE" || q.type === "MULTI";

  return (
    <div className="rounded-xl border border-gray-200 bg-white shadow-card">
      <div className="flex items-center gap-2 border-b border-gray-100 px-4 py-3">
        <span className="flex h-6 w-6 items-center justify-center rounded bg-gray-100 text-xs font-semibold text-gray-500">
          {qi + 1}
        </span>
        <input
          value={q.title}
          onChange={(e) => onChange({ title: e.target.value })}
          className="flex-1 rounded border border-transparent px-1 py-0.5 text-sm font-semibold hover:border-gray-200 focus:border-brand focus:outline-none"
        />
        <button onClick={() => onMove(-1)} disabled={qi === 0} className="text-gray-400 hover:text-gray-700 disabled:opacity-30">↑</button>
        <button onClick={() => onMove(1)} disabled={qi === total - 1} className="text-gray-400 hover:text-gray-700 disabled:opacity-30">↓</button>
        <button onClick={() => setOpen((o) => !o)} className="text-gray-400 hover:text-gray-700">{open ? "▾" : "▸"}</button>
        <button onClick={onRemove} className="text-red-400 hover:text-red-600">✕</button>
      </div>

      {open && (
        <div className="space-y-4 p-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Type">
              <select value={q.type} onChange={(e) => onChange({ type: e.target.value as EditableQuestion["type"] })} className={inputCls}>
                <option value="SINGLE">Single choice</option>
                <option value="MULTI">Multiple choice</option>
                <option value="EMAIL">Email input</option>
                <option value="PHONE">Phone input</option>
                <option value="TEXT">Text input</option>
                <option value="CONTENT">Content slide</option>
                <option value="LOADING">Loading screen</option>
              </select>
            </Field>
            <Field label="Required">
              <select value={q.required ? "yes" : "no"} onChange={(e) => onChange({ required: e.target.value === "yes" })} className={inputCls}>
                <option value="yes">Required</option>
                <option value="no">Optional</option>
              </select>
            </Field>
          </div>
          <Field label="Subtitle (optional)">
            <input value={q.subtitle} onChange={(e) => onChange({ subtitle: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Image URL (optional)">
            <input value={q.imageUrl} onChange={(e) => onChange({ imageUrl: e.target.value })} className={inputCls} placeholder="https://…" />
          </Field>

          {(q.type === "CONTENT" || q.type === "LOADING") && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
              {q.type === "CONTENT"
                ? "Content slide — uses the headline + subtitle above. Rich extras (testimonial, before/after, bullets, button text) are set via Import JSON."
                : "Loading screen — uses the headline + subtitle above. Duration + the step checklist are set via Import JSON."}
            </p>
          )}

          {isChoice && (
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Answer options</p>
              {q.options.map((o, oi) => (
                <OptionEditor
                  key={oi}
                  o={o}
                  availableTags={availableTags}
                  products={products}
                  onChange={(patch) => onChangeOption(oi, patch)}
                  onRemove={() => onRemoveOption(oi)}
                />
              ))}
              <button onClick={onAddOption} className="text-sm font-medium text-brand hover:underline">
                + Add option
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function OptionEditor({
  o,
  availableTags,
  products,
  onChange,
  onRemove,
}: {
  o: EditableOption;
  availableTags: string[];
  products: { id: string; title: string }[];
  onChange: (patch: Partial<EditableOption>) => void;
  onRemove: () => void;
}) {
  const addWeight = () => onChange({ weights: [...o.weights, { tag: "", value: 10 }] });
  const updateWeight = (i: number, patch: Partial<WeightRow>) =>
    onChange({ weights: o.weights.map((w, j) => (j === i ? { ...w, ...patch } : w)) });
  const removeWeight = (i: number) => onChange({ weights: o.weights.filter((_, j) => j !== i) });

  return (
    <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
      <div className="flex items-center gap-2">
        <input
          value={o.label}
          onChange={(e) => onChange({ label: e.target.value })}
          className="flex-1 rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-brand focus:outline-none"
          placeholder="Option label"
        />
        <button onClick={onRemove} className="text-red-400 hover:text-red-600">✕</button>
      </div>

      <div className="mt-2">
        <p className="mb-1 text-[11px] font-medium text-gray-500">
          Recommendation weights — boost products carrying a tag
        </p>
        <datalist id="pq-tags">
          {availableTags.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
        {o.weights.map((w, i) => (
          <div key={i} className="mb-1 flex items-center gap-2">
            <input
              list="pq-tags"
              value={w.tag}
              onChange={(e) => updateWeight(i, { tag: e.target.value })}
              placeholder="product tag"
              className="flex-1 rounded border border-gray-300 px-2 py-1 text-xs focus:border-brand focus:outline-none"
            />
            <input
              type="number"
              value={w.value}
              onChange={(e) => updateWeight(i, { value: Number(e.target.value) })}
              className="w-20 rounded border border-gray-300 px-2 py-1 text-xs focus:border-brand focus:outline-none"
            />
            <button onClick={() => removeWeight(i)} className="text-gray-400 hover:text-red-500">✕</button>
          </div>
        ))}
        <button onClick={addWeight} className="text-xs font-medium text-brand hover:underline">
          + Add tag weight
        </button>
      </div>
    </div>
  );
}

function CaptureTab({ settings, patch }: { settings: QuizSettings; patch: (p: Partial<QuizSettings>) => void }) {
  const c = settings.capture;
  const setC = (p: Partial<QuizSettings["capture"]>) => patch({ capture: { ...c, ...p } });
  const toggleField = (f: "email" | "phone" | "firstName") =>
    setC({ fields: c.fields.includes(f) ? c.fields.filter((x) => x !== f) : [...c.fields, f] });

  return (
    <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-5 shadow-card">
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={c.enabled} onChange={(e) => setC({ enabled: e.target.checked })} />
        Capture email / SMS (zero-party data)
      </label>
      <div className="grid grid-cols-2 gap-3">
        <Field label="When to ask">
          <select value={c.position} onChange={(e) => setC({ position: e.target.value as "before_results" | "after_results" })} className={inputCls}>
            <option value="before_results">Before results (gate)</option>
            <option value="after_results">After results</option>
          </select>
        </Field>
        <Field label="Behaviour">
          <select value={c.skippable ? "skip" : "req"} onChange={(e) => setC({ skippable: e.target.value === "skip" })} className={inputCls}>
            <option value="skip">Skippable</option>
            <option value="req">Required to continue</option>
          </select>
        </Field>
      </div>
      <div>
        <span className="mb-1 block text-xs font-medium text-gray-600">Fields</span>
        <div className="flex gap-4 text-sm">
          {(["email", "phone", "firstName"] as const).map((f) => (
            <label key={f} className="flex items-center gap-1.5">
              <input type="checkbox" checked={c.fields.includes(f)} onChange={() => toggleField(f)} />
              {f === "firstName" ? "First name" : f === "phone" ? "Phone/SMS" : "Email"}
            </label>
          ))}
        </div>
      </div>
      <Field label="Headline"><input value={c.headline} onChange={(e) => setC({ headline: e.target.value })} className={inputCls} /></Field>
      <Field label="Subtext"><input value={c.subtext} onChange={(e) => setC({ subtext: e.target.value })} className={inputCls} /></Field>
      <Field label="Consent text"><input value={c.consentText} onChange={(e) => setC({ consentText: e.target.value })} className={inputCls} /></Field>
      <Field label="Button text"><input value={c.buttonText} onChange={(e) => setC({ buttonText: e.target.value })} className={inputCls} /></Field>
    </div>
  );
}

function ResultsTab({ settings, patch }: { settings: QuizSettings; patch: (p: Partial<QuizSettings>) => void }) {
  const r = settings.results;
  const setR = (p: Partial<QuizSettings["results"]>) => patch({ results: { ...r, ...p } });
  return (
    <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-5 shadow-card">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Number of products"><input type="number" min={1} max={12} value={r.count} onChange={(e) => setR({ count: Number(e.target.value) })} className={inputCls} /></Field>
        <Field label="Layout">
          <select value={r.layout} onChange={(e) => setR({ layout: e.target.value as "grid" | "list" })} className={inputCls}>
            <option value="grid">Grid</option>
            <option value="list">List</option>
          </select>
        </Field>
      </div>
      <Field label="Headline"><input value={r.headline} onChange={(e) => setR({ headline: e.target.value })} className={inputCls} /></Field>
      <Field label="Subtext"><input value={r.subtext} onChange={(e) => setR({ subtext: e.target.value })} className={inputCls} /></Field>
      <Field label="Button text"><input value={r.ctaText} onChange={(e) => setR({ ctaText: e.target.value })} className={inputCls} /></Field>
      <div className="flex gap-4 text-sm">
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={r.showPrice} onChange={(e) => setR({ showPrice: e.target.checked })} /> Show price</label>
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={r.showAddToCart} onChange={(e) => setR({ showAddToCart: e.target.checked })} /> Show CTA</label>
      </div>
      <Field label="Klaviyo list ID override (optional)">
        <input value={settings.klaviyoListId ?? ""} onChange={(e) => patch({ klaviyoListId: e.target.value || undefined })} className={inputCls} placeholder="Use shop default if blank" />
      </Field>
    </div>
  );
}

function ThemeTab({
  theme,
  patchTheme,
  settings,
  patch,
}: {
  theme: QuizTheme;
  patchTheme: (p: Partial<QuizTheme>) => void;
  settings: QuizSettings;
  patch: (p: Partial<QuizSettings>) => void;
}) {
  const s = settings.startScreen;
  const setS = (p: Partial<QuizSettings["startScreen"]>) => patch({ startScreen: { ...s, ...p } });
  return (
    <div className="space-y-5">
      <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-5 shadow-card">
        <p className="text-sm font-semibold text-gray-700">Branding</p>
        <div className="grid grid-cols-2 gap-3">
          <ColorField label="Primary" value={theme.primaryColor} onChange={(v) => patchTheme({ primaryColor: v })} />
          <ColorField label="Button text" value={theme.buttonTextColor} onChange={(v) => patchTheme({ buttonTextColor: v })} />
          <ColorField label="Background" value={theme.backgroundColor} onChange={(v) => patchTheme({ backgroundColor: v })} />
          <ColorField label="Text" value={theme.textColor} onChange={(v) => patchTheme({ textColor: v })} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Corner radius (px)"><input type="number" value={theme.cornerRadius} onChange={(e) => patchTheme({ cornerRadius: Number(e.target.value) })} className={inputCls} /></Field>
          <Field label="Progress bar">
            <select value={theme.progressBar ? "yes" : "no"} onChange={(e) => patchTheme({ progressBar: e.target.value === "yes" })} className={inputCls}>
              <option value="yes">Show</option>
              <option value="no">Hide</option>
            </select>
          </Field>
        </div>
        <Field label="Logo URL (optional)"><input value={theme.logoUrl ?? ""} onChange={(e) => patchTheme({ logoUrl: e.target.value || undefined })} className={inputCls} placeholder="https://…" /></Field>
      </div>

      <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-5 shadow-card">
        <label className="flex items-center gap-2 text-sm font-semibold text-gray-700">
          <input type="checkbox" checked={s.enabled} onChange={(e) => setS({ enabled: e.target.checked })} />
          Start screen
        </label>
        <Field label="Headline"><input value={s.headline} onChange={(e) => setS({ headline: e.target.value })} className={inputCls} /></Field>
        <Field label="Subtext"><input value={s.subtext} onChange={(e) => setS({ subtext: e.target.value })} className={inputCls} /></Field>
        <Field label="Button text"><input value={s.buttonText} onChange={(e) => setS({ buttonText: e.target.value })} className={inputCls} /></Field>
        <Field label="Hero image URL (optional)"><input value={s.imageUrl ?? ""} onChange={(e) => setS({ imageUrl: e.target.value || undefined })} className={inputCls} placeholder="https://…" /></Field>
      </div>
    </div>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={label}>
      <div className="flex items-center gap-2">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="h-9 w-10 rounded border border-gray-300" />
        <input value={value} onChange={(e) => onChange(e.target.value)} className={inputCls} />
      </div>
    </Field>
  );
}
