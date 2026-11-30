"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { api, ApiError, errorText } from "@/lib/client-api";
import type { User } from "@/lib/types";
import { useAuth } from "./AuthProvider";

export default function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const next = useSearchParams().get("next") || "/";
  const { refresh } = useAuth();
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      const body = mode === "login" ? { email: form.email, password: form.password } : form;
      await api<{ user: User }>(`/auth/${mode}`, { body });
      await refresh();
      // Only follow local paths, never an outside URL passed in ?next=
      router.replace(next.startsWith("/") && !next.startsWith("//") ? next : "/");
    } catch (err) {
      if (err instanceof ApiError && err.details) {
        setFieldErrors(Object.fromEntries(err.details.map((d) => [d.field ?? "", d.message])));
        setError("Please fix the highlighted fields");
      } else setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  const input = (k: keyof typeof form, label: string, props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <div>
      <label className="label" htmlFor={k}>{label}</label>
      <input id={k} className="field" value={form[k]} onChange={set(k)} required aria-invalid={!!fieldErrors[k]} {...props} />
      {fieldErrors[k] && <p className="mt-1 text-xs text-accent">{fieldErrors[k]}</p>}
    </div>
  );

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="font-display text-4xl font-semibold">{mode === "login" ? "Welcome back" : "Create your account"}</h1>
      <p className="mt-2 text-sm text-muted">
        {mode === "login" ? "Log in to see your bag, orders and wishlist." : "Track orders, save addresses and check out faster."}
      </p>
      <form onSubmit={submit} className="card mt-8 space-y-4 p-6">
        {mode === "register" && input("name", "Full name", { autoComplete: "name" })}
        {input("email", "Email", { type: "email", autoComplete: "email" })}
        {mode === "register" && input("phone", "Mobile number", { inputMode: "numeric", maxLength: 10, autoComplete: "tel-national", placeholder: "10-digit number for delivery updates" })}
        {input("password", "Password", { type: "password", autoComplete: mode === "login" ? "current-password" : "new-password", minLength: mode === "register" ? 8 : undefined })}
        {error && <p role="alert" className="text-sm text-accent">{error}</p>}
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Log in" : "Create account"}</button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        {mode === "login" ? (
          <>New to Saanjh? <Link className="text-ink underline" href={`/register?next=${encodeURIComponent(next)}`}>Create an account</Link></>
        ) : (
          <>Already have an account? <Link className="text-ink underline" href={`/login?next=${encodeURIComponent(next)}`}>Log in</Link></>
        )}
      </p>
    </div>
  );
}
