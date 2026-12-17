"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import {
  currentShiftDayKey,
  parseShiftSession,
  shiftBounds,
  shiftSessionKey,
  summarizeShift,
  type ShiftId,
  type ShiftSessionRecord,
} from "@/lib/shift";
import { getDayShiftOverview, type TodayShiftsOverview } from "@/lib/shift-server";

export async function refreshShiftOverviewAction(): Promise<
  { ok: true; data: TodayShiftsOverview } | { ok: false; error: string }
> {
  try {
    await requireUser();
    const data = await getDayShiftOverview();
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Gagal memuat data shift." };
  }
}

const SHIFT_ROLES = ["ADMIN", "MANAGER", "CASHIER"];

export async function openShiftAction(input: {
  shiftId: ShiftId;
  openingCash: number;
}): Promise<{ ok: true; data: TodayShiftsOverview } | { ok: false; error: string }> {
  try {
    const user = await requireUser(SHIFT_ROLES);
    if (input.shiftId !== 1 && input.shiftId !== 2) {
      return { ok: false, error: "Shift tidak valid." };
    }
    const openingCash = Math.max(0, Math.round(Number(input.openingCash) || 0));
    const dayKey = currentShiftDayKey();
    const key = shiftSessionKey(dayKey, input.shiftId);

    const existingRow = await prisma.setting.findUnique({ where: { key } });
    const existing = parseShiftSession(existingRow?.value);
    if (existing?.status === "CLOSED") {
      return { ok: false, error: `Shift ${input.shiftId} hari ini sudah ditutup.` };
    }
    if (existing?.status === "OPEN") {
      return { ok: false, error: `Shift ${input.shiftId} hari ini sudah dibuka (modal awal tidak dapat diubah).` };
    }

    const record: ShiftSessionRecord = {
      dayKey,
      shiftId: input.shiftId,
      status: "OPEN",
      openedAt: existing?.openedAt ?? new Date().toISOString(),
      openedById: existing?.openedById ?? user.id,
      openedByName: existing?.openedByName ?? user.name,
      openingCash,
    };

    await prisma.setting.upsert({
      where: { key },
      update: { value: JSON.stringify(record) },
      create: { key, value: JSON.stringify(record) },
    });

    revalidatePath("/pos");
    revalidatePath("/reports");
    const data = await getDayShiftOverview(dayKey);
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Gagal membuka shift." };
  }
}

export async function closeShiftAction(input: {
  shiftId: ShiftId;
  actualCash: number;
  closingNote?: string;
  openingCashFallback?: number;
}): Promise<{ ok: true; data: TodayShiftsOverview } | { ok: false; error: string }> {
  try {
    const user = await requireUser(SHIFT_ROLES);
    if (input.shiftId !== 1 && input.shiftId !== 2) {
      return { ok: false, error: "Shift tidak valid." };
    }
    const actualCash = Math.max(0, Math.round(Number(input.actualCash) || 0));
    const dayKey = currentShiftDayKey();
    const key = shiftSessionKey(dayKey, input.shiftId);
    const { start, end } = shiftBounds(dayKey, input.shiftId);

    const [existingRow, orders, expAgg] = await Promise.all([
      prisma.setting.findUnique({ where: { key } }),
      prisma.order.findMany({
        where: { createdAt: { gte: start, lt: end } },
        select: {
          total: true,
          subtotal: true,
          discount: true,
          tax: true,
          service: true,
          paymentMethod: true,
          status: true,
          cashier: { select: { name: true } },
        },
      }),
      prisma.expense.aggregate({
        where: { date: { gte: start, lt: end } },
        _sum: { amount: true },
      }),
    ]);

    const existing = parseShiftSession(existingRow?.value);
    if (existing?.status === "CLOSED") {
      return { ok: false, error: `Shift ${input.shiftId} hari ini sudah ditutup dan tidak dapat ditimpa ulang.` };
    }
    const openingCash = existing?.openingCash ?? Math.max(0, Math.round(Number(input.openingCashFallback) || 0));
    const metrics = summarizeShift(orders, expAgg._sum.amount ?? 0, openingCash);
    const expectedCash = metrics.expectedCash;
    const variance = actualCash - expectedCash;

    const record: ShiftSessionRecord = {
      dayKey,
      shiftId: input.shiftId,
      status: "CLOSED",
      openedAt: existing?.openedAt ?? start.toISOString(),
      openedById: existing?.openedById ?? user.id,
      openedByName: existing?.openedByName ?? user.name,
      openingCash,
      closedAt: new Date().toISOString(),
      closedById: user.id,
      closedByName: user.name,
      expectedCash,
      actualCash,
      variance,
      closingNote: input.closingNote?.trim().slice(0, 240) || undefined,
      summarySnapshot: {
        grossSales: metrics.grossSales,
        discounts: metrics.discounts,
        taxAndService: metrics.taxAndService,
        netSales: metrics.netSales,
        orderCount: metrics.orderCount,
        voidCount: metrics.voidCount,
        cashSales: metrics.cashSales,
        nonCashSales: metrics.nonCashSales,
        expenses: metrics.expensesTotal,
      },
    };

    await prisma.setting.upsert({
      where: { key },
      update: { value: JSON.stringify(record) },
      create: { key, value: JSON.stringify(record) },
    });

    revalidatePath("/pos");
    revalidatePath("/reports");
    const data = await getDayShiftOverview(dayKey);
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Gagal menutup shift." };
  }
}
