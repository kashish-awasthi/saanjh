"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/client-api";
import type { Product } from "@/lib/types";
import RequireAuth from "@/components/RequireAuth";
import ProductCard from "@/components/ProductCard";
import { useAuth } from "@/components/AuthProvider";

export default function WishlistPage() {
  return (
    <RequireAuth>
      <Wishlist />
    </RequireAuth>
  );
}

function Wishlist() {
  const { wishlist } = useAuth();
  const [items, setItems] = useState<Product[] | null>(null);
  useEffect(() => {
    api<{ items: Product[] }>("/wishlist").then((r) => setItems(r.items));
  }, []);

  if (!items) return <div className="py-24 text-center text-sm text-muted">Loading…</div>;
  const visible = items.filter((p) => wishlist.has(p._id)); // hide ones removed on this page
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-4xl font-semibold">Wishlist</h1>
      {visible.length === 0 ? (
        <div className="py-16 text-center">
          <p className="text-muted">Tap the heart on any product to save it here.</p>
          <Link href="/shop" className="btn btn-primary mt-4">Browse the collection</Link>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
          {visible.map((p) => <ProductCard key={p._id} product={p} />)}
        </div>
      )}
    </div>
  );
}
