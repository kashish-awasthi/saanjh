"use client";

import { useRouter } from "next/navigation";
import { useAuth } from "./AuthProvider";

export default function WishlistButton({ productId, small = false }: { productId: string; small?: boolean }) {
  const { user, wishlist, toggleWishlist } = useAuth();
  const router = useRouter();
  const saved = wishlist.has(productId);

  return (
    <button
      type="button"
      aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}
      aria-pressed={saved}
      onClick={(e) => {
        e.preventDefault();
        if (!user) return router.push(`/login?next=${encodeURIComponent(location.pathname)}`);
        toggleWishlist(productId);
      }}
      className={
        small
          ? "grid h-8 w-8 place-items-center rounded-full bg-white/90 shadow-sm transition hover:scale-105"
          : "btn btn-outline h-11 w-11 !p-0"
      }
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill={saved ? "#8c2f39" : "none"} stroke={saved ? "#8c2f39" : "currentColor"} strokeWidth="1.8">
        <path d="M12 20s-7-4.4-9.3-8.6C1.2 8.6 3 5 6.5 5c2 0 3.3 1.1 4 2.2.7-1.1 2-2.2 4-2.2C18 5 20 8.6 18.3 11.4 16 15.6 12 20 12 20z" />
      </svg>
    </button>
  );
}
