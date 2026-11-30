"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, errorText } from "@/lib/client-api";
import type { Category, Product, Variant } from "@/lib/types";
import ProductArt from "@/components/ProductArt";
import { refreshCatalog } from "../../actions";

type Form = {
  name: string; description: string; category: string; gender: "women" | "men" | "unisex"; price: string; mrp: string;
  fabric: string; tags: string; images: string[]; variants: (Omit<Variant, "stock"> & { stock: string })[]; featured: boolean; active: boolean; weightKg: string;
};

const blank: Form = { name: "", description: "", category: "", gender: "women", price: "", mrp: "", fabric: "", tags: "", images: [], variants: [], featured: false, active: true, weightKg: "0.4" };

export default function ProductEditor() {
  const { id } = useParams<{ id: string }>();
  const isNew = id === "new";
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
  const [f, setF] = useState<Form>(blank);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  // Quick variant generator: sizes × colours.
  const [gen, setGen] = useState({ sizes: "S,M,L,XL", color: "", hex: "#33407a", stock: "10" });

  useEffect(() => {
    api<{ categories: Category[] }>("/categories").then((r) => {
      setCategories(r.categories);
      if (isNew) setF((x) => ({ ...x, category: r.categories[0]?._id ?? "" }));
    });
    if (!isNew)
      api<{ product: Product & { category: string } }>(`/admin/products/${id}`).then(({ product: p }) =>
        setF({
          name: p.name, description: p.description ?? "", category: String(p.category), gender: p.gender, price: String(p.price), mrp: String(p.mrp),
          fabric: p.fabric ?? "", tags: p.tags.join(", "), images: p.images, featured: p.featured, active: p.active, weightKg: String(p.weightKg ?? 0.4),
          variants: p.variants.map((v) => ({ ...v, stock: String(v.stock) })),
        }),
      );
  }, [id, isNew]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF({ ...f, [k]: v });
  const setVariant = (i: number, k: string, v: string) => set("variants", f.variants.map((x, idx) => (idx === i ? { ...x, [k]: v } : x)));

  function generate() {
    if (!gen.color.trim()) return;
    const code = (f.name || "NEW").split(/\s+/).map((w) => w[0]).join("").toUpperCase().slice(0, 5);
    const added = gen.sizes.split(",").map((s) => s.trim()).filter(Boolean).map((size) => ({
      sku: `SJ-${code}-${gen.color.slice(0, 3).toUpperCase()}-${size}`, size, color: gen.color.trim(), colorHex: gen.hex, stock: gen.stock,
    }));
    set("variants", [...f.variants, ...added.filter((a) => !f.variants.some((v) => v.sku === a.sku))]);
  }

  async function upload(file: File) {
    const fd = new FormData();
    fd.append("image", file);
    try {
      const r = await api<{ url: string }>("/admin/uploads", { body: fd });
      set("images", [...f.images, r.url]);
    } catch (e) {
      setError(errorText(e));
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(false);
    const body = {
      ...f, price: Number(f.price), mrp: Number(f.mrp), weightKg: Number(f.weightKg),
      tags: f.tags.split(",").map((t) => t.trim()).filter(Boolean),
      variants: f.variants.map((v) => ({ ...v, stock: Number(v.stock) })),
    };
    try {
      const r = await api<{ product: Product }>(isNew ? "/admin/products" : `/admin/products/${id}`, { method: isNew ? "POST" : "PUT", body });
      await refreshCatalog();
      if (isNew) router.replace(`/admin/products/${r.product._id}`);
      setSaved(true);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="max-w-4xl space-y-6">
      <div>
        <Link href="/admin/products" className="text-xs text-muted">← Products</Link>
        <h1 className="font-display text-4xl font-semibold">{isNew ? "New product" : f.name || "Edit product"}</h1>
      </div>

      <section className="card grid gap-4 p-6 sm:grid-cols-2">
        <div className="sm:col-span-2"><label className="label" htmlFor="name">Name</label><input id="name" className="field" required value={f.name} onChange={(e) => set("name", e.target.value)} /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="desc">Description</label><textarea id="desc" className="field min-h-28" value={f.description} onChange={(e) => set("description", e.target.value)} /></div>
        <div>
          <label className="label" htmlFor="cat">Category</label>
          <select id="cat" className="field" value={f.category} onChange={(e) => set("category", e.target.value)}>{categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</select>
        </div>
        <div>
          <label className="label" htmlFor="gender">For</label>
          <select id="gender" className="field" value={f.gender} onChange={(e) => set("gender", e.target.value as Form["gender"])}><option value="women">Women</option><option value="men">Men</option><option value="unisex">Unisex</option></select>
        </div>
        <div><label className="label" htmlFor="price">Selling price (₹, incl. GST)</label><input id="price" className="field" inputMode="numeric" required value={f.price} onChange={(e) => set("price", e.target.value)} /></div>
        <div><label className="label" htmlFor="mrp">MRP (₹)</label><input id="mrp" className="field" inputMode="numeric" required value={f.mrp} onChange={(e) => set("mrp", e.target.value)} /></div>
        <div><label className="label" htmlFor="fabric">Fabric</label><input id="fabric" className="field" value={f.fabric} onChange={(e) => set("fabric", e.target.value)} /></div>
        <div><label className="label" htmlFor="weight">Shipping weight (kg)</label><input id="weight" className="field" value={f.weightKg} onChange={(e) => set("weightKg", e.target.value)} /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="tags">Tags (comma separated, used by search)</label><input id="tags" className="field" value={f.tags} onChange={(e) => set("tags", e.target.value)} /></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.active} onChange={(e) => set("active", e.target.checked)} /> Live on the store</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.featured} onChange={(e) => set("featured", e.target.checked)} /> Featured on the home page</label>
      </section>

      <section className="card space-y-3 p-6">
        <p className="label">Photos</p>
        <div className="flex flex-wrap gap-3">
          {f.images.map((src) => (
            <div key={src} className="relative h-28 w-24 overflow-hidden rounded-md bg-paper-2">
              <ProductArt name={f.name} image={src} />
              <button type="button" className="absolute right-1 top-1 rounded bg-white/90 px-1.5 text-xs" onClick={() => set("images", f.images.filter((x) => x !== src))}>✕</button>
            </div>
          ))}
          <label className="grid h-28 w-24 cursor-pointer place-items-center rounded-md border border-dashed border-ink/30 text-center text-xs text-muted hover:border-ink">
            + Upload<br />JPG / PNG / WebP
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          </label>
        </div>
        <p className="text-xs text-muted">Without photos the store shows an illustration in the product colour.</p>
      </section>

      <section className="card space-y-4 p-6">
        <p className="label">Sizes, colours and stock</p>
        <div className="flex flex-wrap items-end gap-2 rounded-lg bg-paper p-3">
          <div><label className="label" htmlFor="gsizes">Sizes</label><input id="gsizes" className="field !w-40" value={gen.sizes} onChange={(e) => setGen({ ...gen, sizes: e.target.value })} /></div>
          <div><label className="label" htmlFor="gcolor">Colour</label><input id="gcolor" className="field !w-32" placeholder="Indigo" value={gen.color} onChange={(e) => setGen({ ...gen, color: e.target.value })} /></div>
          <div><label className="label" htmlFor="ghex">Swatch</label><input id="ghex" type="color" className="h-10 w-12 rounded border border-line" value={gen.hex} onChange={(e) => setGen({ ...gen, hex: e.target.value })} /></div>
          <div><label className="label" htmlFor="gstock">Stock each</label><input id="gstock" className="field !w-20" value={gen.stock} onChange={(e) => setGen({ ...gen, stock: e.target.value })} /></div>
          <button type="button" className="btn btn-outline" onClick={generate}>Add variants</button>
        </div>
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-muted"><tr><th className="py-2">SKU</th><th>Size</th><th>Colour</th><th>Stock</th><th /></tr></thead>
          <tbody>
            {f.variants.map((v, i) => (
              <tr key={i} className="border-t border-line">
                <td className="py-1.5 pr-2"><input className="field !py-1 font-mono !text-xs" value={v.sku} onChange={(e) => setVariant(i, "sku", e.target.value)} aria-label="SKU" /></td>
                <td className="pr-2"><input className="field !w-16 !py-1" value={v.size} onChange={(e) => setVariant(i, "size", e.target.value)} aria-label="Size" /></td>
                <td className="pr-2"><span className="flex items-center gap-2"><span className="h-4 w-4 rounded-full border" style={{ background: v.colorHex }} />{v.color}</span></td>
                <td className="pr-2"><input className="field !w-20 !py-1" inputMode="numeric" value={v.stock} onChange={(e) => setVariant(i, "stock", e.target.value)} aria-label="Stock" /></td>
                <td><button type="button" className="text-muted underline" onClick={() => set("variants", f.variants.filter((_, idx) => idx !== i))}>Remove</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {error && <p role="alert" className="text-sm text-accent">{error}</p>}
      {saved && <p role="status" className="text-sm text-emerald-700">Saved. The store has been updated.</p>}
      <div className="flex gap-3">
        <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save product"}</button>
        {!isNew && f.active && <a className="btn btn-outline" href={`/shop?q=${encodeURIComponent(f.name)}`} target="_blank" rel="noreferrer">View in store</a>}
      </div>
    </form>
  );
}
