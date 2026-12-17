"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, Ban, CheckCircle2, CloudOff, Eye, Minus, Plus, Printer, ReceiptText, RefreshCw, Search, Trash2 } from "lucide-react";
import { EmptyState, Modal, PageHeader, Spinner, useToast } from "@/components/ui";
import { ReceiptView, type Receipt } from "@/components/receipt";
import { cn, fmtDateTime, PAYMENT_LABEL, rupiah } from "@/lib/format";
import { computeTotals } from "@/lib/pos";
import type { StoreSettings } from "@/lib/auth";
import { useSync } from "@/components/sync-provider";
import { confirmOrderPaymentAction, editOrderAction, voidOrderAction } from "./actions";

type OrderItemRow = Receipt["items"][number] & { productId: string };
type OrderRow = Omit<Receipt, "items"> & { id: string; status: string; items: OrderItemRow[] };
type SimpleProduct = { id: string; name: string; price: number; largePrice: number | null; hasOptions: boolean; stock: number; trackStock: boolean };
type EditLine = { productId: string; quantity: number; size: "Regular" | "Large"; note: string };

const VOID_REASONS = ["Pelanggan batal pesan", "Salah input kasir", "Stok bahan habis", "Pesanan ganda", "Ganti metode pembayaran"];
const EDIT_REASONS = ["Pelanggan ganti menu", "Tambah / kurangi item", "Ganti ukuran Reguler/Besar", "Ganti Makan di Tempat / Bawa Pulang", "Salah input kasir"];

