import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getCategories, getFacets, getProducts } from "@/lib/server-api";
import ProductCard from "@/components/ProductCard";
import Filters from "@/components/Filters";
import SortSelect from "@/components/SortSelect";

export const metadata: Metadata = {
  title: "Shop all",
  description: "Kurtas, sarees, dresses, co-ord sets, shirts and accessories in handblock prints and handlooms.",
};

type SP = Record<string, string | string[] | undefined>;
const ALLOWED = ["q", "category", "gender", "sizes", "colors", "minPrice", "maxPrice", "inStock", "featured", "sort", "page"];

// Only known filter keys go to the API, in a fixed order, so the cache key is stable.
function toQuery(sp: SP) {
  const q = new URLSearchParams();
  for (const k of ALLOWED) {
    const v = sp[k];
    if (typeof v === "string" && v) q.set(k, v);
  }
  q.set("limit", "12");
  return q.toString();
}

export default function ShopPage(props: PageProps<"/shop">) {
  // The filter sidebar does not depend on the URL, so it is part of the instant static shell;
  // the results read searchParams and stream in.
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="grid gap-8 lg:grid-cols-[220px_1fr]">
        <Suspense fallback={<div className="hidden lg:block" />}>
          <FilterPanel />
        </Suspense>
        <Suspense fallback={<GridSkeleton />}>
          <Results searchParams={props.searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

async function FilterPanel() {
  const [facets, categories] = await Promise.all([getFacets(), getCategories()]);
  return <Filters facets={facets} categories={categories} />;
}

async function Results({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const query = toQuery(sp);
  const [data, categories] = await Promise.all([getProducts(query), getCategories()]);
  const category = categories.find((c) => c.slug === sp.category);
  const title = sp.q ? `Results for “${sp.q}”` : category?.name ?? (sp.gender === "men" ? "Men" : "All products");
  const page = data.page;
  const pageHref = (p: number) => {
    const u = new URLSearchParams(query);
    u.delete("limit");
    u.set("page", String(p));
    return `/shop?${u}`;
  };

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4">
        <div>
          <h1 className="font-display text-4xl font-semibold">{title}</h1>
          <p className="mt-1 text-sm text-muted">{data.total} {data.total === 1 ? "style" : "styles"}{category?.description ? ` · ${category.description}` : ""}</p>
        </div>
        <SortSelect />
      </div>
      {data.items.length === 0 ? (
        <div className="py-20 text-center">
          <p className="font-display text-2xl">Nothing matches those filters</p>
          <Link href="/shop" className="btn btn-outline mt-4">Clear all filters</Link>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3">
          {data.items.map((p) => <ProductCard key={p._id} product={p} />)}
        </div>
      )}
      {data.pages > 1 && (
        <nav className="mt-10 flex justify-center gap-2" aria-label="Pages">
          {Array.from({ length: data.pages }, (_, i) => i + 1).map((p) => (
            <Link key={p} href={pageHref(p)} aria-current={p === page ? "page" : undefined}
              className={`grid h-9 w-9 place-items-center rounded-md border text-sm ${p === page ? "border-ink bg-ink text-white" : "border-line bg-white"}`}>
              {p}
            </Link>
          ))}
        </nav>
      )}
    </section>
  );
}

function GridSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
      {Array.from({ length: 6 }, (_, i) => <div key={i} className="aspect-[4/5] animate-pulse rounded-lg bg-paper-2" />)}
    </div>
  );
}
