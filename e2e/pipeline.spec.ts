import { expect, test } from "@playwright/test";
import { statSync } from "node:fs";
import postgres from "postgres";
import { addTitle, api, login } from "./helpers";

const db = postgres("postgres://movieflix:movieflix@localhost:5433/movieflix_test", { max: 1 });
test.afterAll(() => db.end());

const SPIRITED_AWAY = 129;
let titleId = 0;

test.describe.serial("upload → verify → publish → watch", () => {
  test("AC-1/AC-2: add, upload, verify, test-play, publish, watch", async ({ page }) => {
    await login(page);
    titleId = await addTitle(page, "Spirited Away", "2001", SPIRITED_AWAY);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Spirited Away");
    await expect(page.getByTestId("status")).toHaveText("draft");

    await page.getByTestId("video-file").setInputFiles("e2e/fixtures/good.mp4");
    const report = page.getByTestId("verify-report");
    await expect(report).toContainText("Verification passed", { timeout: 60_000 });
    await expect(report).toContainText("Size matches the local file");
    await expect(report).toContainText("182,457 bytes in storage, 182,457 bytes locally");
    await expect(report).toContainText("h264 / aac");
    await expect(page.getByTestId("status")).toHaveText("verifying");

    // AC-6: publishing is refused before the video is confirmed and the licence ticked.
    const early = await api(page, `/api/admin/titles/${titleId}/publish`, { publish: true });
    expect(early.status()).toBe(409);
    expect((await early.json()).error).toMatch(/verified video.*licence/);

    // Test playback through a real signed URL, seek to the middle, confirm.
    const pending = page.getByTestId("pending-asset");
    await pending.getByRole("button", { name: "Test playback" }).click();
    const preview = pending.getByTestId("preview-video");
    await expect.poll(() => preview.evaluate((v: HTMLVideoElement) => v.readyState), { timeout: 20_000 }).toBeGreaterThanOrEqual(1);
    await pending.getByRole("button", { name: "Seek to the middle" }).click();
    await expect(pending.getByText("Seek worked")).toBeVisible();
    await pending.getByRole("button", { name: /make this the active video/ }).click();
    await expect(page.getByText("Video verified and active.")).toBeVisible();
    await expect(page.getByTestId("status")).toHaveText("ready");

    const stillNoLicence = await api(page, `/api/admin/titles/${titleId}/publish`, { publish: true });
    expect((await stillNoLicence.json()).error).toContain("licence");

    await page.getByLabel(/I confirm MovieFlix holds a licence/).check();
    await page.getByRole("button", { name: "Save licence" }).click();
    await expect(page.getByText("Licence saved.")).toBeVisible();
    await page.getByRole("button", { name: "Publish", exact: true }).click();
    await expect(page.getByTestId("status")).toHaveText("published");

    // Public site: hosted title is featured and marked watchable; catalogue page links to the player.
    await page.goto("/movie/129");
    await expect(page.getByText("Director: Hayao Miyazaki")).toBeVisible();
    await expect(page.getByRole("heading", { name: /Top Cast/ })).toBeVisible();
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
    expect(ld["@type"]).toBe("Movie");
    await page.getByRole("link", { name: "▶ Watch online" }).click();
    await expect(page).toHaveURL(new RegExp(`/watch/${titleId}$`));
    // Old /title URLs redirect to the catalogue page.
    const old = await page.request.get(`/title/${titleId}-spirited-away-2001`, { maxRedirects: 0 });
    expect(old.status()).toBe(308);
    expect(old.headers().location).toContain("/movie/129");

    await page.goto(`/watch/${titleId}`);
    await page.getByRole("button", { name: "▶ Play" }).click();
    const video = page.getByTestId("video");
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 20_000 }).toBeGreaterThan(0.5);
    const [{ n }] = await db`select count(*)::int as n from play_events where title_id = ${titleId} and event = 'play_start'`;
    expect(n).toBe(1);

    // Search covers the whole TMDB catalogue (movies, TV, people).
    await page.goto("/search?q=spirited%20away");
    await expect(page.getByRole("link", { name: /Spirited Away/ }).first()).toBeVisible();
  });

  test("AC-8: an expired URL is refreshed on seek and playback continues at the same time", async ({ page }) => {
    await page.goto(`/watch/${titleId}`);
    await page.getByRole("button", { name: /Play|Resume|Start over/ }).first().click();
    const video = page.getByTestId("video");
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 20_000 }).toBeGreaterThan(0.3);
    const firstSrc = await video.evaluate((v: HTMLVideoElement) => v.currentSrc);
    await page.waitForTimeout(1500); // URL is now inside the refresh margin
    const refresh = page.waitForRequest((r) => r.url().endsWith(`/api/play/${titleId}`) && r.postData()?.includes("refresh") === true);
    await video.evaluate((v: HTMLVideoElement) => (v.currentTime = 8));
    await refresh;
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentSrc)).not.toBe(firstSrc);
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(7.5);
  });

  test("AC-9: the bucket refuses unsigned and expired requests", async ({ request }) => {
    const [{ key }] = await db`select r2_key as key from video_assets where title_id = ${titleId} and is_active`;
    const unsigned = await request.get(`http://localhost:9000/movieflix-videos/${key}`);
    expect([401, 403]).toContain(unsigned.status());
    const r = await request.post(`/api/play/${titleId}`, { data: {} });
    const { url } = await r.json();
    expect((await request.get(url, { headers: { Range: "bytes=0-15" } })).status()).toBe(206);
    const tampered = url.replace(/X-Amz-Expires=\d+/, "X-Amz-Expires=99999");
    expect([400, 403]).toContain((await request.get(tampered)).status());
  });

  test("AC-7: unpublish hides the title and the play API refuses", async ({ page }) => {
    await login(page);
    expect((await api(page, `/api/admin/titles/${titleId}/publish`, { publish: false })).ok()).toBe(true);
    expect((await page.request.get(`/watch/${titleId}`)).status()).toBe(404);
    await page.goto("/movie/129"); // still in the catalogue, but no longer playable
    await expect(page.getByText("Not streaming on MovieFlix yet")).toBeVisible();
    expect((await page.request.post(`/api/play/${titleId}`, { data: {} })).status()).toBe(404);
    // Back on for later tests.
    expect((await api(page, `/api/admin/titles/${titleId}/publish`, { publish: true })).ok()).toBe(true);
    expect((await page.request.get(`/watch/${titleId}`)).status()).toBe(200);
  });
});

