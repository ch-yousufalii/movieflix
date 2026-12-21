"use client";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-24 text-center">
      <h1 className="text-2xl font-bold">Something went wrong</h1>
      <p className="text-white/60">Please try again in a moment.</p>
      <button onClick={reset} className="rounded-md bg-red-600 px-5 py-2.5 font-semibold hover:bg-red-500">Try again</button>
    </main>
  );
}
