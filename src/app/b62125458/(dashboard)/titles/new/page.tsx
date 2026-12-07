import { AddTitle } from "@/components/admin/add-title";

export default function NewTitlePage() {
  return (
    <main className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Add title</h1>
        <p className="mt-1 text-sm text-white/60">Step 1 of 4: search TMDB and pick the match. Next you upload the compressed MP4, verify it, and publish.</p>
      </div>
      <AddTitle />
    </main>
  );
}
