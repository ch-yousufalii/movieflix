import { it, expect, vi } from "vitest";
import { AbortMultipartUploadCommand, UploadPartCommand } from "@aws-sdk/client-s3";
import { transferClient, uploadFailure } from "./r2-transfer.mjs";
const timeout=Object.assign(new Error("timeout"),{name:"TimeoutError"});

it("retries the failed part with identical bytes and multipart identity",async()=>{
  const send=vi.fn().mockRejectedValueOnce(timeout).mockRejectedValueOnce({code:"ECONNRESET"}).mockResolvedValue({ETag:"done"});
  const retry=vi.fn();
  const client=transferClient({send},new AbortController().signal,retry);
  const part=new UploadPartCommand({UploadId:"test",PartNumber:7,Body:Buffer.from("part")});
  await expect(client.send(part)).resolves.toEqual({ETag:"done"});
  expect(send.mock.calls.map(call=>call[0])).toEqual([part,part,part]);
  expect(retry.mock.calls).toEqual([[1],[2]]);
},15000);

it("reports access denied immediately",async()=>{
  const denied={$metadata:{httpStatusCode:403}};
  const send=vi.fn().mockRejectedValue(denied);
  await expect(transferClient({send},new AbortController().signal,vi.fn()).send(new UploadPartCommand({}))).rejects.toBe(denied);
  expect(send).toHaveBeenCalledTimes(1);
  expect(uploadFailure(denied)[1]).toMatch(/permission/);
  expect(uploadFailure(timeout)[0]).toBe(504);
});

it("cancels retries and still permits multipart cleanup",async()=>{
  const controller=new AbortController();
  const send=vi.fn().mockRejectedValueOnce(timeout).mockResolvedValue({});
  const client=transferClient({send},controller.signal,()=>controller.abort());
  await expect(client.send(new UploadPartCommand({}))).rejects.toMatchObject({name:"AbortError"});
  await client.send(new AbortMultipartUploadCommand({}));
  expect(send).toHaveBeenCalledTimes(2);
});
