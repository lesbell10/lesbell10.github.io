import { readFile, writeFile } from "node:fs/promises";

const API_KEY = process.env.YOUTUBE_API_KEY;
const CHANNEL_ID = "UCAC3-d9xkkivdGzKZeNV4QQ";
const API_BASE = "https://www.googleapis.com/youtube/v3";
const PUBLISHED_CATALOG = "https://lesbell10.github.io/videos.json";
const FULL_REFRESH_MS = 6 * 60 * 60 * 1000;
const event = process.env.GITHUB_EVENT_NAME;

// Only recover from upstream failures. Programming and file errors should fail the build.
class RefreshError extends Error {}

async function youtubeRequest(endpoint, params) {
  if (!API_KEY) throw new RefreshError("Missing YOUTUBE_API_KEY");
  const url = new URL(`${API_BASE}/${endpoint}`);

  Object.entries({ ...params, key: API_KEY }).forEach(([key, value]) => {
    if (value !== "" && value !== undefined && value !== null) {
      url.searchParams.set(key, String(value));
    }
  });

  let response, data;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(20000) });
    data = await response.json();
  } catch {
    // Fetch errors can contain the URL with its private API key.
    throw new RefreshError(`YouTube ${endpoint} unavailable or invalid JSON`);
  }
  if (!response.ok) {
    const error = data?.error;
    const quota = response.status === 429 || /quota|rateLimit|dailyLimit/i.test(
      `${error?.errors?.[0]?.reason} ${error?.message}`
    );
    throw new RefreshError(quota ? "YouTube quota exhausted" : `YouTube ${endpoint} failed (HTTP ${response.status})`);
  }
  if (!Array.isArray(data?.items)) {
    throw new RefreshError(`Invalid YouTube ${endpoint} response`);
  }

  return data;
}

