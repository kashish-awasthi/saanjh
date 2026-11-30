"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, errorText } from "@/lib/client-api";
import { rupees } from "@/lib/format";
import type { Cart } from "@/lib/types";
import { useAuth } from "@/components/AuthProvider";
import RequireAuth from "@/components/RequireAuth";
import ProductArt from "@/components/ProductArt";
import PriceSummary from "@/components/PriceSummary";

export default function CartPage() {
  return (
    <RequireAuth>
      <CartView />
    </RequireAuth>
  );
}

function CartView() {
  const { refreshCart } = useAuth();
  const [cart, setCart] = useState<Cart | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => setCart(await api<Cart>("/cart")), []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load
    load().catch((e) => setError(errorText(e)));
  }, [load]);

  async function change(sku: string, qty: number | null) {
    setError(null);
    try {
      const next = qty === null ? await api<Cart>(`/cart/${sku}`, { method: "DELETE" }) : await api<Cart>(`/cart/${sku}`, { method: "PATCH", body: { qty } });
      setCart(next);
      refreshCart();
    } catch (e) {
      setError(errorText(e));
    }
  }

  if (!cart) return <div className="py-24 text-center text-sm text-muted">Loading your bag…</div>;
  if (!cart.lines.length)
    return (
      <div className="mx-auto max-w-md px-4 py-24 text-center">
        <h1 className="font-display text-4xl font-semibold">Your bag is empty</h1>
        <p className="mt-2 text-muted">Find something you love in the new collection.</p>
        <Link href="/shop" className="btn btn-primary mt-6">Start shopping</Link>
      </div>
    );

  const toFree = cart.freeShippingAbove - (cart.pricing.subtotal - cart.pricing.discount);
  const problem = (sku: string) => cart.problems.find((p) => p.sku === sku)?.message;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-4xl font-semibold">Your bag</h1>
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
        <ul className="divide-y divide-line border-y border-line">
          {cart.lines.map((l) => (
            <li key={l.sku} className="flex gap-4 py-5">
              <Link href={`/product/${l.slug}`} className="h-32 w-24 shrink-0 overflow-hidden rounded-md bg-paper-2">
                <ProductArt name={l.name} image={l.image} color={l.colorHex} />
              </Link>
              <div className="flex flex-1 flex-col">
                <div className="flex justify-between gap-3">
                  <div>
                    <Link href={`/product/${l.slug}`} className="font-medium">{l.name}</Link>
                    <p className="text-sm text-muted">{l.color} · Size {l.size}</p>
                  </div>
                  <p className="font-semibold">{rupees(l.lineTotal)}</p>
                </div>
                {problem(l.sku) && <p className="mt-1 text-sm font-medium text-accent">{problem(l.sku)}</p>}
                <div className="mt-auto flex items-center gap-4 pt-3">
                  <select aria-label="Quantity" className="field !w-20 !py-1.5" value={l.qty} onChange={(e) => change(l.sku, Number(e.target.value))}>
                    {Array.from({ length: Math.max(l.qty, Math.min(10, l.stock)) }, (_, i) => i + 1).map((n) => <option key={n}>{n}</option>)}
                  </select>
                  <button className="text-sm text-muted underline hover:text-ink" onClick={() => change(l.sku, null)}>Remove</button>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <aside className="space-y-4">
          {toFree > 0 && <p className="rounded-lg bg-paper-2 px-4 py-3 text-sm">Add <b>{rupees(toFree)}</b> more for free shipping</p>}
          <PriceSummary pricing={cart.pricing} />
          {error && <p className="text-sm text-accent">{error}</p>}
          <Link href="/checkout" aria-disabled={cart.problems.length > 0}
            className={`btn btn-primary w-full ${cart.problems.length ? "pointer-events-none opacity-50" : ""}`}>
            Checkout
          </Link>
          {cart.problems.length > 0 && <p className="text-xs text-accent">Fix the items marked above to continue.</p>}
        </aside>
      </div>
    </div>
  );
}
