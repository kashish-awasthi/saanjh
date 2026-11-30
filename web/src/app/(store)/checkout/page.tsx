"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, errorText } from "@/lib/client-api";
import { rupees } from "@/lib/format";
import type { Address, Cart, Order, User } from "@/lib/types";
import { useAuth } from "@/components/AuthProvider";
import RequireAuth from "@/components/RequireAuth";
import PriceSummary from "@/components/PriceSummary";
import AddressForm from "@/components/AddressForm";
import { startPayment, type PaymentInfo } from "@/lib/payment";

export default function CheckoutPage() {
  return (
    <RequireAuth>
      <Checkout />
    </RequireAuth>
  );
}

function Checkout() {
  const { user, setUser, refreshCart } = useAuth();
  const router = useRouter();
  const [cart, setCart] = useState<Cart | null>(null);
  const [addressId, setAddressId] = useState<string | undefined>(user?.addresses.find((a) => a.isDefault)?._id ?? user?.addresses[0]?._id);
  const [adding, setAdding] = useState(!user?.addresses.length);
  const [method, setMethod] = useState<"online" | "cod">("online");
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);

  const load = useCallback(async () => {
    const q = new URLSearchParams({ payment: method, ...(coupon ? { coupon } : {}) });
    setCart(await api<Cart>(`/cart?${q}`));
  }, [method, coupon]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- refetch prices when payment method or coupon changes
    load().catch((e) => setError(errorText(e)));
  }, [load]);

  async function applyCoupon(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const r = await api<{ code: string }>("/cart/coupon", { body: { code: couponInput } });
      setCoupon(r.code);
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function saveAddress(a: Address) {
    const r = await api<{ addresses: Address[] }>("/auth/addresses", { body: { ...a, isDefault: true } });
    setUser({ ...(user as User), addresses: r.addresses });
    setAddressId(r.addresses.find((x) => x.isDefault)?._id);
    setAdding(false);
  }

  async function placeOrder() {
    if (!addressId) return setError("Please add a delivery address");
    setPlacing(true);
    setError(null);
    try {
      const r = await api<{ order: Order; payment: PaymentInfo | null }>("/orders", {
        body: { addressId, paymentMethod: method, couponCode: coupon },
      });
      await refreshCart();
      if (r.payment) {
        // Online: open Razorpay (or the test-mode payment screen). Either way we land on the order page.
        await startPayment(r.order._id, r.payment);
      }
      router.replace(`/orders/${r.order._id}?placed=1`);
    } catch (err) {
      setError(errorText(err));
      load();
    } finally {
      setPlacing(false);
    }
  }

  if (!cart) return <div className="py-24 text-center text-sm text-muted">Loading checkout…</div>;
  if (!cart.lines.length)
    return (
      <div className="py-24 text-center">
        <p className="font-display text-3xl">Your bag is empty</p>
        <Link href="/shop" className="btn btn-primary mt-4">Shop now</Link>
      </div>
    );

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-4xl font-semibold">Checkout</h1>
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_380px]">
        <div className="space-y-8">
          <section>
            <h2 className="label">1 · Delivery address</h2>
            <div className="space-y-3">
              {user?.addresses.map((a) => (
                <label key={a._id} className={`card flex cursor-pointer gap-3 p-4 ${addressId === a._id ? "border-ink" : ""}`}>
                  <input type="radio" name="address" checked={addressId === a._id} onChange={() => setAddressId(a._id)} className="mt-1" />
                  <span className="text-sm">
                    <b>{a.name}</b> · {a.phone}
                    <br />
                    {a.line1}{a.line2 ? `, ${a.line2}` : ""}, {a.city}, {a.state} {a.pincode}
                  </span>
                </label>
              ))}
              {adding ? (
                <div className="card p-5">
                  <AddressForm onSave={saveAddress} onCancel={user?.addresses.length ? () => setAdding(false) : undefined} defaults={{ name: user?.name, phone: user?.phone }} />
                </div>
              ) : (
                user && user.addresses.length < 5 && <button className="btn btn-outline" onClick={() => setAdding(true)}>+ Add a new address</button>
              )}
            </div>
          </section>

          <section>
            <h2 className="label">2 · Payment</h2>
            <div className="space-y-3">
              <label className={`card flex cursor-pointer gap-3 p-4 ${method === "online" ? "border-ink" : ""}`}>
                <input type="radio" name="pay" checked={method === "online"} onChange={() => setMethod("online")} className="mt-1" />
                <span className="text-sm"><b>Pay online</b><br /><span className="text-muted">UPI, cards, netbanking and wallets via Razorpay</span></span>
              </label>
              <label className={`card flex cursor-pointer gap-3 p-4 ${method === "cod" ? "border-ink" : ""}`}>
                <input type="radio" name="pay" checked={method === "cod"} onChange={() => setMethod("cod")} className="mt-1" />
                <span className="text-sm"><b>Cash on delivery</b><br /><span className="text-muted">Pay when it arrives · small handling fee · up to ₹10,000</span></span>
              </label>
            </div>
          </section>

          <section>
            <h2 className="label">3 · Review items</h2>
            <ul className="card divide-y divide-line">
              {cart.lines.map((l) => (
                <li key={l.sku} className="flex justify-between gap-4 p-4 text-sm">
                  <span>{l.name} <span className="text-muted">· {l.color} · {l.size} × {l.qty}</span></span>
                  <span className="font-medium">{rupees(l.lineTotal)}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-28 lg:self-start">
          <form onSubmit={applyCoupon} className="card p-4">
            <label className="label" htmlFor="coupon">Coupon</label>
            {coupon ? (
              <div className="flex items-center justify-between text-sm">
                <span><b>{coupon}</b> applied{cart.coupon?.description ? ` — ${cart.coupon.description}` : ""}</span>
                <button type="button" className="underline" onClick={() => { setCoupon(undefined); setCouponInput(""); }}>Remove</button>
              </div>
            ) : (
              <div className="flex gap-2">
                <input id="coupon" className="field uppercase" placeholder="e.g. WELCOME10" value={couponInput} onChange={(e) => setCouponInput(e.target.value.toUpperCase())} />
                <button className="btn btn-outline" disabled={!couponInput}>Apply</button>
              </div>
            )}
          </form>
          <PriceSummary pricing={cart.pricing} couponCode={coupon} />
          {cart.problems.map((p) => <p key={p.sku} className="text-sm text-accent">{p.message}</p>)}
          {error && <p role="alert" className="text-sm text-accent">{error}</p>}
          <button className="btn btn-accent w-full !py-3" onClick={placeOrder} disabled={placing || !addressId || cart.problems.length > 0}>
            {placing ? "Placing order…" : method === "online" ? `Pay ${rupees(cart.pricing.total)}` : `Place order · ${rupees(cart.pricing.total)}`}
          </button>
          <p className="text-center text-xs text-muted">Secure checkout. Prices are checked again on our server.</p>
        </aside>
      </div>
    </div>
  );
}
