import Link from "next/link";
import Sidebar from "@/components/admin/Sidebar";
import { getCurrentShop } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const shop = await getCurrentShop();

  if (!shop) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 px-6">
        <div className="max-w-md rounded-xl border border-gray-200 bg-white p-8 text-center shadow-card">
          <h1 className="text-xl font-bold text-gray-900">Connect your store</h1>
          <p className="mt-2 text-sm text-gray-600">
            No store session found. Install the app on your Shopify store to continue, or enable
            <code className="mx-1 rounded bg-gray-100 px-1">DEV_MODE</code> and seed the demo data.
          </p>
          <Link
            href="/api/auth?shop=your-store.myshopify.com"
            className="mt-5 inline-block rounded-lg bg-brand px-4 py-2 font-semibold text-white"
          >
            Install on Shopify
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-gray-50">
      <Sidebar shopDomain={shop.domain} />
      <div className="flex-1 overflow-auto">
        {process.env.DEV_MODE === "true" && !shop.accessToken && (
          <div className="bg-amber-50 px-6 py-2 text-center text-xs font-medium text-amber-800">
            Dev mode — using seeded demo store. Connect Shopify to sync live products.
          </div>
        )}
        <div className="mx-auto max-w-6xl px-6 py-8">{children}</div>
      </div>
    </div>
  );
}
