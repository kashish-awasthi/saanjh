import type { Metadata } from "next";
import AdminShell from "@/components/AdminShell";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };

// The admin panel is only shown after a login check in the browser, so there is no
// static shell to validate for instant navigation. Opt this section out of that check.
export const instant = false;

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
