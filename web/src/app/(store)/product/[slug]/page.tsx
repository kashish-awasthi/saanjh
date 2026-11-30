import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getProduct, getProductSlugs } from "@/lib/server-api";
import { rupees, discountPct } from "@/lib/format";
import ProductCard from "@/components/ProductCard";
import ProductGallery from "@/components/ProductGallery";
import AddToCart from "@/components/AddToCart";

// SSG: every product page that exists at build time is prerendered to HTML.
// New products added later are rendered on first visit and then cached (ISR).
export async function generateStaticParams() {
  const slugs = await getProductSlugs();
  return slugs.length ? slugs.map((s) => ({ slug: s.slug })) : [{ slug: "placeholder" }];
}

// Per-product <title>, description and Open Graph tags for search engines and link previews.
export async function generateMetadata({ params }: PageProps<"/product/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const data = await getProduct(slug);
  if (!data) return { title: "Product not found" };
  const p = data.product;
  return {
    title: p.name,
    description: `${p.name} in ${p.fabric}. ${rupees(p.price)}. ${p.description?.slice(0, 120)}`,
    alternates: { canonical: `/product/${p.slug}` },
    openGraph: { title: p.name, description: p.description?.slice(0, 160), images: p.images?.[0] ? [p.images[0]] : undefined },
  };
}

export default function ProductPage(props: PageProps<"/product/[slug]">) {
  return (
    <Suspense fallback={<div className="mx-auto h-[70vh] max-w-7xl animate-pulse px-4 py-8" />}>
      <ProductDetails params={props.params} />
    </Suspense>
  );
}

async function ProductDetails({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getProduct(slug);
  if (!data) notFound();
  const { product: p, related } = data;
  const off = discountPct(p.price, p.mrp);

  // Structured data so Google can show price and stock in search results.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    description: p.description,
    sku: p.variants[0]?.sku,
    brand: { "@type": "Brand", name: "Saanjh" },
    offers: {
      "@type": "Offer",
      priceCurrency: "INR",
      price: p.price,
      availability: p.variants.some((v) => v.stock > 0) ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <nav className="mb-6 text-xs text-muted" aria-label="Breadcrumb">
        <Link href="/">Home</Link> / <Link href={`/shop?category=${p.category.slug}`}>{p.category.name}</Link> / <span className="text-ink">{p.name}</span>
      </nav>
      <div className="grid gap-10 lg:grid-cols-2">
        <ProductGallery product={p} />
        <div>
          <h1 className="font-display text-4xl font-semibold leading-tight">{p.name}</h1>
          <p className="mt-1 text-sm text-muted">{p.fabric} · {p.category.name}</p>
          <div className="mt-4 flex items-baseline gap-3">
            <span className="text-2xl font-semibold">{rupees(p.price)}</span>
            {off > 0 && (
              <>
                <span className="text-muted line-through">MRP {rupees(p.mrp)}</span>
                <span className="text-sm font-semibold text-accent">{off}% off</span>
              </>
            )}
          </div>
          <p className="mt-1 text-xs text-muted">Inclusive of all taxes</p>
          <AddToCart product={p} />
          <div className="mt-8 space-y-4 border-t border-line pt-6 text-sm leading-relaxed text-ink/85">
            <h2 className="label">About this piece</h2>
            <p>{p.description}</p>
            <div className="flex flex-wrap gap-2">
              {p.tags.map((t) => (
                <Link key={t} href={`/shop?q=${encodeURIComponent(t)}`} className="rounded-full bg-paper-2 px-3 py-1 text-xs">#{t}</Link>
              ))}
            </div>
          </div>
        </div>
      </div>
      {related.length > 0 && (
        <section className="mt-16">
          <h2 className="font-display text-3xl font-semibold">You may also like</h2>
          <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
            {related.map((r) => <ProductCard key={r._id} product={{ ...r, category: p.category }} />)}
          </div>
        </section>
      )}
    </div>
  );
}
