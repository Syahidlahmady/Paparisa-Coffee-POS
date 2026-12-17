"use client";

import Image from "next/image";
import { useMemo, useState, useTransition } from "react";
import { Banknote, CheckCircle2, Coffee, Flame, Landmark, LayoutGrid, Loader2, MapPin, Minus, Plus, QrCode, Search, ShoppingBag, Snowflake, Trash2, X } from "lucide-react";
import { Logo } from "@/components/logo";
import { CategoryIcon } from "@/components/category-icon";
import { Modal, useToast } from "@/components/ui";
import { ReceiptView, type Receipt } from "@/components/receipt";
import { cn, rupiah } from "@/lib/format";
import { computeTotals, DEFAULT_OPTS, DRINK_OPTIONS, optionLabel, optionSurcharge, type DrinkOpts } from "@/lib/pos";
import type { StoreSettings } from "@/lib/auth";
import { placeCustomerOrderAction } from "./actions";

export type PublicMenuSettings = Pick<
  StoreSettings,
  | "storeName"
  | "address"
  | "phone"
  | "taxRate"
  | "serviceRate"
  | "defaultDiscountRate"
  | "receiptFooter"
  | "payCash"
  | "payQris"
  | "payTransfer"
  | "qrisMerchantName"
  | "qrisImage"
>;

type Category = { id: string; name: string; slug: string; icon: string };
type Product = { id: string; name: string; description: string | null; price: number; largePrice: number | null; image: string | null; categoryId: string; stock: number; trackStock: boolean; isAvailable: boolean; hasOptions: boolean };
type CartItem = { key: string; productId: string; name: string; image: string | null; unitPrice: number; qty: number; options: DrinkOpts | null; note: string };

