// Data for server-rendered pages (home, shop, product). Cached with Next.js "use cache":
// pages are served from cache and refreshed in the background every few minutes, so
// search engines and shoppers get fast, fully rendered HTML (the modern form of ISR).
import { cacheLife, cacheTag } from "next/cache";
import type { Category, Product, ProductList } from "./types";

const API = process.env.API_URL || "http://localhost:4000";

async function get<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API}/api${path}`);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null; // API down: pages show an empty state instead of crashing
  }
}

export async function getCategories(): Promise<Category[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog");
  return (await get<{ categories: Category[] }>("/categories"))?.categories ?? [];
}

export async function getProducts(query: string): Promise<ProductList> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog");
  return (await get<ProductList>(`/products?${query}`)) ?? { items: [], total: 0, page: 1, pages: 0 };
}

export async function getFacets(): Promise<{ sizes: string[]; colors: { name: string; hex: string }[]; price: { min: number; max: number } }> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  return (await get("/products/facets")) ?? { sizes: [], colors: [], price: { min: 0, max: 0 } };
}

export async function getProduct(slug: string): Promise<{ product: Product; related: Product[] } | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog", `product-${slug}`);
  return get(`/products/${encodeURIComponent(slug)}`);
}

export async function getProductSlugs(): Promise<{ slug: string; updatedAt: string }[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalog");
  return (await get<{ items: { slug: string; updatedAt: string }[] }>("/products/slugs"))?.items ?? [];
}
