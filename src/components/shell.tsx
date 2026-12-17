"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  Bell, ChevronsLeft, ChevronsRight, CircleHelp, Clock, Coffee, Loader2, LogOut, Menu, ReceiptText, RefreshCw, Search, Settings, User, Users, Wifi, WifiOff, X, AlertTriangle, CalendarDays,
} from "lucide-react";
import { NAV } from "@/lib/nav";
import { Logo } from "@/components/logo";
import { cn, fmtTime, ROLE_LABEL, rupiah, TZ } from "@/lib/format";
import { logoutAction } from "@/app/actions/auth";
import { clearClientAuthCaches } from "@/lib/offline-db";
import { globalSearch } from "@/app/actions/search";
import { useToast } from "@/components/ui";
import { useSync } from "@/components/sync-provider";

type ShellUser = { id: string; name: string; email: string; role: string };
type Notif = { lowStock: { id: string; name: string; stock: number }[]; recent: { id: string; code: string; total: number; createdAt: string }[] };

const initials = (n: string) => n.split(" ").map((x) => x[0]).slice(0, 2).join("").toUpperCase();

export function Avatar({ name, className }: { name: string; className?: string }) {
  return <span className={cn("grid place-items-center rounded-full bg-gradient-to-br from-teal-500 to-forest-700 text-white font-bold shrink-0", className ?? "size-10 text-sm")}>{initials(name)}</span>;
}

type CollapseMode = "never" | "tablet" | "always";

