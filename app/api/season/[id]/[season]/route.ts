import { getSeason } from "@/_lib/catalogue";

// Lets the watch screen list another season without reloading the player.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string; season: string }> }) {
  const { id, season } = await params;
  if (!/^[1-9]\d{0,9}$/.test(id) || !/^\d{1,3}$/.test(season)) return new Response(null, { status: 404 });
  const data = await getSeason(Number(id), Number(season));
  if (!data) return new Response(null, { status: 404 });
  return Response.json(data.episodes.map(({ number, name, runtime, stillPath }) => ({ number, name, runtime, stillPath })));
}