test.describe.serial("file checks", () => {
  test("AC-5: non-MP4 and wrong codecs are rejected before upload", async ({ page }) => {
    await login(page);
    const id = await addTitle(page, "Your Name", "2016", 372058);
    for (const [file, reason] of [["notvideo.mp4", "Not an MP4"], ["hevc.mp4", "must be H.264"], ["mp3audio.mp4", "must be AAC"]]) {
      await page.getByTestId("video-file").setInputFiles(`e2e/fixtures/${file}`);
      await expect(page.getByRole("alert").filter({ hasText: reason })).toBeVisible();
    }
    const [{ n }] = await db`select count(*)::int as n from video_assets where title_id = ${id}`;
    expect(n).toBe(0); // nothing was sent
    // The server enforces it too.
    const r = await api(page, `/api/admin/titles/${id}/upload/init`, { fileName: "x.mkv", size: 10, contentType: "video/x-matroska" });
    expect(r.status()).toBe(400);
  });

  test("AC-4: an index at the end is flagged with the ffmpeg fix", async ({ page }) => {
    await login(page);
    const [{ id }] = await db`select id from titles where tmdb_id = 372058`;
    await page.goto(`/b62125458/titles/${id}`);
    await page.getByTestId("video-file").setInputFiles("e2e/fixtures/slowstart.mp4");
    await expect(page.getByText("-movflags +faststart").first()).toBeVisible();
    const report = page.getByTestId("verify-report");
    await expect(report).toContainText("Index (moov) before media data", { timeout: 60_000 });
    await expect(report).toContainText("ffmpeg -i input.mp4 -c copy -movflags +faststart output.mp4");
  });

  test("AC-3: a closed tab resumes from the last finished part", async ({ page }) => {
    await login(page);
    const id = await addTitle(page, "Akira", "1988", 149);
    const total = Math.ceil(statSync("e2e/fixtures/.cache/big.mp4").size / (16 * 1024 * 1024));
    expect(total).toBeGreaterThan(1);
    const rest = Array.from({ length: total - 1 }, (_, i) => String(i + 2));
    const puts: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "PUT" && r.url().includes("partNumber=")) puts.push(new URL(r.url()).searchParams.get("partNumber")!);
    });
    // Only let part 1 through, then "close the tab".
    await page.route(/partNumber=([2-9]|\d\d)/, (route) => route.abort());
    await page.getByTestId("video-file").setInputFiles("e2e/fixtures/.cache/big.mp4");
    await expect.poll(async () => (await db`select jsonb_array_length(parts) as n from uploads where status = 'in_progress' and asset_id in (select id from video_assets where title_id = ${id})`)[0]?.n ?? 0, { timeout: 60_000 }).toBe(1);
    await page.close();

    const page2 = await page.context().newPage();
    const puts2: string[] = [];
    page2.on("request", (r) => {
      if (r.method() === "PUT" && r.url().includes("partNumber=")) puts2.push(new URL(r.url()).searchParams.get("partNumber")!);
    });
    await page2.goto(`/b62125458/titles/${id}`);
    await expect(page2.getByText(`stopped at 1 of ${total} parts`)).toBeVisible();
    await page2.getByTestId("video-file").setInputFiles("e2e/fixtures/.cache/big.mp4");
    await expect(page2.getByTestId("verify-report")).toContainText("Verification passed", { timeout: 90_000 });
    expect(puts2.sort()).toEqual(rest); // part 1 was not sent again
    expect(puts).toContain("1");
  });
});

