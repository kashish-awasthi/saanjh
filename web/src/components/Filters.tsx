"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import type { Category } from "@/lib/types";

type Facets = { sizes: string[]; colors: { name: string; hex: string }[]; price: { min: number; max: number } };

// Filters live in the URL (?sizes=M,L&colors=Indigo), so a filtered page can be shared,
// bookmarked and rendered on the server.
export default function Filters({ facets, categories }: { facets: Facets; categories: Category[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [open, setOpen] = useState(false);
  const [min, setMin] = useState(params.get("minPrice") ?? "");
  const [max, setMax] = useState(params.get("maxPrice") ?? "");

  const list = (key: string) => (params.get(key) ?? "").split(",").filter(Boolean);
  const update = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    next.delete("page");
    router.push(`${pathname}?${next}`, { scroll: false });
  };
  const toggle = (key: string, value: string) => {
    const cur = list(key);
    const next = cur.includes(value) ? cur.filter((x) => x !== value) : [...cur, value];
    update({ [key]: next.join(",") || null });
  };

  const active = ["sizes", "colors", "minPrice", "maxPrice", "inStock", "category", "gender", "q"].some((k) => params.get(k));

  return (
    <aside>
      <button className="btn btn-outline w-full lg:hidden" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? "Hide filters" : "Filters"}
      </button>
      <div className={`${open ? "block" : "hidden"} mt-4 space-y-7 lg:mt-0 lg:block`}>
        {active && <Link href="/shop" className="text-xs underline underline-offset-4">Clear all</Link>}
        <div>
          <p className="label">Category</p>
          <ul className="space-y-1 text-sm">
            {categories.map((c) => (
              <li key={c._id}>
                <button onClick={() => update({ category: params.get("category") === c.slug ? null : c.slug })}
                  className={`${params.get("category") === c.slug ? "font-semibold text-accent" : "text-ink/80 hover:text-ink"}`}>
                  {c.name} <span className="text-muted">({c.productCount})</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="label">Size</p>
          <div className="flex flex-wrap gap-1.5">
            {facets.sizes.map((s) => {
              const on = list("sizes").includes(s);
              return (
                <button key={s} onClick={() => toggle("sizes", s)} aria-pressed={on}
                  className={`min-w-10 rounded border px-2 py-1 text-xs ${on ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink"}`}>
                  {s}
                </button>
              );
            })}
          </div>
        </div>
        <div>
          <p className="label">Colour</p>
          <div className="flex flex-wrap gap-2">
            {facets.colors.map((c) => {
              const on = list("colors").includes(c.name);
              return (
                <button key={c.name} onClick={() => toggle("colors", c.name)} title={c.name} aria-label={c.name} aria-pressed={on}
                  className={`h-7 w-7 rounded-full border ${on ? "ring-2 ring-ink ring-offset-2" : "border-black/15"}`} style={{ background: c.hex }} />
              );
            })}
          </div>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); update({ minPrice: min || null, maxPrice: max || null }); }}>
          <p className="label">Price (₹)</p>
          <div className="flex items-center gap-2">
            <input className="field !py-1.5" inputMode="numeric" placeholder={String(facets.price.min)} value={min} onChange={(e) => setMin(e.target.value.replace(/\D/g, ""))} aria-label="Minimum price" />
            <span className="text-muted">–</span>
            <input className="field !py-1.5" inputMode="numeric" placeholder={String(facets.price.max)} value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, ""))} aria-label="Maximum price" />
          </div>
          <button className="btn btn-outline mt-2 w-full !py-1.5">Apply</button>
        </form>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={!!params.get("inStock")} onChange={(e) => update({ inStock: e.target.checked ? "1" : null })} />
          In stock only
        </label>
      </div>
    </aside>
  );
}
