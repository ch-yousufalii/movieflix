import { setTimeout as wait } from "node:timers/promises";
import { UploadPartCommand, PutObjectCommand } from "@aws-sdk/client-s3";

const networkCodes = new Set(["ETIMEDOUT","ECONNRESET","ECONNREFUSED","EPIPE","EAI_AGAIN","ENETUNREACH","ENOTFOUND","EHOSTUNREACH"]);
export function transient(error) {
  const status = error.$metadata?.httpStatusCode;
  if (status === 403 || status === 401) return false;
  return error.name === "TimeoutError" || error.name === "RequestTimeout" ||
    networkCodes.has(error.code) || networkCodes.has(error.cause?.code) ||
    status === 408 || status === 429 || status >= 500;
}

// lib-storage buffers each part. Reuse the same upload ID, part number and
// bytes after the SDK's short retries, without restarting completed parts.
export function transferClient(client, signal, onRetry) {
  return {
    config:client.config,
    async send(command) {
      const part = command instanceof UploadPartCommand || command instanceof PutObjectCommand;
      // Let the SDK complete or clean up a multipart upload even after cancellation.
      if (!part) return client.send(command);
      for (let attempt=0; ; attempt++) {
        signal.throwIfAborted();
        try {
          return await client.send(command,{abortSignal:signal});
        } catch (error) {
          if (attempt>=2 || signal.aborted || !transient(error)) throw error;
          onRetry(attempt+1);
          await wait(3000 * 2**attempt,undefined,{signal});
        }
      }
    }
  };
}

export function uploadFailure(error) {
  const status=error.$metadata?.httpStatusCode;
  if (error.name==="AbortError") return [499,"Upload cancelled."];
  if (status===403 || status===401) return [502,"R2 denied access. Check the bucket credentials and write permission."];
  if (transient(error)) return [504,"The R2 connection timed out or dropped after retries. Keep this tab open and retry the selected file."];
  return [502,"R2 could not save the video"+(status ? " (HTTP "+status+")" : "")+". Retry the upload."];
}
