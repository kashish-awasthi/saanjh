"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import RequireAuth from "@/components/RequireAuth";
import { useAuth } from "@/components/AuthProvider";

const NAV = [
  ["/admin", "Dashboard"],
  ["/admin/orders", "Orders"],
  ["/admin/products", "Products"],
  ["/admin/inventory", "Inventory"],
  ["/admin/coupons", "Coupons"],
  ["/admin/customers", "Customers"],
  ["/admin/categories", "Categories"],
  ["/admin/notifications", "Notifications"],
];

// Reads the current URL to highlight the active link, so it renders inside <Suspense>.
function AdminNav() {
  const pathname = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto px-3 pb-3 text-sm lg:flex-col lg:pb-0">
      {NAV.map(([href, label]) => {
        const active = href === "/admin" ? pathname === href : pathname.startsWith(href);
        return (
          <Link key={href} href={href} className={`whitespace-nowrap rounded-md px-3 py-2 ${active ? "bg-paper/15 font-medium" : "text-paper/75 hover:bg-paper/10"}`}>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  return (
    <RequireAuth admin>
      <div className="min-h-screen bg-stone-50 lg:grid lg:grid-cols-[220px_1fr]">
        <aside className="border-b border-line bg-ink text-paper lg:min-h-screen lg:border-b-0">
          <div className="flex items-center justify-between px-5 py-4 lg:block">
            <Link href="/admin" className="font-display text-2xl">Saanjh <span className="text-sm text-paper/60">admin</span></Link>
            <Link href="/" className="text-xs text-paper/60 hover:text-paper lg:mt-1 lg:block">← View store</Link>
          </div>
          <Suspense>
            <AdminNav />
          </Suspense>
          <p className="hidden px-5 py-6 text-xs text-paper/50 lg:block">Signed in as {user?.email}</p>
        </aside>
        <div className="min-w-0 p-4 sm:p-8">
          <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>{children}</Suspense>
        </div>
      </div>
    </RequireAuth>
  );
}
