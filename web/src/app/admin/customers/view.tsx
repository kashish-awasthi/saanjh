"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client-api";
import { rupees, dateIN } from "@/lib/format";

type Customer = { _id: string; name: string; email: string; phone?: string; blocked: boolean; createdAt: string; orderCount: number; spent: number };

export default function Customers() {
  const [rows, setRows] = useState<Customer[] | null>(null);
  const [q, setQ] = useState("");
  const load = useCallback(() => api<{ customers: Customer[] }>("/admin/customers").then((r) => setRows(r.customers)), []);
  useEffect(() => {
    load();
  }, [load]);

  async function toggleBlock(c: Customer) {
    if (!confirm(c.blocked ? `Unblock ${c.name}?` : `Block ${c.name}? They will be logged out and cannot log in.`)) return;
    await api(`/admin/customers/${c._id}`, { method: "PATCH", body: { blocked: !c.blocked } });
    load();
  }

  const shown = rows?.filter((c) => `${c.name} ${c.email} ${c.phone}`.toLowerCase().includes(q.toLowerCase())) ?? [];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-4xl font-semibold">Customers</h1>
        <input className="field !w-64" placeholder="Search name, email or phone" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search customers" />
      </div>
      {!rows ? <p className="text-sm text-muted">Loading…</p> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[680px] text-sm">
            <thead className="bg-paper text-left text-xs uppercase text-muted"><tr><th className="p-3">Customer</th><th className="p-3">Phone</th><th className="p-3">Joined</th><th className="p-3 text-right">Orders</th><th className="p-3 text-right">Spent</th><th /></tr></thead>
            <tbody>
              {shown.map((c) => (
                <tr key={c._id} className="border-t border-line">
                  <td className="p-3">{c.name} {c.blocked && <span className="ml-1 rounded bg-rose-100 px-1.5 text-[11px] text-rose-900">Blocked</span>}<br /><span className="text-xs text-muted">{c.email}</span></td>
                  <td className="p-3">{c.phone}</td>
                  <td className="p-3">{dateIN(c.createdAt)}</td>
                  <td className="p-3 text-right">{c.orderCount}</td>
                  <td className="p-3 text-right font-medium">{rupees(c.spent)}</td>
                  <td className="p-3 text-right"><button className="text-muted underline" onClick={() => toggleBlock(c)}>{c.blocked ? "Unblock" : "Block"}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
