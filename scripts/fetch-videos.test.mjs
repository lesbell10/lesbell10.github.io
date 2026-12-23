import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("./fetch-videos.mjs", import.meta.url));
const channelId = "UCAC3-d9xkkivdGzKZeNV4QQ";
function catalog(date, ids) {
  return {
    generatedAt: date + "T00:00:00.000Z", starterOnly: false, channelId, videoCount: ids.length,
    videos: ids.map(id => ({
      id, title: "Archive " + id, publishedAt: "2025-03-10T12:00:00Z",
      thumbnail: "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg",
      duration: "PT5M", durationSeconds: 300, format: "long", viewCount: 13,
    })),
  };
}
const repo = catalog("2025-04-01", ["ABCDEFGHIJK"]);
const live = catalog("2025-05-01", ["ZYXWVUTSRQP", "ABCDEFGHIJK"]);

// This function runs inside the CLI process before any network request.
function mockFetch({ published, quota, videos }, log) {
  globalThis.fetch = async input => {
    const url = new URL(input.url || input);
    const endpoint = url.pathname.split("/").at(-1);
    log("calls", endpoint + "\n");
    if (url.origin === "https://lesbell10.github.io" && url.pathname === "/videos.json") {
      return Response.json(published);
    }
    if (url.hostname === "i.ytimg.com") return new Response(null, { status: 404 });
    if (url.origin !== "https://www.googleapis.com") throw new Error("Unexpected host");
    if (endpoint === "channels") {
      return Response.json({ items: [{ contentDetails: { relatedPlaylists: { uploads: "uploads" } } }] });
    }
    if (endpoint === "playlistItems") {
      const offset = Number(url.searchParams.get("pageToken"));
      return Response.json({
        pageInfo: { totalResults: videos.length },
        nextPageToken: offset + 50 < videos.length ? String(offset + 50) : undefined,
        items: videos.slice(offset, offset + 50).map(({ id, publishedAt }) => ({
          snippet: { title: "New " + id, publishedAt }, contentDetails: { videoId: id },
        })),
      });
    }
    if (endpoint === "videos") {
      if (quota) return Response.json({ error: {
        code: 403, message: "YouTube quota exceeded", errors: [{ reason: "quotaExceeded" }],
      } }, { status: 403 });
      return Response.json({ items: url.searchParams.get("id").split(",").map(id => ({
        id, contentDetails: { duration: "PT5M" }, statistics: { viewCount: "123" },
      })) });
    }
    throw new Error("Unexpected endpoint " + endpoint);
  };
}

function run(t, event, { published = live, stored = repo, videos = live.videos, quota = false, fail = false } = {}) {
  const cwd = mkdtempSync(join(tmpdir(), "lineups10-videos-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  if (stored) writeFileSync(join(cwd, "videos.json"), JSON.stringify(stored));
  const data = JSON.stringify({ published, quota, videos });
  const mock = `import {appendFileSync} from 'node:fs'; (${mockFetch})(${data}, appendFileSync);`;
  writeFileSync(join(cwd, "mock.mjs"), mock);
  const result = spawnSync(process.execPath, ["--import", "./mock.mjs", cli], {
    cwd, encoding: "utf8", timeout: 10000,
    env: { ...process.env, GITHUB_EVENT_NAME: event, YOUTUBE_API_KEY: "offline-placeholder" },
  });
  assert.equal(result.status, fail ? 1 : 0, result.error?.message || result.stderr);
  if (fail) {
    assert.equal(existsSync(join(cwd, "videos.json")), false);
    assert.equal(existsSync(join(cwd, "videos-data.js")), false);
    return;
  }
  const read = file => readFileSync(join(cwd, file), "utf8");
  const json = JSON.parse(read("videos.json"));
  const bundled = read("videos-data.js").match(/^window\.LINEUPS10_VIDEO_LIBRARY\s*=\s*([\s\S]+);\s*$/);
  assert.ok(bundled);
  assert.deepEqual(JSON.parse(bundled[1]), json);
  return { json, calls: read("calls").trim().split("\n") };
}

test("push keeps the newer published library without querying YouTube", t => {
  const { json, calls } = run(t, "push");
  assert.deepEqual(calls, ["videos.json"]);
  assert.deepEqual(json, live);
});

test("quota midway through a refresh discards partial updates and keeps the published snapshot", t => {
  const { json, calls } = run(t, "schedule", { quota: true });
  assert.ok(calls.includes("playlistItems") && calls.includes("videos"));
  assert.deepEqual(json, live);
});

test("a different channel and a quota error fall back to the repository", t => {
  const published = { ...live, channelId: "another-channel" };
  const { json } = run(t, "workflow_dispatch", { published, quota: true });
  assert.deepEqual(json, repo);
});

test("a successful refresh updates both outputs", t => {
  const { json } = run(t, "workflow_dispatch");
  assert.equal(json.videoCount, live.videoCount);
  assert.deepEqual(json.videos.map(v => v.id), live.videos.map(v => v.id));
  assert.ok(json.videos.every(v => v.viewCount === 123 && v.title === "New " + v.id));
});

test("without a usable snapshot a failed refresh cannot publish empty files", t => {
  run(t, "workflow_dispatch", { stored: null, published: {}, quota: true, fail: true });
});

test("a scheduled check updates the first 50 and retains the rest until the full refresh is due", t => {
  const ids = Array.from({ length: 60 }, (_, i) => String(i).padStart(11, "0"));
  const published = catalog("2025-05-01", ids);
  published.generatedAt = new Date(Date.now() - 60000).toISOString();
  const videos = [live.videos[0], ...published.videos];
  const recent = run(t, "schedule", { published, videos });
  assert.deepEqual(recent.calls.filter(c => c !== "oar2.jpg"), ["videos.json", "channels", "playlistItems", "videos"]);
  assert.equal(recent.json.lastFullRefreshAt, published.generatedAt);
  assert.equal(recent.json.videoCount, videos.length);
  assert.equal(recent.json.videos[0].id, videos[0].id);
  assert.deepEqual(recent.json.videos.slice(50), videos.slice(50));

  published.lastFullRefreshAt = new Date(Date.now() - 7 * 3600000).toISOString();
  const full = run(t, "schedule", { published, videos });
  assert.equal(full.calls.filter(c => c === "playlistItems").length, 2);
  assert.equal(full.json.videos.at(-1).viewCount, 123);
  assert.equal(full.json.lastFullRefreshAt, full.json.generatedAt);
});
