"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { SELLER, type Product } from "./data";
import { deletePhotos } from "./photos";

/** Front-end only: cart, shopper/seller view and the seller's product list live in localStorage. */
type Line = { slug: string; qty: number };
type Store = {
  ready: boolean;
  cart: Line[];
  add: (slug: string, qty?: number) => void;
  setQty: (slug: string, qty: number) => void;
  remove: (slug: string) => void;
  clear: () => void;
  count: number;
  drawer: boolean;
  setDrawer: (v: boolean) => void;
  seller: boolean; // show Smart Price and profit on product cards
  setSeller: (v: boolean) => void;
  mine: string[]; // products in the seller's shop
  toggleMine: (slug: string) => void;
  prices: Record<string, number>; // seller's own selling price per product
  setPrice: (slug: string, v: number) => void;
  own: Product[]; // products the seller added themselves
  addOwn: (p: Product) => void;
  updateOwn: (p: Product) => void;
  removeOwn: (slug: string) => void;
  saveError: boolean; // browser storage full (usually too many large photos)
};

const Ctx = createContext<Store | null>(null);
const KEY = "st-demo-v1";

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [cart, setCart] = useState<Line[]>([]);
  const [drawer, setDrawer] = useState(false);
  const [seller, setSeller] = useState(false);
  const [mine, setMine] = useState<string[]>(SELLER.myProducts);
  const [prices, setPrices] = useState<Record<string, number>>({});
  const [own, setOwn] = useState<Product[]>([]);
  const [saveError, setSaveError] = useState(false);

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || "{}");
      if (Array.isArray(s.cart)) setCart(s.cart);
      if (typeof s.seller === "boolean") setSeller(s.seller);
      if (Array.isArray(s.mine)) setMine(s.mine);
      if (s.prices && typeof s.prices === "object") setPrices(s.prices);
      if (Array.isArray(s.own)) setOwn(s.own.filter((x: Product) => x && x.own && typeof x.slug === "string"));
    } catch {}
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify({ cart, seller, mine, prices, own }));
      setSaveError(false);
    } catch {
      setSaveError(true);
    }
  }, [ready, cart, seller, mine, prices, own]);

  const add = useCallback((slug: string, qty = 1) => {
    setCart((c) => (c.some((l) => l.slug === slug) ? c.map((l) => (l.slug === slug ? { ...l, qty: Math.min(l.qty + qty, 20) } : l)) : [...c, { slug, qty }]));
  }, []);
  const setQty = useCallback((slug: string, qty: number) => {
    setCart((c) => (qty <= 0 ? c.filter((l) => l.slug !== slug) : c.map((l) => (l.slug === slug ? { ...l, qty: Math.min(qty, 20) } : l))));
  }, []);
  const remove = useCallback((slug: string) => setCart((c) => c.filter((l) => l.slug !== slug)), []);
  const clear = useCallback(() => setCart([]), []);
  const toggleMine = useCallback((slug: string) => setMine((m) => (m.includes(slug) ? m.filter((x) => x !== slug) : [...m, slug])), []);
  const setPrice = useCallback((slug: string, v: number) => setPrices((p) => ({ ...p, [slug]: v })), []);
  const addOwn = useCallback((p: Product) => {
    setOwn((o) => [p, ...o]);
    setMine((m) => [p.slug, ...m.filter((x) => x !== p.slug)]);
  }, []);
  const updateOwn = useCallback((p: Product) => setOwn((o) => o.map((x) => (x.slug === p.slug ? p : x))), []);
  const removeOwn = useCallback((slug: string) => {
    setOwn((o) => o.filter((x) => x.slug !== slug));
    setMine((m) => m.filter((x) => x !== slug));
    deletePhotos(slug);
  }, []);

  const value = useMemo<Store>(() => ({
    ready, cart, add, setQty, remove, clear, count: cart.reduce((s, l) => s + l.qty, 0),
    drawer, setDrawer, seller, setSeller, mine, toggleMine, prices, setPrice, own, addOwn, updateOwn, removeOwn, saveError,
  }), [ready, cart, add, setQty, remove, clear, drawer, seller, mine, toggleMine, prices, setPrice, own, addOwn, updateOwn, removeOwn, saveError]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useStore must be used inside <StoreProvider>");
  return v;
}