export function OrdersClient({ orders, products, settings, canVoid, initialQuery }: {
  orders: OrderRow[]; products: SimpleProduct[]; settings: StoreSettings; canVoid: boolean; initialQuery: string;
}) {
  const toast = useToast();
  const router = useRouter();
  const { pendingOrders, syncing, syncNow } = useSync();
  const [offlineReceipt, setOfflineReceipt] = useState<Receipt | null>(null);
  const [q, setQ] = useState(initialQuery);
  const [status, setStatus] = useState("ALL");
  const [method, setMethod] = useState("ALL");
  const [selected, setSelected] = useState<OrderRow | null>(null);
  const [voiding, setVoiding] = useState<OrderRow | null>(null);
  const [voidReason, setVoidReason] = useState(VOID_REASONS[0]);

  const [editing, setEditing] = useState<OrderRow | null>(null);
  const [editLines, setEditLines] = useState<EditLine[]>([]);
  const [editType, setEditType] = useState<"DINE_IN" | "TAKE_AWAY">("DINE_IN");
  const [editMethod, setEditMethod] = useState("CASH");
  const [editReason, setEditReason] = useState(EDIT_REASONS[0]);
  const [addProdId, setAddProdId] = useState(products[0]?.id ?? "");

  const [pending, start] = useTransition();

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return orders.filter((o) =>
      (status === "ALL" || o.status === status) &&
      (method === "ALL" || o.paymentMethod === method) &&
      (!term || o.code.toLowerCase().includes(term) || o.cashier.toLowerCase().includes(term) || o.customer?.toLowerCase().includes(term))
    );
  }, [orders, q, status, method]);

  const openEdit = (o: OrderRow) => {
    setEditing(o);
    setEditType(o.orderType === "TAKE_AWAY" ? "TAKE_AWAY" : "DINE_IN");
    setEditMethod(o.paymentMethod);
    setEditReason(EDIT_REASONS[0]);
    setEditLines(
      o.items.map((it) => ({
        productId: it.productId,
        quantity: it.quantity,
        size: it.options?.includes("Large") || it.options?.includes("Besar") ? "Large" : "Regular",
        note: it.note ?? "",
      }))
    );
  };

  const linePrice = (l: EditLine) => {
    const p = productMap.get(l.productId);
    if (!p) return 0;
    return p.hasOptions && l.size === "Large" ? (p.largePrice ?? p.price + 5000) : p.price;
  };

  const editSubtotal = editLines.reduce((a, l) => a + linePrice(l) * l.quantity, 0);
  const editTotals = computeTotals(editSubtotal, "AMOUNT", Math.min(editing?.discount ?? 0, editSubtotal), settings.taxRate, settings.serviceRate);
  const editDiff = editing ? editTotals.total - editing.total : 0;

  const onSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    start(async () => {
      const res = await editOrderAction({
        orderId: editing.id,
        reason: editReason,
        orderType: editType,
        paymentMethod: editMethod,
        items: editLines,
      });
      if ("error" in res && res.error) toast("error", "Gagal mengubah pesanan", res.error);
      else {
        const d = ("diff" in res ? res.diff : 0) ?? 0;
        toast(
          "success",
          `Pesanan ${editing.code} diperbarui`,
          d > 0 ? `Tambahan bayar: ${rupiah(d)}` : d < 0 ? `Kembalian/refund: ${rupiah(Math.abs(d))}` : "Stok & total telah disesuaikan."
        );
        setEditing(null);
        setSelected(null);
        router.refresh();
      }
    });
  };

  const onConfirmPayment = (o: OrderRow) => {
    start(async () => {
      const res = await confirmOrderPaymentAction(o.id);
      if ("error" in res && res.error) toast("error", "Gagal mengonfirmasi", res.error);
      else {
        toast("success", `Order ${o.code} dikonfirmasi lunas`, "Stok produk telah disesuaikan.");
        setSelected(null);
        router.refresh();
      }
    });
  };

  const onVoid = (e: React.FormEvent) => {
    e.preventDefault();
    if (!voiding) return;
    start(async () => {
      const res = await voidOrderAction(voiding.id, voidReason);
      if ("error" in res && res.error) toast("error", res.error);
      else {
        toast("success", `Order ${voiding.code} dibatalkan`, "Stok produk telah dikembalikan.");
        setVoiding(null);
        setSelected(null);
        router.refresh();
      }
    });
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1400px] mx-auto space-y-5">
      <PageHeader title="Pesanan" subtitle="Riwayat transaksi, ganti menu pesanan, pembatalan, dan cetak ulang struk." />

      {pendingOrders.length > 0 && (
        <div className="card border-amber-200 bg-amber-50/60 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CloudOff className="size-5 text-amber-700" />
              <div>
                <p className="text-sm font-extrabold text-forest-900">{pendingOrders.length} Transaksi Offline Menunggu Sinkronisasi</p>
                <p className="text-xs text-stone-600">Tersimpan aman di perangkat. Akan terkirim otomatis saat internet terhubung.</p>
              </div>
            </div>
            <button onClick={() => void syncNow(false)} disabled={syncing} className="btn-teal h-10 px-4 text-xs">
              <RefreshCw className={cn("size-4", syncing && "animate-spin")} />{syncing ? "Menyinkronkan…" : "Sinkronkan Sekarang"}
            </button>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {pendingOrders.map((po) => (
              <div key={po.code} className="rounded-xl bg-white border border-amber-200 p-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-sm text-forest-900 truncate">{po.code}</p>
                  <p className="text-xs text-stone-500">{fmtDateTime(po.createdAt)} · {PAYMENT_LABEL[po.payload.paymentMethod] ?? po.payload.paymentMethod}</p>
                  <p className="text-sm font-extrabold text-coffee-700 mt-0.5">{rupiah(po.payload.total)}</p>
                  {po.error && <p className="text-[11px] text-red-600 mt-0.5 truncate">{po.error}</p>}
                </div>
                <button onClick={() => setOfflineReceipt(po.receipt)} className="btn-outline h-9 px-3 text-xs shrink-0"><Eye className="size-3.5" />Struk</button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="p-4 border-b border-cream-200 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-stone-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari no. order, kasir, pelanggan…" className="input pl-9" />
          </div>
          <select value={method} onChange={(e) => setMethod(e.target.value)} className="input sm:w-44">
            <option value="ALL">Semua Metode</option>
            <option value="CASH">Tunai</option>
            <option value="QRIS">QRIS</option>
            <option value="DEBIT">Kartu Debit</option>
            <option value="TRANSFER">Transfer Bank</option>
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="input sm:w-40">
            <option value="ALL">Semua Status</option>
            <option value="PAID">Lunas</option>
            <option value="PENDING">Menunggu Bayar</option>
            <option value="VOID">Dibatalkan</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <EmptyState icon={ReceiptText} title="Belum ada transaksi" message="Transaksi yang sesuai filter akan tampil di sini." />
        ) : (
          <>
            {/* Mobile & small tablet card list */}
            <div className="md:hidden divide-y divide-cream-100">
              {filtered.map((o) => (
                <button key={o.id} onClick={() => setSelected(o)} className="w-full text-left p-4 hover:bg-cream-50 active:bg-cream-100 transition flex items-center justify-between gap-3 cursor-pointer">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-forest-900 truncate">{o.code}</p>
                      <span className={cn("chip", o.status === "PAID" ? "bg-forest-50 text-forest-700" : o.status === "PENDING" ? "bg-amber-50 text-amber-700" : "bg-red-50 text-red-600")}>{o.status === "PAID" ? "Lunas" : o.status === "PENDING" ? "Menunggu Bayar" : "Dibatalkan"}</span>
                    </div>
                    <p className="text-xs text-stone-500 mt-0.5 truncate">
                      {fmtDateTime(o.createdAt)} · {o.cashier}{o.customer ? ` · ${o.customer}` : ""}
                    </p>
                    <div className="flex items-center gap-2 mt-1.5">
                      <span className="chip bg-teal-50 text-teal-700">{PAYMENT_LABEL[o.paymentMethod]}</span>
                      <span className="text-xs text-stone-500">{o.items.reduce((a, b) => a + b.quantity, 0)} item</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-extrabold text-forest-900">{rupiah(o.total)}</p>
                    <span className="text-xs font-semibold text-teal-700">Detail →</span>
                  </div>
                </button>
              ))}
            </div>

            {/* Tablet landscape & desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full">
                <thead className="bg-cream-50 border-b border-cream-200">
                  <tr><th className="th">No. Order</th><th className="th hidden xl:table-cell">Waktu</th><th className="th">Kasir</th><th className="th">Metode</th><th className="th">Status</th><th className="th text-right">Total</th><th className="th text-right">Aksi</th></tr>
                </thead>
                <tbody>
                  {filtered.map((o) => (
                    <tr key={o.id} className="border-b border-cream-100 last:border-0 hover:bg-cream-50/60 transition">
                      <td className="td">
                        <p className="font-bold text-forest-900 whitespace-nowrap">{o.code}</p>
                        <p className="text-xs text-stone-500">
                          {o.items.reduce((a, b) => a + b.quantity, 0)} item · {o.orderType === "TAKE_AWAY" ? "Bawa Pulang" : "Makan di Tempat"}
                          {o.note?.includes("[EDIT:") && <span className="ml-1.5 text-ocean-600 font-semibold">· Diubah</span>}
                        </p>
                      </td>
                      <td className="td text-xs hidden xl:table-cell whitespace-nowrap">{fmtDateTime(o.createdAt)}</td>
                      <td className="td">
                        <p className="font-medium text-forest-900">{o.cashier}</p>
                        {o.customer && <p className="text-xs text-stone-500">{o.customer}</p>}
                      </td>
                      <td className="td"><span className="chip bg-teal-50 text-teal-700">{PAYMENT_LABEL[o.paymentMethod]}</span></td>
                      <td className="td">
                        <span className={cn("chip", o.status === "PAID" ? "bg-forest-50 text-forest-700" : o.status === "PENDING" ? "bg-amber-50 text-amber-700" : "bg-red-50 text-red-600")}>
                          {o.status === "PAID" ? "Lunas" : o.status === "PENDING" ? "Menunggu Bayar" : "Dibatalkan"}
                        </span>
                      </td>
                      <td className="td text-right font-bold text-forest-900 whitespace-nowrap">{rupiah(o.total)}</td>
                      <td className="td text-right whitespace-nowrap">
                        <button onClick={() => setSelected(o)} className="btn-outline h-9 px-3 text-xs"><Eye className="size-3.5" />Detail</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Offline Receipt Modal */}
      <Modal open={!!offlineReceipt} onClose={() => setOfflineReceipt(null)} title={offlineReceipt?.code} subtitle="Transaksi Offline (Menunggu Sinkronisasi)" size="sm"
        footer={<button onClick={() => window.print()} className="btn-primary w-full"><Printer className="size-4" />Cetak Struk</button>}>
        {offlineReceipt && <ReceiptView r={offlineReceipt} settings={settings} />}
      </Modal>

      {/* Detail & Struk Modal */}
      <Modal open={!!selected} onClose={() => setSelected(null)} title={selected?.code} subtitle={selected ? fmtDateTime(selected.createdAt) : ""} size="sm">
        {selected && (
          <div>
            {selected.note && (
              <div className="mb-3 rounded-xl bg-cream-50 border border-cream-200 p-2.5 text-xs text-stone-600">
                <span className="font-bold text-forest-800 block mb-0.5">Catatan / Riwayat Perubahan:</span>
                {selected.note}
              </div>
            )}
            <ReceiptView r={selected} settings={settings} />
            <div className="flex flex-wrap gap-2 mt-5">
              <button onClick={() => window.print()} className="btn-primary flex-1"><Printer className="size-4" />Cetak Struk</button>
              {selected.status === "PENDING" && (
                <button onClick={() => onConfirmPayment(selected)} disabled={pending} className="btn-teal">
                  <CheckCircle2 className="size-4" />Konfirmasi Bayar
                </button>
              )}
              {canVoid && selected.status === "PAID" && (
                <button onClick={() => openEdit(selected)} className="btn-teal"><ArrowLeftRight className="size-4" />Ganti Menu</button>
              )}
              {canVoid && (selected.status === "PAID" || selected.status === "PENDING") && (
                <button onClick={() => { setVoiding(selected); setVoidReason(VOID_REASONS[0]); }} className="btn-outline text-red-600 border-red-200 hover:bg-red-50"><Ban className="size-4" />Batalkan</button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Ubah / Ganti Menu Modal */}
      <Modal open={!!editing} onClose={() => !pending && setEditing(null)} title={`Ganti Menu · ${editing?.code}`} subtitle="Stok otomatis dikembalikan & disesuaikan saat disimpan." size="lg">
        {editing && (
          <form onSubmit={onSaveEdit} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="label">Tipe Pesanan</label>
                <select value={editType} onChange={(e) => setEditType(e.target.value as "DINE_IN" | "TAKE_AWAY")} className="input">
                  <option value="DINE_IN">Makan di Tempat</option>
                  <option value="TAKE_AWAY">Bawa Pulang</option>
                </select>
              </div>
              <div>
                <label className="label">Metode Pembayaran</label>
                <select value={editMethod} onChange={(e) => setEditMethod(e.target.value)} className="input">
                  <option value="CASH">Tunai</option>
                  <option value="QRIS">QRIS</option>
                  <option value="DEBIT">Kartu Debit</option>
                  <option value="TRANSFER">Transfer Bank</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <p className="label">Daftar Item Pesanan</p>
              {editLines.map((line, idx) => {
                const prod = productMap.get(line.productId);
                return (
                  <div key={idx} className="rounded-xl border border-cream-200 p-3 flex flex-wrap items-center gap-2 bg-cream-50/40">
                    <select
                      value={line.productId}
                      onChange={(e) => setEditLines((ls) => ls.map((x, i) => (i === idx ? { ...x, productId: e.target.value } : x)))}
                      className="input flex-1 min-w-[160px]"
                    >
                      {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({rupiah(p.price)})</option>)}
                    </select>
                    {prod?.hasOptions && (
                      <select
                        value={line.size}
                        onChange={(e) => setEditLines((ls) => ls.map((x, i) => (i === idx ? { ...x, size: e.target.value as "Regular" | "Large" } : x)))}
                        className="input w-28"
                      >
                        <option value="Regular">Reguler</option>
                        <option value="Large">Besar</option>
                      </select>
                    )}
                    <div className="flex items-center gap-1 bg-white rounded-xl border border-cream-200 p-1">
                      <button type="button" onClick={() => setEditLines((ls) => ls.map((x, i) => (i === idx ? { ...x, quantity: Math.max(1, x.quantity - 1) } : x)))} className="grid place-items-center size-7 rounded-lg hover:bg-cream-100 cursor-pointer"><Minus className="size-3.5" /></button>
                      <span className="w-7 text-center text-sm font-bold">{line.quantity}</span>
                      <button type="button" onClick={() => setEditLines((ls) => ls.map((x, i) => (i === idx ? { ...x, quantity: x.quantity + 1 } : x)))} className="grid place-items-center size-7 rounded-lg bg-forest-700 text-white cursor-pointer"><Plus className="size-3.5" /></button>
                    </div>
                    <span className="text-sm font-bold text-forest-900 min-w-[80px] text-right">{rupiah(linePrice(line) * line.quantity)}</span>
                    <button type="button" onClick={() => setEditLines((ls) => ls.filter((_, i) => i !== idx))} aria-label="Hapus item" className="text-stone-400 hover:text-red-600 cursor-pointer"><Trash2 className="size-4" /></button>
                  </div>
                );
              })}

              {/* Tambah item baru ke order */}
              <div className="flex gap-2 pt-1">
                <select value={addProdId} onChange={(e) => setAddProdId(e.target.value)} className="input flex-1">
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name} — {rupiah(p.price)}</option>)}
                </select>
                <button type="button" onClick={() => addProdId && setEditLines((ls) => [...ls, { productId: addProdId, quantity: 1, size: "Regular", note: "" }])} className="btn-outline shrink-0">
                  <Plus className="size-4" />Tambah Item
                </button>
              </div>
            </div>

            <div>
              <label className="label">Alasan Perubahan (wajib untuk audit)</label>
              <input value={editReason} onChange={(e) => setEditReason(e.target.value)} className="input" required />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {EDIT_REASONS.map((r) => (
                  <button key={r} type="button" onClick={() => setEditReason(r)} className={cn("chip cursor-pointer", editReason === r ? "bg-teal-600 text-white" : "bg-cream-100 text-stone-600 hover:bg-cream-200")}>{r}</button>
                ))}
              </div>
            </div>

            <div className={cn("rounded-2xl p-4 flex items-center justify-between", editDiff > 0 ? "bg-amber-50 text-amber-900" : editDiff < 0 ? "bg-ocean-50 text-ocean-900" : "bg-forest-50 text-forest-900")}>
              <div>
                <p className="text-xs font-semibold">Total Lama: {rupiah(editing.total)} → Total Baru: <b>{rupiah(editTotals.total)}</b></p>
                <p className="text-sm font-extrabold mt-0.5">
                  {editDiff > 0 ? `Pelanggan bayar tambahan ${rupiah(editDiff)}` : editDiff < 0 ? `Kembalikan / Refund ${rupiah(Math.abs(editDiff))}` : "Tidak ada selisih pembayaran"}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-cream-200">
              <button type="button" className="btn-outline" onClick={() => setEditing(null)}>Batal</button>
              <button className="btn-primary" disabled={pending || editLines.length === 0}>{pending && <Spinner />}Simpan Perubahan</button>
            </div>
          </form>
        )}
      </Modal>

      {/* Cancel / Void Modal dengan Alasan */}
      <Modal open={!!voiding} onClose={() => !pending && setVoiding(null)} title={`Batalkan Order ${voiding?.code}?`} subtitle="Stok produk dan poin pelanggan akan dikembalikan otomatis." size="sm">
        <form onSubmit={onVoid} className="space-y-4">
          <div>
            <label className="label">Alasan Pembatalan</label>
            <input value={voidReason} onChange={(e) => setVoidReason(e.target.value)} className="input" required autoFocus />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {VOID_REASONS.map((r) => (
                <button key={r} type="button" onClick={() => setVoidReason(r)} className={cn("chip cursor-pointer", voidReason === r ? "bg-red-600 text-white" : "bg-cream-100 text-stone-600 hover:bg-cream-200")}>{r}</button>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-outline" onClick={() => setVoiding(null)}>Batal</button>
            <button className="btn-danger" disabled={pending}>{pending && <Spinner />}Ya, Batalkan Order</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
