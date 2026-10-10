(() => {
  const normalize = (text = "") => String(text).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, " ").replace(/\s+/g, " ").trim();
function detectWorld(text) {
  const normalized = normalize(text);
  const hockeySignals = [
    "nhl", "hockey", "stanley cup", "conn smythe", "hart trophy", "vezina",
    "boston bruins", "ottawa senators", "montreal canadiens",
    "toronto maple leafs", "chicago blackhawks", "colorado avalanche", "edmonton oilers",
    "calgary flames", "vancouver canucks", "winnipeg jets", "new york rangers",
    "new york islanders", "new jersey devils", "pittsburgh penguins", "philadelphia flyers",
    "washington capitals", "carolina hurricanes", "tampa bay lightning", "florida panthers",
    "buffalo sabres", "detroit red wings", "columbus blue jackets", "nashville predators",
    "minnesota wild", "st louis blues", "dallas stars", "san jose sharks", "anaheim ducks",
    "los angeles kings", "vegas golden knights", "seattle kraken", "arizona coyotes",
    "utah mammoth", "utah hockey club", "phoenix coyotes", "atlanta thrashers",
    "quebec nordiques", "hartford whalers", "mighty ducks of anaheim",
    "la kings", "ny rangers", "ny islanders", "nj devils", "tb lightning", "sj sharks"
  ];
  const basketballSignals = [
    "nba", "basketball", "los angeles lakers", "boston celtics", "chicago bulls",
    "golden state warriors", "san antonio spurs", "oklahoma city thunder", "phoenix suns",
    "brooklyn nets", "new jersey nets", "new york knicks", "toronto raptors", "miami heat",
    "dallas mavericks", "houston rockets", "la clippers", "los angeles clippers",
    "denver nuggets", "milwaukee bucks", "cleveland cavaliers", "detroit pistons",
    "indiana pacers", "atlanta hawks", "charlotte hornets", "orlando magic",
    "washington wizards", "minnesota timberwolves", "new orleans pelicans",
    "memphis grizzlies", "portland trail blazers", "philadelphia 76ers", "sacramento kings",
    "utah jazz", "seattle supersonics", "seattle sonics", "vancouver grizzlies",
    "charlotte bobcats", "new orleans hornets", "washington bullets",
    "la lakers", "la clippers", "okc thunder", "knicks", "sixers"
  ];

  if (basketballSignals.some(signal => normalized.includes(signal))) return "nba";
  if (hockeySignals.some(signal => normalized.includes(signal))) return "nhl";
  return "fifa";
}

function normalizeWorld(value) {
  const world = normalize(value);
  if (world === "other") return "other";
  if (["nba", "basketball"].includes(world)) return "nba";
  if (["nhl", "hockey"].includes(world)) return "nhl";
  if (["fifa", "football", "soccer"].includes(world)) return "fifa";
  return "";
}

  window.lineupsVideoWorld = video => normalizeWorld(video.world || video.sport) || detectWorld(video.title || video.snippet?.title || "");
  let loading;
  const isLibrary = value => Array.isArray(value?.videos) && value.videos.length > 0;
  window.loadLineups10Library = () => loading ||= (async () => {
    const bundled = window.LINEUPS10_VIDEO_LIBRARY;
    if (location.protocol === 'file:' && isLibrary(bundled)) return bundled;
    try {
      const response = await fetch('./videos.json', {cache: 'no-store'});
      if (response.ok) {
        const payload = await response.json();
        const library = Array.isArray(payload) ? {videos: payload} : payload;
        if (isLibrary(library)) return library;
      }
    } catch { /* The bundled copy also works when opening the HTML directly. */ }
    if (isLibrary(bundled)) return bundled;
    if (location.hostname !== 'lesbell10.github.io') {
      const response = await fetch('https://lesbell10.github.io/videos.json', {cache: 'no-store'});
      if (response.ok) {
        const payload = await response.json();
        const library = Array.isArray(payload) ? {videos: payload} : payload;
        if (isLibrary(library)) return library;
      }
    }
    throw new Error('The video library could not be loaded.');
  })();
})();
