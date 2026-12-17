import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/auth";
import { MenuClient, type PublicMenuSettings } from "./client";

export const dynamic = "force-dynamic";

export default async function PublicMenuPage() {
  const [categories, products, fullSettings] = await Promise.all([
    prisma.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true, slug: true, icon: true } }),
    prisma.product.findMany({
      where: { isAvailable: true },
      orderBy: [{ category: { sortOrder: "asc" } }, { name: "asc" }],
      select: { id: true, name: true, description: true, price: true, largePrice: true, image: true, categoryId: true, stock: true, trackStock: true, isAvailable: true, hasOptions: true },
    }),
    getSettings(),
  ]);

  // Expose only public-facing settings; never leak internal settings like openingCashFloat or maxDiscountRate
  const publicSettings: PublicMenuSettings = {
    storeName: fullSettings.storeName,
    address: fullSettings.address,
    phone: fullSettings.phone,
    taxRate: fullSettings.taxRate,
    serviceRate: fullSettings.serviceRate,
    defaultDiscountRate: fullSettings.defaultDiscountRate,
    receiptFooter: fullSettings.receiptFooter,
    payCash: fullSettings.payCash,
    payQris: fullSettings.payQris,
    payTransfer: fullSettings.payTransfer,
    qrisMerchantName: fullSettings.qrisMerchantName,
    qrisImage: fullSettings.qrisImage,
  };

  return <MenuClient categories={categories} products={products} settings={publicSettings} />;
}
