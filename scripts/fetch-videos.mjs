import { readFile, writeFile } from "node:fs/promises";

const API_KEY = process.env.YOUTUBE_API_KEY;
const CHANNEL_ID = "UCAC3-d9xkkivdGzKZeNV4QQ";
const API_BASE = "https://www.googleapis.com/youtube/v3";

if (!API_KEY) {
  throw new Error(
    "Missing YOUTUBE_API_KEY. Add it under Repository Settings > Secrets and variables > Actions."
  );
}

async function youtubeRequest(endpoint, params) {
  const url = new URL(`${API_BASE}/${endpoint}`);

  Object.entries({ ...params, key: API_KEY }).forEach(([key, value]) => {
    if (value !== "" && value !== undefined && value !== null) {
      url.searchParams.set(key, String(value));
    }
  });

  const response = await fetch(url);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message = data?.error?.message || `YouTube API request failed (${response.status})`;
    throw new Error(message);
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

async function loadStoredVideos() {
  try {
    const stored = JSON.parse(await readFile("videos.json", "utf8"));
    if (stored.channelId && stored.channelId !== CHANNEL_ID) {
      throw new Error("The stored video catalog belongs to a different channel.");
    }
    const videos = Array.isArray(stored) ? stored : stored.videos;
    if (!Array.isArray(videos)) throw new Error("The stored video catalog has no videos array.");
    return new Map(videos.filter((video) => video?.id).map((video) => [video.id, video]));
  } catch (error) {
    if (error.code === "ENOENT") return new Map();
    throw error;
  }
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
  if (!playlistId) throw new Error("Could not find the channel uploads playlist.");
  return playlistId;
}

async function getAllPlaylistItems(playlistId) {
  const items = [];
  let pageToken = "";

  do {
    const data = await youtubeRequest("playlistItems", {
      part: "snippet,contentDetails",
      playlistId,
      maxResults: 50,
      pageToken,
    });

    if (!Array.isArray(data.items)) {
      throw new Error("YouTube returned an invalid uploads playlist response; catalog unchanged.");
    }
    items.push(...data.items);
    pageToken = data.nextPageToken || "";
    console.log(`Collected ${items.length} playlist items...`);
  } while (pageToken);

  return items;
}

async function getDetailsById(videoIds) {
  const details = new Map();

  for (let index = 0; index < videoIds.length; index += 50) {
    const batch = videoIds.slice(index, index + 50);
    const data = await youtubeRequest("videos", {
      part: "contentDetails,statistics",
      id: batch.join(","),
    });

    for (const item of data.items || []) details.set(item.id, item);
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
            { headers: { Range: "bytes=0-65535" } }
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

const storedById = await loadStoredVideos();
const uploadsPlaylistId = await getUploadsPlaylistId();
const playlistItems = await getAllPlaylistItems(uploadsPlaylistId);
const videoIds = [...new Set(playlistItems
  .map((item) => item.contentDetails?.videoId || item.snippet?.resourceId?.videoId)
  .filter(Boolean))];
if (!videoIds.length && storedById.size) {
  throw new Error("YouTube returned an empty uploads playlist; existing catalog unchanged.");
}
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

    const id =
      item.contentDetails?.videoId ||
      snippet.resourceId?.videoId ||
      "";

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

const longVideoCount = videos.filter(
  (video) => video.format === "long"
).length;

console.log(`Long-form videos found: ${longVideoCount}`);

if (longVideoCount === 0) {
  throw new Error(
    "No long-form videos were detected. YouTube duration data was not loaded."
  );
}

const output = {
  generatedAt: new Date().toISOString(),
  starterOnly: false,
  channelId: CHANNEL_ID,
  videoCount: videos.length,
  videos,
};

const json = JSON.stringify(output, null, 2);
// Escape characters that can terminate inline scripts if this data is embedded later.
const browserJson = json.replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
await writeFile("videos.json", `${json}\n`, "utf8");
await writeFile("videos-data.js", `window.LINEUPS10_VIDEO_LIBRARY = ${browserJson};\n`, "utf8");

console.log(`Wrote ${videos.length} videos to videos.json and videos-data.js.`);
