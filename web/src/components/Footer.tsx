import Link from "next/link";

export default function Footer() {
  return (
    <footer className="mt-20 border-t border-line bg-paper-2">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 text-sm sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        <div>
          <p className="font-display text-2xl font-semibold">Saanjh</p>
          <p className="mt-2 max-w-xs text-muted">Handblock prints, handlooms and easy everyday wear, made in small batches with artisans across India.</p>
        </div>
        <div>
          <p className="label">Shop</p>
          <ul className="space-y-1.5">
            <li><Link href="/shop?category=kurtas">Kurtas</Link></li>
            <li><Link href="/shop?category=sarees">Sarees</Link></li>
            <li><Link href="/shop?category=dresses">Dresses</Link></li>
            <li><Link href="/shop?sort=discount">Sale</Link></li>
          </ul>
        </div>
        <div>
          <p className="label">Help</p>
          <ul className="space-y-1.5">
            <li><Link href="/orders">Track your order</Link></li>
            <li><Link href="/account">Your account</Link></li>
            <li>Shipping in 2–6 days across India</li>
            <li>7-day returns on unworn items</li>
          </ul>
        </div>
        <div>
          <p className="label">Visit</p>
          <p className="text-muted">Saanjh Studio, Whitefield, Bengaluru 560066</p>
          <p className="mt-2 text-muted">hello@saanjh.test</p>
        </div>
      </div>
      <p className="border-t border-line py-4 text-center text-xs text-muted">© 2026 Saanjh · A demo store built with Next.js, Express and MongoDB</p>
    </footer>
  );
}
