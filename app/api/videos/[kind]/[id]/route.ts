// Retired public endpoint. Never disclose saved links or issue new R2 playback URLs.
export function GET() {
  return Response.json([], { status: 410, headers: { "Cache-Control": "no-store" } });
}
