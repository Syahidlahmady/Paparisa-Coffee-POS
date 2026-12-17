"use client";

import type { StoreSettings } from "@/lib/auth";
import type { Receipt } from "@/components/receipt";

export type OfflineCategory = { id: string; name: string; slug: string; icon: string; sortOrder?: number };
export type OfflineProduct = {
  id: string; name: string; description: string | null; price: number; largePrice: number | null;
  image: string | null; categoryId: string; stock: number; trackStock: boolean;
  isAvailable: boolean; hasOptions: boolean; lowStockThreshold: number;
};
export type OfflineCustomer = { id: string; name: string; phone: string | null; points: number };

export type MenuSnapshot = {
  key: "current";
  syncedAt: string;
  categories: OfflineCategory[];
  products: OfflineProduct[];
  customers: OfflineCustomer[];
  settings: StoreSettings;
};

export type OutboxOrderPayload = {
  code: string;
  customerId: string | null;
  guestName: string;
  orderType: "DINE_IN" | "TAKE_AWAY";
  subtotal: number;
  discount: number;
  tax: number;
  service: number;
  total: number;
  paymentMethod: string;
  amountPaid: number;
  change: number;
  note: string | null;
  createdAt: string;
  items: {
    productId: string;
    name: string;
    price: number;
    quantity: number;
    options: string | null;
    note: string | null;
    subtotal: number;
  }[];
};

export type OutboxOrder = {
  code: string;
  status: "PENDING" | "FAILED";
  error?: string;
  createdAt: string;
  payload: OutboxOrderPayload;
  receipt: Receipt;
};

const DB_NAME = "paparisa_pos_pwa";
const DB_VERSION = 1;
const STORE_SNAPSHOT = "snapshot";
const STORE_OUTBOX = "outbox";

function openDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return Promise.resolve(null);
  return new Promise((resolve) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SNAPSHOT)) {
        db.createObjectStore(STORE_SNAPSHOT, { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
        const s = db.createObjectStore(STORE_OUTBOX, { keyPath: "code" });
        s.createIndex("createdAt", "createdAt", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

function txPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveMenuSnapshot(data: Omit<MenuSnapshot, "key">): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_SNAPSHOT, "readwrite");
    await txPromise(tx.objectStore(STORE_SNAPSHOT).put({ key: "current", ...data }));
  } finally {
    db.close();
  }
}

export async function loadMenuSnapshot(): Promise<MenuSnapshot | null> {
  const db = await openDb();
  if (!db) return null;
  try {
    const tx = db.transaction(STORE_SNAPSHOT, "readonly");
    const res = await txPromise(tx.objectStore(STORE_SNAPSHOT).get("current"));
    return (res as MenuSnapshot | undefined) ?? null;
  } finally {
    db.close();
  }
}

export async function deductSnapshotStock(items: { productId: string; quantity: number }[]): Promise<void> {
  const snap = await loadMenuSnapshot();
  if (!snap) return;
  const deduct = new Map<string, number>();
  for (const it of items) deduct.set(it.productId, (deduct.get(it.productId) ?? 0) + it.quantity);
  const products = snap.products.map((p) => {
    const q = deduct.get(p.id);
    if (!q || !p.trackStock) return p;
    return { ...p, stock: Math.max(0, p.stock - q) };
  });
  await saveMenuSnapshot({ ...snap, products });
}

export async function enqueueOutboxOrder(order: OutboxOrder): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_OUTBOX, "readwrite");
    await txPromise(tx.objectStore(STORE_OUTBOX).put(order));
  } finally {
    db.close();
  }
}

export async function getOutboxOrders(): Promise<OutboxOrder[]> {
  const db = await openDb();
  if (!db) return [];
  try {
    const tx = db.transaction(STORE_OUTBOX, "readonly");
    const rows = (await txPromise(tx.objectStore(STORE_OUTBOX).getAll())) as OutboxOrder[];
    return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } finally {
    db.close();
  }
}

export async function removeOutboxOrders(codes: string[]): Promise<void> {
  if (!codes.length) return;
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_OUTBOX, "readwrite");
    const store = tx.objectStore(STORE_OUTBOX);
    await Promise.all(codes.map((c) => txPromise(store.delete(c))));
  } finally {
    db.close();
  }
}

export async function updateOutboxError(code: string, error: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_OUTBOX, "readwrite");
    const store = tx.objectStore(STORE_OUTBOX);
    const existing = (await txPromise(store.get(code))) as OutboxOrder | undefined;
    if (existing) {
      await txPromise(store.put({ ...existing, status: "FAILED", error }));
    }
  } finally {
    db.close();
  }
}

/**
 * Clear cached authenticated data (IndexedDB snapshot & Service Worker caches) on logout
 * to prevent data leakage on shared POS devices.
 */
export async function clearClientAuthCaches(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    const db = await openDb();
    if (db) {
      try {
        const tx = db.transaction(STORE_SNAPSHOT, "readwrite");
        await txPromise(tx.objectStore(STORE_SNAPSHOT).clear());
      } finally {
        db.close();
      }
    }
  } catch {
    // ignore storage errors on logout
  }
  try {
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: "CLEAR_CACHE" });
    }
  } catch {
    // ignore SW cleanup errors on logout
  }
}
