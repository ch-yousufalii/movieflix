import "server-only";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { r2 } from "./r2";
import type { Embed } from "@/_components/embedded-title";

// Video links added in the online admin. Vercel's files are read-only, so they live beside the videos in R2.
const Key = "admin/stream-links.json";

export async function savedLinks(store: NonNullable<ReturnType<typeof r2>>): Promise<Embed[]> {
  try {
    const file = await store.client.send(new GetObjectCommand({ Bucket: store.Bucket, Key }));
    return JSON.parse(await file.Body!.transformToString());
  } catch (error) {
    // Anything but "not there yet" must not look empty, or the next save would wipe the list.
    if ((error as Error).name === "NoSuchKey") return [];
    throw error;
  }
}

export async function saveLink(store: NonNullable<ReturnType<typeof r2>>, path: string, entry?: Embed) {
  const links = (await savedLinks(store)).filter((l) => l.path !== path);
  if (entry) links.unshift(entry);
  await store.client.send(new PutObjectCommand({ Bucket: store.Bucket, Key, Body: JSON.stringify(links, null, 2), ContentType: "application/json" }));
  return links;
}
