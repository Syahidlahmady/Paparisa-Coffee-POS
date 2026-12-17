"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSettings, requireUser } from "@/lib/auth";
import { computeTotals, optionLabel, optionSurcharge, PAYMENT_METHODS, type CheckoutInput } from "@/lib/pos";
import { witDayKey, witDayStart } from "@/lib/format";

export type ReceiptData = {
  code: string; createdAt: string; cashier: string; customer: string | null; orderType: string;
  items: { name: string; quantity: number; price: number; subtotal: number; options: string | null; note: string | null }[];
  subtotal: number; discount: number; tax: number; service: number; total: number;
  paymentMethod: string; amountPaid: number; change: number; note: string | null;
};

export async function checkoutAction(input: CheckoutInput): Promise<{ ok: true; receipt: ReceiptData } | { ok: false; error: string }> {
  try {
    const user = await requireUser();
    if (!input.items?.length) return { ok: false, error: "Keranjang masih kosong." };
    if (!PAYMENT_METHODS.includes(input.paymentMethod)) return { ok: false, error: "Metode pembayaran tidak valid." };

    const settings = await getSettings();
    const paymentEnabled =
      (input.paymentMethod === "CASH" && settings.payCash) ||
      (input.paymentMethod === "QRIS" && settings.payQris) ||
      (input.paymentMethod === "DEBIT" && settings.payDebit) ||
      (input.paymentMethod === "TRANSFER" && settings.payTransfer);
    if (!paymentEnabled) return { ok: false, error: "Metode pembayaran yang dipilih sedang tidak aktif." };
    const ids = [...new Set(input.items.map((i) => i.productId))];
    const products = await prisma.product.findMany({ where: { id: { in: ids } } });

    // Validate availability and stock (aggregate qty per product)
    const qtyByProduct = new Map<string, number>();
    for (const it of input.items) {
      if (!Number.isInteger(it.quantity) || it.quantity < 1) return { ok: false, error: "Jumlah item tidak valid." };
      qtyByProduct.set(it.productId, (qtyByProduct.get(it.productId) ?? 0) + it.quantity);
    }
    for (const [pid, qty] of qtyByProduct) {
      const p = products.find((x) => x.id === pid);
      if (!p) return { ok: false, error: "Produk tidak ditemukan. Muat ulang halaman." };
      if (!p.isAvailable) return { ok: false, error: `${p.name} sedang tidak tersedia.` };
      if (p.trackStock && p.stock < qty) return { ok: false, error: `Stok ${p.name} tidak cukup (sisa ${p.stock}).` };
    }

    const lines = input.items.map((it) => {
      const p = products.find((x) => x.id === it.productId)!;
      const price = p.price + (p.hasOptions ? optionSurcharge(it.options, p.price, p.largePrice) : 0);
      return {
        productId: p.id, name: p.name, price, quantity: it.quantity, subtotal: price * it.quantity,
        options: p.hasOptions && it.options ? optionLabel(it.options) : null,
        note: it.note?.trim().slice(0, 140) || null,
      };
    });
    const subtotal = lines.reduce((a, b) => a + b.subtotal, 0);
    const t = computeTotals(subtotal, input.discountType, Number(input.discountValue) || 0, settings.taxRate, settings.serviceRate);
    const effectiveMaxRate = Math.max(settings.maxDiscountRate, settings.defaultDiscountRate);
    const maxAllowedDiscount = Math.round((subtotal * effectiveMaxRate) / 100);
    if (t.discount > maxAllowedDiscount) return { ok: false, error: `Diskon melebihi batas maksimal (${effectiveMaxRate}%).` };

    const amountPaid = input.paymentMethod === "CASH" ? Math.round(input.amountPaid) : t.total;
    if (amountPaid < t.total) return { ok: false, error: "Nominal pembayaran kurang dari total." };

    let customerName: string | null = null;
    if (input.customerId) {
      const c = await prisma.customer.findUnique({ where: { id: input.customerId } });
      if (!c) return { ok: false, error: "Pelanggan tidak ditemukan." };
      customerName = c.name;
    }
    const guestName = input.guestName?.trim().slice(0, 80) || "";
    const displayCustomer = customerName || guestName || null;
    const combinedNote = [
      guestName && !customerName ? `Atas nama: ${guestName}` : guestName && customerName && guestName !== customerName ? `Atas nama: ${guestName}` : null,
      input.note?.trim() || null,
    ].filter(Boolean).join(" · ") || null;

    const order = await prisma.$transaction(async (tx) => {
      // Re-check stock atomically within the transaction
      for (const [pid, qty] of qtyByProduct) {
        const p = products.find((x) => x.id === pid)!;
        if (!p.trackStock) continue;
        const res = await tx.product.updateMany({ where: { id: pid, stock: { gte: qty } }, data: { stock: { decrement: qty } } });
        if (res.count === 0) throw new Error(`Stok ${p.name} tidak cukup.`);
        await tx.stockMovement.create({ data: { productId: pid, type: "SALE", quantity: -qty, userId: user.id } });
      }
      const todayCount = await tx.order.count({ where: { createdAt: { gte: witDayStart() } } });
      const ymd = witDayKey(new Date()).slice(2).replace(/-/g, "");
      let code = `PPR-${ymd}-${String(todayCount + 1).padStart(4, "0")}`;
      if (await tx.order.findUnique({ where: { code } })) code = `${code}-${Date.now().toString(36).slice(-3).toUpperCase()}`;

      const created = await tx.order.create({
        data: {
          code, cashierId: user.id, customerId: input.customerId || null, orderType: input.orderType === "TAKE_AWAY" ? "TAKE_AWAY" : "DINE_IN",
          subtotal: t.subtotal, discount: t.discount, tax: t.tax, service: t.service, total: t.total,
          paymentMethod: input.paymentMethod, amountPaid, change: amountPaid - t.total, note: combinedNote,
          items: { create: lines },
        },
      });
      if (input.customerId) await tx.customer.update({ where: { id: input.customerId }, data: { points: { increment: Math.floor(t.total / 10000) } } });
      return created;
    });

    revalidatePath("/", "layout");
    return {
      ok: true,
      receipt: {
        code: order.code, createdAt: order.createdAt.toISOString(), cashier: user.name, customer: displayCustomer, orderType: order.orderType,
        items: lines.map(({ name, quantity, price, subtotal, options, note }) => ({ name, quantity, price, subtotal, options, note })),
        subtotal: order.subtotal, discount: order.discount, tax: order.tax, service: order.service, total: order.total,
        paymentMethod: order.paymentMethod, amountPaid: order.amountPaid, change: order.change, note: order.note,
      },
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Transaksi gagal diproses." };
  }
}

export async function quickAddCustomer(name: string, phone: string) {
  await requireUser();
  if (!name.trim()) return { ok: false as const, error: "Nama pelanggan wajib diisi." };
  try {
    const c = await prisma.customer.create({ data: { name: name.trim(), phone: phone.trim() || null } });
    return { ok: true as const, customer: { id: c.id, name: c.name, phone: c.phone, points: c.points } };
  } catch {
    return { ok: false as const, error: "Nomor HP sudah terdaftar." };
  }
}
