"use client";

import { Logo } from "@/components/logo";
import { fmtDateTime, PAYMENT_LABEL, rupiah } from "@/lib/format";
import type { StoreSettings } from "@/lib/auth";

export type Receipt = {
  code: string; createdAt: string; cashier: string; customer: string | null; orderType: string;
  items: { name: string; quantity: number; price: number; subtotal: number; options: string | null; note: string | null }[];
  subtotal: number; discount: number; tax: number; service: number; total: number;
  paymentMethod: string; amountPaid: number; change: number; note: string | null;
  offline?: boolean;
};

export type ReceiptSettings = Pick<StoreSettings, "storeName" | "address" | "phone" | "receiptFooter">;

export function ReceiptView({ r, settings }: { r: Receipt; settings: ReceiptSettings }) {
  const Row = ({ l, v, bold }: { l: string; v: string; bold?: boolean }) => (
    <div className={`flex justify-between ${bold ? "font-extrabold text-[15px] text-black" : ""}`}><span>{l}</span><span>{v}</span></div>
  );
  return (
    <div id="receipt-print" className="mx-auto w-full max-w-[320px] bg-white rounded-2xl border border-dashed border-cream-300 p-5 font-mono text-[12px] leading-relaxed text-stone-800">
      <div className="text-center">
        <div className="flex justify-center mb-2"><Logo className="size-12" /></div>
        <p className="font-sans font-extrabold text-base tracking-tight text-black">{settings.storeName.toUpperCase()}</p>
        <p>{settings.address}</p>
        {settings.phone && <p>Telp. {settings.phone}</p>}
        {r.offline && <p className="mt-1 inline-block rounded px-2 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-800">OFFLINE · MENUNGGU SINKRON</p>}
      </div>
      <div className="my-3 border-t border-dashed border-stone-300" />
      <Row l="No" v={r.code} />
      <Row l="Waktu" v={fmtDateTime(r.createdAt)} />
      <Row l="Kasir" v={r.cashier} />
      {r.customer && <Row l="Pelanggan" v={r.customer} />}
      <Row l="Tipe" v={r.orderType === "TAKE_AWAY" ? "Bawa Pulang" : "Makan di Tempat"} />
      <div className="my-3 border-t border-dashed border-stone-300" />
      {r.items.map((it, i) => (
        <div key={i} className="mb-1.5">
          <p className="font-semibold text-black">{it.name}</p>
          {it.options && <p className="text-[11px] text-stone-500">{it.options}</p>}
          {it.note && <p className="text-[11px] text-stone-500 italic">* {it.note}</p>}
          <div className="flex justify-between"><span>{it.quantity} x {rupiah(it.price)}</span><span>{rupiah(it.subtotal)}</span></div>
        </div>
      ))}
      <div className="my-3 border-t border-dashed border-stone-300" />
      <Row l="Subtotal" v={rupiah(r.subtotal)} />
      {r.discount > 0 && <Row l="Diskon" v={"-" + rupiah(r.discount)} />}
      {r.service > 0 && <Row l="Layanan" v={rupiah(r.service)} />}
      {r.tax > 0 && <Row l="Pajak" v={rupiah(r.tax)} />}
      <div className="my-2 border-t border-dashed border-stone-300" />
      <Row l="TOTAL" v={rupiah(r.total)} bold />
      <Row l={PAYMENT_LABEL[r.paymentMethod] ?? r.paymentMethod} v={rupiah(r.amountPaid)} />
      {r.change > 0 && <Row l="Kembali" v={rupiah(r.change)} />}
      <div className="my-3 border-t border-dashed border-stone-300" />
      <p className="text-center text-[11px]">{settings.receiptFooter}</p>
    </div>
  );
}
