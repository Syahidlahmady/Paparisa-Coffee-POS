import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import NetInfo from "@react-native-community/netinfo";
import {
  DEFAULT_SETTINGS,
  getPendingOrders,
  getRecentLocalOrders,
  initDb,
  loadMenuSnapshot,
  saveOfflineOrder,
  type LocalCategory,
  type LocalOrder,
  type LocalProduct,
  type LocalSettings,
  type StoredOrderRow,
} from "./src/db";
import {
  clearSession,
  enterOfflineMode,
  loadSession,
  loginMobile,
  syncMenuFromServer,
  syncPendingOrders,
  type AuthSession,
} from "./src/sync";
import {
  connectBluetoothPrinter,
  formatReceiptText,
  printThermalReceipt,
  rupiah,
  scanBluetoothPrinters,
  type BluetoothDevice,
} from "./src/printer";

type CartLine = {
  product: LocalProduct;
  qty: number;
};

export default function App() {
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;

  const [booting, setBooting] = useState(true);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);

  // Login form
  const [serverUrl, setServerUrl] = useState("https://");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);

  // Local SQLite data
  const [categories, setCategories] = useState<LocalCategory[]>([]);
  const [products, setProducts] = useState<LocalProduct[]>([]);
  const [settings, setSettings] = useState<LocalSettings>(DEFAULT_SETTINGS);
  const [pendingCount, setPendingCount] = useState(0);
  const [recentOrders, setRecentOrders] = useState<StoredOrderRow[]>([]);

  // POS state
  const [selectedCat, setSelectedCat] = useState("all");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [heldCart, setHeldCart] = useState<{ items: CartLine[]; guestName: string; orderType: "DINE_IN" | "TAKE_AWAY" } | null>(null);
  const [guestName, setGuestName] = useState("");
  const [orderType, setOrderType] = useState<"DINE_IN" | "TAKE_AWAY">("DINE_IN");
  const [discountPct, setDiscountPct] = useState("0");
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [serverModalOpen, setServerModalOpen] = useState(false);

  // Checkout & Modals
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [payMethod, setPayMethod] = useState<"CASH" | "QRIS" | "DEBIT" | "TRANSFER">("CASH");
  const [cashReceived, setCashReceived] = useState("");
  const [receiptOrder, setReceiptOrder] = useState<LocalOrder | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  // Bluetooth Printer
  const [printerOpen, setPrinterOpen] = useState(false);
  const [printers, setPrinters] = useState<BluetoothDevice[]>([]);
  const [connectedPrinter, setConnectedPrinter] = useState<BluetoothDevice | null>(null);
  const [scanningBt, setScanningBt] = useState(false);

  const reloadLocal = useCallback(() => {
    const snap = loadMenuSnapshot();
    setCategories(snap.categories);
    setProducts(snap.products);
    setSettings(snap.settings);
    setDiscountPct(String(snap.settings.defaultDiscountRate || 0));
    setPendingCount(getPendingOrders().length);
    setRecentOrders(getRecentLocalOrders(40));
  }, []);

  const runSync = useCallback(
    async (activeSession: AuthSession, silent = false) => {
      if (syncing) return;
      setSyncing(true);
      try {
        const orderRes = await syncPendingOrders(activeSession);
        await syncMenuFromServer(activeSession);
        reloadLocal();
        if (!silent) {
          Alert.alert(
            "Sinkronisasi Berhasil",
            orderRes.synced > 0
              ? `${orderRes.synced} transaksi offline terkirim & katalog menu diperbarui.`
              : "Katalog menu & pengaturan terbaru berhasil diunduh."
          );
        }
      } catch (e) {
        if (!silent) Alert.alert("Mode Offline", e instanceof Error ? e.message : "Server belum terjangkau.");
      } finally {
        setSyncing(false);
      }
    },
    [reloadLocal, syncing]
  );

  // Boot SQLite & saved session
  useEffect(() => {
    initDb();
    reloadLocal();
    loadSession()
      .then((s) => {
        if (s) {
          setSession(s);
          setServerUrl(s.serverUrl);
        }
      })
      .finally(() => setBooting(false));
  }, [reloadLocal]);

  // Monitor internet status & auto-sync when online
  useEffect(() => {
    const unsub = NetInfo.addEventListener((state) => {
      const online = Boolean(state.isConnected && state.isInternetReachable !== false);
      setIsOnline(online);
      if (online && session && getPendingOrders().length > 0) {
        runSync(session, true);
      }
    });
    return () => unsub();
  }, [session, runSync]);

  const handleOfflineEnter = async () => {
    const s = await enterOfflineMode(serverUrl, email);
    setSession(s);
    reloadLocal();
  };

  const handleLogin = async () => {
    setLoginLoading(true);
    try {
      const s = await loginMobile(serverUrl, email, password);
      setSession(s);
      try {
        await syncMenuFromServer(s);
      } catch {}
      reloadLocal();
      setServerModalOpen(false);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Periksa URL server & akun Anda.";
      Alert.alert("Tidak Terhubung ke Server", msg, [
        { text: "Coba Lagi", style: "cancel" },
        { text: "Masuk Mode Offline", onPress: handleOfflineEnter },
      ]);
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = async () => {
    if (pendingCount > 0) {
      Alert.alert("Masih Ada Transaksi Offline", `Ada ${pendingCount} transaksi belum tersinkronisasi. Sinkronkan dulu sebelum keluar.`);
      return;
    }
    await clearSession();
    setSession(null);
    setCart([]);
  };

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter(
      (p) =>
        p.isAvailable &&
        (selectedCat === "all" || p.categoryId === selectedCat) &&
        (!q || p.name.toLowerCase().includes(q))
    );
  }, [products, selectedCat, search]);

  const addToCart = (p: LocalProduct) => {
    if (p.trackStock && p.stock <= 0) {
      Alert.alert("Stok Habis", `${p.name} sedang habis.`);
      return;
    }
    setCart((prev) => {
      const ex = prev.find((c) => c.product.id === p.id);
      if (ex) {
        if (p.trackStock && ex.qty + 1 > p.stock) {
          Alert.alert("Stok Terbatas", `Sisa stok ${p.name}: ${p.stock}`);
          return prev;
        }
        return prev.map((c) => (c.product.id === p.id ? { ...c, qty: c.qty + 1 } : c));
      }
      return [...prev, { product: p, qty: 1 }];
    });
  };

  const changeQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev.flatMap((c) => {
        if (c.product.id !== productId) return [c];
        const next = c.qty + delta;
        if (next <= 0) return [];
        if (delta > 0 && c.product.trackStock && next > c.product.stock) {
          Alert.alert("Stok Terbatas", `Sisa stok ${c.product.name}: ${c.product.stock}`);
          return [c];
        }
        return [{ ...c, qty: next }];
      })
    );
  };

  // Totals
  const subtotal = cart.reduce((a, b) => a + b.product.price * b.qty, 0);
  const discRate = Math.min(Math.max(Number(discountPct) || 0, 0), Math.max(settings.maxDiscountRate, settings.defaultDiscountRate));
  const discount = Math.round((subtotal * discRate) / 100);
  const afterDisc = subtotal - discount;
  const service = Math.round((afterDisc * settings.serviceRate) / 100);
  const tax = Math.round(((afterDisc + service) * settings.taxRate) / 100);
  const total = afterDisc + service + tax;
  const itemCount = cart.reduce((a, b) => a + b.qty, 0);

  const confirmCheckout = () => {
    const amountPaid = payMethod === "CASH" ? Number(cashReceived) || 0 : total;
    if (payMethod === "CASH" && amountPaid < total) {
      Alert.alert("Nominal Kurang", `Total pembayaran ${rupiah(total)}.`);
      return;
    }
    const now = new Date();
    const ymd = now.toISOString().slice(2, 10).replace(/-/g, "");
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    const order: LocalOrder = {
      code: `PPR-OFF-${ymd}-${rand}`,
      cashierName: session?.user.name || "Kasir",
      guestName: guestName.trim() || null,
      orderType,
      subtotal,
      discount,
      tax,
      service,
      total,
      paymentMethod: payMethod,
      amountPaid,
      change: Math.max(0, amountPaid - total),
      note: [guestName.trim() ? `Atas nama: ${guestName.trim()}` : null, !isOnline || session?.offlineOnly ? "Transaksi Offline" : null].filter(Boolean).join(" · ") || null,
      createdAt: now.toISOString(),
      items: cart.map((c) => ({
        productId: c.product.id,
        name: c.product.name,
        price: c.product.price,
        quantity: c.qty,
        options: null,
        note: null,
        subtotal: c.product.price * c.qty,
      })),
    };

    // 1. Always save locally first (100% offline-safe!)
    saveOfflineOrder(order);
    reloadLocal();
    setCart([]);
    setGuestName("");
    setCashReceived("");
    setCheckoutOpen(false);
    setMobileCartOpen(false);
    setReceiptOrder(order);

    // 2. Try syncing immediately in background if online & logged in with token
    if (isOnline && session && session.token) {
      runSync(session, true);
    }
  };

  const handlePrint = async (order: LocalOrder) => {
    try {
      const res = await printThermalReceipt(order, settings);
      if (res.printed) {
        Alert.alert("Struk Dicetak", `Struk ${order.code} berhasil dikirim ke printer thermal.`);
      } else {
        Alert.alert(
          "Pratinjau Struk (Mode Expo Go)",
          "Modul Bluetooth Thermal aktif saat sudah di-build menjadi APK Android.\n\n" + res.text
        );
      }
    } catch (e) {
      Alert.alert("Gagal Mencetak", e instanceof Error ? e.message : "Pastikan printer Bluetooth tersambung.");
    }
  };

  const handleScanBt = async () => {
    setScanningBt(true);
    try {
      const res = await scanBluetoothPrinters();
      setPrinters(res.devices);
      if (!res.nativeAvailable) {
        Alert.alert("Info Printer Bluetooth", "Pencarian printer thermal Bluetooth memerlukan build APK Android (EAS Build), tidak tersedia di Expo Go.");
      }
    } catch (e) {
      Alert.alert("Bluetooth Error", e instanceof Error ? e.message : "Gagal memindai printer.");
    } finally {
      setScanningBt(false);
    }
  };

  const handleConnectBt = async (d: BluetoothDevice) => {
    try {
      await connectBluetoothPrinter(d.address);
      setConnectedPrinter(d);
      Alert.alert("Printer Terhubung", `${d.name} siap mencetak struk.`);
    } catch (e) {
      Alert.alert("Gagal Menyambungkan", e instanceof Error ? e.message : "Coba nyalakan ulang printer.");
    }
  };

  if (booting) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color="#1b4d33" />
      </View>
    );
  }

  /* ---------------- LOGIN SCREEN ---------------- */
  if (!session) {
    return (
      <SafeAreaView style={s.loginWrap}>
        <StatusBar style="light" backgroundColor="#1b4d33" />
        <ScrollView contentContainerStyle={s.loginScroll} keyboardShouldPersistTaps="handled">
          <View style={s.loginCard}>
            <Text style={s.brand}>PAPARISA COFFEE · BANDA NEIRA</Text>
            <Text style={s.loginTitle}>Kasir POS Offline-First</Text>
            <Text style={s.loginSub}>Masuk sekali saat online untuk mengunduh menu. Setelah itu kasir tetap bisa transaksi walau internet/listrik padam.</Text>

            <Text style={s.label}>URL Server (Vercel / Railway / Lokal)</Text>
            <TextInput value={serverUrl} onChangeText={setServerUrl} autoCapitalize="none" autoCorrect={false} style={s.input} placeholder="https://pos.paparisa.id" />

            <Text style={s.label}>Email Kasir / Admin</Text>
            <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" style={s.input} placeholder="nama@paparisa.id" />

            <Text style={s.label}>Kata Sandi</Text>
            <TextInput value={password} onChangeText={setPassword} secureTextEntry style={s.input} placeholder="••••••••" />

            <Pressable style={s.btnFull} onPress={handleLogin} disabled={loginLoading}>
              {loginLoading ? <ActivityIndicator color="#fff" /> : <Text style={s.btnPrimaryText}>Masuk & Unduh Menu</Text>}
            </Pressable>

            <Pressable style={s.btnFullOutline} onPress={handleOfflineEnter} disabled={loginLoading}>
              <Text style={s.btnOutlineText}>Masuk Mode Offline (Tanpa Server)</Text>
            </Pressable>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  /* ---------------- CART VIEW (SHARED TABLET & PHONE) ---------------- */
  const renderCart = () => (
    <View style={s.cartBox}>
      <View style={s.cartHeader}>
        <View>
          <Text style={s.cartTitle}>Current Sale</Text>
          <Text style={s.cartSub}>{session.user.name} · {itemCount} item</Text>
        </View>
        <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
          {cart.length > 0 && !heldCart && (
            <Pressable onPress={() => { setHeldCart({ items: cart, guestName, orderType }); setCart([]); setGuestName(""); Alert.alert("Pesanan Ditahan", "Antrean lain bisa langsung dilayani. Tekan 'Lanjutkan' untuk memanggil kembali."); }}>
              <Text style={{ color: "#105e62", fontWeight: "700", fontSize: 12 }}>Tahan</Text>
            </Pressable>
          )}
          {heldCart && cart.length === 0 && (
            <Pressable onPress={() => { setCart(heldCart.items); setGuestName(heldCart.guestName); setOrderType(heldCart.orderType); setHeldCart(null); }}>
              <Text style={{ color: "#1b4d33", fontWeight: "800", fontSize: 12 }}>Lanjutkan ({heldCart.items.reduce((a, b) => a + b.qty, 0)})</Text>
            </Pressable>
          )}
          {cart.length > 0 && (
            <Pressable onPress={() => { setCart([]); setGuestName(""); }}>
              <Text style={{ color: "#dc2626", fontWeight: "700", fontSize: 12 }}>Clear</Text>
            </Pressable>
          )}
        </View>
      </View>

      <View style={s.toggleRow}>
        {(["DINE_IN", "TAKE_AWAY"] as const).map((t) => (
          <Pressable key={t} onPress={() => setOrderType(t)} style={[s.toggleBtn, orderType === t && s.toggleBtnActive]}>
            <Text style={[s.toggleText, orderType === t && s.toggleTextActive]}>{t === "DINE_IN" ? "Dine In" : "Take Away"}</Text>
          </Pressable>
        ))}
      </View>

      <TextInput
        value={guestName}
        onChangeText={setGuestName}
        placeholder="Atas nama pelanggan (mis. Kak Budi)…"
        style={[s.input, { height: 38, fontSize: 12, marginBottom: 8 }]}
      />

      <ScrollView style={{ flex: 1 }}>
        {cart.length === 0 ? (
          <Text style={s.emptyCart}>Keranjang kosong. Pilih menu di katalog.</Text>
        ) : (
          cart.map((c) => (
            <View key={c.product.id} style={s.cartItem}>
              <View style={{ flex: 1 }}>
                <Text style={s.cartItemName}>{c.product.name}</Text>
                <Text style={s.cartItemPrice}>{rupiah(c.product.price)} × {c.qty}</Text>
              </View>
              <View style={s.qtyRow}>
                <Pressable style={s.qtyBtn} onPress={() => changeQty(c.product.id, -1)}><Text style={s.qtyBtnText}>−</Text></Pressable>
                <Text style={s.qtyVal}>{c.qty}</Text>
                <Pressable style={[s.qtyBtn, { backgroundColor: "#1b4d33" }]} onPress={() => changeQty(c.product.id, 1)}><Text style={[s.qtyBtnText, { color: "#fff" }]}>+</Text></Pressable>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      <View style={s.totalsBox}>
        <View style={s.totRow}><Text style={s.totLabel}>Subtotal</Text><Text style={s.totVal}>{rupiah(subtotal)}</Text></View>
        <View style={[s.totRow, { alignItems: "center" }]}>
          <Text style={s.totLabel}>Diskon (%)</Text>
          <TextInput value={discountPct} onChangeText={setDiscountPct} keyboardType="numeric" style={s.discInput} />
        </View>
        {discount > 0 && <View style={s.totRow}><Text style={{ color: "#dc2626", fontSize: 12 }}>Potongan</Text><Text style={{ color: "#dc2626", fontWeight: "700", fontSize: 12 }}>-{rupiah(discount)}</Text></View>}
        {tax > 0 && <View style={s.totRow}><Text style={s.totLabel}>Pajak ({settings.taxRate}%)</Text><Text style={s.totVal}>{rupiah(tax)}</Text></View>}
        <View style={[s.totRow, s.grandRow]}>
          <Text style={s.grandLabel}>Total</Text>
          <Text style={s.grandVal}>{rupiah(total)}</Text>
        </View>
        <Pressable style={[s.btnCoffee, !cart.length && { opacity: 0.4 }]} disabled={!cart.length} onPress={() => { setCashReceived(String(total)); setCheckoutOpen(true); }}>
          <Text style={s.btnPrimaryText}>Checkout · {rupiah(total)}</Text>
        </Pressable>
      </View>
    </View>
  );

  /* ---------------- MAIN POS WORKSPACE ---------------- */
  return (
    <SafeAreaView style={s.screen}>
      <StatusBar style="light" backgroundColor="#1b4d33" />

      {/* Top Bar */}
      <View style={s.topBar}>
        <View>
          <Text style={s.topBrand}>PAPARISA POS</Text>
          <Text style={s.topStatus}>
            {isOnline ? "● Online" : "● Offline (Lokal Aktif)"}
            {connectedPrinter ? ` · 🖨 ${connectedPrinter.name}` : ""}
          </Text>
        </View>
        <View style={s.topActions}>
          <Pressable style={[s.pill, pendingCount > 0 && { backgroundColor: "#d97706" }]} onPress={() => (session.token ? runSync(session, false) : setServerModalOpen(true))} disabled={syncing}>
            <Text style={s.pillText}>{syncing ? "Sync…" : pendingCount > 0 ? `Sync (${pendingCount})` : "Sync"}</Text>
          </Pressable>
          <Pressable style={s.pill} onPress={() => setServerModalOpen(true)}>
            <Text style={s.pillText}>Server</Text>
          </Pressable>
          <Pressable style={s.pill} onPress={() => { setPrinterOpen(true); handleScanBt(); }}>
            <Text style={s.pillText}>Printer</Text>
          </Pressable>
          <Pressable style={s.pill} onPress={() => setHistoryOpen(true)}>
            <Text style={s.pillText}>Riwayat</Text>
          </Pressable>
          <Pressable style={[s.pill, { backgroundColor: "#991b1b" }]} onPress={handleLogout}>
            <Text style={s.pillText}>Keluar</Text>
          </Pressable>
        </View>
      </View>

      {/* Main Split Workspace */}
      <View style={s.body}>
        <View style={{ flex: 1, padding: 12 }}>
          <TextInput value={search} onChangeText={setSearch} placeholder="Cari menu…" style={s.searchInput} />

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 44, marginBottom: 10 }}>
            {[{ id: "all", name: "Semua" }, ...categories].map((c) => (
              <Pressable key={c.id} onPress={() => setSelectedCat(c.id)} style={[s.catChip, selectedCat === c.id && s.catChipActive]}>
                <Text style={[s.catChipText, selectedCat === c.id && { color: "#fff" }]}>{c.name}</Text>
              </Pressable>
            ))}
          </ScrollView>

          <FlatList
            data={filteredProducts}
            key={isTablet ? "tab" : "mob"}
            numColumns={isTablet ? 3 : 2}
            keyExtractor={(item) => item.id}
            columnWrapperStyle={{ gap: 10 }}
            contentContainerStyle={{ gap: 10, paddingBottom: 90 }}
            renderItem={({ item }) => (
              <Pressable style={s.prodCard} onPress={() => addToCart(item)}>
                <Text style={s.prodName} numberOfLines={2}>{item.name}</Text>
                <Text style={s.prodPrice}>{rupiah(item.price)}</Text>
                {item.trackStock && <Text style={[s.prodStock, item.stock <= 5 && { color: "#d97706" }]}>Stok: {item.stock}</Text>}
              </Pressable>
            )}
            ListEmptyComponent={<Text style={s.emptyCart}>Belum ada menu. Tekan Sync saat online.</Text>}
          />
        </View>

        {isTablet && <View style={s.tabletCart}>{renderCart()}</View>}
      </View>

      {/* Mobile Floating Cart Bar */}
      {!isTablet && itemCount > 0 && (
        <Pressable style={s.mobileCartBar} onPress={() => setMobileCartOpen(true)}>
          <Text style={s.btnPrimaryText}>{itemCount} item di keranjang</Text>
          <Text style={s.btnPrimaryText}>{rupiah(total)} →</Text>
        </Pressable>
      )}

      {/* Mobile Cart Modal */}
      <Modal visible={mobileCartOpen} animationType="slide" onRequestClose={() => setMobileCartOpen(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }}>
          <Pressable style={s.closeBar} onPress={() => setMobileCartOpen(false)}><Text style={{ fontWeight: "700", color: "#1b4d33" }}>← Kembali ke Menu</Text></Pressable>
          {renderCart()}
        </SafeAreaView>
      </Modal>

      {/* Checkout Modal */}
      <Modal visible={checkoutOpen} transparent animationType="fade" onRequestClose={() => setCheckoutOpen(false)}>
        <View style={s.modalBg}>
          <View style={s.modalCard}>
            <Text style={s.modalTitle}>Checkout · {rupiah(total)}</Text>
            <View style={s.methodRow}>
              {(["CASH", "QRIS", "DEBIT", "TRANSFER"] as const).map((m) => (
                <Pressable key={m} onPress={() => setPayMethod(m)} style={[s.methodBtn, payMethod === m && s.methodBtnActive]}>
                  <Text style={[s.methodText, payMethod === m && { color: "#6f4630" }]}>{m}</Text>
                </Pressable>
              ))}
            </View>
            {payMethod === "CASH" && (
              <>
                <Text style={s.label}>Uang Diterima (Rp)</Text>
                <TextInput value={cashReceived} onChangeText={setCashReceived} keyboardType="numeric" style={s.input} />
                <View style={s.quickCashRow}>
                  {[total, Math.ceil(total / 50000) * 50000, Math.ceil(total / 100000) * 100000].map((v, i) => (
                    <Pressable key={i} style={s.quickBtn} onPress={() => setCashReceived(String(v))}>
                      <Text style={{ fontSize: 11, fontWeight: "700", color: "#1b4d33" }}>{i === 0 ? "Pas" : rupiah(v)}</Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={s.changeText}>
                  Kembalian: {rupiah(Math.max(0, (Number(cashReceived) || 0) - total))}
                </Text>
              </>
            )}
            <View style={s.modalBtns}>
              <Pressable style={s.btnOutline} onPress={() => setCheckoutOpen(false)}><Text style={s.btnOutlineText}>Batal</Text></Pressable>
              <Pressable style={s.btnPrimary} onPress={confirmCheckout}><Text style={s.btnPrimaryText}>Konfirmasi Bayar</Text></Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Receipt Modal */}
      <Modal visible={!!receiptOrder} transparent animationType="fade" onRequestClose={() => setReceiptOrder(null)}>
        <View style={s.modalBg}>
          <View style={s.modalCard}>
            <Text style={s.modalTitle}>Transaksi Berhasil</Text>
            <ScrollView style={s.receiptScroll}>
              <Text style={s.receiptMono}>{receiptOrder ? formatReceiptText(receiptOrder, settings) : ""}</Text>
            </ScrollView>
            <View style={s.modalBtns}>
              <Pressable style={s.btnOutline} onPress={() => receiptOrder && handlePrint(receiptOrder)}>
                <Text style={s.btnOutlineText}>Cetak Bluetooth</Text>
              </Pressable>
              <Pressable style={s.btnPrimary} onPress={() => setReceiptOrder(null)}>
                <Text style={s.btnPrimaryText}>Order Baru</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Printer Bluetooth Modal */}
      <Modal visible={printerOpen} transparent animationType="fade" onRequestClose={() => setPrinterOpen(false)}>
        <View style={s.modalBg}>
          <View style={s.modalCard}>
            <Text style={s.modalTitle}>Printer Thermal Bluetooth</Text>
            <Text style={s.loginSub}>Pilih printer 58mm/80mm yang sudah di-pair di pengaturan Bluetooth Android.</Text>
            {scanningBt ? <ActivityIndicator color="#1b4d33" style={{ marginVertical: 20 }} /> : (
              <ScrollView style={{ maxHeight: 220 }}>
                {printers.length === 0 ? (
                  <Text style={s.emptyCart}>Tidak ada printer terdeteksi.</Text>
                ) : (
                  printers.map((d) => (
                    <Pressable key={d.address} style={s.printerRow} onPress={() => handleConnectBt(d)}>
                      <Text style={{ fontWeight: "700", color: "#0f2c1e" }}>{d.name}</Text>
                      <Text style={{ fontSize: 11, color: "#57534e" }}>{d.address}</Text>
                    </Pressable>
                  ))
                )}
              </ScrollView>
            )}
            <View style={s.modalBtns}>
              <Pressable style={s.btnOutline} onPress={handleScanBt}><Text style={s.btnOutlineText}>Pindai Ulang</Text></Pressable>
              <Pressable style={s.btnPrimary} onPress={() => setPrinterOpen(false)}><Text style={s.btnPrimaryText}>Tutup</Text></Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Local History & Sync Queue Modal */}
      <Modal visible={historyOpen} transparent animationType="fade" onRequestClose={() => setHistoryOpen(false)}>
        <View style={s.modalBg}>
          <View style={s.modalCard}>
            <Text style={s.modalTitle}>Riwayat & Antrean Sync ({pendingCount} pending)</Text>
            <ScrollView style={{ maxHeight: 340 }}>
              {recentOrders.map((row) => (
                <View key={row.code} style={s.histRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: "700", fontSize: 13, color: "#0f2c1e" }}>{row.code}</Text>
                    <Text style={{ fontSize: 12, color: "#57534e" }}>{rupiah(row.order.total)} · {row.order.paymentMethod}</Text>
                  </View>
                  <Text style={[s.badge, row.status === "SYNCED" ? s.badgeOk : s.badgeWait]}>
                    {row.status === "SYNCED" ? "TERKIRIM" : "PENDING"}
                  </Text>
                  <Pressable onPress={() => { setHistoryOpen(false); setReceiptOrder(row.order); }} style={{ marginLeft: 8 }}>
                    <Text style={{ color: "#105e62", fontWeight: "700", fontSize: 12 }}>Struk</Text>
                  </Pressable>
                </View>
              ))}
              {recentOrders.length === 0 && <Text style={s.emptyCart}>Belum ada transaksi lokal.</Text>}
            </ScrollView>
            <Pressable style={[s.btnFull, { marginTop: 14 }]} onPress={() => setHistoryOpen(false)}>
              <Text style={s.btnPrimaryText}>Tutup</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Server Settings & Reconnect Modal */}
      <Modal visible={serverModalOpen} transparent animationType="fade" onRequestClose={() => setServerModalOpen(false)}>
        <View style={s.modalBg}>
          <View style={s.modalCard}>
            <Text style={s.modalTitle}>Pengaturan Server & Sync</Text>
            <Text style={s.loginSub}>Hubungkan ke server cloud/lokal untuk sinkronisasi transaksi offline tanpa kehilangan data.</Text>
            <Text style={s.label}>URL Server</Text>
            <TextInput value={serverUrl} onChangeText={setServerUrl} autoCapitalize="none" autoCorrect={false} style={s.input} />
            <Text style={s.label}>Email</Text>
            <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" style={s.input} />
            <Text style={s.label}>Kata Sandi</Text>
            <TextInput value={password} onChangeText={setPassword} secureTextEntry style={s.input} />
            <View style={s.modalBtns}>
              <Pressable style={s.btnOutline} onPress={() => setServerModalOpen(false)}><Text style={s.btnOutlineText}>Tutup</Text></Pressable>
              <Pressable style={s.btnPrimary} onPress={handleLogin} disabled={loginLoading}>
                {loginLoading ? <ActivityIndicator color="#fff" /> : <Text style={s.btnPrimaryText}>Hubungkan</Text>}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#f8f4ec" },
  screen: { flex: 1, backgroundColor: "#f8f4ec" },
  loginWrap: { flex: 1, backgroundColor: "#1b4d33" },
  loginScroll: { flexGrow: 1, justifyContent: "center", padding: 20 },
  loginCard: { backgroundColor: "#fff", borderRadius: 24, padding: 24, maxWidth: 440, width: "100%", alignSelf: "center" },
  brand: { fontSize: 11, fontWeight: "800", letterSpacing: 1.5, color: "#8a5a3b" },
  loginTitle: { fontSize: 22, fontWeight: "800", color: "#0f2c1e", marginTop: 4 },
  loginSub: { fontSize: 12, color: "#57534e", marginTop: 6, marginBottom: 14, lineHeight: 18 },
  label: { fontSize: 12, fontWeight: "700", color: "#44403c", marginTop: 10, marginBottom: 4 },
  input: { height: 44, borderRadius: 12, borderWidth: 1, borderColor: "#e3d7c1", paddingHorizontal: 12, fontSize: 14, backgroundColor: "#fff" },
  topBar: { backgroundColor: "#1b4d33", paddingHorizontal: 14, paddingVertical: 10, flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 },
  topBrand: { color: "#fff", fontWeight: "800", fontSize: 15 },
  topStatus: { color: "#d5eadd", fontSize: 11, fontWeight: "600" },
  topActions: { flexDirection: "row", gap: 6 },
  pill: { backgroundColor: "#105e62", paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  pillText: { color: "#fff", fontSize: 11, fontWeight: "700" },
  body: { flex: 1, flexDirection: "row" },
  searchInput: { height: 42, borderRadius: 12, backgroundColor: "#fff", borderWidth: 1, borderColor: "#e3d7c1", paddingHorizontal: 12, marginBottom: 10 },
  catChip: { height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: "#fff", borderWidth: 1, borderColor: "#e3d7c1", justifyContent: "center", marginRight: 8 },
  catChipActive: { backgroundColor: "#1b4d33", borderColor: "#1b4d33" },
  catChipText: { fontSize: 12, fontWeight: "700", color: "#44403c" },
  prodCard: { flex: 1, backgroundColor: "#fff", borderRadius: 16, padding: 12, borderWidth: 1, borderColor: "#efe7d8", minHeight: 96, justifyContent: "space-between" },
  prodName: { fontSize: 14, fontWeight: "700", color: "#0f2c1e" },
  prodPrice: { fontSize: 14, fontWeight: "800", color: "#6f4630", marginTop: 6 },
  prodStock: { fontSize: 11, color: "#57534e", marginTop: 2 },
  tabletCart: { width: 340, backgroundColor: "#fff", borderLeftWidth: 1, borderLeftColor: "#efe7d8" },
  cartBox: { flex: 1, padding: 14 },
  cartHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  cartTitle: { fontSize: 17, fontWeight: "800", color: "#0f2c1e" },
  cartSub: { fontSize: 11, color: "#57534e" },
  toggleRow: { flexDirection: "row", backgroundColor: "#f8f4ec", borderRadius: 10, padding: 3, marginBottom: 10 },
  toggleBtn: { flex: 1, height: 32, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  toggleBtnActive: { backgroundColor: "#fff" },
  toggleText: { fontSize: 12, fontWeight: "700", color: "#78716c" },
  toggleTextActive: { color: "#1b4d33" },
  emptyCart: { textAlign: "center", color: "#78716c", fontSize: 13, paddingVertical: 28 },
  cartItem: { flexDirection: "row", alignItems: "center", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#f8f4ec" },
  cartItemName: { fontSize: 13, fontWeight: "700", color: "#0f2c1e" },
  cartItemPrice: { fontSize: 11, color: "#57534e" },
  qtyRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  qtyBtn: { width: 28, height: 28, borderRadius: 8, backgroundColor: "#f8f4ec", alignItems: "center", justifyContent: "center" },
  qtyBtnText: { fontWeight: "800", fontSize: 15, color: "#1b4d33" },
  qtyVal: { width: 22, textAlign: "center", fontWeight: "700" },
  totalsBox: { borderTopWidth: 1, borderTopColor: "#efe7d8", paddingTop: 10, gap: 6 },
  totRow: { flexDirection: "row", justifyContent: "space-between" },
  totLabel: { fontSize: 12, color: "#57534e" },
  totVal: { fontSize: 12, fontWeight: "700", color: "#0f2c1e" },
  discInput: { width: 56, height: 30, borderRadius: 8, borderWidth: 1, borderColor: "#e3d7c1", textAlign: "center", fontSize: 12, fontWeight: "700" },
  grandRow: { borderTopWidth: 1, borderTopColor: "#e3d7c1", paddingTop: 8, marginTop: 4 },
  grandLabel: { fontSize: 15, fontWeight: "800", color: "#0f2c1e" },
  grandVal: { fontSize: 18, fontWeight: "800", color: "#1b4d33" },
  btnPrimary: { flex: 1, height: 46, borderRadius: 12, backgroundColor: "#1b4d33", alignItems: "center", justifyContent: "center", paddingHorizontal: 14 },
  btnFull: { width: "100%", height: 48, borderRadius: 12, backgroundColor: "#1b4d33", alignItems: "center", justifyContent: "center", marginTop: 18 },
  btnFullOutline: { width: "100%", height: 46, borderRadius: 12, borderWidth: 1, borderColor: "#e3d7c1", backgroundColor: "#fdfbf7", alignItems: "center", justifyContent: "center", marginTop: 10 },
  btnCoffee: { height: 48, borderRadius: 14, backgroundColor: "#6f4630", alignItems: "center", justifyContent: "center", marginTop: 6 },
  btnPrimaryText: { color: "#fff", fontWeight: "800", fontSize: 14 },
  btnOutline: { flex: 1, height: 46, borderRadius: 12, borderWidth: 1, borderColor: "#e3d7c1", alignItems: "center", justifyContent: "center", paddingHorizontal: 14 },
  btnOutlineText: { color: "#0f2c1e", fontWeight: "700", fontSize: 13 },
  mobileCartBar: { position: "absolute", left: 12, right: 12, bottom: 14, height: 54, borderRadius: 16, backgroundColor: "#1b4d33", flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18, elevation: 5 },
  closeBar: { padding: 14, borderBottomWidth: 1, borderBottomColor: "#efe7d8" },
  modalBg: { flex: 1, backgroundColor: "rgba(15,44,30,0.5)", justifyContent: "center", padding: 18 },
  modalCard: { backgroundColor: "#fff", borderRadius: 22, padding: 20, maxWidth: 440, width: "100%", alignSelf: "center" },
  modalTitle: { fontSize: 18, fontWeight: "800", color: "#0f2c1e", marginBottom: 10 },
  methodRow: { flexDirection: "row", gap: 6, marginBottom: 10 },
  methodBtn: { flex: 1, height: 40, borderRadius: 10, borderWidth: 1, borderColor: "#e3d7c1", alignItems: "center", justifyContent: "center" },
  methodBtnActive: { borderColor: "#8a5a3b", backgroundColor: "#f7f1ec" },
  methodText: { fontSize: 11, fontWeight: "800", color: "#57534e" },
  quickCashRow: { flexDirection: "row", gap: 6, marginTop: 8 },
  quickBtn: { flex: 1, height: 34, borderRadius: 8, backgroundColor: "#eef6f1", alignItems: "center", justifyContent: "center" },
  changeText: { marginTop: 12, fontSize: 16, fontWeight: "800", color: "#1b4d33", textAlign: "center" },
  modalBtns: { flexDirection: "row", gap: 10, marginTop: 16 },
  receiptScroll: { maxHeight: 320, backgroundColor: "#fdfbf7", borderRadius: 12, padding: 12, borderWidth: 1, borderColor: "#efe7d8" },
  receiptMono: { fontFamily: "monospace", fontSize: 11, color: "#1c1917" },
  printerRow: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#f8f4ec" },
  histRow: { flexDirection: "row", alignItems: "center", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#f8f4ec" },
  badge: { fontSize: 10, fontWeight: "800", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, overflow: "hidden" },
  badgeOk: { backgroundColor: "#eef6f1", color: "#1b4d33" },
  badgeWait: { backgroundColor: "#fef3c7", color: "#b45309" },
});
