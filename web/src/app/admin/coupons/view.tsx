"use client";

import { useCallback, useEffect, useState } from "react";
import { api, errorText } from "@/lib/client-api";
import { rupees, dateIN } from "@/lib/format";

type Coupon = {
  _id: string; code: string; description?: string; type: "percent" | "flat"; value: number; minOrder: number; maxDiscount: number;
  expiresAt?: string; usageLimit: number; perUserLimit: number; usedCount: number; active: boolean;
};

const empty = { code: "", description: "", type: "percent" as const, value: "10", minOrder: "0", maxDiscount: "0", expiresAt: "", usageLimit: "0", perUserLimit: "1" };

export default function Coupons() {
  const [coupons, setCoupons] = useState<Coupon[] | null>(null);
  const [f, setF] = useState<typeof empty | { [K in keyof typeof empty]: string }>(empty);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => api<{ coupons: Coupon[] }>("/admin/coupons").then((r) => setCoupons(r.coupons)), []);
  useEffect(() => {
    load();
  }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await api("/admin/coupons", {
        body: {
          code: f.code.toUpperCase(), description: f.description || undefined, type: f.type, value: Number(f.value), minOrder: Number(f.minOrder),
          maxDiscount: Number(f.maxDiscount), usageLimit: Number(f.usageLimit), perUserLimit: Number(f.perUserLimit), expiresAt: f.expiresAt || undefined,
        },
      });
      setF(empty);
      load();
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function deactivate(id: string) {
    await api(`/admin/coupons/${id}`, { method: "DELETE" });
    load();
  }

  const field = (k: keyof typeof empty, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div><label className="label" htmlFor={`c-${k}`}>{label}</label><input id={`c-${k}`} className="field" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...props} /></div>
  );

  return (
    <div className="space-y-6">
      <h1 className="font-display text-4xl font-semibold">Coupons &amp; offers</h1>
      <form onSubmit={create} className="card grid gap-4 p-6 sm:grid-cols-4">
        {field("code", "Code", { required: true, placeholder: "DIWALI20" })}
        <div>
          <label className="label" htmlFor="c-type">Type</label>
          <select id="c-type" className="field" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as "percent" })}><option value="percent">% off</option><option value="flat">₹ off</option></select>
        </div>
        {field("value", f.type === "percent" ? "Percent" : "Amount (₹)", { inputMode: "numeric" })}
        {field("minOrder", "Min. order (₹)", { inputMode: "numeric" })}
        {field("maxDiscount", "Max discount (₹, 0 = none)", { inputMode: "numeric" })}
        {field("usageLimit", "Total uses (0 = unlimited)", { inputMode: "numeric" })}
        {field("perUserLimit", "Uses per customer", { inputMode: "numeric" })}
        {field("expiresAt", "Expires", { type: "date" })}
        <div className="sm:col-span-3">{field("description", "Shown to customers")}</div>
        <div className="flex items-end"><button className="btn btn-primary w-full">Create coupon</button></div>
        {error && <p className="text-sm text-accent sm:col-span-4">{error}</p>}
      </form>

      {!coupons ? <p className="text-sm text-muted">Loading…</p> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-paper text-left text-xs uppercase text-muted"><tr><th className="p-3">Code</th><th className="p-3">Offer</th><th className="p-3">Min. order</th><th className="p-3">Used</th><th className="p-3">Expires</th><th className="p-3">Status</th><th /></tr></thead>
            <tbody>
              {coupons.map((c) => {
                const expired = c.expiresAt && new Date(c.expiresAt) < new Date();
                return (
                  <tr key={c._id} className="border-t border-line">
                    <td className="p-3 font-mono font-medium">{c.code}</td>
                    <td className="p-3">{c.type === "percent" ? `${c.value}% off${c.maxDiscount ? ` (max ${rupees(c.maxDiscount)})` : ""}` : `${rupees(c.value)} off`}<br /><span className="text-xs text-muted">{c.description}</span></td>
                    <td className="p-3">{c.minOrder ? rupees(c.minOrder) : "—"}</td>
                    <td className="p-3">{c.usedCount}{c.usageLimit ? ` / ${c.usageLimit}` : ""}</td>
                    <td className="p-3">{c.expiresAt ? dateIN(c.expiresAt) : "Never"}</td>
                    <td className="p-3">{!c.active ? <span className="text-muted">Off</span> : expired ? <span className="text-accent">Expired</span> : <span className="text-emerald-700">Active</span>}</td>
                    <td className="p-3">{c.active && <button className="text-muted underline" onClick={() => deactivate(c._id)}>Turn off</button>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
