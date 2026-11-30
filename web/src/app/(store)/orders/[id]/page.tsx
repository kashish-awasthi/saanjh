"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { api, errorText } from "@/lib/client-api";
import { rupees, dateIN, dateTimeIN, STATUS_LABEL, STATUS_TONE } from "@/lib/format";
import type { Order } from "@/lib/types";
import RequireAuth from "@/components/RequireAuth";
import PriceSummary from "@/components/PriceSummary";
import { startPayment } from "@/lib/payment";
import { useAuth } from "@/components/AuthProvider";

export default function OrderPage() {
  return (
    <RequireAuth>
      <Suspense>
        <OrderDetail />
      </Suspense>
    </RequireAuth>
  );
}

const STEPS = ["confirmed", "packed", "shipped", "out_for_delivery", "delivered"];

function OrderDetail() {
  const { id } = useParams<{ id: string }>();
  const placed = useSearchParams().get("placed");
  const { user } = useAuth();
  const [data, setData] = useState<{ order: Order; canCancel: boolean; razorpayKeyId?: string } | null>(null);
  const [events, setEvents] = useState<{ status: string; location: string; at: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const d = await api<{ order: Order; canCancel: boolean; razorpayKeyId?: string }>(`/orders/${id}`);
    setData(d);
    if (d.order.shipment?.awb) setEvents((await api<{ events: typeof events }>(`/orders/${id}/tracking`)).events);
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load
    load().catch((e) => setError(errorText(e)));
  }, [load]);

  async function payNow() {
    if (!data || !user) return;
    const o = data.order;
    await startPayment(o._id, {
      provider: o.payment.provider as "razorpay" | "test",
      providerOrderId: o.payment.providerOrderId!,
      amountPaise: Math.round(o.pricing.total * 100),
      keyId: data.razorpayKeyId,
      name: "Saanjh",
      prefill: { name: user.name, email: user.email, contact: o.shippingAddress.phone },
    });
    load();
  }

  async function cancel() {
    if (!confirm("Cancel this order? Paid orders are refunded to the original payment method.")) return;
    setBusy(true);
    try {
      await api(`/orders/${id}/cancel`, { body: {} });
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (error && !data) return <div className="py-24 text-center text-accent">{error}</div>;
  if (!data) return <div className="py-24 text-center text-sm text-muted">Loading order…</div>;
  const o = data.order;
  const stepIndex = STEPS.indexOf(o.status);
  const a = o.shippingAddress;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      {placed && o.status !== "pending_payment" && (
        <div className="fade-up mb-6 rounded-xl bg-emerald-50 p-5 text-emerald-900">
          <p className="font-display text-2xl">Thank you! Your order is confirmed.</p>
          <p className="text-sm">We have sent the details by email, SMS and WhatsApp.</p>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/orders" className="text-xs text-muted">← All orders</Link>
          <h1 className="font-display text-4xl font-semibold">Order {o.orderNumber}</h1>
          <p className="text-sm text-muted">Placed on {dateIN(o.createdAt)}</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-sm font-medium ${STATUS_TONE[o.status]}`}>{STATUS_LABEL[o.status]}</span>
      </div>

      {o.status === "pending_payment" && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 p-5 text-amber-950">
          <p className="text-sm">Payment is pending. Unpaid orders are cancelled automatically after 30 minutes and the items go back on sale.</p>
          <button className="btn btn-accent" onClick={payNow}>Pay {rupees(o.pricing.total)} now</button>
        </div>
      )}

      {stepIndex >= 0 && (
        <ol className="mt-8 grid grid-cols-5 gap-1" aria-label="Order progress">
          {STEPS.map((s, i) => (
            <li key={s} className="text-center">
              <div className={`h-1.5 rounded-full ${i <= stepIndex ? "bg-accent" : "bg-line"}`} />
              <p className={`mt-2 text-[11px] sm:text-xs ${i <= stepIndex ? "font-medium text-ink" : "text-muted"}`}>{STATUS_LABEL[s]}</p>
            </li>
          ))}
        </ol>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <ul className="card divide-y divide-line">
            {o.items.map((i) => (
              <li key={i.sku} className="flex justify-between gap-4 p-4 text-sm">
                <span><b className="font-medium">{i.name}</b><br /><span className="text-muted">{i.color} · {i.size} · {rupees(i.price)} × {i.qty}</span></span>
                <span className="font-medium">{rupees(i.lineTotal)}</span>
              </li>
            ))}
          </ul>

          {o.shipment?.awb && (
            <section className="card p-5">
              <p className="label">Shipment</p>
              <p className="text-sm">{o.shipment.courier} · AWB <b>{o.shipment.awb}</b></p>
              <ol className="mt-4 space-y-3 border-l border-line pl-4">
                {[...events].reverse().map((e, idx) => (
                  <li key={idx} className="relative text-sm">
                    <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-accent" />
                    <b className="font-medium">{e.status}</b> <span className="text-muted">· {e.location} · {dateTimeIN(e.at)}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          <section className="card p-5">
            <p className="label">History</p>
            <ul className="space-y-1.5 text-sm">
              {o.history.map((h, idx) => (
                <li key={idx}><span className="text-muted">{dateTimeIN(h.at)}</span> — {STATUS_LABEL[h.status] ?? h.status}{h.note ? `: ${h.note}` : ""}</li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="space-y-4">
          <PriceSummary pricing={o.pricing} couponCode={o.coupon?.code} />
          <div className="card p-5 text-sm">
            <p className="label">Delivering to</p>
            <p><b>{a.name}</b> · {a.phone}<br />{a.line1}{a.line2 ? `, ${a.line2}` : ""}<br />{a.city}, {a.state} {a.pincode}</p>
            <p className="label mt-4">Payment</p>
            <p>{o.paymentMethod === "cod" ? "Cash on delivery" : "Online"} · <span className="capitalize">{o.payment.status}</span></p>
          </div>
          {o.invoiceNumber && (
            <a className="btn btn-outline w-full" href={`/api/orders/${o._id}/invoice`} target="_blank" rel="noreferrer">Download invoice (PDF)</a>
          )}
          {data.canCancel && <button className="btn btn-outline w-full !text-accent" onClick={cancel} disabled={busy}>Cancel order</button>}
          {error && <p className="text-sm text-accent">{error}</p>}
        </aside>
      </div>
    </div>
  );
}
