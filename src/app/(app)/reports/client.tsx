"use client";

import { useRouter } from "next/navigation";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CheckCircle2, Clock, Download, Lock, Unlock } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { cn, compactRupiah, fmtTime, PAYMENT_LABEL, rupiah } from "@/lib/format";
import type { TodayShiftsOverview } from "@/lib/shift-server";

type Point = { key: string; label: string; sales: number; orders: number; expenses: number };
type ShiftComparison = {
  shift1: { sales: number; orders: number };
  shift2: { sales: number; orders: number };
  other: { sales: number; orders: number };
};

export function ReportsClient({
  mode,
  period,
  years,
  series,
  byMethod,
  byCategory,
  selectedDate,
  selectedShift,
  shiftOverview,
  topProducts = [],
  shiftComparison,
}: {
  mode: "shift" | "month" | "year";
  period: string;
  years: number[];
  series: Point[];
  byMethod: { method: string; count: number; total: number }[];
  byCategory: { category: string; qty: number; total: number }[];
  selectedDate: string;
  selectedShift: "all" | "1" | "2";
  shiftOverview?: TodayShiftsOverview;
  topProducts?: { name: string; qty: number; total: number }[];
  shiftComparison?: ShiftComparison;
}) {
  const router = useRouter();
  const totalSales = series.reduce((a, b) => a + b.sales, 0);
  const totalExpenses = series.reduce((a, b) => a + b.expenses, 0);
  const totalOrders = series.reduce((a, b) => a + b.orders, 0);
  const netProfit = totalSales - totalExpenses;

  const setFilter = (
    nextMode: "shift" | "month" | "year",
    opts?: { period?: string; date?: string; shift?: "all" | "1" | "2" }
  ) => {
    if (nextMode === "shift") {
      const d = opts?.date ?? selectedDate;
      const s = opts?.shift ?? selectedShift;
      router.push(`/reports?mode=shift&date=${d}&shift=${s}`);
      return;
    }
    const p =
      opts?.period ??
      (nextMode === "year"
        ? period.slice(0, 4)
        : `${period.slice(0, 4)}-${String(new Date().getMonth() + 1).padStart(2, "0")}`);
    router.push(`/reports?mode=${nextMode}&period=${p}`);
  };

  const escapeCsvCell = (value: string | number) => {
    const raw = String(value);
    const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };

  const exportCsv = () => {
    const header =
      mode === "shift" ? "Jam (WIT)" : mode === "year" ? "Bulan" : "Tanggal";
    const rows = [
      [header, "Penjualan", "Pengeluaran", "Laba Bersih", "Transaksi"],
      ...series.map((d) => [d.label, d.sales, d.expenses, d.sales - d.expenses, d.orders]),
    ];
    const csv = rows.map((r) => r.map(escapeCsvCell).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a");
    a.href = url;
    a.download =
      mode === "shift"
        ? `laporan-shift-${selectedShift}-${selectedDate}.csv`
        : `laporan-paparisa-${mode}-${period}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const shiftLabel =
    selectedShift === "1"
      ? "Shift 1 (08:00 - 16:00 WIT)"
      : selectedShift === "2"
        ? "Shift 2 (16:00 - 00:00 WIT)"
        : "Shift 1 & Shift 2 (08:00 - 00:00 WIT)";

  const periodTitle = mode === "shift" ? `${selectedDate} · ${shiftLabel}` : period;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1400px] mx-auto space-y-6">
      <PageHeader
        title="Laporan"
        subtitle={
          mode === "shift"
            ? `Laporan operasional kasir per shift (${selectedDate} · ${shiftLabel}).`
            : mode === "year"
              ? `Laporan keuangan & penjualan tahunan (${period}).`
              : `Laporan keuangan & penjualan bulanan (${period}).`
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-xl bg-white border border-cream-200 p-1">
              {(
                [
                  { id: "shift", label: "Per Shift" },
                  { id: "month", label: "Per Bulan" },
                  { id: "year", label: "Per Tahun" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setFilter(tab.id)}
                  className={cn(
                    "px-3 h-8 rounded-lg text-xs font-bold transition cursor-pointer",
                    mode === tab.id ? "bg-forest-700 text-white" : "text-stone-500"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {mode === "shift" ? (
              <>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => e.target.value && setFilter("shift", { date: e.target.value })}
                  className="input h-10 w-40"
                />
                <div className="flex rounded-xl bg-white border border-cream-200 p-1">
                  {(
                    [
                      { id: "all", label: "Semua" },
                      { id: "1", label: "Shift 1" },
                      { id: "2", label: "Shift 2" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => setFilter("shift", { shift: opt.id })}
                      className={cn(
                        "px-2.5 h-8 rounded-lg text-xs font-bold transition cursor-pointer",
                        selectedShift === opt.id ? "bg-teal-600 text-white" : "text-stone-500"
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </>
            ) : mode === "month" ? (
              <input
                type="month"
                value={period}
                onChange={(e) => e.target.value && setFilter("month", { period: e.target.value })}
                className="input h-10 w-44"
              />
            ) : (
              <select
                value={period}
                onChange={(e) => setFilter("year", { period: e.target.value })}
                className="input h-10 w-32"
              >
                {years.map((y) => (
                  <option key={y} value={String(y)}>
                    Tahun {y}
                  </option>
                ))}
              </select>
            )}

            <button onClick={exportCsv} className="btn-outline">
              <Download className="size-4" />
              Ekspor CSV
            </button>
          </div>
        }
      />

      {/* Shift 1 & Shift 2 Comparison Cards (in Per Shift mode) */}
      {mode === "shift" && shiftOverview && (
        <div className="grid md:grid-cols-2 gap-4">
          {([1, 2] as const).map((id) => {
            const s = shiftOverview.shifts[id];
            const sess = s.session;
            const m = s.metrics;
            const isSelected = selectedShift === String(id);

            return (
              <button
                key={id}
                type="button"
                onClick={() =>
                  setFilter("shift", { shift: isSelected ? "all" : (String(id) as "1" | "2") })
                }
                className={cn(
                  "card p-5 text-left transition cursor-pointer",
                  isSelected ? "ring-2 ring-forest-700 border-forest-700" : "hover:border-forest-200"
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="grid place-items-center size-10 rounded-xl bg-forest-50 text-forest-700">
                      <Clock className="size-5" />
                    </span>
                    <div>
                      <p className="font-extrabold text-forest-900">{s.title}</p>
                      <p className="text-xs text-stone-500">{s.shortTime} WIT</p>
                    </div>
                  </div>
                  {sess?.status === "CLOSED" ? (
                    <span className="chip bg-stone-100 text-stone-700">
                      <Lock className="size-3" /> Ditutup
                    </span>
                  ) : sess?.status === "OPEN" ? (
                    <span className="chip bg-forest-50 text-forest-700">
                      <Unlock className="size-3" /> Dibuka
                    </span>
                  ) : s.isCurrentTime ? (
                    <span className="chip bg-teal-50 text-teal-700">
                      <CheckCircle2 className="size-3" /> Jam Berjalan
                    </span>
                  ) : (
                    <span className="chip bg-cream-100 text-stone-600">Belum Dibuka</span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-3 text-xs border-t border-cream-100 pt-3">
                  <div>
                    <p className="text-stone-500">Penjualan</p>
                    <p className="text-sm font-extrabold text-forest-900 mt-0.5">{rupiah(m.netSales)}</p>
                    <p className="text-[11px] text-stone-400">{m.orderCount} transaksi</p>
                  </div>
                  <div>
                    <p className="text-stone-500">Tunai / Non-Tunai</p>
                    <p className="font-bold text-forest-700 mt-0.5">{rupiah(m.cashSales)}</p>
                    <p className="text-[11px] text-stone-500">{rupiah(m.nonCashSales)}</p>
                  </div>
                  <div>
                    <p className="text-stone-500">
                      {sess?.status === "CLOSED" ? "Selisih Laci" : "Est. Kas Laci"}
                    </p>
                    {sess?.status === "CLOSED" ? (
                      <>
                        <p
                          className={cn(
                            "font-extrabold mt-0.5",
                            (sess.variance ?? 0) < 0 ? "text-red-600" : "text-forest-700"
                          )}
                        >
                          {(sess.variance ?? 0) > 0
                            ? `+${rupiah(sess.variance ?? 0)}`
                            : rupiah(sess.variance ?? 0)}
                        </p>
                        <p className="text-[11px] text-stone-400">
                          Aktual {rupiah(sess.actualCash ?? 0)}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="font-bold text-teal-700 mt-0.5">{rupiah(m.expectedCash)}</p>
                        <p className="text-[11px] text-stone-400">Modal {rupiah(s.openingCash)}</p>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-cream-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500">
                  <span>
                    Kasir: {m.cashiers.length ? m.cashiers.join(", ") : sess?.openedByName ?? "-"}
                  </span>
                  {sess?.closedAt && (
                    <span>
                      Tutup {fmtTime(sess.closedAt)} WIT · {sess.closedByName}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Monthly / Yearly Shift Comparison Strip */}
      {mode !== "shift" && shiftComparison && (
        <div className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="font-bold text-forest-900 flex items-center gap-2">
              <Clock className="size-4 text-teal-600" />
              Perbandingan Shift ({period})
            </h3>
            <span className="text-xs text-stone-500">
              Shift 1 (08:00–16:00) vs Shift 2 (16:00–00:00 WIT)
            </span>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-cream-200 bg-cream-50/70 p-3.5 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-forest-900">Shift 1 · 08:00 - 16:00 WIT</p>
                <p className="text-xs text-stone-500 mt-0.5">{shiftComparison.shift1.orders} transaksi</p>
              </div>
              <p className="text-lg font-extrabold text-forest-800">{rupiah(shiftComparison.shift1.sales)}</p>
            </div>
            <div className="rounded-xl border border-cream-200 bg-cream-50/70 p-3.5 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-forest-900">Shift 2 · 16:00 - 00:00 WIT</p>
                <p className="text-xs text-stone-500 mt-0.5">{shiftComparison.shift2.orders} transaksi</p>
              </div>
              <p className="text-lg font-extrabold text-teal-700">{rupiah(shiftComparison.shift2.sales)}</p>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="card p-5"><p className="text-xs font-semibold text-stone-500">Total Penjualan</p><p className="text-2xl font-extrabold text-forest-900 mt-1">{rupiah(totalSales)}</p></div>
        <div className="card p-5"><p className="text-xs font-semibold text-stone-500">Total Pengeluaran</p><p className="text-2xl font-extrabold text-coffee-700 mt-1">{rupiah(totalExpenses)}</p></div>
        <div className="card p-5"><p className="text-xs font-semibold text-stone-500">Laba Bersih</p><p className={cn("text-2xl font-extrabold mt-1", netProfit >= 0 ? "text-forest-700" : "text-red-600")}>{rupiah(netProfit)}</p></div>
        <div className="card p-5"><p className="text-xs font-semibold text-stone-500">Total Transaksi</p><p className="text-2xl font-extrabold text-teal-700 mt-1">{totalOrders}</p></div>
      </div>

      <div className="card p-5">
        <h3 className="font-bold text-forest-900 mb-4">
          {mode === "shift"
            ? `Penjualan vs Pengeluaran Per Jam (${periodTitle})`
            : mode === "year"
              ? `Penjualan vs Pengeluaran Bulanan (${period})`
              : `Penjualan vs Pengeluaran Harian (${period})`}
        </h3>
        <div className="h-72 -ml-2">
          <ResponsiveContainer width="100%" height={288}>
            <BarChart
              key={`${mode}-${period}-${selectedDate}-${selectedShift}`}
              data={series}
              margin={{ top: 10, right: 16, left: 4, bottom: 0 }}
            >
              <CartesianGrid stroke="#efe7d8" strokeDasharray="4 4" vertical={false} />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: "#78716c" }}
                interval={mode === "month" ? 3 : mode === "shift" ? 1 : 0}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: "#78716c" }}
                tickFormatter={(v) => compactRupiah(v)}
                width={76}
              />
              <Tooltip formatter={(v: number) => rupiah(v)} />
              <Bar dataKey="sales" name="Penjualan" fill="#1b4d33" radius={[6, 6, 0, 0]} isAnimationActive={false} />
              <Bar dataKey="expenses" name="Pengeluaran" fill="#c4a184" radius={[6, 6, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className={cn("grid gap-4", mode === "shift" ? "md:grid-cols-3" : "md:grid-cols-2")}>
        <div className="card p-5">
          <h3 className="font-bold text-forest-900 mb-3">Metode Pembayaran ({mode === "shift" ? selectedDate : period})</h3>
          {byMethod.length === 0 ? <p className="text-sm text-stone-500 py-4">Belum ada transaksi pada periode ini.</p> : (
            <div className="space-y-3">
              {byMethod.map((m) => (
                <div key={m.method} className="flex items-center justify-between text-sm border-b border-cream-100 pb-2 last:border-0">
                  <div><p className="font-bold text-forest-900">{PAYMENT_LABEL[m.method] ?? m.method}</p><p className="text-xs text-stone-500">{m.count} transaksi</p></div>
                  <p className="font-extrabold text-forest-800">{rupiah(m.total)}</p>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="card p-5">
          <h3 className="font-bold text-forest-900 mb-3">Penjualan per Kategori ({mode === "shift" ? selectedDate : period})</h3>
          {byCategory.length === 0 ? <p className="text-sm text-stone-500 py-4">Belum ada penjualan pada periode ini.</p> : (
            <div className="space-y-3">
              {byCategory.map((c) => (
                <div key={c.category} className="flex items-center justify-between text-sm border-b border-cream-100 pb-2 last:border-0">
                  <div><p className="font-bold text-forest-900">{c.category}</p><p className="text-xs text-stone-500">{c.qty} terjual</p></div>
                  <p className="font-extrabold text-coffee-700">{rupiah(c.total)}</p>
                </div>
              ))}
            </div>
          )}
        </div>
        {mode === "shift" && (
          <div className="card p-5">
            <h3 className="font-bold text-forest-900 mb-3">Menu Terlaris Shift</h3>
            {topProducts.length === 0 ? (
              <p className="text-sm text-stone-500 py-4">Belum ada penjualan pada shift ini.</p>
            ) : (
              <div className="space-y-3">
                {topProducts.map((p) => (
                  <div key={p.name} className="flex items-center justify-between text-sm border-b border-cream-100 pb-2 last:border-0">
                    <div className="min-w-0 pr-2">
                      <p className="font-bold text-forest-900 truncate">{p.name}</p>
                      <p className="text-xs text-stone-500">{p.qty} terjual</p>
                    </div>
                    <p className="font-extrabold text-forest-800 shrink-0">{rupiah(p.total)}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
