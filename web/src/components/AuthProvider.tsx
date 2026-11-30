"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "@/lib/client-api";
import type { User } from "@/lib/types";

type AuthState = {
  user: User | null;
  loading: boolean;
  cartCount: number;
  wishlist: Set<string>;
  refresh: () => Promise<void>;
  refreshCart: () => Promise<void>;
  setUser: (u: User | null) => void;
  toggleWishlist: (productId: string) => Promise<boolean>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

// Holds who is logged in, the cart badge count and the wishlist ids for the whole site.
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [cartCount, setCartCount] = useState(0);
  const [wishlist, setWishlist] = useState<Set<string>>(new Set());

  const refreshCart = useCallback(async () => {
    try {
      const cart = await api<{ lines: { qty: number }[] }>("/cart");
      setCartCount(cart.lines.reduce((s, l) => s + l.qty, 0));
    } catch {
      setCartCount(0);
    }
  }, []);

  const refresh = useCallback(async () => {
    try {
      const { user } = await api<{ user: User }>("/auth/me");
      setUser(user);
      const [, wl] = await Promise.all([refreshCart(), api<{ items: { _id: string }[] }>("/wishlist")]);
      setWishlist(new Set(wl.items.map((p) => p._id)));
    } catch {
      setUser(null);
      setCartCount(0);
      setWishlist(new Set());
    } finally {
      setLoading(false);
    }
  }, [refreshCart]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading the session once on mount
    refresh();
  }, [refresh]);

  const toggleWishlist = useCallback(
    async (productId: string) => {
      const has = wishlist.has(productId);
      const next = new Set(wishlist);
      if (has) next.delete(productId);
      else next.add(productId);
      setWishlist(next); // optimistic
      try {
        await api(`/wishlist/${productId}`, { method: has ? "DELETE" : "POST" });
        return !has;
      } catch {
        setWishlist(wishlist);
        return has;
      }
    },
    [wishlist],
  );

  const logout = useCallback(async () => {
    await api("/auth/logout", { method: "POST" });
    setUser(null);
    setCartCount(0);
    setWishlist(new Set());
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, cartCount, wishlist, refresh, refreshCart, setUser, toggleWishlist, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
