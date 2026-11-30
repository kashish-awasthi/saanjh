"use client";

import { useState } from "react";
import { ApiError, errorText } from "@/lib/client-api";
import type { Address } from "@/lib/types";

const STATES = [
  "Andhra Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh",
  "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Odisha", "Puducherry", "Punjab",
  "Rajasthan", "Tamil Nadu", "Telangana", "Uttar Pradesh", "Uttarakhand", "West Bengal",
];

export default function AddressForm({ onSave, onCancel, defaults }: { onSave: (a: Address) => Promise<void>; onCancel?: () => void; defaults?: Partial<Address> }) {
  const [a, setA] = useState<Address>({ name: defaults?.name ?? "", phone: defaults?.phone ?? "", line1: "", line2: "", city: "", state: "Karnataka", pincode: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof Address) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setA({ ...a, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setError(null);
    try {
      await onSave(a);
    } catch (err) {
      if (err instanceof ApiError && err.details) setErrors(Object.fromEntries(err.details.map((d) => [d.field ?? "", d.message])));
      else setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  const f = (k: keyof Address, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, span = "") => (
    <div className={span}>
      <label className="label" htmlFor={`addr-${k}`}>{label}</label>
      <input id={`addr-${k}`} className="field" value={(a[k] as string) ?? ""} onChange={set(k)} {...props} />
      {errors[k] && <p className="mt-1 text-xs text-accent">{errors[k]}</p>}
    </div>
  );

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      {f("name", "Full name", { required: true, autoComplete: "name" })}
      {f("phone", "Mobile", { required: true, inputMode: "numeric", maxLength: 10, autoComplete: "tel-national" })}
      {f("line1", "House no., building, street", { required: true, autoComplete: "address-line1" }, "sm:col-span-2")}
      {f("line2", "Area, landmark (optional)", { autoComplete: "address-line2" }, "sm:col-span-2")}
      {f("city", "City", { required: true, autoComplete: "address-level2" })}
      {f("pincode", "Pincode", { required: true, inputMode: "numeric", maxLength: 6, autoComplete: "postal-code" })}
      <div className="sm:col-span-2">
        <label className="label" htmlFor="addr-state">State</label>
        <select id="addr-state" className="field" value={a.state} onChange={set("state")}>
          {STATES.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
      {error && <p className="text-sm text-accent sm:col-span-2">{error}</p>}
      <div className="flex gap-2 sm:col-span-2">
        <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save address"}</button>
        {onCancel && <button type="button" className="btn btn-outline" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
