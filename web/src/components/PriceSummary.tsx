import { rupees } from "@/lib/format";
import type { Pricing } from "@/lib/types";

export default function PriceSummary({ pricing, couponCode }: { pricing: Pricing; couponCode?: string }) {
  return (
    <dl className="card space-y-2 p-5 text-sm">
      <div className="flex justify-between"><dt>Subtotal</dt><dd>{rupees(pricing.subtotal)}</dd></div>
      {pricing.discount > 0 && (
        <div className="flex justify-between text-emerald-700"><dt>Discount{couponCode ? ` (${couponCode})` : ""}</dt><dd>− {rupees(pricing.discount)}</dd></div>
      )}
      <div className="flex justify-between"><dt>Shipping</dt><dd>{pricing.shipping ? rupees(pricing.shipping) : "Free"}</dd></div>
      {pricing.codFee > 0 && <div className="flex justify-between"><dt>Cash on delivery fee</dt><dd>{rupees(pricing.codFee)}</dd></div>}
      <div className="flex justify-between border-t border-line pt-3 text-base font-semibold"><dt>Total</dt><dd>{rupees(pricing.total)}</dd></div>
      <p className="text-xs text-muted">Includes GST of {rupees(pricing.gst)}</p>
    </dl>
  );
}
