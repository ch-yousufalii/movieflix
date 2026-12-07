// Runs against a real local HTTP server (no mocks): checks the SSRF guard at connect time, redirects, size cap.
import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { safeFetch } from "./safe-fetch";

let server: http.Server;
let base: string;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    if (req.url === "/redirect") return res.writeHead(302, { Location: "http://169.254.169.254/" }).end();
    if (req.url === "/big") return res.end("x".repeat(5000));
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ ok: true, auth: req.headers["x-api-key"] ?? null }));
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

describe("safeFetch", () => {
  it("refuses loopback without the dev policy", async () => {
    await expect(safeFetch(`${base}/`, {}, { allowPrivate: false })).rejects.toMatchObject({ code: "blocked" });
  });
  it("refuses a host name that resolves to loopback (checked in the socket's DNS lookup)", async () => {
    const port = (server.address() as AddressInfo).port;
    await expect(safeFetch(`https://localhost:${port}/`, {}, { allowPrivate: false })).rejects.toMatchObject({ code: "blocked" });
  });
  it("connects with the dev policy and sends headers", async () => {
    const r = await safeFetch(`${base}/`, { headers: { "X-Api-Key": "k" } }, { allowPrivate: true });
    expect(r.status).toBe(200);
    expect(JSON.parse(r.text)).toEqual({ ok: true, auth: "k" });
  });
  it("never follows redirects", async () => {
    await expect(safeFetch(`${base}/redirect`, {}, { allowPrivate: true })).rejects.toMatchObject({ code: "redirect" });
  });
  it("caps the response size", async () => {
    await expect(safeFetch(`${base}/big`, {}, { allowPrivate: true, maxBytes: 1000 })).rejects.toMatchObject({ code: "too_large" });
  });
  it("refuses non-http schemes", async () => {
    await expect(safeFetch("ftp://example.com/", {}, { allowPrivate: true })).rejects.toMatchObject({ code: "blocked" });
  });
});
