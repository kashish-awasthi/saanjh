"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/client-api";
import { rupees } from "@/lib/format";
import type { Product } from "@/lib/types";
import ProductArt from "@/components/ProductArt";

export default function AdminProducts() {
  const [q, setQ] = useState("");
  const [products, setProducts] = useState<Product[] | null>(null);
  useEffect(() => {
    const t = setTimeout(() => api<{ products: Product[] }>(`/admin/products?q=${encodeURIComponent(q)}`).then((r) => setProducts(r.products)), 200);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-4xl font-semibold">Products</h1>
        <div className="flex gap-2">
          <input className="field !w-56" placeholder="Search products" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search products" />
          <Link href="/admin/products/new" className="btn btn-primary">+ New product</Link>
        </div>
      </div>
      {!products ? <p className="text-sm text-muted">Loading…</p> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[700px] text-sm">
            <thead className="bg-paper text-left text-xs uppercase text-muted">
              <tr><th className="p-3">Product</th><th className="p-3">Category</th><th className="p-3 text-right">Price</th><th className="p-3 text-right">Stock</th><th className="p-3 text-right">Sold</th><th className="p-3">Status</th></tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const stock = p.variants.reduce((s, v) => s + v.stock, 0);
                return (
                  <tr key={p._id} className="border-t border-line hover:bg-paper/60">
                    <td className="p-3">
                      <Link href={`/admin/products/${p._id}`} className="flex items-center gap-3">
                        <span className="h-12 w-10 shrink-0 overflow-hidden rounded bg-paper-2"><ProductArt name={p.name} category={undefined} color={p.variants[0]?.colorHex} image={p.images[0]} /></span>
                        <span className="font-medium hover:underline">{p.name}</span>
                      </Link>
                    </td>
                    <td className="p-3">{p.category?.name}</td>
                    <td className="p-3 text-right">{rupees(p.price)}</td>
                    <td className={`p-3 text-right ${stock <= 5 ? "font-medium text-accent" : ""}`}>{stock}</td>
                    <td className="p-3 text-right">{p.soldCount}</td>
                    <td className="p-3">{p.active ? <span className="text-emerald-700">Live</span> : <span className="text-muted">Hidden</span>}{p.featured && " · Featured"}</td>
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
