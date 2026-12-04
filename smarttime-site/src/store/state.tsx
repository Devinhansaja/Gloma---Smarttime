"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

/**
 * Browser-side store state: the cart and the shopper/seller price view.
 * A cart line keeps what was shown when it was added (name, option, price, photo, shop) so the drawer can draw it
 * without a request. These prices are for display only: the server prices every order again (Phase 4).
 */
export type CartLine = {
  key: string; // shop handle (or "smarttime") + variant id
  variantId: string;
  productId: string;
  qty: number;
  name: string;
  option: string;
  price: number; // rupees, as displayed
  img: string; // thumbnail URL, may be empty
  tint: string;
  href: string;
  shop: string | null; // seller handle; null = Smarttime's own catalogue
  max: number; // stock when added
};
export type NewLine = Omit<CartLine, "key" | "qty">;

type Store = {
  ready: boolean;
  cart: CartLine[];
  add: (line: NewLine, qty?: number) => void;
  setQty: (key: string, qty: number) => void;
  remove: (key: string) => void;
  clear: () => void;
  count: number;
  drawer: boolean;
  setDrawer: (v: boolean) => void;
  canSeeSmart: boolean; // signed-in seller: may switch to the seller view
  seller: boolean; // seller view on: show Smart Price and margin on cards
  setSeller: (v: boolean) => void;
};

const Ctx = createContext<Store | null>(null);
const KEY = "st-store-v2";
const MAX_QTY = 20;
const lineKey = (l: NewLine) => `${l.shop ?? "smarttime"}:${l.variantId}`;
const valid = (l: unknown): l is CartLine => {
  const x = l as CartLine;
  return !!x && typeof x.key === "string" && typeof x.variantId === "string" && typeof x.name === "string" && Number.isFinite(x.price) && Number.isInteger(x.qty) && x.qty > 0;
};

export function StoreProvider({ children, canSeeSmart = false }: { children: React.ReactNode; canSeeSmart?: boolean }) {
  const [ready, setReady] = useState(false);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [drawer, setDrawer] = useState(false);
  const [seller, setSellerState] = useState(false);

  useEffect(() => {
    try {
      localStorage.removeItem("st-demo-v1"); // the earlier sample store's data
      const s = JSON.parse(localStorage.getItem(KEY) || "{}");
      if (Array.isArray(s.cart)) setCart(s.cart.filter(valid).slice(0, 50));
      if (typeof s.seller === "boolean") setSellerState(s.seller);
    } catch {}
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(KEY, JSON.stringify({ cart, seller })); } catch {}
  }, [ready, cart, seller]);

  const add = useCallback((line: NewLine, qty = 1) => {
    const key = lineKey(line);
    const cap = Math.max(1, Math.min(MAX_QTY, line.max || MAX_QTY));
    setCart((c) => (c.some((l) => l.key === key)
      ? c.map((l) => (l.key === key ? { ...l, ...line, qty: Math.min(l.qty + qty, cap) } : l))
      : [...c, { ...line, key, qty: Math.min(qty, cap) }]));
  }, []);
  const setQty = useCallback((key: string, qty: number) => {
    setCart((c) => (qty <= 0 ? c.filter((l) => l.key !== key) : c.map((l) => (l.key === key ? { ...l, qty: Math.min(qty, Math.max(1, Math.min(MAX_QTY, l.max || MAX_QTY))) } : l))));
  }, []);
  const remove = useCallback((key: string) => setCart((c) => c.filter((l) => l.key !== key)), []);
  const clear = useCallback(() => setCart([]), []);
  const setSeller = useCallback((v: boolean) => setSellerState(v), []);

  const value = useMemo<Store>(() => ({
    ready, cart, add, setQty, remove, clear, count: cart.reduce((s, l) => s + l.qty, 0),
    drawer, setDrawer, canSeeSmart, seller: canSeeSmart && seller, setSeller,
  }), [ready, cart, add, setQty, remove, clear, drawer, canSeeSmart, seller, setSeller]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useStore must be used inside <StoreProvider>");
  return v;
}
