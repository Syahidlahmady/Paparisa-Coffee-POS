"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/auth";
import { computeTotals, optionLabel, optionSurcharge, type DrinkOpts } from "@/lib/pos";
import { witDayKey, witDayStart } from "@/lib/format";
import { checkRateLimit, extractClientIp } from "@/lib/rate-limit";
import type { Receipt } from "@/components/receipt";

const SELF_ORDER_METHODS = ["QRIS", "CASH", "TRANSFER"] as const;
const MAX_SELF_ORDER_LINES = 30;
const MAX_SELF_ORDER_QTY = 25;

export async function placeCustomerOrderAction(input: {
  customerName: string;
  tableNumber: string;
  orderType: "DINE_IN" | "TAKE_AWAY";
  paymentMethod: "QRIS" | "CASH" | "TRANSFER";
  note?: string;
  items: { productId: string; quantity: number; options?: DrinkOpts | null; note?: string }[];
}): Promise<{ ok: true; receipt: Receipt } | { ok: false; error: string }> {
  try {
    // Public endpoint rate limit: max 5 self-orders per IP per 10 minutes
    const ip = extractClientIp(await headers());
    const rl = checkRateLimit(`self-order:${ip}`, 5, 10 * 60 * 1000);
    if (!rl.allowed) {
      return { ok: false, error: `Terlalu banyak pesanan dari perangkat ini. Coba lagi dalam ${rl.retryAfterSec} detik.` };
    }

    if (!Array.isArray(input.items) || !input.items.length) return { ok: false, error: "Keranjang masih kosong." };
    if (input.items.length > MAX_SELF_ORDER_LINES) return { ok: false, error: "Jumlah item melebihi batas pesanan mandiri." };

    const customerName = String(input.customerName || "").trim().slice(0, 80);
    if (!customerName) return { ok: false, error: "Nama pemesan wajib diisi." };

    if (!SELF_ORDER_METHODS.includes(input.paymentMethod)) {
      return { ok: false, error: "Metode pembayaran tidak valid." };
    }

    const settings = await getSettings();
    const methodEnabled =
      (input.paymentMethod === "CASH" && settings.payCash) ||
      (input.paymentMethod === "QRIS" && settings.payQris) ||
      (input.paymentMethod === "TRANSFER" && settings.payTransfer);
    if (!methodEnabled) {
      return { ok: false, error: "Metode pembayaran yang dipilih sedang tidak aktif." };
    }

    const cashier = await prisma.user.findFirst({ where: { active: true }, orderBy: { createdAt: "asc" } });
    if (!cashier) return { ok: false, error: "Kasir tidak tersedia saat ini." };

    const ids = [...new Set(input.items.map((i) => i.productId))];
    const products = await prisma.product.findMany({ where: { id: { in: ids } } });

    const qtyByProduct = new Map<string, number>();
    for (const it of input.items) {
      if (!Number.isInteger(it.quantity) || it.quantity < 1 || it.quantity > MAX_SELF_ORDER_QTY) {
        return { ok: false, error: "Jumlah item tidak valid." };
      }
      qtyByProduct.set(it.productId, (qtyByProduct.get(it.productId) ?? 0) + it.quantity);
    }
    for (const [pid, qty] of qtyByProduct) {
      const p = products.find((x) => x.id === pid);
      if (!p || !p.isAvailable) return { ok: false, error: `${p?.name ?? "Produk"} sedang tidak tersedia.` };
      if (p.trackStock && p.stock < qty) return { ok: false, error: `Stok ${p.name} tersisa ${p.stock}.` };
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
    const t = computeTotals(subtotal, "PERCENT", settings.defaultDiscountRate, settings.taxRate, settings.serviceRate);
    const cleanTable = String(input.tableNumber || "").trim().slice(0, 20);
    const noteParts = [
      `Self-Order: ${customerName}`,
      input.orderType === "DINE_IN" && cleanTable ? `Meja ${cleanTable}` : null,
      input.note?.trim().slice(0, 160) || null,
    ].filter(Boolean);

    // Self-orders are created as PENDING (unpaid) and do NOT deduct stock or count toward PAID revenue
    // until verified and confirmed by a cashier in /orders.
    const order = await prisma.$transaction(async (tx) => {
      const todayCount = await tx.order.count({ where: { createdAt: { gte: witDayStart() } } });
      const ymd = witDayKey(new Date()).slice(2).replace(/-/g, "");
      let code = `PPR-${ymd}-${String(todayCount + 1).padStart(4, "0")}`;
      if (await tx.order.findUnique({ where: { code } })) code = `${code}-${Date.now().toString(36).slice(-3).toUpperCase()}`;

      return tx.order.create({
        data: {
          code,
          cashierId: cashier.id,
          orderType: input.orderType === "TAKE_AWAY" ? "TAKE_AWAY" : "DINE_IN",
          subtotal: t.subtotal,
          discount: t.discount,
          tax: t.tax,
          service: t.service,
          total: t.total,
          paymentMethod: input.paymentMethod,
          amountPaid: 0,
          change: 0,
          status: "PENDING",
          note: noteParts.join(" · "),
          items: { create: lines },
        },
      });
    });

    revalidatePath("/", "layout");
    return {
      ok: true,
      receipt: {
        code: order.code, createdAt: order.createdAt.toISOString(), cashier: "Self-Order QR (Menunggu Konfirmasi Kasir)",
        customer: customerName + (cleanTable ? ` (Meja ${cleanTable})` : ""),
        orderType: order.orderType,
        items: lines.map(({ name, quantity, price, subtotal, options, note }) => ({ name, quantity, price, subtotal, options, note })),
        subtotal: order.subtotal, discount: order.discount, tax: order.tax, service: order.service, total: order.total,
        paymentMethod: order.paymentMethod, amountPaid: order.amountPaid, change: 0, note: order.note,
      },
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Gagal memproses pesanan." };
  }
}
