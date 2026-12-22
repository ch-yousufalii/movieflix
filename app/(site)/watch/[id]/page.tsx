import { notFound, redirect } from "next/navigation";

export const instant = false;

// Keep old bookmarks working without loading the former YouTube player.
export default async function WatchPage({params}: PageProps<"/watch/[id]">) {
  const {id} = await params;
  if (!/^[1-9]\d{0,9}$/.test(id)) notFound();
  redirect(`/movie/${id}?watch=1`);
}
