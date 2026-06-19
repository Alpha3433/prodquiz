import { prisma } from "@/lib/prisma";
import { getCurrentShop } from "@/lib/session";
import SettingsForm from "@/components/admin/SettingsForm";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const shop = (await getCurrentShop())!;
  const productCount = await prisma.product.count({ where: { shopId: shop.id } });

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold text-gray-900">Settings</h1>
      <SettingsForm
        initialListId={shop.klaviyoListId ?? ""}
        hasApiKey={Boolean(shop.klaviyoApiKey)}
        productCount={productCount}
        canSync={Boolean(shop.accessToken)}
      />
    </div>
  );
}
