import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth/session";
import { logout } from "../login/actions";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };

const NAV = [
  { href: "/b62125458", label: "Library" },
  { href: "/b62125458/titles/new", label: "Add title" },
  { href: "/b62125458/youtube", label: "YouTube import" },
  { href: "/b62125458/import", label: "Bulk import" },
  { href: "/b62125458/matching", label: "Review queue" },
  { href: "/b62125458/sources", label: "Media sources" },
  { href: "/b62125458/health", label: "Health" },
];

async function AdminBadge() {
  const admin = await requireAdmin();
  return (
    <form action={logout} className="flex items-center gap-3 text-sm text-white/60">
      <span>{admin}</span>
      <button className="rounded-md border border-white/15 px-3 py-1 hover:bg-white/5">Sign out</button>
    </form>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-white/10">
        <nav className="mx-auto flex max-w-7xl items-center gap-5 px-6 py-3">
          <span className="font-bold">MovieFlix admin</span>
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="text-sm text-white/70 hover:text-white">
              {n.label}
            </Link>
          ))}
          <div className="ml-auto">
            <Suspense>
              <AdminBadge />
            </Suspense>
          </div>
        </nav>
      </header>
      <div className="mx-auto w-full max-w-7xl flex-1 px-6 py-8">{children}</div>
    </div>
  );
}
