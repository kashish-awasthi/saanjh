"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, errorText } from "@/lib/client-api";
import { refreshCatalog } from "../actions";

type Row = { _id: string; name: string; slug: string; sku: string; size: string; color: string; stock: number; soldCount: number };

export default function Inventory() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [threshold, setThreshold] = useState(5);
  const [onlyLow, setOnlyLow] = useState(true);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    api<{ rows: Row[]; lowStockThreshold: number }>("/admin/inventory").then((r) => {
      setRows(r.rows);
      setThreshold(r.lowStockThreshold);
    });
  }, []);

  async function save(sku: string) {
    const stock = Number(edits[sku]);
    try {
      await api(`/admin/inventory/${encodeURIComponent(sku)}`, { method: "PATCH", body: { stock } });
      setRows((rs) => rs!.map((r) => (r.sku === sku ? { ...r, stock } : r)));
      setEdits((cur) => {
        const next = { ...cur };
        delete next[sku];
        return next;
      });
      setMsg(`Updated ${sku} to ${stock}`);
      refreshCatalog();
    } catch (e) {
      setMsg(errorText(e));
    }
  }

  const shown = rows?.filter((r) => !onlyLow || r.stock <= threshold) ?? [];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-4xl font-semibold">Inventory</h1>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} /> Only show {threshold} or fewer</label>
      </div>
      <p className="text-sm text-muted">Stock is tracked per size and colour (SKU). An admin email goes out every morning listing low items.</p>
      {msg && <p className="text-sm">{msg}</p>}
      {!rows ? <p className="text-sm text-muted">Loading…</p> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-paper text-left text-xs uppercase text-muted"><tr><th className="p-3">Product</th><th className="p-3">SKU</th><th className="p-3">Variant</th><th className="p-3">In stock</th><th className="p-3" /></tr></thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.sku} className="border-t border-line">
                  <td className="p-3"><Link className="hover:underline" href={`/admin/products/${r._id}`}>{r.name}</Link></td>
                  <td className="p-3 font-mono text-xs">{r.sku}</td>
                  <td className="p-3">{r.color} / {r.size}</td>
                  <td className="p-3">
                    <input className={`field !w-20 !py-1 ${r.stock === 0 ? "!border-accent" : ""}`} inputMode="numeric" aria-label={`Stock for ${r.sku}`}
                      value={edits[r.sku] ?? String(r.stock)} onChange={(e) => setEdits({ ...edits, [r.sku]: e.target.value.replace(/\D/g, "") })} />
                  </td>
                  <td className="p-3">{edits[r.sku] !== undefined && edits[r.sku] !== String(r.stock) && <button className="btn btn-primary !px-3 !py-1" onClick={() => save(r.sku)}>Save</button>}</td>
                </tr>
              ))}
              {shown.length === 0 && <tr><td colSpan={5} className="p-8 text-center text-muted">Nothing is running low.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
