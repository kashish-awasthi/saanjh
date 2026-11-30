"use server";

import { cookies } from "next/headers";
import { updateTag } from "next/cache";

const API = process.env.API_URL || "http://localhost:4000";

// Called by the admin panel after a product, category or stock change, so the shop pages
// (which are cached) show the change straight away instead of after the cache expires.
export async function refreshCatalog() {
  // Server Actions are public endpoints: check the caller really is an admin.
  const cookieHeader = (await cookies()).toString();
  const res = await fetch(`${API}/api/auth/me`, { headers: { cookie: cookieHeader } });
  if (!res.ok) return;
  const { user } = await res.json();
  if (user?.role !== "admin") return;
  updateTag("catalog");
}
