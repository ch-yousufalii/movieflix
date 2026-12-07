import { BulkImport } from "@/components/admin/bulk-import";

export default function ImportPage() {
  return (
    <main className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Bulk import</h1>
        <p className="mt-1 max-w-3xl text-sm text-white/60">
          File names are cleaned and matched to TMDB. Only clear winners are marked “auto”; everything else goes to the review queue. Nothing is ever published by matching alone.
        </p>
      </div>
      <BulkImport />
    </main>
  );
}
