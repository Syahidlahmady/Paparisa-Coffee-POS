import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/auth";
import { getApiUser } from "@/lib/mobile-auth";
import { computeTotals, PAYMENT_METHODS, type PaymentMethod } from "@/lib/pos";

const MAX_ORDERS_PER_SYNC = 50;
const MAX_ITEMS_PER_ORDER = 100;
const MAX_QTY_PER_ITEM = 500;
const MAX_BACKDATE_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const MAX_FUTURE_SKEW_MS = 5 * 60 * 1000; // 5 minutes

type OfflineOrderItem = {
  productId: string;
  name?: string;
  price?: number;
  quantity: number;
  options?: string | null;
  note?: string | null;
  subtotal?: number;
};

type OfflineOrderPayload = {
  code: string;
  customerId?: string | null;
  guestName?: string | null;
  orderType?: string;
  subtotal?: number;
  discount?: number;
  tax?: number;
  service?: number;
  total?: number;
  paymentMethod: string;
  amountPaid?: number;
  change?: number;
  note?: string | null;
  createdAt?: string;
  items: OfflineOrderItem[];
};

function isLargeOption(options?: string | null): boolean {
  if (!options) return false;
  return /\b(large|besar)\b/i.test(options);
}

function resolveSafeCreatedAt(raw?: string): Date {
  const now = Date.now();
  if (!raw) return new Date(now);
  const parsed = new Date(raw);
  const ts = parsed.getTime();
  if (!Number.isFinite(ts)) return new Date(now);
  if (ts > now + MAX_FUTURE_SKEW_MS) return new Date(now);
  if (ts < now - MAX_BACKDATE_MS) return new Date(now);
  return parsed;
}

export async function POST(req: Request) {
  const user = await getApiUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const rawOrders: OfflineOrderPayload[] = Array.isArray(body.orders) ? body.orders : [];
    if (!rawOrders.length) return NextResponse.json({ syncedCodes: [], skippedCodes: [], errors: [] });
    if (rawOrders.length > MAX_ORDERS_PER_SYNC) {
      return NextResponse.json(
        { error: `Maksimal ${MAX_ORDERS_PER_SYNC} transaksi per permintaan sinkronisasi.` },
        { status: 400 }
      );
    }

    const settings = await getSettings();
    const effectiveMaxRate = Math.max(settings.maxDiscountRate, settings.defaultDiscountRate);

    const syncedCodes: string[] = [];
    const skippedCodes: string[] = [];
    const errors: { code: string; error: string }[] = [];

    for (const o of rawOrders) {
      const code = typeof o.code === "string" ? o.code.trim().slice(0, 64) : "";
      if (!code || !Array.isArray(o.items) || o.items.length === 0 || o.items.length > MAX_ITEMS_PER_ORDER) {
        errors.push({ code: code || "UNKNOWN", error: "Data order tidak lengkap atau melebihi batas item." });
        continue;
      }

      if (!PAYMENT_METHODS.includes(o.paymentMethod as PaymentMethod)) {
        errors.push({ code, error: "Metode pembayaran tidak valid." });
        continue;
      }

      // Idempotency check: skip if this offline order code was already synced
      const existing = await prisma.order.findUnique({ where: { code }, select: { id: true } });
      if (existing) {
        skippedCodes.push(code);
        continue;
      }

      try {
        await prisma.$transaction(async (tx) => {
          const validLines: {
            productId: string;
            name: string;
            price: number;
            quantity: number;
            options: string | null;
            note: string | null;
            subtotal: number;
          }[] = [];

          for (const it of o.items) {
            if (!Number.isInteger(it.quantity) || it.quantity < 1 || it.quantity > MAX_QTY_PER_ITEM) {
              throw new Error("Jumlah item tidak valid.");
            }
            const p = await tx.product.findUnique({ where: { id: String(it.productId || "") } });
            if (!p) continue;

            // Recalculate unit price authoritatively from database
            const large = p.hasOptions && isLargeOption(it.options);
            const unitPrice = large ? (p.largePrice ?? p.price + 5000) : p.price;

            validLines.push({
              productId: p.id,
              name: p.name,
              price: unitPrice,
              quantity: it.quantity,
              options: p.hasOptions && it.options ? String(it.options).trim().slice(0, 80) : null,
              note: it.note ? String(it.note).trim().slice(0, 140) : null,
              subtotal: unitPrice * it.quantity,
            });

            if (p.trackStock) {
              const nextStock = Math.max(0, p.stock - it.quantity);
              await tx.product.update({ where: { id: p.id }, data: { stock: nextStock } });
              await tx.stockMovement.create({
                data: {
                  productId: p.id,
                  type: "SALE",
                  quantity: -it.quantity,
                  note: `Sync Offline ${code}`,
                  userId: user.id,
                },
              });
            }
          }

          if (!validLines.length) throw new Error("Tidak ada produk valid pada order.");

          // Server-side recalculation of subtotal, capped discount, service, tax, and total
          const subtotal = validLines.reduce((acc, line) => acc + line.subtotal, 0);
          const maxAllowedDiscount = Math.round((subtotal * effectiveMaxRate) / 100);
          const requestedDiscount = Math.max(0, Math.round(Number(o.discount) || 0));
          const safeDiscount = Math.min(requestedDiscount, maxAllowedDiscount, subtotal);
          const t = computeTotals(subtotal, "AMOUNT", safeDiscount, settings.taxRate, settings.serviceRate);

          const rawAmountPaid = Math.round(Number(o.amountPaid) || 0);
          const amountPaid = o.paymentMethod === "CASH" ? Math.max(t.total, rawAmountPaid) : t.total;
          const change = Math.max(0, amountPaid - t.total);

          const validCustomer = o.customerId
            ? await tx.customer.findUnique({ where: { id: o.customerId }, select: { id: true, name: true } })
            : null;
          const guestName = o.guestName?.trim().slice(0, 80) || "";
          const combinedNote = [
            guestName && (!validCustomer || guestName !== validCustomer.name) ? `Atas nama: ${guestName}` : null,
            o.note?.trim().slice(0, 200) || null,
          ]
            .filter(Boolean)
            .join(" · ") || null;

          await tx.order.create({
            data: {
              code,
              cashierId: user.id,
              customerId: validCustomer?.id ?? null,
              orderType: o.orderType === "TAKE_AWAY" ? "TAKE_AWAY" : "DINE_IN",
              subtotal: t.subtotal,
              discount: t.discount,
              tax: t.tax,
              service: t.service,
              total: t.total,
              paymentMethod: o.paymentMethod,
              amountPaid,
              change,
              note: combinedNote,
              createdAt: resolveSafeCreatedAt(o.createdAt),
              items: {
                create: validLines,
              },
            },
          });

          if (validCustomer) {
            const pts = Math.floor(t.total / 10000);
            if (pts > 0) {
              await tx.customer.update({
                where: { id: validCustomer.id },
                data: { points: { increment: pts } },
              });
            }
          }
        });

        syncedCodes.push(code);
      } catch (e) {
        errors.push({ code, error: e instanceof Error ? e.message : "Gagal menyimpan order." });
      }
    }

    if (syncedCodes.length > 0) revalidatePath("/", "layout");
    return NextResponse.json({ syncedCodes, skippedCodes, errors });
  } catch {
    return NextResponse.json({ error: "Payload sinkronisasi tidak valid." }, { status: 400 });
  }
}
