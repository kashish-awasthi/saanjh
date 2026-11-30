import Link from "next/link";
import { getCategories, getProducts } from "@/lib/server-api";
import ProductCard from "@/components/ProductCard";
import ProductArt from "@/components/ProductArt";

const CATEGORY_COLOR: Record<string, string> = {
  kurtas: "#33407a",
  sarees: "#6e1f2c",
  dresses: "#e8b4b0",
  "co-ord-sets": "#b4532a",
  shirts: "#f7f7f5",
  accessories: "#d1a124",
};

// Server Component. Its data comes from cached functions, so the whole page is
// prerendered into static HTML and refreshed in the background (fast + SEO friendly).
export default async function Home() {
  const [categories, featured, bestsellers] = await Promise.all([
    getCategories(),
    getProducts("featured=1&limit=8"),
    getProducts("sort=popular&limit=4"),
  ]);

  return (
    <>
      <section className="relative overflow-hidden border-b border-line bg-paper-2">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-2 lg:py-20">
          <div className="fade-up">
            <p className="label !text-accent">The festive edit · 2026</p>
            <h1 className="font-display text-5xl font-semibold leading-[1.05] sm:text-6xl">
              Prints made by hand,
              <br />
              made for every day.
            </h1>
            <p className="mt-5 max-w-md text-muted">
              Dabu, ajrakh, chikankari and handloom, in breathable cottons and linens. Made in small batches with artisan partners across India.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/shop" className="btn btn-primary">Shop the collection</Link>
              <Link href="/shop?category=sarees" className="btn btn-outline">Explore sarees</Link>
            </div>
            <p className="mt-6 text-xs text-muted">Use code <b className="text-ink">WELCOME10</b> for 10% off your first order</p>
          </div>
          <div className="grid grid-cols-3 gap-3">
            {["#33407a", "#b4532a", "#8fa58a"].map((c, i) => (
              <div key={c} className={`aspect-[3/4] overflow-hidden rounded-xl shadow-sm ${i === 1 ? "translate-y-8" : ""}`}>
                <ProductArt name="Saanjh collection" category={["kurtas", "dresses", "kurtas"][i]} color={c} />
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <h2 className="font-display text-3xl font-semibold">Shop by category</h2>
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {categories.map((c) => (
            <Link key={c._id} href={`/shop?category=${c.slug}`} className="group">
              <div className="aspect-square overflow-hidden rounded-xl bg-paper-2 transition group-hover:shadow-md">
                <ProductArt name={c.name} category={c.slug} color={CATEGORY_COLOR[c.slug] || "#8c2f39"} />
              </div>
              <p className="mt-2 text-sm font-medium">{c.name}</p>
              <p className="text-xs text-muted">{c.productCount} styles</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex items-end justify-between">
          <h2 className="font-display text-3xl font-semibold">Featured</h2>
          <Link href="/shop?featured=1" className="text-sm underline underline-offset-4">View all</Link>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
          {featured.items.map((p) => <ProductCard key={p._id} product={p} />)}
        </div>
        {featured.items.length === 0 && <p className="mt-6 text-muted">The store is being set up. Please check back soon.</p>}
      </section>

      <section className="mx-auto mt-16 max-w-7xl px-4 sm:px-6">
        <div className="grid gap-6 rounded-2xl bg-indigo px-6 py-10 text-paper sm:grid-cols-3 sm:px-10">
          {[
            ["Handmade", "Block-printed and hand-finished by artisan clusters in Rajasthan, Gujarat and Lucknow."],
            ["Free shipping over ₹999", "Delivered in 2–6 days anywhere in India, with live order tracking."],
            ["Pay your way", "UPI, cards and netbanking, or cash on delivery on orders up to ₹10,000."],
          ].map(([t, d]) => (
            <div key={t}>
              <p className="font-display text-2xl">{t}</p>
              <p className="mt-1 text-sm text-paper/75">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-16 max-w-7xl px-4 sm:px-6">
        <h2 className="font-display text-3xl font-semibold">Bestsellers</h2>
        <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
          {bestsellers.items.map((p) => <ProductCard key={p._id} product={p} />)}
        </div>
      </section>
    </>
  );
}
