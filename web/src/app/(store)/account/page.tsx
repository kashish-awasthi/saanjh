"use client";

import { useState } from "react";
import { api, errorText } from "@/lib/client-api";
import type { Address, User } from "@/lib/types";
import RequireAuth from "@/components/RequireAuth";
import AddressForm from "@/components/AddressForm";
import { useAuth } from "@/components/AuthProvider";

export default function AccountPage() {
  return (
    <RequireAuth>
      <Account />
    </RequireAuth>
  );
}

function Account() {
  const { user, setUser } = useAuth();
  const u = user as User;
  const [profile, setProfile] = useState({ name: u.name, phone: u.phone ?? "", notifyWhatsapp: u.notifyWhatsapp });
  const [pw, setPw] = useState({ current: "", next: "" });
  const [adding, setAdding] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    try {
      const r = await api<{ user: User }>("/auth/me", { method: "PATCH", body: profile });
      setUser(r.user);
      setMsg("Profile saved");
    } catch (err) {
      setMsg(errorText(err));
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api("/auth/change-password", { body: pw });
      setPw({ current: "", next: "" });
      setMsg("Password changed. Other devices have been logged out.");
    } catch (err) {
      setMsg(errorText(err));
    }
  }

  async function addAddress(a: Address) {
    const r = await api<{ addresses: Address[] }>("/auth/addresses", { body: a });
    setUser({ ...u, addresses: r.addresses });
    setAdding(false);
  }

  async function removeAddress(id: string) {
    const r = await api<{ addresses: Address[] }>(`/auth/addresses/${id}`, { method: "DELETE" });
    setUser({ ...u, addresses: r.addresses });
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-10 sm:px-6">
      <h1 className="font-display text-4xl font-semibold">Your account</h1>
      {msg && <p role="status" className="rounded-lg bg-paper-2 px-4 py-3 text-sm">{msg}</p>}

      <form onSubmit={saveProfile} className="card grid gap-4 p-6 sm:grid-cols-2">
        <h2 className="label sm:col-span-2">Profile</h2>
        <div>
          <label className="label" htmlFor="pname">Name</label>
          <input id="pname" className="field" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="pphone">Mobile</label>
          <input id="pphone" className="field" inputMode="numeric" maxLength={10} value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
        </div>
        <p className="text-sm text-muted sm:col-span-2">Email: {u.email}</p>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" checked={profile.notifyWhatsapp} onChange={(e) => setProfile({ ...profile, notifyWhatsapp: e.target.checked })} />
          Send me order updates on WhatsApp
        </label>
        <div><button className="btn btn-primary">Save profile</button></div>
      </form>

      <section className="card p-6">
        <h2 className="label">Saved addresses</h2>
        <ul className="mt-2 space-y-3">
          {u.addresses.map((a) => (
            <li key={a._id} className="flex items-start justify-between gap-4 rounded-lg border border-line p-4 text-sm">
              <span>
                <b>{a.name}</b> · {a.phone} {a.isDefault && <span className="ml-1 rounded bg-paper-2 px-1.5 py-0.5 text-[10px] uppercase">Default</span>}
                <br />{a.line1}{a.line2 ? `, ${a.line2}` : ""}, {a.city}, {a.state} {a.pincode}
              </span>
              <button className="text-muted underline" onClick={() => removeAddress(a._id!)}>Remove</button>
            </li>
          ))}
        </ul>
        {adding ? (
          <div className="mt-4"><AddressForm onSave={addAddress} onCancel={() => setAdding(false)} defaults={{ name: u.name, phone: u.phone }} /></div>
        ) : (
          u.addresses.length < 5 && <button className="btn btn-outline mt-4" onClick={() => setAdding(true)}>+ Add address</button>
        )}
      </section>

      <form onSubmit={changePassword} className="card grid gap-4 p-6 sm:grid-cols-2">
        <h2 className="label sm:col-span-2">Change password</h2>
        <input className="field" type="password" placeholder="Current password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} aria-label="Current password" />
        <input className="field" type="password" placeholder="New password (8+ characters)" autoComplete="new-password" minLength={8} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} aria-label="New password" />
        <div><button className="btn btn-outline" disabled={!pw.current || pw.next.length < 8}>Update password</button></div>
      </form>
    </div>
  );
}
