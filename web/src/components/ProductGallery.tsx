"use client";

import { useState } from "react";
import type { Product } from "@/lib/types";
import ProductArt from "./ProductArt";

// Main picture plus thumbnails. Without photos, each colourway is shown as its own picture.
export default function ProductGallery({ product }: { product: Product }) {
  const colors = [...new Map(product.variants.map((v) => [v.color, v.colorHex])).entries()];
  const views = product.images.length
    ? product.images.map((src) => ({ key: src, image: src, color: colors[0]?.[1] }))
    : colors.map(([name, hex]) => ({ key: name, image: undefined, color: hex }));
  const [i, setI] = useState(0);
  const view = views[i] ?? views[0];

  return (
    <div className="flex flex-col-reverse gap-3 sm:flex-row">
      {views.length > 1 && (
        <div className="flex gap-2 sm:flex-col">
          {views.map((v, idx) => (
            <button key={v.key} onClick={() => setI(idx)} aria-label={`View ${idx + 1}`}
              className={`h-20 w-16 overflow-hidden rounded-md border ${idx === i ? "border-ink" : "border-transparent opacity-70 hover:opacity-100"}`}>
              <ProductArt name={product.name} category={product.category.slug} color={v.color} image={v.image} />
            </button>
          ))}
        </div>
      )}
      <div className="aspect-[4/5] flex-1 overflow-hidden rounded-xl bg-paper-2">
        <ProductArt name={product.name} category={product.category.slug} color={view?.color} image={view?.image} />
      </div>
    </div>
  );
}
