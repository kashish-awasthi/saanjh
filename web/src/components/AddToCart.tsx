"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, errorText } from "@/lib/client-api";
import { SIZE_ORDER } from "@/lib/format";
import type { Product } from "@/lib/types";
import { useAuth } from "./AuthProvider";
import WishlistButton from "./WishlistButton";

export default function AddToCart({ product }: { product: Product }) {
  const { user, refreshCart } = useAuth();
  const router = useRouter();
  const colors = [...new Map(product.variants.map((v) => [v.color, v.colorHex])).entries()];
  const [color, setColor] = useState(colors[0]?.[0]);
  const [size, setSize] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [pin, setPin] = useState("");
  const [pinResult, setPinResult] = useState<string | null>(null);

  const sizes = product.variants.filter((v) => v.color === color).sort((a, b) => SIZE_ORDER.indexOf(a.size) - SIZE_ORDER.indexOf(b.size));
  const variant = sizes.find((v) => v.size === size) ?? (sizes.length === 1 ? sizes[0] : undefined);

  async function add(buyNow = false) {
    if (!user) return router.push(`/login?next=/product/${product.slug}`);
    if (!variant) return setMsg({ ok: false, text: "Please choose a size" });
    setBusy(true);
    setMsg(null);
    try {
      await api("/cart", { body: { productId: product._id, sku: variant.sku, qty } });
      await refreshCart();
      if (buyNow) return router.push("/checkout");
      setMsg({ ok: true, text: "Added to your bag" });
    } catch (err) {
      setMsg({ ok: false, text: errorText(err) });
    } finally {
      setBusy(false);
    }
  }

  async function checkPin(e: React.FormEvent) {
    e.preventDefault();
    const r = await api<{ serviceable: boolean; etaDays?: number; message?: string; codAvailable?: boolean }>(`/pincode/${pin}`);
    const eta = r.etaDays ? new Date(Date.now() + r.etaDays * 86400000).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }) : "";
    setPinResult(r.serviceable ? `Delivery by ${eta}${r.codAvailable ? " · Cash on delivery available" : ""}` : r.message || "Not serviceable");
  }

  return (
    <div className="mt-6 space-y-5">
      <div>
        <p className="label">Colour: <span className="normal-case text-ink">{color}</span></p>
        <div className="flex gap-2">
          {colors.map(([name, hex]) => (
            <button key={name} onClick={() => { setColor(name); setSize(null); }} aria-label={name} aria-pressed={color === name}
              className={`h-9 w-9 rounded-full border ${color === name ? "ring-2 ring-ink ring-offset-2" : "border-black/15"}`} style={{ background: hex }} />
          ))}
        </div>
      </div>
      <div>
        <p className="label">Size</p>
        <div className="flex flex-wrap gap-2">
          {sizes.map((v) => (
            <button key={v.sku} disabled={v.stock === 0} onClick={() => setSize(v.size)} aria-pressed={variant?.sku === v.sku}
              className={`relative min-w-12 rounded-md border px-3 py-2 text-sm ${variant?.sku === v.sku ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink"} disabled:cursor-not-allowed disabled:text-muted disabled:line-through`}>
              {v.size}
            </button>
          ))}
        </div>
        {variant && variant.stock > 0 && variant.stock <= 5 && <p className="mt-2 text-xs font-medium text-accent">Only {variant.stock} left in {variant.size}</p>}
      </div>
      <div className="flex items-center gap-3">
        <label className="sr-only" htmlFor="qty">Quantity</label>
        <select id="qty" className="field !w-20" value={qty} onChange={(e) => setQty(Number(e.target.value))}>
          {Array.from({ length: Math.max(1, Math.min(5, variant?.stock ?? 5)) }, (_, i) => i + 1).map((n) => <option key={n}>{n}</option>)}
        </select>
        <button className="btn btn-primary flex-1" disabled={busy || (variant && variant.stock === 0)} onClick={() => add(false)}>
          {busy ? "Adding…" : "Add to bag"}
        </button>
        <WishlistButton productId={product._id} />
      </div>
      <button className="btn btn-accent w-full" disabled={busy} onClick={() => add(true)}>Buy now</button>
      {msg && (
        <p role="status" className={`text-sm ${msg.ok ? "text-emerald-700" : "text-accent"}`}>
          {msg.text} {msg.ok && <a href="/cart" className="underline">View bag</a>}
        </p>
      )}
      <form onSubmit={checkPin} className="rounded-lg border border-line bg-white p-4">
        <p className="label">Check delivery</p>
        <div className="flex gap-2">
          <input className="field" inputMode="numeric" maxLength={6} placeholder="Enter pincode" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} aria-label="Pincode" />
          <button className="btn btn-outline" disabled={pin.length !== 6}>Check</button>
        </div>
        {pinResult && <p className="mt-2 text-sm">{pinResult}</p>}
      </form>
    </div>
  );
}
