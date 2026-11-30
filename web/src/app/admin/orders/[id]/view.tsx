"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, errorText } from "@/lib/client-api";
import { rupees, dateTimeIN, STATUS_LABEL, STATUS_TONE } from "@/lib/format";
import type { Order } from "@/lib/types";
import PriceSummary from "@/components/PriceSummary";

type Note = { _id: string; channel: string; to: string; event: string; status: string; body: string; createdAt: string };
type Detail = { order: Order & { user: { name: string; email: string; phone?: string } }; notifications: Note[] };

// The next step the admin can take from each status.
const NEXT: Record<string, { to: string; label: string }[]> = {
  pending_payment: [{ to: "cancelled", label: "Cancel order" }],
  confirmed: [{ to: "packed", label: "Mark as packed" }, { to: "cancelled", label: "Cancel order" }],
  packed: [{ to: "shipped", label: "Ship (create courier shipment)" }, { to: "cancelled", label: "Cancel order" }],
  shipped: [{ to: "out_for_delivery", label: "Out for delivery" }, { to: "delivered", label: "Mark delivered" }, { to: "returned", label: "Mark returned" }],
  out_for_delivery: [{ to: "delivered", label: "Mark delivered" }, { to: "returned", label: "Mark returned" }],
  delivered: [{ to: "returned", label: "Mark returned" }],
};

export default function AdminOrderDetail() {
  const { id } = useParams<{ id: string }>();
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api<Detail>(`/admin/orders/${id}`).then(setD), [id]);
  useEffect(() => {
    load().catch((e) => setError(errorText(e)));
  }, [load]);

  async function move(to: string) {
    if (to === "cancelled" && !confirm("Cancel this order? Stock is returned and paid orders are refunded.")) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/orders/${id}/status`, { body: { status: to } });
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (!d) return <p className="text-sm text-muted">{error ?? "Loading…"}</p>;
  const o = d.order;
  const a = o.shippingAddress;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin/orders" className="text-xs text-muted">← Orders</Link>
          <h1 className="font-display text-4xl font-semibold">{o.orderNumber}</h1>
          <p className="text-sm text-muted">{dateTimeIN(o.createdAt)} · {o.paymentMethod === "cod" ? "Cash on delivery" : "Online"} · payment {o.payment.status}</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-sm ${STATUS_TONE[o.status]}`}>{STATUS_LABEL[o.status]}</span>
      </div>

      <div className="flex flex-wrap gap-2">
        {(NEXT[o.status] ?? []).map((n) => (
          <button key={n.to} disabled={busy} onClick={() => move(n.to)} className={`btn ${n.to === "cancelled" || n.to === "returned" ? "btn-outline !text-accent" : "btn-primary"}`}>
            {n.label}
          </button>
        ))}
        {o.invoiceNumber && <a className="btn btn-outline" href={`/api/orders/${o._id}/invoice`} target="_blank" rel="noreferrer">Invoice {o.invoiceNumber}</a>}
      </div>
      {error && <p className="text-sm text-accent">{error}</p>}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-paper text-left text-xs uppercase text-muted"><tr><th className="p-3">Item</th><th className="p-3">SKU</th><th className="p-3 text-right">Qty</th><th className="p-3 text-right">Amount</th></tr></thead>
              <tbody>
                {o.items.map((i) => (
                  <tr key={i.sku} className="border-t border-line">
                    <td className="p-3">{i.name}<br /><span className="text-xs text-muted">{i.color} / {i.size}</span></td>
                    <td className="p-3 font-mono text-xs">{i.sku}</td>
                    <td className="p-3 text-right">{i.qty}</td>
                    <td className="p-3 text-right">{rupees(i.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {o.shipment?.awb && (
            <section className="card p-5 text-sm">
              <p className="label">Shipment</p>
              <p>{o.shipment.courier} · AWB <b>{o.shipment.awb}</b> <span className="text-muted">({o.shipment.provider === "test" ? "test mode" : "Shiprocket"})</span></p>
              <ul className="mt-2 space-y-1 text-muted">
                {o.shipment.events.map((e, i) => <li key={i}>{dateTimeIN(e.at)} — {e.status}, {e.location}</li>)}
              </ul>
            </section>
          )}
          <section className="card p-5 text-sm">
            <p className="label">Messages sent to the customer</p>
            {d.notifications.length === 0 ? <p className="text-muted">None yet.</p> : (
              <ul className="space-y-2">
                {d.notifications.map((n) => (
                  <li key={n._id} className="flex gap-3">
                    <span className="w-20 shrink-0 capitalize">{n.channel}</span>
                    <span className="flex-1 text-muted">{n.body}</span>
                    <span className={`h-fit rounded px-1.5 py-0.5 text-[11px] ${n.status === "sent" ? "bg-emerald-100" : n.status === "failed" ? "bg-rose-100" : "bg-amber-100"}`}>{n.status}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="card p-5 text-sm">
            <p className="label">History</p>
            <ul className="space-y-1">{o.history.map((h, i) => <li key={i}><span className="text-muted">{dateTimeIN(h.at)}</span> — {STATUS_LABEL[h.status] ?? h.status}{h.note ? `: ${h.note}` : ""}</li>)}</ul>
          </section>
        </div>
        <aside className="space-y-4">
          <div className="card p-5 text-sm">
            <p className="label">Customer</p>
            <p>{o.user.name}<br />{o.user.email}<br />{o.user.phone}</p>
            <p className="label mt-4">Ship to</p>
            <p>{a.name} · {a.phone}<br />{a.line1}{a.line2 ? `, ${a.line2}` : ""}<br />{a.city}, {a.state} {a.pincode}</p>
          </div>
          <PriceSummary pricing={o.pricing} couponCode={o.coupon?.code} />
        </aside>
      </div>
    </div>
  );
}
