"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/client-api";
import { dateTimeIN } from "@/lib/format";

type Note = { _id: string; channel: string; to: string; event: string; subject?: string; body: string; status: string; error?: string; createdAt: string };

export default function Notifications() {
  const [rows, setRows] = useState<Note[] | null>(null);
  const [channel, setChannel] = useState("");
  useEffect(() => {
    api<{ notifications: Note[] }>("/admin/notifications").then((r) => setRows(r.notifications));
  }, []);

  const shown = rows?.filter((n) => !channel || n.channel === channel) ?? [];
  return (
    <div className="space-y-5">
      <h1 className="font-display text-4xl font-semibold">Notifications</h1>
      <p className="text-sm text-muted">
        Every email, SMS and WhatsApp message the store sends. <b>Simulated</b> means that channel has no API keys yet, so the message was built and logged but not delivered.
      </p>
      <div className="flex gap-2">
        {["", "email", "sms", "whatsapp"].map((c) => (
          <button key={c} onClick={() => setChannel(c)} className={`rounded-full border px-3 py-1 text-sm ${channel === c ? "border-ink bg-ink text-white" : "border-line bg-white"}`}>
            {c ? (c === "sms" ? "SMS" : c[0].toUpperCase() + c.slice(1)) : "All"}
          </button>
        ))}
      </div>
      {!rows ? <p className="text-sm text-muted">Loading…</p> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-paper text-left text-xs uppercase text-muted"><tr><th className="p-3">When</th><th className="p-3">Channel</th><th className="p-3">To</th><th className="p-3">Message</th><th className="p-3">Status</th></tr></thead>
            <tbody>
              {shown.map((n) => (
                <tr key={n._id} className="border-t border-line align-top">
                  <td className="whitespace-nowrap p-3 text-muted">{dateTimeIN(n.createdAt)}</td>
                  <td className="p-3 capitalize">{n.channel}</td>
                  <td className="p-3">{n.to || "—"}</td>
                  <td className="p-3">{n.subject && <b className="font-medium">{n.subject}<br /></b>}<span className="text-muted">{n.body}</span>{n.error && <span className="block text-accent">{n.error}</span>}</td>
                  <td className="p-3"><span className={`rounded px-1.5 py-0.5 text-xs ${n.status === "sent" ? "bg-emerald-100" : n.status === "failed" ? "bg-rose-100" : "bg-amber-100"}`}>{n.status}</span></td>
                </tr>
              ))}
              {shown.length === 0 && <tr><td colSpan={5} className="p-8 text-center text-muted">No messages yet. Place an order to see them here.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
