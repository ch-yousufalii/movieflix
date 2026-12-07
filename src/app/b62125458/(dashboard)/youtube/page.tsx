import { CuratedImport } from "@/components/admin/curated-import";
import { YouTubeImport } from "@/components/admin/youtube-import";
import { CURATED_FILMS } from "@/lib/curated-youtube";

export default function YouTubeImportPage() {
  return (
    <main className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Import from YouTube</h1>
        <p className="mt-1 text-sm text-white/60">
          Paste a link to a movie on YouTube, pick the TMDB match, and it goes live, playing in YouTube’s own player. Only videos whose owner allows embedding can be imported.
        </p>
      </div>
      <CuratedImport count={CURATED_FILMS.length} />
      <YouTubeImport />
    </main>
  );
}
