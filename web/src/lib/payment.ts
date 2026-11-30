"use client";

import { api } from "./client-api";

export type PaymentInfo = {
  provider: "razorpay" | "test";
  providerOrderId: string;
  amountPaise: number;
  keyId?: string;
  name: string;
  prefill: { name: string; email: string; contact: string };
};

type RazorpayResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayCtor = new (opts: Record<string, unknown>) => { open: () => void; on: (e: string, cb: () => void) => void };

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement("script");
    s.src = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Could not load the payment window. Check your connection."));
    document.body.appendChild(s);
  });
}

// Opens the payment window and resolves once it is closed (paid, failed or dismissed).
// The server decides whether the order is paid; the browser only passes along what Razorpay returned.
export async function startPayment(orderId: string, info: PaymentInfo): Promise<void> {
  if (info.provider === "test") return testCheckout(orderId, info);

  await loadScript("https://checkout.razorpay.com/v1/checkout.js");
  const Razorpay = (window as unknown as { Razorpay: RazorpayCtor }).Razorpay;
  await new Promise<void>((resolve) => {
    const rzp = new Razorpay({
      key: info.keyId,
      amount: info.amountPaise,
      currency: "INR",
      name: info.name,
      order_id: info.providerOrderId,
      prefill: info.prefill,
      theme: { color: "#8c2f39" },
      handler: async (r: RazorpayResponse) => {
        await api(`/orders/${orderId}/verify-payment`, {
          body: { providerOrderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature },
        }).catch(() => undefined); // the webhook will still confirm it if this call fails
        resolve();
      },
      modal: { ondismiss: () => resolve() },
    });
    rzp.open();
  });
}

// Test mode stand-in for the Razorpay popup, built with plain DOM so it works from any page.
function testCheckout(orderId: string, info: PaymentInfo): Promise<void> {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.style.cssText = "position:fixed;inset:0;z-index:100;display:grid;place-items:center;background:rgba(20,16,14,.55);padding:16px";
    overlay.innerHTML = `
      <div style="background:#fff;border-radius:14px;max-width:380px;width:100%;padding:24px;font-family:inherit;box-shadow:0 20px 50px rgba(0,0,0,.25)">
        <p style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#8c2f39;font-weight:600">Test payment</p>
        <p style="font-size:22px;font-weight:600;margin:6px 0 2px">₹${(info.amountPaise / 100).toLocaleString("en-IN")}</p>
        <p style="font-size:13px;color:#6f655c;margin-bottom:18px">No Razorpay keys are set, so this screen stands in for the payment window. The server still verifies a signed payment exactly like a real one.</p>
        <button data-r="success" style="width:100%;padding:11px;border-radius:8px;background:#1f1a17;color:#fff;font-weight:500;margin-bottom:8px">Pay successfully</button>
        <button data-r="failure" style="width:100%;padding:11px;border-radius:8px;border:1px solid #e4dacb;margin-bottom:8px">Simulate a failed payment</button>
        <button data-r="close" style="width:100%;padding:8px;font-size:13px;color:#6f655c">Close (pay later)</button>
      </div>`;
    const done = async (outcome: string | null | undefined) => {
      if (outcome === "success" || outcome === "failure") await api(`/orders/${orderId}/test-pay`, { body: { outcome } }).catch(() => undefined);
      overlay.remove();
      resolve();
    };
    overlay.addEventListener("click", (e) => {
      const r = (e.target as HTMLElement).closest("button")?.dataset.r;
      if (r) done(r);
    });
    document.body.appendChild(overlay);
    overlay.querySelector("button")?.focus();
  });
}
