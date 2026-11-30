import Link from "next/link";
import type { Product } from "@/lib/types";
import { rupees, discountPct } from "@/lib/format";
import ProductArt from "./ProductArt";
import WishlistButton from "./WishlistButton";

export default function ProductCard({ product }: { product: Product }) {
  const off = discountPct(product.price, product.mrp);
  const colors = [...new Map(product.variants.map((v) => [v.color, v.colorHex])).entries()];
  const inStock = product.variants.some((v) => v.stock > 0);
  const lowStock = inStock && product.variants.reduce((s, v) => s + v.stock, 0) <= 5;

  return (
    <article className="group relative">
      <Link href={`/product/${product.slug}`} className="block">
        <div className="relative aspect-[4/5] overflow-hidden rounded-lg bg-paper-2">
          <div className="h-full w-full transition duration-500 group-hover:scale-[1.03]">
            <ProductArt name={product.name} category={product.category?.slug} color={colors[0]?.[1]} image={product.images?.[0]} />
          </div>
          {off > 0 && <span className="absolute left-2 top-2 rounded bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-accent">{off}% off</span>}
          {!inStock && <span className="absolute inset-x-0 bottom-0 bg-ink/80 py-1.5 text-center text-xs font-medium text-white">Sold out</span>}
          {lowStock && <span className="absolute inset-x-0 bottom-0 bg-accent/90 py-1.5 text-center text-xs font-medium text-white">Only a few left</span>}
        </div>
        <div className="mt-3 space-y-1">
          <h3 className="line-clamp-1 text-sm font-medium text-ink">{product.name}</h3>
          <p className="text-xs text-muted">{product.fabric}</p>
          <div className="flex items-baseline gap-2">
            <span className="text-sm font-semibold">{rupees(product.price)}</span>
            {off > 0 && <span className="text-xs text-muted line-through">{rupees(product.mrp)}</span>}
          </div>
        </div>
      </Link>
      <div className="mt-2 flex items-center gap-1.5" aria-label="Available colours">
        {colors.map(([name, hex]) => (
          <span key={name} title={name} className="h-3 w-3 rounded-full border border-black/10" style={{ background: hex }} />
        ))}
      </div>
      <div className="absolute right-2 top-2">
        <WishlistButton productId={product._id} small />
      </div>
    </article>
  );
}
