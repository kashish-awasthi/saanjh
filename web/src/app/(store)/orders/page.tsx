"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/client-api";
import { rupees, dateIN, STATUS_LABEL, STATUS_TONE } from "@/lib/format";
import type { Order } from "@/lib/types";
import RequireAuth from "@/components/RequireAuth";

export default function OrdersPage() {
  return (
    <RequireAuth>
      <Orders />
    </RequireAuth>
  );
}

function Orders() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  useEffect(() => {
    api<{ orders: Order[] }>("/orders").then((r) => setOrders(r.orders));
  }, []);

  if (!orders) return <div className="py-24 text-center text-sm text-muted">Loading orders…</div>;
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-4xl font-semibold">My orders</h1>
      {orders.length === 0 ? (
        <div className="py-16 text-center">
          <p className="text-muted">You have not placed any orders yet.</p>
          <Link href="/shop" className="btn btn-primary mt-4">Start shopping</Link>
        </div>
      ) : (
        <ul className="mt-8 space-y-4">
          {orders.map((o) => (
            <li key={o._id}>
              <Link href={`/orders/${o._id}`} className="card flex flex-wrap items-center justify-between gap-4 p-5 transition hover:border-ink/40">
                <div>
                  <p className="font-medium">Order {o.orderNumber}</p>
                  <p className="text-sm text-muted">
                    {dateIN(o.createdAt)} · {o.items.reduce((s, i) => s + i.qty, 0)} item(s) · {o.items.map((i) => i.name).join(", ").slice(0, 60)}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_TONE[o.status]}`}>{STATUS_LABEL[o.status]}</span>
                  <span className="font-semibold">{rupees(o.pricing.total)}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