test("AC-12 smoke: bulk import cleans names and auto-matches clear winners", async ({ page }) => {
  await login(page);
  await page.goto("/b62125458/import");
  await page.getByPlaceholder("Some.Movie.2019").fill(["Spirited_Away_(2001)_[1080p].mp4", "Perfect.Blue.1997.REMASTERED.720p.WEB-DL.AAC.mp4", "Halloween.mp4"].join("\n"));
  await page.getByRole("button", { name: "Match with TMDB" }).click();
  const table = page.locator("table");
  await expect(table.locator("tr", { hasText: "Perfect.Blue" })).toContainText("auto", { timeout: 30_000 });
  await expect(table.locator("tr", { hasText: "Spirited_Away" })).toContainText("auto");
  await expect(table.locator("tr", { hasText: "Halloween.mp4" })).toContainText("needs_review");
  await page.goto("/b62125458/matching");
  await expect(page.getByText("Halloween.mp4")).toBeVisible();
});

test("health and nightly job report a missing object", async ({ page, request }) => {
  await login(page);
  const [{ id, key }] = await db`select t.id, a.r2_key as key from titles t join video_assets a on a.title_id = t.id and a.is_active where t.tmdb_id = ${SPIRITED_AWAY}`;
  // Simulate the object vanishing by pointing the record at a key that doesn't exist.
  await db`update video_assets set r2_key = ${key + ".gone"} where title_id = ${id} and is_active`;
  const unauth = await request.post("/api/jobs/nightly-check");
  expect(unauth.status()).toBe(401);
  const r = await request.post("/api/jobs/nightly-check", { headers: { Authorization: `Bearer ${process.env.JOBS_SECRET}` } });
  expect(r.ok()).toBe(true);
  expect((await r.json()).failed).toBe(1);
  expect((await request.get(`/watch/${id}`)).status()).toBe(404); // not playable while in error
  await page.goto("/b62125458/health");
  await expect(page.getByText(/Titles in error · 1/)).toBeVisible();
  await expect(page.getByText(/Stray objects in storage · [1-9]/)).toBeVisible();
  // Put things back: the object is still there, so the title can go live again.
  await db`update video_assets set r2_key = ${key} where title_id = ${id} and is_active`;
  await db`update titles set status = 'ready', error_reason = null where id = ${id}`;
  expect((await api(page, `/api/admin/titles/${id}/publish`, { publish: true })).ok()).toBe(true); // refreshes caches
});

test("catalogue: Netflix-style home, TV seasons and episodes, cast pages", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Trending now" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Top 10 TV shows today" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Watch now on MovieFlix" })).toBeVisible();

  await page.goto("/tv/1399");
  await expect(page.getByRole("heading", { name: "Game of Thrones", level: 1 })).toBeVisible();
  await expect(page.getByText("8 Seasons · 73 Episodes")).toBeVisible();
  await page.getByRole("link", { name: /Season 3/ }).click();
  await expect(page).toHaveURL(/season=3/);
  await expect(page.getByText("1. Valar Dohaeris")).toBeVisible();
  await expect(page.getByText("Not streaming on MovieFlix yet")).toBeVisible();

  // Trailer only loads from YouTube after a click.
  await expect(page.locator('iframe[src*="youtube-nocookie"]')).toHaveCount(0);
  await page.getByRole("button", { name: /Play Game of Thrones trailer/ }).click();
  await expect(page.locator('iframe[src*="youtube-nocookie.com/embed/"]')).toHaveCount(1);

  await page.getByRole("link", { name: /Emilia Clarke/ }).first().click();
  await expect(page).toHaveURL(/\/person\/1223786/);
  await expect(page.getByText("Daenerys", { exact: false }).first()).toBeVisible();
});
