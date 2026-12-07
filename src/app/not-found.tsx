import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-24 text-center">
      <h1 className="text-3xl font-bold">Not found</h1>
      <p className="text-white/60">This title isn’t available, or the link is wrong.</p>
      <Link href="/" className="rounded-md bg-red-600 px-5 py-2.5 font-semibold hover:bg-red-500">Back to MovieFlix</Link>
    </main>
  );
}
