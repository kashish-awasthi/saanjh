"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "./AuthProvider";

// Client-side gate for pages that need a login. The API enforces the real check;
// this only sends logged-out visitors to the login page instead of showing errors.
export default function RequireAuth({ children, admin = false }: { children: React.ReactNode; admin?: boolean }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    // Read the URL inside the effect (browser only) so the page can still be prerendered.
    if (!user) router.replace(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
    else if (admin && user.role !== "admin") router.replace("/");
  }, [user, loading, admin, router]);

  if (loading || !user || (admin && user.role !== "admin")) {
    return <div className="mx-auto max-w-3xl px-4 py-24 text-center text-sm text-muted">Loading…</div>;
  }
  return <>{children}</>;
}
