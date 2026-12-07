import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ClassicsGrid } from "@/components/classics";
import { classics, type ClassicsSort } from "@/lib/sources/public";

export const metadata: Metadata = {
  title: "Free Classic Movies · Public Domain",
  description: "Watch classic public-domain films free: silent era features, early talkies and more, streamed from the Internet Archive.",
  alternates: { canonical: "/classics" },
};

const PER_PAGE = 48;
const SORTS: Record<ClassicsSort, string> = { new: "Recently added", year: "Oldest first", title: "A–Z" };

export default function ClassicsPage(props: PageProps<"/classics">) {
  return (
    <main className="mx-auto max-w-[1600px] space-y-6 px-6 py-8 sm:px-12">
      <h1 className="mf-heading text-2xl sm:text-3xl">Free <b>classics</b></h1>
      <p className="max-w-3xl text-sm text-white/60">
        Films released in 1930 or earlier, out of copyright in the United States, streamed from the Internet Archive. Rights outside the US may differ.
      </p>
      <Suspense fallback={<p className="text-white/50">Loading…</p>}>
        {props.searchParams.then((sp) => <List sp={sp} />)}
      </Suspense>
    </main>
  );
}

async function List({ sp }: { sp: Record<string, string | string[] | undefined> }) {
  const sort = (typeof sp.sort === "string" && sp.sort in SORTS ? sp.sort : "new") as ClassicsSort;
  const page = Math.max(1, Number(typeof sp.page === "string" ? sp.page : 1) || 1);
  const { items, total } = await classics(page, PER_PAGE, sort);
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const href = (p: number, s = sort) => `/classics?${new URLSearchParams({ ...(s !== "new" ? { sort: s } : {}), ...(p > 1 ? { page: String(p) } : {}) })}`;
  if (!total) return <p className="py-16 text-center text-white/60">No classics yet.</p>;
  return (
    <>
      <nav aria-label="Sort" className="flex gap-3 text-sm">
        {(Object.keys(SORTS) as ClassicsSort[]).map((s) => (
          <Link key={s} href={href(1, s)} aria-current={s === sort ? "page" : undefined} className={s === sort ? "font-semibold text-white" : "text-white/60 hover:text-white"}>{SORTS[s]}</Link>
        ))}
        <span className="ml-auto text-white/40">{total} films</span>
      </nav>
      <ClassicsGrid items={items} />
      {pages > 1 && (
        <nav aria-label="Pages" className="flex items-center justify-center gap-4 text-sm">
          {page > 1 && <Link href={href(page - 1)} className="text-red-400 hover:underline">← Previous</Link>}
          <span className="text-white/50">Page {page} of {pages}</span>
          {page < pages && <Link href={href(page + 1)} className="text-red-400 hover:underline">Next →</Link>}
        </nav>
      )}
    </>
  );
}