export function MenuClient({ categories, products, settings }: { categories: Category[]; products: Product[]; settings: PublicMenuSettings }) {
  const toast = useToast();
  const [cat, setCat] = useState("all");
  const [q, setQ] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customize, setCustomize] = useState<Product | null>(null);
  const [opts, setOpts] = useState<DrinkOpts>(DEFAULT_OPTS);
  const [custQty, setCustQty] = useState(1);
  const [custNote, setCustNote] = useState("");
  const [cartOpen, setCartOpen] = useState(false);

  const [customerName, setCustomerName] = useState("");
  const [orderType, setOrderType] = useState<"DINE_IN" | "TAKE_AWAY">("DINE_IN");
  const [tableNumber, setTableNumber] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"QRIS" | "CASH" | "TRANSFER">("QRIS");
  const [orderNote, setOrderNote] = useState("");
  const [qrisStep, setQrisStep] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [pending, start] = useTransition();

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return products.filter((p) => (cat === "all" || p.categoryId === cat) && (!term || p.name.toLowerCase().includes(term) || p.description?.toLowerCase().includes(term)));
  }, [products, cat, q]);

  const itemCount = cart.reduce((a, b) => a + b.qty, 0);
  const subtotal = cart.reduce((a, b) => a + b.unitPrice * b.qty, 0);
  const totals = computeTotals(subtotal, "PERCENT", settings.defaultDiscountRate, settings.taxRate, settings.serviceRate);

  const addItem = (p: Product, o: DrinkOpts | null, qty = 1, note = "") => {
    const out = p.trackStock && p.stock <= 0;
    if (out) { toast("error", `${p.name} habis`); return; }
    const key = `${p.id}|${o ? optionLabel(o) : ""}|${note.trim()}`;
    setCart((prev) => {
      const ex = prev.find((x) => x.key === key);
      if (ex) return prev.map((x) => (x.key === key ? { ...x, qty: x.qty + qty } : x));
      return [...prev, { key, productId: p.id, name: p.name, image: p.image, unitPrice: p.price + (p.hasOptions ? optionSurcharge(o, p.price, p.largePrice) : 0), qty, options: p.hasOptions ? o : null, note: note.trim() }];
    });
    toast("success", `${p.name} ditambahkan`);
  };

  const changeQty = (key: string, d: number) =>
    setCart((c) => c.flatMap((x) => (x.key === key ? (x.qty + d <= 0 ? [] : [{ ...x, qty: x.qty + d }]) : [x])));

  const openCustomize = (p: Product) => {
    if (!p.hasOptions) { addItem(p, null, 1, ""); return; }
    setCustomize(p); setOpts(DEFAULT_OPTS); setCustQty(1); setCustNote("");
  };

  const confirmAndSubmit = () => {
    start(async () => {
      const res = await placeCustomerOrderAction({
        customerName, tableNumber, orderType, paymentMethod, note: orderNote,
        items: cart.map((c) => ({ productId: c.productId, quantity: c.qty, options: c.options, note: c.note })),
      });
      if (!res.ok) toast("error", "Pesanan gagal", res.error);
      else {
        setReceipt(res.receipt); setCart([]); setCartOpen(false); setQrisStep(false); setOrderNote("");
        toast("success", "Pesanan diterima (Menunggu konfirmasi kasir)", `Kode: ${res.receipt.code} · ${rupiah(res.receipt.total)}`);
      }
    });
  };

  const submitOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (paymentMethod === "QRIS" && !qrisStep) {
      setQrisStep(true);
      return;
    }
    confirmAndSubmit();
  };

  return (
    <div className="min-h-dvh bg-cream-100 pb-28">
      <header className="sticky top-0 z-30 bg-forest-800 text-white shadow-sm">
        <div className="max-w-4xl mx-auto px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-white/95 p-1 shadow-sm shrink-0">
              <Logo className="size-9" />
            </div>
            <div>
              <h1 className="font-extrabold tracking-tight leading-tight">{settings.storeName}</h1>
              <p className="text-xs text-forest-200 flex items-center gap-1"><MapPin className="size-3" />Banda Neira · Menu Pesan Mandiri</p>
            </div>
          </div>
          {settings.defaultDiscountRate > 0 && <span className="chip bg-coffee-500 text-white">Promo -{settings.defaultDiscountRate}%</span>}
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 pt-5 space-y-5">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-stone-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari kopi, teh, atau makanan…" className="input h-11 pl-10 bg-white" />
        </div>

        <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
          {[{ id: "all", name: "Semua", icon: "All" }, ...categories].map((c) => {
            const active = cat === c.id;
            return (
              <button key={c.id} onClick={() => setCat(c.id)}
                className={cn("shrink-0 flex items-center gap-2 px-4 h-10 rounded-full text-xs font-bold border transition cursor-pointer",
                  active ? "bg-forest-700 text-white border-forest-700" : "bg-white text-stone-600 border-cream-200 hover:border-coffee-300")}>
                {c.id === "all" ? <LayoutGrid className="size-4" /> : <CategoryIcon name={c.icon} className="size-4" />}{c.name}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
          {filtered.map((p) => {
            const out = p.trackStock && p.stock <= 0;
            return (
              <div key={p.id} className={cn("card p-2.5 flex flex-col", out && "opacity-60")}>
                <button onClick={() => !out && openCustomize(p)} disabled={out} className="text-left cursor-pointer">
                  <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-cream-100 grid place-items-center">
                    {p.image ? <Image src={p.image} alt={p.name} fill sizes="(max-width:640px) 50vw, 240px" className="object-cover" /> : <Coffee className="size-8 text-coffee-300" />}
                    {out && <span className="absolute inset-0 bg-black/40 grid place-items-center text-white text-xs font-bold">Habis</span>}
                  </div>
                  <p className="font-bold text-forest-900 text-sm mt-2.5 line-clamp-1">{p.name}</p>
                  <p className="text-xs text-stone-500 line-clamp-2 mt-0.5 min-h-8">{p.description}</p>
                </button>
                <div className="flex items-center justify-between pt-2 mt-auto">
                  <p className="font-extrabold text-coffee-700 text-sm">{rupiah(p.price)}</p>
                  <button onClick={() => openCustomize(p)} disabled={out} aria-label={`Tambah ${p.name}`}
                    className="grid place-items-center size-8 rounded-xl bg-forest-700 text-white hover:bg-forest-800 cursor-pointer disabled:bg-stone-300">
                    <Plus className="size-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {itemCount > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-30 p-4 bg-gradient-to-t from-cream-100 via-cream-100/95 to-transparent">
          <button onClick={() => setCartOpen(true)} className="max-w-4xl mx-auto w-full h-14 rounded-2xl bg-forest-700 text-white flex items-center justify-between px-5 shadow-pop cursor-pointer">
            <span className="flex items-center gap-2.5 font-bold"><ShoppingBag className="size-5" />{itemCount} item di keranjang</span>
            <span className="font-extrabold">{rupiah(totals.total)} →</span>
          </button>
        </div>
      )}

      {/* Customize drink modal */}
      {customize && (
        <Modal open onClose={() => setCustomize(null)} title={customize.name} subtitle={rupiah(customize.price)} size="sm">
          <div className="space-y-4">
            {(Object.keys(DRINK_OPTIONS) as (keyof DrinkOpts)[]).map((k) => (
              <div key={k}>
                <p className="label">{DRINK_OPTIONS[k].label}</p>
                <div className="flex flex-wrap gap-2">
                  {DRINK_OPTIONS[k].choices.map((c) => {
                    const active = opts[k] === c.v;
                    const add = c.v === "Large" ? optionSurcharge({ temp: "Iced", size: "Large", sugar: "Normal" }, customize.price, customize.largePrice) : 0;
                    return (
                      <button key={c.v} type="button" onClick={() => setOpts({ ...opts, [k]: c.v })}
                        className={cn("h-9 px-3 rounded-xl border text-xs font-bold flex items-center gap-1 cursor-pointer",
                          active ? "border-coffee-500 bg-coffee-50 text-coffee-700" : "border-cream-300 text-stone-600")}>
                        {k === "temp" && (c.v === "Hot" ? <Flame className="size-3.5 text-orange-500" /> : <Snowflake className="size-3.5 text-ocean-500" />)}
                        {c.l}{add ? ` +${add / 1000}rb` : ""}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            <div><label className="label">Catatan (opsional)</label><input value={custNote} onChange={(e) => setCustNote(e.target.value)} className="input" placeholder="mis. sedikit es, tanpa sedotan…" /></div>
            <div className="flex items-center gap-3 pt-2">
              <div className="flex items-center gap-1 rounded-xl bg-cream-100 p-1">
                <button onClick={() => setCustQty(Math.max(1, custQty - 1))} className="grid place-items-center size-9 rounded-lg bg-white cursor-pointer"><Minus className="size-4" /></button>
                <span className="w-8 text-center font-bold">{custQty}</span>
                <button onClick={() => setCustQty(custQty + 1)} className="grid place-items-center size-9 rounded-lg bg-forest-700 text-white cursor-pointer"><Plus className="size-4" /></button>
              </div>
              <button onClick={() => { addItem(customize, opts, custQty, custNote); setCustomize(null); }} className="btn-coffee flex-1 h-11">
                Tambah · {rupiah((customize.price + optionSurcharge(opts, customize.price, customize.largePrice)) * custQty)}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Cart & Checkout Modal */}
      <Modal open={cartOpen} onClose={() => { if (!pending) { setCartOpen(false); setQrisStep(false); } }}
        title={qrisStep ? "Pembayaran QRIS" : "Pesanan Anda"}
        subtitle={qrisStep ? settings.qrisMerchantName : `${itemCount} item`} size="md">
        {qrisStep ? (
          <div className="space-y-4 text-center">
            <div className="rounded-2xl bg-ocean-50/70 border border-ocean-100 p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-ocean-600">Scan QRIS untuk Membayar</p>
              <div className="relative mx-auto mt-3 size-56 rounded-2xl overflow-hidden bg-white border border-cream-200 shadow-sm grid place-items-center">
                {settings.qrisImage ? (
                  <Image src={settings.qrisImage} alt="QRIS Paparisa Coffee" fill sizes="224px" className="object-contain p-2" />
                ) : (
                  <div className="flex flex-col items-center gap-2 text-forest-800 p-4">
                    <QrCode className="size-32" />
                    <span className="text-[11px] font-semibold text-stone-500">QRIS {settings.qrisMerchantName}</span>
                  </div>
                )}
              </div>
              <p className="mt-4 text-xs text-stone-500">Total Pembayaran</p>
              <p className="text-3xl font-extrabold text-forest-900">{rupiah(totals.total)}</p>
              <p className="text-xs text-stone-500 mt-1">Pindai menggunakan GoPay, OVO, DANA, ShopeePay, atau Mobile Banking Anda.</p>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button type="button" onClick={() => setQrisStep(false)} disabled={pending} className="btn-outline h-12">Kembali</button>
              <button type="button" onClick={confirmAndSubmit} disabled={pending} className="btn-primary h-12">
                {pending ? <><Loader2 className="size-4 animate-spin" />Memproses…</> : <><CheckCircle2 className="size-4" />Saya Sudah Bayar</>}
              </button>
            </div>
          </div>
        ) : (
        <form onSubmit={submitOrder} className="space-y-4">
          <ul className="divide-y divide-cream-100 rounded-xl border border-cream-200 max-h-56 overflow-y-auto">
            {cart.map((it) => (
              <li key={it.key} className="p-3 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-forest-900 truncate">{it.name}</p>
                  {it.options && <p className="text-[11px] text-teal-700">{optionLabel(it.options)}</p>}
                  {it.note && <p className="text-[11px] text-stone-500 italic">{it.note}</p>}
                  <p className="text-xs font-bold text-coffee-700 mt-0.5">{rupiah(it.unitPrice * it.qty)}</p>
                </div>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => changeQty(it.key, -1)} className="grid place-items-center size-7 rounded-lg bg-cream-100 cursor-pointer"><Minus className="size-3.5" /></button>
                  <span className="w-6 text-center text-sm font-bold">{it.qty}</span>
                  <button type="button" onClick={() => changeQty(it.key, 1)} className="grid place-items-center size-7 rounded-lg bg-forest-700 text-white cursor-pointer"><Plus className="size-3.5" /></button>
                  <button type="button" onClick={() => setCart((c) => c.filter((x) => x.key !== it.key))} className="ml-1 text-stone-400 hover:text-red-600 cursor-pointer"><Trash2 className="size-4" /></button>
                </div>
              </li>
            ))}
          </ul>

          <div className="grid grid-cols-2 rounded-xl bg-cream-100 p-1">
            {(["DINE_IN", "TAKE_AWAY"] as const).map((t) => (
              <button key={t} type="button" onClick={() => setOrderType(t)}
                className={cn("h-9 rounded-lg text-xs font-bold transition cursor-pointer", orderType === t ? "bg-white text-forest-800 shadow-sm" : "text-stone-500")}>
                {t === "DINE_IN" ? "Makan di Tempat" : "Bawa Pulang"}
              </button>
            ))}
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div><label className="label">Nama Anda</label><input value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="input" placeholder="mis. Budi" required /></div>
            {orderType === "DINE_IN" && <div><label className="label">Nomor Meja</label><input value={tableNumber} onChange={(e) => setTableNumber(e.target.value)} className="input" placeholder="mis. 04" /></div>}
          </div>

          <div>
            <label className="label">Metode Pembayaran</label>
            <div className="grid grid-cols-3 gap-2">
              {([["QRIS", "QRIS", QrCode], ["CASH", "Bayar di Kasir", Banknote], ["TRANSFER", "Transfer", Landmark]] as const).map(([v, l, I]) => (
                <button key={v} type="button" onClick={() => setPaymentMethod(v)}
                  className={cn("h-16 rounded-xl border flex flex-col items-center justify-center gap-1 text-xs font-bold transition cursor-pointer",
                    paymentMethod === v ? "border-coffee-500 bg-coffee-50 text-coffee-700" : "border-cream-200 text-stone-600")}>
                  <I className="size-5" />{l}
                </button>
              ))}
            </div>
          </div>

          <div><label className="label">Catatan Tambahan (opsional)</label><input value={orderNote} onChange={(e) => setOrderNote(e.target.value)} className="input" placeholder="mis. antar bersamaan…" /></div>

          <div className="rounded-xl bg-cream-50 p-3 space-y-1 text-sm">
            <div className="flex justify-between"><span className="text-stone-500">Subtotal</span><span>{rupiah(totals.subtotal)}</span></div>
            {totals.discount > 0 && <div className="flex justify-between text-red-600"><span>Diskon ({settings.defaultDiscountRate}%)</span><span>-{rupiah(totals.discount)}</span></div>}
            {totals.service > 0 && <div className="flex justify-between"><span className="text-stone-500">Biaya Layanan ({settings.serviceRate}%)</span><span>{rupiah(totals.service)}</span></div>}
            {totals.tax > 0 && <div className="flex justify-between"><span className="text-stone-500">Pajak ({settings.taxRate}%)</span><span>{rupiah(totals.tax)}</span></div>}
            <div className="flex justify-between font-extrabold text-base text-forest-900 pt-1 border-t border-dashed border-cream-300"><span>Total</span><span>{rupiah(totals.total)}</span></div>
          </div>

          <button className="btn-primary w-full h-12 text-base" disabled={pending || !cart.length}>
            {pending ? <><Loader2 className="size-5 animate-spin" />Memproses…</> : paymentMethod === "QRIS" ? `Tampilkan QRIS · ${rupiah(totals.total)}` : `Pesan Sekarang · ${rupiah(totals.total)}`}
          </button>
        </form>
        )}
      </Modal>

      {/* Receipt confirmation modal */}
      <Modal open={!!receipt} onClose={() => setReceipt(null)} size="sm"
        footer={<button onClick={() => setReceipt(null)} className="btn-primary w-full h-11">Selesai · Pesan Lagi</button>}>
        {receipt && (
          <div>
            <div className="text-center mb-4">
              <span className="mx-auto grid place-items-center size-14 rounded-full bg-forest-50 text-forest-600"><CheckCircle2 className="size-8" /></span>
              <h3 className="mt-3 text-lg font-extrabold text-forest-900">Pesanan Terkirim!</h3>
              <p className="text-xs text-stone-500">Tunjukkan kode pesanan ini ke kasir/barista jika diperlukan.</p>
            </div>
            <ReceiptView r={receipt} settings={settings} />
          </div>
        )}
      </Modal>
    </div>
  );
}
