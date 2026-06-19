"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function SettingsForm({
  initialListId,
  hasApiKey,
  productCount,
  canSync,
}: {
  initialListId: string;
  hasApiKey: boolean;
  productCount: number;
  canSync: boolean;
}) {
  const router = useRouter();
  const [apiKey, setApiKey] = useState("");
  const [listId, setListId] = useState(initialListId);
  const [savedMsg, setSavedMsg] = useState("");
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState("");

  async function save() {
    setSaving(true);
    setSavedMsg("");
    const body: Record<string, string> = { klaviyoListId: listId };
    if (apiKey.trim()) body.klaviyoApiKey = apiKey.trim();
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setSaving(false);
    setSavedMsg(res.ok ? "Saved ✓" : "Failed to save");
    setApiKey("");
    router.refresh();
    setTimeout(() => setSavedMsg(""), 2000);
  }

  async function sync() {
    setSyncing(true);
    setSyncMsg("");
    const res = await fetch("/api/products/sync", { method: "POST" });
    const json = await res.json().catch(() => ({}));
    setSyncing(false);
    if (!res.ok) setSyncMsg(json.error || "Sync failed");
    else if (json.skipped) setSyncMsg("No Shopify token — connect a store to sync live products.");
    else setSyncMsg(`Synced ${json.synced} products (total ${json.total}).`);
    router.refresh();
  }

  const inputCls = "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand focus:outline-none";

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-card">
        <h2 className="text-lg font-semibold text-gray-900">Klaviyo integration</h2>
        <p className="mt-1 text-sm text-gray-500">
          Leads captured in your quizzes are synced to Klaviyo as profiles and subscribed to your list.
        </p>
        <div className="mt-4 space-y-4">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-gray-600">
              Private API key {hasApiKey && <span className="text-green-600">(set ✓)</span>}
            </span>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={hasApiKey ? "•••••••• (leave blank to keep)" : "pk_xxx"}
              className={inputCls}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-gray-600">Default list ID</span>
            <input value={listId} onChange={(e) => setListId(e.target.value)} placeholder="XxXxXx" className={inputCls} />
          </label>
          <div className="flex items-center gap-3">
            <button
              onClick={save}
              disabled={saving}
              className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save settings"}
            </button>
            {savedMsg && <span className="text-sm text-green-600">{savedMsg}</span>}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-card">
        <h2 className="text-lg font-semibold text-gray-900">Products</h2>
        <p className="mt-1 text-sm text-gray-500">
          {productCount} products cached. The recommendation engine matches products by their Shopify tags.
        </p>
        <div className="mt-4 flex items-center gap-3">
          <button
            onClick={sync}
            disabled={syncing || !canSync}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            {syncing ? "Syncing…" : "Sync products from Shopify"}
          </button>
          {!canSync && <span className="text-sm text-gray-400">Connect a Shopify store to enable.</span>}
          {syncMsg && <span className="text-sm text-gray-600">{syncMsg}</span>}
        </div>
      </div>
    </div>
  );
}
