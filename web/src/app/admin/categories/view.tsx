"use client";

import { useCallback, useEffect, useState } from "react";
import { api, errorText } from "@/lib/client-api";
import type { Category } from "@/lib/types";
import { refreshCatalog } from "../actions";

export default function Categories() {
  const [cats, setCats] = useState<Category[] | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => api<{ categories: Category[] }>("/categories").then((r) => setCats(r.categories)), []);
  useEffect(() => {
    load();
  }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await api("/admin/categories", { body: { name, description, sortOrder: cats?.length ?? 0 } });
      setName("");
      setDescription("");
      await load();
      refreshCatalog();
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function remove(c: Category) {
    setError(null);
    try {
      await api(`/admin/categories/${c._id}`, { method: "DELETE" });
      await load();
      refreshCatalog();
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="font-display text-4xl font-semibold">Categories</h1>
      <form onSubmit={add} className="card flex flex-wrap items-end gap-3 p-5">
        <div className="flex-1"><label className="label" htmlFor="cname">Name</label><input id="cname" className="field" required value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div className="flex-[2]"><label className="label" htmlFor="cdesc">Description</label><input id="cdesc" className="field" value={description} onChange={(e) => setDescription(e.target.value)} /></div>
        <button className="btn btn-primary">Add</button>
      </form>
      {error && <p className="text-sm text-accent">{error}</p>}
      <ul className="card divide-y divide-line">
        {cats?.map((c) => (
          <li key={c._id} className="flex items-center justify-between gap-3 p-4 text-sm">
            <span><b className="font-medium">{c.name}</b> <span className="text-muted">· {c.productCount} products · /{c.slug}</span><br /><span className="text-muted">{c.description}</span></span>
            <button className="text-muted underline" onClick={() => remove(c)}>Delete</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
