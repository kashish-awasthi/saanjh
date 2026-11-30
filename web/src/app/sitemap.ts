import type { MetadataRoute } from "next";
import { getCategories, getProductSlugs } from "@/lib/server-api";

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

// /sitemap.xml — tells search engines about every product and category page.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, categories] = await Promise.all([getProductSlugs(), getCategories()]);
  return [
    { url: `${SITE}/`, changeFrequency: "daily", priority: 1 },
    { url: `${SITE}/shop`, changeFrequency: "daily", priority: 0.9 },
    ...categories.map((c) => ({ url: `${SITE}/shop?category=${c.slug}`, changeFrequency: "weekly" as const, priority: 0.8 })),
    ...products.map((p) => ({ url: `${SITE}/product/${p.slug}`, lastModified: p.updatedAt, changeFrequency: "weekly" as const, priority: 0.7 })),
  ];
}
