"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "./AuthProvider";

const NAV = [
  { href: "/shop?category=kurtas", label: "Kurtas" },
  { href: "/shop?category=sarees", label: "Sarees" },
  { href: "/shop?category=dresses", label: "Dresses" },
  { href: "/shop?category=co-ord-sets", label: "Co-ords" },
  { href: "/shop?gender=men", label: "Men" },
  { href: "/shop?category=accessories", label: "Accessories" },
];

export default function Header() {
  const { user, cartCount, logout } = useAuth();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur">
      <div className="bg-ink py-1.5 text-center text-[11px] tracking-wide text-paper">
        Free shipping above ₹999 · Easy 7-day returns · Cash on delivery available
      </div>
      <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3 sm:px-6">
        <button className="lg:hidden" aria-label="Menu" onClick={() => setOpen(!open)}>
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
        </button>
        <Link href="/" className="font-display text-2xl font-semibold tracking-wide">
          Saanjh
        </Link>
        <nav className="ml-6 hidden gap-5 text-sm lg:flex">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="text-ink/80 hover:text-accent">
              {n.label}
            </Link>
          ))}
        </nav>
        <form
          className="ml-auto hidden max-w-xs flex-1 md:block"
          onSubmit={(e) => {
            e.preventDefault();
            router.push(`/shop?q=${encodeURIComponent(q.trim())}`);
          }}
        >
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search kurtas, linen, ajrakh…" className="field !rounded-full !py-2" aria-label="Search" />
        </form>
        <div className="ml-auto flex items-center gap-4 text-sm md:ml-0">
          {user ? (
            <div className="group relative">
              <button className="hover:text-accent">Hi, {user.name.split(" ")[0]}</button>
              <div className="invisible absolute right-0 top-full z-40 w-44 pt-2 opacity-0 transition group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
                <div className="card flex flex-col p-2 text-sm shadow-lg">
                  <Link className="rounded px-3 py-2 hover:bg-paper" href="/orders">My orders</Link>
                  <Link className="rounded px-3 py-2 hover:bg-paper" href="/account">Account</Link>
                  {user.role === "admin" && <Link className="rounded px-3 py-2 font-medium text-accent hover:bg-paper" href="/admin">Admin panel</Link>}
                  <button className="rounded px-3 py-2 text-left hover:bg-paper" onClick={async () => { await logout(); router.push("/"); }}>Log out</button>
                </div>
              </div>
            </div>
          ) : (
            <Link href="/login" className="hover:text-accent">Log in</Link>
          )}
          <Link href="/wishlist" aria-label="Wishlist" className="hover:text-accent">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 20s-7-4.4-9.3-8.6C1.2 8.6 3 5 6.5 5c2 0 3.3 1.1 4 2.2.7-1.1 2-2.2 4-2.2C18 5 20 8.6 18.3 11.4 16 15.6 12 20 12 20z" /></svg>
          </Link>
          <Link href="/cart" aria-label={`Cart, ${cartCount} items`} className="relative hover:text-accent">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M6 7h12l-1 13H7L6 7zM9 7a3 3 0 016 0" /></svg>
            {cartCount > 0 && <span className="absolute -right-2 -top-2 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-semibold text-white">{cartCount}</span>}
          </Link>
        </div>
      </div>
      {open && (
        <nav className="border-t border-line px-4 pb-4 lg:hidden">
          <form className="py-3" onSubmit={(e) => { e.preventDefault(); setOpen(false); router.push(`/shop?q=${encodeURIComponent(q.trim())}`); }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="field" aria-label="Search" />
          </form>
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} onClick={() => setOpen(false)} className="block py-2 text-sm">{n.label}</Link>
          ))}
        </nav>
      )}
    </header>
  );
}