function parseISODuration(value = "PT0S") {
  const match = value.match(/P(?:(\d+)D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;

  const [, days = 0, hours = 0, minutes = 0, seconds = 0] = match.map(Number);
  return days * 86400 + hours * 3600 + minutes * 60 + seconds;
}

const TEAM_NAMES = new Map([
  ["manchester city", "Manchester City"], ["man city", "Manchester City"],
  ["manchester united", "Manchester United"], ["manchester utd", "Manchester United"],
  ["man united", "Manchester United"], ["man utd", "Manchester United"],
  ["fc barcelona", "FC Barcelona"], ["barcelona", "FC Barcelona"],
  ["inter milan", "Inter Milan"], ["internazionale", "Inter Milan"], ["inter", "Inter Milan"],
  ["bayern munich", "Bayern Munich"], ["bayern munchen", "Bayern Munich"], ["bayern", "Bayern Munich"],
  ["ssc napoli", "SSC Napoli"], ["napoli", "SSC Napoli"],
  ["sl benfica", "SL Benfica"], ["benfica", "SL Benfica"],
  ["fc porto", "FC Porto"], ["porto", "FC Porto"],
  ["tottenham hotspur", "Tottenham Hotspur"], ["tottenham", "Tottenham Hotspur"],
  ["ac milan", "AC Milan"], ["milan", "AC Milan"],
  ["as roma", "AS Roma"], ["roma", "AS Roma"],
  ["borussia dortmund", "Borussia Dortmund"], ["dortmund", "Borussia Dortmund"],
  ["paris saint-germain", "Paris Saint-Germain"], ["paris saint germain", "Paris Saint-Germain"],
  ["psg", "Paris Saint-Germain"],
  ["atletico de madrid", "Atletico Madrid"], ["atletico madrid", "Atletico Madrid"],
  ["sporting cp", "Sporting CP"], ["sporting lisbon", "Sporting CP"],
  ["como 1909", "Como 1909"],
]);
const TEAM_PATTERN = new RegExp(
  `\\b(?:${[...TEAM_NAMES.keys()].sort((a, b) => b.length - a.length).join("|")})\\b`,
  "gi"
);

function normalizeTitle(title) {
  return String(title)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[\u00d8\u00f8\u0141\u0142\u0110\u0111\u00df\u00c6\u00e6\u0152\u0153]/g, (letter) => ({
      "\u00d8": "O", "\u00f8": "o", "\u0141": "L", "\u0142": "l", "\u0110": "D", "\u0111": "d",
      "\u00df": "ss", "\u00c6": "AE", "\u00e6": "ae", "\u0152": "OE", "\u0153": "oe",
    })[letter])
    .replace(TEAM_PATTERN, (team, offset, title) => {
      // Inter Miami is a different club from Inter Milan.
      if (team.toLowerCase() === "inter" && /^\s+miami\b/i.test(title.slice(offset + team.length))) {
        return team;
      }
      return TEAM_NAMES.get(team.toLowerCase());
    });
}

function validCatalog(catalog) {
  const videos = catalog?.videos;
  return catalog?.channelId === CHANNEL_ID && !catalog.starterOnly &&
    Number.isFinite(Date.parse(catalog.generatedAt)) &&
    Array.isArray(videos) && videos.length > 0 && videos.length === catalog.videoCount &&
    videos.every(v => typeof v?.id === "string" && /^[\w-]{11}$/.test(v.id) && typeof v.title === "string" &&
      v.title.trim() && ["short", "long"].includes(v.format)) &&
    new Set(videos.map(v => v.id)).size === videos.length &&
    videos.some(v => v.format === "long");
}

async function loadCatalog() {
  let stored;
  try {
    const local = JSON.parse(await readFile("videos.json", "utf8"));
    if (validCatalog(local)) stored = local;
  } catch (error) {
    if (error.code !== "ENOENT" && !(error instanceof SyntaxError)) throw error;
  }

  // Each Pages build starts with a clean checkout. The last deployment can be newer.
  if (event) {
    try {
      const response = await fetch(PUBLISHED_CATALOG, {
        signal: AbortSignal.timeout(15000), cache: "no-store", redirect: "error"
      });
      const live = response.ok && await response.json();
      if (!validCatalog(live)) throw new RefreshError("Invalid published catalog");
      if (!stored || Date.parse(live.generatedAt) > Date.parse(stored.generatedAt)) return live;
    } catch {
      console.warn("::warning::Could not validate the last Pages catalog. Checking the repository copy.");
    }
  }
  return stored;
}

function chooseThumbnail(snippet, videoId) {
  return (
    snippet?.thumbnails?.maxres?.url ||
    snippet?.thumbnails?.standard?.url ||
    snippet?.thumbnails?.high?.url ||
    snippet?.thumbnails?.medium?.url ||
    snippet?.thumbnails?.default?.url ||
    `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
  );
}

async function getUploadsPlaylistId() {
  const data = await youtubeRequest("channels", {
    part: "contentDetails",
    id: CHANNEL_ID,
  });

  const playlistId = data.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if (!playlistId) throw new RefreshError("Could not find the channel uploads playlist");
  return playlistId;
}

const videoId = item => item?.contentDetails?.videoId || item?.snippet?.resourceId?.videoId;

async function getPlaylistItems(playlistId, recentCatalog) {
  const items = [];
  let pageToken = "";

  do {
    const data = await youtubeRequest("playlistItems", {
      part: "snippet,contentDetails",
      playlistId,
      maxResults: 50,
      pageToken,
    });

    if (!data.items.length || data.items.some(item => !videoId(item) || !item.snippet?.title)) {
      throw new RefreshError("YouTube returned an empty or incomplete playlist");
    }
    // Reuse the tail only if the new page overlaps the old head in exactly the same
    // order. Reordering, removals near the front or a big upload batch force a full sync.
    if (!pageToken && recentCatalog && data.nextPageToken && data.items.length === 50) {
      const ids = data.items.map(videoId);
      const start = ids.indexOf(recentCatalog.videos[0].id);
      if (start >= 0 && start <= 40 &&
          data.pageInfo?.totalResults === recentCatalog.videoCount + start &&
          ids.slice(start).every((id, i) => id === recentCatalog.videos[i]?.id)) {
        return { items: data.items, tail: recentCatalog.videos.slice(ids.length - start) };
      }
    }
    items.push(...data.items);
    pageToken = data.nextPageToken || "";
    console.log(`Collected ${items.length} playlist items...`);
  } while (pageToken);

  return { items };
}

async function getDetailsById(videoIds) {
  const details = new Map();

  for (let index = 0; index < videoIds.length; index += 50) {
    const batch = videoIds.slice(index, index + 50);
    const data = await youtubeRequest("videos", {
      part: "contentDetails,statistics",
      id: batch.join(","),
    });

    for (const item of data.items) {
      if (!item?.id) throw new RefreshError("Invalid YouTube video details");
      details.set(item.id, item);
    }
    console.log(`Loaded details for ${Math.min(index + 50, videoIds.length)} videos...`);
  }

  return details;
}

function getJpegDimensions(buffer) {
  const bytes = new Uint8Array(buffer);
  const startOfFrameMarkers = new Set([
    0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7,
    0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
  ]);

  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;

  let offset = 2;
  while (offset + 8 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }

    const marker = bytes[offset + 1];
    if (marker === 0xd8 || marker === 0xd9) {
      offset += 2;
      continue;
    }

    const segmentLength = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (segmentLength < 2 || offset + segmentLength + 2 > bytes.length) break;

    if (startOfFrameMarkers.has(marker)) {
      return {
        width: (bytes[offset + 7] << 8) | bytes[offset + 8],
        height: (bytes[offset + 5] << 8) | bytes[offset + 6],
      };
    }

    offset += segmentLength + 2;
  }

  return null;
}

async function getFormatsById(videoIds) {
  const formats = new Map();

  for (let index = 0; index < videoIds.length; index += 20) {
    const batch = videoIds.slice(index, index + 20);

    await Promise.all(
      batch.map(async (videoId) => {
        try {
          const response = await fetch(
            `https://i.ytimg.com/vi/${videoId}/oar2.jpg`,
            { headers: { Range: "bytes=0-65535" }, signal: AbortSignal.timeout(10000) }
          );

          if (response.status === 404) {
            formats.set(videoId, "long");
            await response.body?.cancel();
            return;
          }

          if (response.ok) {
            const dimensions = getJpegDimensions(await response.arrayBuffer());
            if (dimensions) {
              formats.set(
                videoId,
                dimensions.height > dimensions.width ? "short" : "long"
              );
            }
          }
        } catch (error) {
          console.warn(`Could not detect the aspect ratio for ${videoId}:`, error);
        }
      })
    );

    console.log(`Checked formats for ${Math.min(index + 20, videoIds.length)} videos...`);
  }

  return formats;
}