function NavList({
  role,
  collapseMode,
  pendingHref,
  onSelect,
}: {
  role: string;
  collapseMode: CollapseMode;
  pendingHref: string | null;
  onSelect: (href: string) => void;
}) {
  const path = usePathname();
  const displayPath = pendingHref ?? path;
  const linkPad =
    collapseMode === "always"
      ? "justify-center px-0"
      : collapseMode === "tablet"
        ? "justify-center px-0 lg:justify-start lg:px-3"
        : "";
  const labelHide =
    collapseMode === "always"
      ? "hidden"
      : collapseMode === "tablet"
        ? "hidden lg:inline"
        : "";
  const barShow =
    collapseMode === "always"
      ? "hidden"
      : collapseMode === "tablet"
        ? "hidden lg:block"
        : "block";

  return (
    <nav className="flex-1 min-h-0 overflow-y-auto scrollbar-thin px-3 py-1.5 space-y-0.5" aria-label="Navigasi utama">
      {NAV.filter((n) => n.roles.includes(role)).map((n) => {
        const active = displayPath === n.href || displayPath.startsWith(n.href + "/");
        const isPending = pendingHref === n.href && path !== n.href;
        const I = n.icon;
        return (
          <Link
            key={n.href}
            href={n.href}
            prefetch={false}
            onClick={() => onSelect(n.href)}
            title={n.label}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group relative flex items-center gap-3 rounded-xl h-10 px-3 text-sm font-semibold transition-all duration-150",
              linkPad,
              active ? "bg-forest-700 text-white shadow-sm" : "text-stone-600 hover:bg-cream-100 hover:text-forest-800"
            )}
          >
            {active && <span className={cn("absolute -left-3 top-2 bottom-2 w-1 rounded-r-full bg-coffee-500", barShow)} />}
            {isPending ? (
              <Loader2 className="size-5 shrink-0 animate-spin text-white" />
            ) : (
              <I className={cn("size-5 shrink-0 transition-transform group-hover:scale-110", active ? "text-white" : "text-teal-600")} />
            )}
            <span className={cn("truncate", labelHide)}>{n.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function LogoutButton({
  className,
  labelClassName,
  label = "Keluar",
}: {
  className: string;
  labelClassName?: string;
  label?: string;
}) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const handleLogout = () => {
    start(async () => {
      try {
        await clearClientAuthCaches();
        await logoutAction();
      } catch {
        toast("error", "Gagal keluar", "Koneksi ke server terputus. Muat ulang halaman lalu coba lagi.");
      }
    });
  };
  return (
    <button type="button" onClick={handleLogout} disabled={pending} title={label} className={className}>
      {pending ? <Loader2 className="size-4 shrink-0 animate-spin" /> : <LogOut className="size-4 shrink-0" />}
      <span className={labelClassName}>{label}</span>
    </button>
  );
}

function SidebarFooter({ user, collapseMode }: { user: ShellUser; collapseMode: CollapseMode }) {
  const pad =
    collapseMode === "always"
      ? "justify-center px-0"
      : collapseMode === "tablet"
        ? "justify-center px-0 lg:justify-start lg:px-3"
        : "";
  const boxPad =
    collapseMode === "always"
      ? "justify-center p-1.5"
      : collapseMode === "tablet"
        ? "justify-center p-1.5 lg:justify-start lg:p-2"
        : "";
  const hide =
    collapseMode === "always"
      ? "hidden"
      : collapseMode === "tablet"
        ? "hidden lg:block"
        : "";

  return (
    <div className="shrink-0 border-t border-cream-200 p-2.5 space-y-1 bg-white">
      <Link href="/help" prefetch={false} title="Bantuan & Dukungan" className={cn("flex items-center gap-3 rounded-xl h-9 px-3 text-sm font-semibold text-stone-600 hover:bg-cream-100 hover:text-forest-800 transition", pad)}>
        <CircleHelp className="size-5 text-ocean-500 shrink-0" /><span className={cn(hide)}>Bantuan & Dukungan</span>
      </Link>
      <div className={cn("flex items-center gap-2.5 rounded-xl p-2 bg-cream-50", boxPad)}>
        <Avatar name={user.name} className="size-8 text-xs" />
        <div className={cn("min-w-0 flex-1", hide)}>
          <p className="text-xs font-bold text-forest-900 truncate">{user.name}</p>
          <p className="text-[11px] text-stone-500">{ROLE_LABEL[user.role]}</p>
        </div>
      </div>
      <LogoutButton
        className={cn("w-full flex items-center gap-3 rounded-xl h-9 px-3 text-sm font-semibold text-red-600 hover:bg-red-50 transition cursor-pointer disabled:opacity-50", pad)}
        labelClassName={cn(hide)}
      />
    </div>
  );
}

function Brand({ collapseMode }: { collapseMode: CollapseMode }) {
  return (
    <Link
      href="/dashboard"
      prefetch={false}
      className={cn(
        "flex items-center px-5 h-16 shrink-0",
        collapseMode === "always" && "justify-center px-0",
        collapseMode === "tablet" && "justify-center px-0 lg:justify-start lg:px-5"
      )}
    >
      {collapseMode === "always" ? (
        <Logo className="size-10 shrink-0" />
      ) : collapseMode === "tablet" ? (
        <>
          <Logo className="size-10 shrink-0 lg:hidden" />
          <Logo variant="full" className="hidden lg:block h-10 w-auto" />
        </>
      ) : (
        <Logo variant="full" className="h-10 w-auto" />
      )}
    </Link>
  );
}

function LiveClock({ compact = false }: { compact?: boolean }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => { setNow(new Date()); const t = setInterval(() => setNow(new Date()), 15000); return () => clearInterval(t); }, []);
  if (!now) return <span className={compact ? "h-3.5 w-24 block" : "h-4 w-48 block"} />;
  if (compact) {
    const shortDate = new Intl.DateTimeFormat("id-ID", { timeZone: TZ, day: "numeric", month: "short" }).format(now);
    return (
      <span className="block text-[11px] font-medium text-stone-500 whitespace-nowrap leading-none mt-0.5">
        {shortDate} · {fmtTime(now)} WIT
      </span>
    );
  }
  const date = new Intl.DateTimeFormat("id-ID", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now);
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-stone-500">
      <span className="flex items-center gap-1 whitespace-nowrap"><CalendarDays className="size-3.5 text-teal-600" />{date}</span>
      <span className="flex items-center gap-1 whitespace-nowrap"><Clock className="size-3.5 text-teal-600" />{fmtTime(now)} WIT</span>
    </span>
  );
}

type SearchRes = Awaited<ReturnType<typeof globalSearch>>;
function GlobalSearch() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [res, setRes] = useState<SearchRes | null>(null);
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (q.trim().length < 2) { setRes(null); return; }
    let cancelled = false;
    const t = setTimeout(() => {
      start(async () => {
        try {
          const data = await globalSearch(q);
          if (!cancelled) setRes(data);
        } catch {
          if (!cancelled) setRes({ products: [], customers: [], orders: [] });
        }
      });
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q]);
  useEffect(() => {
    const onDoc = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key === "k") { e.preventDefault(); inputRef.current?.focus(); } };
    document.addEventListener("mousedown", onDoc); document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, []);
  const go = (href: string) => { setOpen(false); setQ(""); router.push(href); };
  const empty = res && !res.products.length && !res.customers.length && !res.orders.length;

  return (
    <div ref={ref} className="relative w-full max-w-md">
      <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-stone-400" />
      <input ref={inputRef} value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
        placeholder="Cari produk, pelanggan, atau no. order…" aria-label="Pencarian global"
        className="w-full h-11 rounded-xl bg-cream-50 border border-cream-200 pl-10 pr-14 text-sm focus:outline-none focus:bg-white focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 transition" />
      <kbd className="hidden lg:block absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-semibold text-stone-400 border border-cream-300 rounded-md px-1.5 py-0.5">⌘K</kbd>
      {open && q.trim().length >= 2 && (
        <div className="absolute z-50 mt-2 w-full card shadow-pop p-2 animate-pop-in max-h-[70vh] overflow-y-auto">
          {pending && !res && <p className="p-3 text-sm text-stone-500">Mencari…</p>}
          {empty && <p className="p-3 text-sm text-stone-500">Tidak ada hasil untuk “{q}”.</p>}
          {res?.products.length ? <p className="px-2 pt-1 pb-1 text-[11px] font-bold uppercase text-stone-400">Produk</p> : null}
          {res?.products.map((p) => (
            <button key={p.id} onClick={() => go(`/pos?q=${encodeURIComponent(p.name)}`)} className="w-full flex items-center gap-3 rounded-lg p-2 hover:bg-cream-50 text-left cursor-pointer">
              <Coffee className="size-4 text-coffee-500" /><span className="flex-1 text-sm font-medium">{p.name}</span><span className="text-xs text-stone-500">{rupiah(p.price)}</span>
            </button>
          ))}
          {res?.customers.length ? <p className="px-2 pt-2 pb-1 text-[11px] font-bold uppercase text-stone-400">Pelanggan</p> : null}
          {res?.customers.map((c) => (
            <button key={c.id} onClick={() => go(`/customers?q=${encodeURIComponent(c.name)}`)} className="w-full flex items-center gap-3 rounded-lg p-2 hover:bg-cream-50 text-left cursor-pointer">
              <Users className="size-4 text-teal-600" /><span className="flex-1 text-sm font-medium">{c.name}</span><span className="text-xs text-stone-500">{c.phone}</span>
            </button>
          ))}
          {res?.orders.length ? <p className="px-2 pt-2 pb-1 text-[11px] font-bold uppercase text-stone-400">Pesanan</p> : null}
          {res?.orders.map((o) => (
            <button key={o.id} onClick={() => go(`/orders?q=${o.code}`)} className="w-full flex items-center gap-3 rounded-lg p-2 hover:bg-cream-50 text-left cursor-pointer">
              <ReceiptText className="size-4 text-ocean-500" /><span className="flex-1 text-sm font-medium">{o.code}</span><span className="text-xs text-stone-500">{rupiah(o.total)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function useOutside<T extends HTMLElement>(close: () => void) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const f = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && close();
    document.addEventListener("mousedown", f);
    return () => document.removeEventListener("mousedown", f);
  }, [close]);
  return ref;
}

function Notifications({ notif }: { notif: Notif }) {
  const [open, setOpen] = useState(false);
  const ref = useOutside<HTMLDivElement>(() => setOpen(false));
  const count = notif.lowStock.length;
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(!open)} aria-label={`Notifikasi (${count})`} className="relative grid place-items-center size-10 md:size-11 rounded-xl border border-cream-200 bg-white hover:bg-cream-50 transition cursor-pointer">
        <Bell className="size-4 md:size-5 text-forest-800" />
        {count > 0 && <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 grid place-items-center rounded-full bg-coffee-600 text-white text-[10px] font-bold ring-2 ring-white">{count}</span>}
      </button>
      {open && (
        <div className="fixed inset-x-4 top-[68px] sm:absolute sm:inset-auto sm:right-0 sm:top-auto sm:mt-2 z-50 sm:w-80 card shadow-pop animate-pop-in overflow-hidden">
          <div className="px-4 py-3 border-b border-cream-200 font-bold text-forest-900">Notifikasi</div>
          <div className="max-h-96 overflow-y-auto">
            {notif.lowStock.map((p) => (
              <Link key={p.id} href="/inventory" onClick={() => setOpen(false)} className="flex gap-3 px-4 py-3 hover:bg-cream-50 border-b border-cream-100">
                <span className="grid place-items-center size-9 rounded-xl bg-amber-50 text-amber-600 shrink-0"><AlertTriangle className="size-4" /></span>
                <span className="text-sm"><b className="text-forest-900">{p.name}</b> hampir habis<br /><span className="text-xs text-stone-500">Sisa stok: {p.stock}</span></span>
              </Link>
            ))}
            {notif.recent.map((o) => (
              <Link key={o.id} href={`/orders?q=${o.code}`} onClick={() => setOpen(false)} className="flex gap-3 px-4 py-3 hover:bg-cream-50 border-b border-cream-100">
                <span className="grid place-items-center size-9 rounded-xl bg-forest-50 text-forest-600 shrink-0"><ReceiptText className="size-4" /></span>
                <span className="text-sm"><b className="text-forest-900">{o.code}</b> dibayar<br /><span className="text-xs text-stone-500">{rupiah(o.total)} · {fmtTime(o.createdAt)} WIT</span></span>
              </Link>
            ))}
            {!notif.lowStock.length && !notif.recent.length && <p className="p-6 text-center text-sm text-stone-500">Belum ada notifikasi.</p>}
          </div>
        </div>
      )}
    </div>
  );
}

function ProfileMenu({ user }: { user: ShellUser }) {
  const [open, setOpen] = useState(false);
  const ref = useOutside<HTMLDivElement>(() => setOpen(false));
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(!open)} aria-label="Menu profil" className="flex items-center gap-2.5 rounded-xl p-0.5 md:p-1 xl:pr-3 hover:bg-cream-50 border border-transparent hover:border-cream-200 transition cursor-pointer">
        <Avatar name={user.name} className="size-10 text-sm" />
        <span className="hidden xl:block text-left leading-tight">
          <span className="block text-sm font-bold text-forest-900">{user.name}</span>
          <span className="block text-xs text-stone-500">{ROLE_LABEL[user.role]}</span>
        </span>
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-60 card shadow-pop p-2 animate-pop-in">
          <div className="px-3 py-2 border-b border-cream-100 mb-1">
            <p className="text-sm font-bold text-forest-900">{user.name}</p>
            <p className="text-xs text-stone-500 truncate">{user.email}</p>
          </div>
          <Link href="/profile" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-cream-50"><User className="size-4 text-teal-600" />Profil saya</Link>
          {user.role === "ADMIN" && <Link href="/settings" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-cream-50"><Settings className="size-4 text-teal-600" />Pengaturan</Link>}
          <Link href="/help" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-cream-50"><CircleHelp className="size-4 text-teal-600" />Bantuan</Link>
          <LogoutButton className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50 cursor-pointer disabled:opacity-50" />
        </div>
      )}
    </div>
  );
}

function SyncBadge() {
  const { isOnline, syncing, pendingOrders, syncNow } = useSync();
  const pending = pendingOrders.length;
  return (
    <button
      onClick={() => void syncNow(false)}
      disabled={syncing}
      title={isOnline ? "Status koneksi: Online (klik untuk sinkronisasi)" : "Mode Offline: transaksi disimpan lokal"}
      className={cn(
        "relative flex items-center justify-center gap-1.5 size-10 md:w-auto md:h-11 md:px-3 rounded-xl border text-xs font-bold transition cursor-pointer shrink-0",
        !isOnline
          ? "bg-amber-50 border-amber-200 text-amber-800"
          : pending > 0
            ? "bg-ocean-50 border-ocean-100 text-ocean-600"
            : "bg-white border-cream-200 text-forest-700 hover:bg-cream-50"
      )}
    >
      {syncing ? (
        <RefreshCw className="size-4 animate-spin" />
      ) : isOnline ? (
        <Wifi className="size-4 text-forest-600" />
      ) : (
        <WifiOff className="size-4 text-amber-600" />
      )}
      <span className="hidden md:inline">{syncing ? "Sinkron…" : isOnline ? "Online" : "Offline"}</span>
      {pending > 0 && (
        <span className="md:static absolute -top-1 -right-1 min-w-5 h-5 px-1.5 grid place-items-center rounded-full bg-coffee-600 text-white text-[10px] font-extrabold ring-2 ring-white md:ring-0">
          {pending}
        </span>
      )}
    </button>
  );
}

export function Shell({ user, notif, children }: { user: ShellUser; notif: Notif; children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [mobileSearch, setMobileSearch] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const path = usePathname();
  useEffect(() => { setCollapsed(localStorage.getItem("ppr_sidebar") === "1"); }, []);
  useEffect(() => {
    setDrawer(false);
    setMobileSearch(false);
    setPendingHref(null);
  }, [path]);
  useEffect(() => {
    if (!pendingHref) return;
    const timer = window.setTimeout(() => setPendingHref(null), 8000);
    return () => window.clearTimeout(timer);
  }, [pendingHref]);
  const toggle = () => { setCollapsed((c) => { localStorage.setItem("ppr_sidebar", c ? "0" : "1"); return !c; }); };
  const handleSelect = (href: string) => {
    setDrawer(false);
    if (href !== path && !path.startsWith(href + "/")) {
      setPendingHref(href);
    }
  };
  const desktopMode: CollapseMode = collapsed ? "always" : "tablet";
  const allowedNav = NAV.filter((n) => n.roles.includes(user.role));
  const bottomNav = ["/pos", "/orders", "/customers", "/dashboard"]
    .map((href) => allowedNav.find((n) => n.href === href))
    .filter((n): n is (typeof NAV)[number] => Boolean(n));

  return (
    <div className="min-h-dvh flex">
      {/* Desktop / tablet sidebar: rail on tablet, full on desktop unless collapsed */}
      <aside className={cn("hidden md:flex flex-col sticky top-0 h-dvh shrink-0 bg-white border-r border-cream-200 transition-[width] duration-200 w-20 pt-safe", !collapsed && "lg:w-64")}>
        <div className="flex flex-col flex-1 min-h-0">
          <Brand collapseMode={desktopMode} />
          <NavList role={user.role} collapseMode={desktopMode} pendingHref={pendingHref} onSelect={handleSelect} />
          <SidebarFooter user={user} collapseMode={desktopMode} />
        </div>
        <button onClick={toggle} aria-label={collapsed ? "Perluas sidebar" : "Ciutkan sidebar"}
          className="hidden lg:grid absolute -right-3 top-5 z-20 size-6 place-items-center rounded-full bg-white border border-cream-300 text-stone-500 hover:text-forest-700 shadow-sm cursor-pointer">
          {collapsed ? <ChevronsRight className="size-3.5" /> : <ChevronsLeft className="size-3.5" />}
        </button>
      </aside>

      {/* Mobile drawer (opened from Bottom Navbar "Menu") */}
      {drawer && (
        <div className="md:hidden fixed inset-0 z-[80]">
          <div className="absolute inset-0 bg-forest-900/40 animate-fade-in" onClick={() => setDrawer(false)} />
          <aside className="absolute left-0 top-0 bottom-0 w-72 bg-white flex flex-col shadow-pop animate-slide-in pt-safe pb-safe">
            <div className="flex items-center justify-between pr-3"><Brand collapseMode="never" />
              <button onClick={() => setDrawer(false)} aria-label="Tutup menu" className="grid place-items-center size-11 rounded-xl hover:bg-cream-100 cursor-pointer"><X className="size-5" /></button>
            </div>
            <NavList role={user.role} collapseMode="never" pendingHref={pendingHref} onSelect={handleSelect} />
            <SidebarFooter user={user} collapseMode="never" />
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-40 bg-cream-100/90 backdrop-blur-md border-b border-cream-200/80 pt-safe">
          {/* Mobile-first compact bar */}
          <div className="md:hidden flex items-center justify-between gap-2 px-4 min-h-[60px] py-2">
            <Link href="/pos" className="flex items-center gap-2.5 min-w-0 shrink">
              <Logo className="size-8 shrink-0" />
              <div className="leading-tight min-w-0">
                <p className="font-extrabold tracking-tight text-forest-900 text-sm whitespace-nowrap">PAPARISA</p>
                <LiveClock compact />
              </div>
            </Link>
            <div className="flex items-center gap-1.5 shrink-0">
              <button onClick={() => setMobileSearch((s) => !s)} aria-label="Pencarian" className="grid place-items-center size-10 rounded-xl border border-cream-200 bg-white hover:bg-cream-50 transition cursor-pointer">
                {mobileSearch ? <X className="size-4 text-forest-800" /> : <Search className="size-4 text-forest-800" />}
              </button>
              <SyncBadge />
              <Notifications notif={notif} />
              <ProfileMenu user={user} />
            </div>
          </div>
          {mobileSearch && <div className="md:hidden px-4 pb-3 animate-fade-in"><GlobalSearch /></div>}

          {/* Tablet & Desktop bar */}
          <div className="hidden md:flex items-center gap-3 px-6 lg:px-8 min-h-[76px] py-2">
            <div className="min-w-0 hidden lg:block">
              <h2 className="text-lg font-extrabold text-forest-900 whitespace-nowrap">Selamat datang, {user.name}!</h2>
              <LiveClock />
            </div>
            <div className="flex-1 flex justify-start lg:justify-center lg:px-4"><GlobalSearch /></div>
            <div className="flex items-center gap-2 shrink-0">
              <SyncBadge />
              <Notifications notif={notif} />
              <ProfileMenu user={user} />
            </div>
          </div>
        </header>
        <main className="flex-1 min-w-0 pb-20 md:pb-0">{children}</main>
      </div>

      {/* Mobile bottom navigation bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-cream-200 shadow-[0_-4px_20px_rgba(15,44,30,0.06)] pb-safe" aria-label="Navigasi utama mobile">
        <div className="grid grid-cols-5 h-16 px-1">
          {bottomNav.slice(0, 4).map((n) => {
            const displayPath = pendingHref ?? path;
            const active = displayPath === n.href || displayPath.startsWith(n.href + "/");
            const isPending = pendingHref === n.href && path !== n.href;
            const I = n.icon;
            return (
              <Link key={n.href} href={n.href} prefetch={false} onClick={() => handleSelect(n.href)} aria-current={active ? "page" : undefined}
                className={cn("flex flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-semibold transition",
                  active ? "text-forest-800" : "text-stone-500")}>
                <span className={cn("grid place-items-center w-10 h-7 rounded-full transition", active && "bg-forest-100 text-forest-800")}>
                  {isPending ? <Loader2 className="size-4 animate-spin" /> : <I className="size-4" />}
                </span>
                <span className="truncate max-w-full px-1">{n.href === "/pos" ? "Kasir" : n.label}</span>
              </Link>
            );
          })}
          <button onClick={() => setDrawer(true)} className="flex flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-semibold text-stone-500 cursor-pointer">
            <span className="grid place-items-center w-10 h-7 rounded-full"><Menu className="size-4" /></span>
            <span>Menu</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
