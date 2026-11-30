import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <p className="label">404</p>
      <h1 className="font-display text-4xl font-semibold">We couldn&apos;t find that page</h1>
      <p className="mt-2 text-muted">It may have sold out or moved.</p>
      <Link href="/shop" className="btn btn-primary mt-6">Continue shopping</Link>
    </div>
  );
}