async function refreshCatalog(previous) {
  const storedById = new Map(previous?.videos.map(v => [v.id, v]));
  const fullAt = previous?.lastFullRefreshAt || previous?.generatedAt;
  const age = Date.now() - Date.parse(fullAt);
  const recent = event === "schedule" && age >= 0 && age < FULL_REFRESH_MS;
  const playlistId = await getUploadsPlaylistId();
  const { items: playlistItems, tail } = await getPlaylistItems(playlistId, recent && previous);
  const videoIds = [...new Set(playlistItems.map(videoId))];
  const detailsById = await getDetailsById(videoIds);
  const formatsById = new Map(
    videoIds
      .filter((id) => ["short", "long"].includes(storedById.get(id)?.format))
      .map((id) => [id, storedById.get(id).format])
  );
  const detectedFormats = await getFormatsById(videoIds.filter((id) => !formatsById.has(id)));
  for (const [id, format] of detectedFormats) formatsById.set(id, format);

  const seenIds = new Set();
  const videos = playlistItems
    .filter((item) => !["Private video", "Deleted video"].includes(item.snippet?.title))
    .map((item) => {
      const snippet = item.snippet || {};

      const id = videoId(item);
      const stored = storedById.get(id) || {};
      const details = detailsById.get(id) || {};
      const title = normalizeTitle(
        snippet.title || stored.title || "Untitled video"
      );

      const durationSeconds = details.contentDetails?.duration
        ? parseISODuration(details.contentDetails.duration)
        : Number(stored.durationSeconds || 0);

      return {
        id,
        title,
        publishedAt: item.contentDetails?.videoPublishedAt || stored.publishedAt || snippet.publishedAt || "",
        thumbnail: chooseThumbnail(snippet, id),
        duration: details.contentDetails?.duration || stored.duration || "PT0S",
        durationSeconds,
        format: formatsById.get(id) || (durationSeconds > 180 ? "long" : "short"),
        viewCount: Number(details.statistics?.viewCount ?? stored.viewCount ?? 0),
        ...(stored.world ? { world: stored.world } : {}),
        ...(stored.sport ? { sport: stored.sport } : {}),
      };
    })
    .filter((video) => {
      if (!video.id || seenIds.has(video.id) || ["Private video", "Deleted video"].includes(video.title)) {
        return false;
      }
      seenIds.add(video.id);
      return true;
    });
  if (tail) videos.push(...tail);

  const generatedAt = new Date().toISOString();
  const catalog = {
    generatedAt,
    lastFullRefreshAt: tail ? fullAt : generatedAt,
    starterOnly: false,
    channelId: CHANNEL_ID,
    videoCount: videos.length,
    videos,
  };
  if (!validCatalog(catalog)) throw new RefreshError("Incomplete YouTube catalog");
  console.log(tail ? "Updated the newest uploads." : "Completed a full YouTube refresh.");
  return catalog;
}

async function buildCatalog() {
  const previous = await loadCatalog();
  // Code pushes deploy immediately. Scheduled and manual builds handle YouTube.
  if (event === "push" && previous) {
    console.log(`Reusing the catalog from ${previous.generatedAt} for this push.`);
    return previous;
  }
  try {
    return await refreshCatalog(previous);
  } catch (error) {
    if (!(error instanceof RefreshError) || !previous) throw error;
    console.warn(`::warning::${error.message}. Deploying ${previous.videoCount} saved videos from ${previous.generatedAt}.`);
    return previous;
  }
}

// A failed refresh never writes partial pages or advances the catalog timestamp.
const output = await buildCatalog();
const json = JSON.stringify(output, null, 2);
// Escape characters that can terminate inline scripts if this data is embedded later.
const browserJson = json.replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
await writeFile("videos.json", `${json}\n`, "utf8");
await writeFile("videos-data.js", `window.LINEUPS10_VIDEO_LIBRARY = ${browserJson};\n`, "utf8");

console.log(`Wrote ${output.videoCount} videos to videos.json and videos-data.js.`);
