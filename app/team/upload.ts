// Browser upload for the online admin: the file goes straight to R2 in parts, never through Vercel.

/** Reads the length in the browser; a file the browser can't open wouldn't play on the site either. */
function duration(file: File) {
  return new Promise<number>((resolve, reject) => {
    const video = document.createElement("video");
    const url = URL.createObjectURL(file);
    const done = () => URL.revokeObjectURL(url);
    video.preload = "metadata";
    video.onloadedmetadata = () => { done(); if (video.videoWidth && Number.isFinite(video.duration)) resolve(video.duration); else reject(new Error("This file has no playable video track.")); };
    video.onerror = () => { done(); reject(new Error("The browser can't play this file. Use an MP4 with H.264 video and AAC audio.")); };
    video.src = url;
  });
}

async function call(url: string, method: string, body: unknown, signal?: AbortSignal) {
  const response = await fetch(url, { method, body: JSON.stringify(body), signal });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? "Upload failed.");
  return data;
}

function put(url: string, part: Blob, signal: AbortSignal, progress: (loaded: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    signal.addEventListener("abort", abort, { once: true });
    xhr.open("PUT", url);
    xhr.upload.onprogress = (e) => progress(e.loaded);
    xhr.onload = () => xhr.status === 200 ? resolve() : reject(new Error("Storage refused the file (HTTP " + xhr.status + ")."));
    xhr.onerror = () => reject(new Error("Could not send the file to storage. Check the connection and the bucket's CORS rule."));
    xhr.onabort = () => reject(signal.reason);
    xhr.onloadend = () => signal.removeEventListener("abort", abort);
    xhr.send(part);
  });
}

export async function uploadToR2<T>(api: string, path: string, replace: string | undefined, file: File, signal: AbortSignal, update: (stage: string, loaded?: number) => void): Promise<T> {
  update("Checking video");
  const length = await duration(file);
  const { uploadId, partSize, urls, record } = await call(api + "/uploads", "POST", { path, name: file.name, bytes: file.size, duration: length, replace }, signal);
  const id = { key: record.key, uploadId };
  try {
    for (let i = 0; i < urls.length; i++) {
      const start = i * partSize;
      const part = file.slice(start, start + partSize);
      for (let attempt = 0; ; attempt++) {
        signal.throwIfAborted();
        try {
          await put(urls[i], part, signal, (loaded) => update("Uploading to R2", start + loaded));
          break;
        } catch (error) {
          if (attempt >= 2 || signal.aborted) throw error;
          await new Promise((r) => setTimeout(r, 3000));
        }
      }
    }
    update("Finalizing upload", file.size);
    await call(api + "/uploads", "PUT", { ...id, bytes: file.size }, signal);
  } catch (error) {
    await call(api + "/uploads", "DELETE", id).catch(() => {});
    throw error;
  }
  return { ...record, cloud: true, tracks: [] } as T;
}
