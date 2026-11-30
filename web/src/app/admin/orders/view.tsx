"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { api } from "@/lib/client-api";
import { rupees, dateTimeIN, STATUS_LABEL, STATUS_TONE } from "@/lib/format";
import type { Order } from "@/lib/types";

type Row = Order & { user: { name: string; email: string; phone?: string } };

export default function AdminOrdersPage() {
  return (
    <Suspense>
      <AdminOrders />
    </Suspense>
  );
}

function AdminOrders() {
  const params = useSearchParams();
  const router = useRouter();
  const status = params.get("status") ?? "";
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ orders: Row[]; total: number; pages: number } | null>(null);

  useEffect(() => {
    const qs = new URLSearchParams({ page: String(page), ...(status ? { status } : {}), ...(q ? { q } : {}) });
    api<{ orders: Row[]; total: number; pages: number }>(`/admin/orders?${qs}`).then(setData);
  }, [status, q, page]);

  return (
    <div className="space-y-5">
      <h1 className="font-display text-4xl font-semibold">Orders</h1>
      <div className="flex flex-wrap gap-2">
        {["", "pending_payment", "confirmed", "packed", "shipped", "delivered", "cancelled"].map((s) => (
          <button key={s} onClick={() => { setPage(1); router.push(s ? `/admin/orders?status=${s}` : "/admin/orders"); }}
            className={`rounded-full border px-3 py-1 text-sm ${status === s ? "border-ink bg-ink text-white" : "border-line bg-white"}`}>
            {s ? STATUS_LABEL[s] : "All"}
          </button>
        ))}
        <input className="field ml-auto !w-52 !py-1.5" placeholder="Search order no. (SJ1000…)" value={q} onChange={(e) => { setPage(1); setQ(e.target.value); }} aria-label="Search orders" />
      </div>
      {!data ? <p className="text-sm text-muted">Loading…</p> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-paper text-left text-xs uppercase tracking-wide text-muted">
              <tr><th className="p-3">Order</th><th className="p-3">Customer</th><th className="p-3">Placed</th><th className="p-3">Payment</th><th className="p-3">Status</th><th className="p-3 text-right">Total</th></tr>
            </thead>
            <tbody>
              {data.orders.map((o) => (
                <tr key={o._id} className="border-t border-line hover:bg-paper/60">
                  <td className="p-3 font-medium"><Link href={`/admin/orders/${o._id}`} className="underline-offset-4 hover:underline">{o.orderNumber}</Link></td>
                  <td className="p-3">{o.user?.name}<br /><span className="text-xs text-muted">{o.shippingAddress.city}</span></td>
                  <td className="p-3 text-muted">{dateTimeIN(o.createdAt)}</td>
                  <td className="p-3">{o.paymentMethod === "cod" ? "COD" : "Online"} <span className="text-xs capitalize text-muted">({o.payment.status})</span></td>
                  <td className="p-3"><span className={`rounded-full px-2 py-0.5 text-xs ${STATUS_TONE[o.status]}`}>{STATUS_LABEL[o.status]}</span></td>
                  <td className="p-3 text-right font-medium">{rupees(o.pricing.total)}</td>
                </tr>
              ))}
              {data.orders.length === 0 && <tr><td colSpan={6} className="p-8 text-center text-muted">No orders here.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {data && data.pages > 1 && (
        <div className="flex items-center gap-3 text-sm">
          <button className="btn btn-outline !py-1.5" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page} of {data.pages} · {data.total} orders</span>
          <button className="btn btn-outline !py-1.5" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
    </div>
  );
}
