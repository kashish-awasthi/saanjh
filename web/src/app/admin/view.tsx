"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/client-api";
import { rupees, dateIN, STATUS_LABEL, STATUS_TONE } from "@/lib/format";
import type { Order } from "@/lib/types";

type Dashboard = {
  days: number;
  totals: { revenue: number; orders: number; items: number; avgOrderValue: number; newCustomers: number };
  byDay: { _id: string; revenue: number; orders: number }[];
  byStatus: Record<string, number>;
  topProducts: { _id: string; name: string; qty: number; revenue: number }[];
  byCategory: { _id: string; revenue: number }[];
  lowStock: { _id: string; name: string; sku: string; size: string; color: string; stock: number }[];
  recentOrders: (Order & { user: { name: string } })[];
  integrations: Record<string, "live" | "test">;
};

export default function AdminDashboard() {
  const [days, setDays] = useState(30);
  const [d, setD] = useState<(Dashboard & { fetchedAt: number }) | null>(null);
  useEffect(() => {
    api<Dashboard>(`/admin/dashboard?days=${days}`).then((r) => setD({ ...r, fetchedAt: Date.now() }));
  }, [days]);

  if (!d) return <p className="text-sm text-muted">Loading dashboard…</p>;
  const toShip = (d.byStatus.confirmed ?? 0) + (d.byStatus.packed ?? 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-4xl font-semibold">Dashboard</h1>
        <select className="field !w-auto" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Period">
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </select>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Revenue" value={rupees(d.totals.revenue)} />
        <Stat label="Orders" value={String(d.totals.orders)} />
        <Stat label="Avg. order value" value={rupees(d.totals.avgOrderValue)} />
        <Stat label="New customers" value={String(d.totals.newCustomers)} />
        <Stat label="Waiting to ship" value={String(toShip)} href="/admin/orders?status=confirmed" highlight={toShip > 0} />
      </div>

      <section className="card p-5">
        <h2 className="label">Revenue per day</h2>
        <RevenueChart data={d.byDay} days={d.days} end={d.fetchedAt} />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="label">Top products</h2>
          <table className="w-full text-sm">
            <tbody>
              {d.topProducts.map((p) => (
                <tr key={p._id} className="border-t border-line first:border-0">
                  <td className="py-2">{p.name}</td>
                  <td className="py-2 text-right text-muted">{p.qty} sold</td>
                  <td className="py-2 text-right font-medium">{rupees(p.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="card p-5">
          <h2 className="label">Sales by category</h2>
          <ul className="space-y-2.5 text-sm">
            {d.byCategory.map((c) => {
              const max = d.byCategory[0]?.revenue || 1;
              return (
                <li key={c._id}>
                  <div className="flex justify-between"><span>{c._id}</span><span className="font-medium">{rupees(c.revenue)}</span></div>
                  <div className="mt-1 h-2 rounded-full bg-paper-2"><div className="h-2 rounded-full bg-indigo" style={{ width: `${(c.revenue / max) * 100}%` }} /></div>
                </li>
              );
            })}
          </ul>
        </section>
        <section className="card p-5">
          <div className="flex items-center justify-between"><h2 className="label">Low stock</h2><Link href="/admin/inventory" className="text-xs underline">Inventory</Link></div>
          {d.lowStock.length === 0 ? <p className="text-sm text-muted">Everything is well stocked.</p> : (
            <ul className="space-y-1.5 text-sm">
              {d.lowStock.map((s) => (
                <li key={s.sku} className="flex justify-between gap-3">
                  <span>{s.name} <span className="text-muted">· {s.color} / {s.size}</span></span>
                  <span className={`font-medium ${s.stock === 0 ? "text-accent" : ""}`}>{s.stock === 0 ? "Sold out" : `${s.stock} left`}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card p-5">
          <div className="flex items-center justify-between"><h2 className="label">Recent orders</h2><Link href="/admin/orders" className="text-xs underline">All orders</Link></div>
          <ul className="space-y-2 text-sm">
            {d.recentOrders.map((o) => (
              <li key={o._id}>
                <Link href={`/admin/orders/${o._id}`} className="flex items-center justify-between gap-3 hover:underline">
                  <span>{o.orderNumber} <span className="text-muted">· {o.user?.name} · {dateIN(o.createdAt)}</span></span>
                  <span className={`rounded-full px-2 py-0.5 text-xs ${STATUS_TONE[o.status]}`}>{STATUS_LABEL[o.status]}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="card p-5">
        <h2 className="label">Integrations</h2>
        <div className="flex flex-wrap gap-2 text-sm">
          {Object.entries(d.integrations).map(([k, v]) => (
            <span key={k} className={`rounded-full px-3 py-1 ${v === "live" ? "bg-emerald-100 text-emerald-900" : "bg-amber-100 text-amber-900"}`}>
              <span className="capitalize">{k}</span>: {v === "live" ? "live" : "test mode"}
            </span>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">Add the provider keys to the server&apos;s .env file to switch an integration from test mode to live.</p>
      </section>
    </div>
  );
}

function Stat({ label, value, href, highlight }: { label: string; value: string; href?: string; highlight?: boolean }) {
  const body = (
    <div className={`card h-full p-4 ${highlight ? "border-accent" : ""}`}>
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

// Simple SVG bar chart: one bar per day, including days with no sales.
function RevenueChart({ data, days, end }: { data: { _id: string; revenue: number; orders: number }[]; days: number; end: number }) {
  const byDate = new Map(data.map((x) => [x._id, x]));
  const series = Array.from({ length: days }, (_, i) => {
    const dt = new Date(end - (days - 1 - i) * 86400000);
    const key = dt.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    return { key, revenue: byDate.get(key)?.revenue ?? 0, orders: byDate.get(key)?.orders ?? 0 };
  });
  const max = Math.max(1, ...series.map((s) => s.revenue));
  const W = 800;
  const H = 180;
  const bw = W / series.length;
  return (
    <div className="mt-3">
      <svg viewBox={`0 0 ${W} ${H + 20}`} className="h-52 w-full" role="img" aria-label={`Revenue per day for the last ${days} days`}>
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <line key={f} x1="0" x2={W} y1={H - H * f} y2={H - H * f} stroke="#e4dacb" strokeDasharray="3 4" />
        ))}
        {series.map((s, i) => {
          const h = (s.revenue / max) * (H - 8);
          return (
            <g key={s.key}>
              <rect x={i * bw + bw * 0.18} y={H - h} width={bw * 0.64} height={Math.max(h, s.revenue ? 2 : 0)} rx="2" fill="#2f3a6b">
                <title>{`${s.key}: ${rupees(s.revenue)} from ${s.orders} order(s)`}</title>
              </rect>
              {(i % Math.ceil(series.length / 8) === 0 || i === series.length - 1) && (
                <text x={i * bw + bw / 2} y={H + 15} textAnchor="middle" fontSize="11" fill="#6f655c">
                  {new Date(s.key).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <p className="text-xs text-muted">Peak day: {rupees(max)} · Hover a bar for details</p>
    </div>
  );
}
