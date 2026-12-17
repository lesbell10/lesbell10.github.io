(() => {
  "use strict";

  const $ = selector => document.querySelector(selector);
  const world = document.body.dataset.world;
  const home = world === "home";
  const search = $("#searchInput");
  const longPrompt = search.placeholder;
  const compactSearch = matchMedia("(max-width: 540px), (min-width: 781px) and (max-width: 960px)");
  function fitPrompt() {
    search.placeholder = compactSearch.matches ? "Search" : longPrompt;
  }
  fitPrompt();
  compactSearch.addEventListener("change", fitPrompt);

  const team = $("#teamSelect");
  const season = $("#seasonSelect");
  const sort = $("#sortSelect");
  const grid = $("#videoGrid");
  const status = $("#status");
  const formats = document.querySelectorAll("[data-format]");
  const pageSize = 12;
  const topics = new Set();
  let format = "all";
  let library = [];
  let results = [];
  let loaded = false;

  const clubs = [
    "Real Madrid", "Manchester City", "Bayern Munich", "Liverpool", "FC Barcelona",
    "Arsenal", "Inter Milan", "Paris Saint-Germain", "Chelsea", "Manchester United",
    "Atletico Madrid", "Juventus", "Borussia Dortmund", "AC Milan", "Tottenham Hotspur",
    "SSC Napoli", "Bayer Leverkusen", "SL Benfica", "Ajax", "FC Porto"
  ];
  const nations = [
    "Argentina", "France", "Spain", "England", "Brazil", "Portugal", "Netherlands", "Germany", "Italy", "Belgium"
  ];
  const teams = {
    fifa: clubs,
    nhl: [
      "Anaheim Ducks", "Boston Bruins", "Buffalo Sabres", "Calgary Flames", "Carolina Hurricanes",
      "Chicago Blackhawks", "Colorado Avalanche", "Columbus Blue Jackets", "Dallas Stars", "Detroit Red Wings",
      "Edmonton Oilers", "Florida Panthers", "Los Angeles Kings", "Minnesota Wild", "Montreal Canadiens",
      "Nashville Predators", "New Jersey Devils", "New York Islanders", "New York Rangers", "Ottawa Senators",
      "Philadelphia Flyers", "Pittsburgh Penguins", "San Jose Sharks", "Seattle Kraken", "St. Louis Blues",
      "Tampa Bay Lightning", "Toronto Maple Leafs", "Utah Mammoth", "Vancouver Canucks",
      "Vegas Golden Knights", "Washington Capitals", "Winnipeg Jets"
    ],
    nba: [
      "Atlanta Hawks", "Boston Celtics", "Brooklyn Nets", "Charlotte Hornets", "Chicago Bulls",
      "Cleveland Cavaliers", "Dallas Mavericks", "Denver Nuggets", "Detroit Pistons", "Golden State Warriors",
      "Houston Rockets", "Indiana Pacers", "Los Angeles Clippers", "Los Angeles Lakers", "Memphis Grizzlies",
      "Miami Heat", "Milwaukee Bucks", "Minnesota Timberwolves", "New Orleans Pelicans", "New York Knicks",
      "Oklahoma City Thunder", "Orlando Magic", "Philadelphia 76ers", "Phoenix Suns", "Portland Trail Blazers",
      "Sacramento Kings", "San Antonio Spurs", "Toronto Raptors", "Utah Jazz", "Washington Wizards"
    ]
  };
  const aliases = {
    "FC Barcelona": ["Barcelona"], "SL Benfica": ["Benfica"], "SSC Napoli": ["Napoli"],
    "FC Porto": ["Porto"], "Paris Saint-Germain": ["PSG"], "Manchester United": ["Man United", "Man Utd"],
    "Manchester City": ["Man City"], "Los Angeles Clippers": ["LA Clippers"], "Los Angeles Lakers": ["LA Lakers"],
    "Tottenham Hotspur": ["Tottenham", "Spurs"], "Inter Milan": ["Internazionale"], "Utah Mammoth": ["Utah Hockey Club"]
  };

  // The local catalog and the scheduled YouTube export use different duration formats.
  function runtime(video) {
    const value = video.duration || "";
    if (/^\d+:\d{2}(:\d{2})?$/.test(value)) return value;
    const iso = value.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
    const seconds = video.durationSeconds || (iso && ((+iso[1] || 0) * 3600 + (+iso[2] || 0) * 60 + (+iso[3] || 0)));
    if (!seconds) return "";
    const minutes = Math.floor(seconds / 60);
    const pad = n => String(n).padStart(2, "0");
    return (minutes >= 60 ? Math.floor(minutes / 60) + ":" + pad(minutes % 60) : minutes) + ":" + pad(seconds % 60);
  }

  const plain = text => String(text || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const normalize = text => plain(text).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const dateLabel = new Intl.DateTimeFormat("en-US", {month:"short", day:"numeric", year:"numeric"});
  const viewLabel = new Intl.NumberFormat("en-US", {notation:"compact", maximumFractionDigits:1});
  const countLabel = n => n.toLocaleString("en-US") + (n === 1 ? " video" : " videos");
  const teamKeys = label => [label, ...(aliases[label] || [])].map(name => " " + normalize(name) + " ");
  const teamList = (teams[world] || []).flatMap(teamKeys);

  function prepare(video) {
    const title = plain(video.title);
    const id = encodeURIComponent(video.id);
    const short = video.format ? video.format === "short" : video.durationSeconds <= 180;
    const url = short ? "https://www.youtube.com/shorts/" + id : "https://www.youtube.com/watch?v=" + id;
    return {
      title, id, sport: window.lineupsVideoWorld(video),
      url: /^https:\/\/(?:www\.)?youtube\.com\//.test(video.url) ? video.url : url,
      thumb: video.thumbnail, duration: runtime(video), format: short ? "short" : "long",
      views: Number(video.viewCount ?? video.views) || 0, date: Date.parse(video.publishedAt),
      text: " " + normalize(title) + " "
    };
  }

  const games = /\b(vs|versus|friendl(?:y|ies)|match(?:es|day)?|games?|finals?|semi final|quarter final|round of (?:16|32|64)|playoffs?|championship|stanley cup)\b/;
  const football = world === "fifa";
  const categories = {
    teams: [football ? "Clubs" : "Teams", v => /\b(clubs?|teams?)\b/.test(v.text) || teamList.some(key => v.text.includes(key))],
    competition: football
      ? ["World Cup", v => /\b(world cup|national|nations?|country)\b/.test(v.text)]
      : ["Playoffs", v => /\b(playoffs?|stanley cup|finals?)\b/.test(v.text)],
    transfers: [football ? "Transfers" : "Trades", v => /\b(trades?|transfers?|rumou?rs?|free agen(?:ts?|cy)|signings?|moves?|offseason)\b/.test(v.text)],
    history: ["Historic", v => /\b(historic\w*|history|since|classic|legends?|all time|19\d\d|200\d|201\d)\b/.test(v.text)],
    future: [football ? "Future squads" : "Future rosters", v => /\b(future|2027|2032|projected|potential|prospects?|predictions?)\b/.test(v.text)],
    best: ["Best players", v => /\b(best|top|xi|players?|stars?|rankings?)\b/.test(v.text)],
    games: ["Games", v => v.format === "long" && games.test(v.text)]
  };

  function addOptions(container, choices, name) {
    const group = document.createElement("optgroup");
    group.label = name;
    choices.forEach(value => group.append(new Option(value, value)));
    container.append(group);
  }

  function buildFilters() {
    addOptions(team, teams[world], football ? "Clubs" : world.toUpperCase() + " teams");
    if (football) addOptions(team, nations, "Nations");
    for (let year = 2026; year >= 2000; year--) {
      const label = year + "-" + String(year + 1).slice(-2);
      season.add(new Option(label, label));
    }
    for (const [key, [label, matches]] of Object.entries(categories)) {
      const button = document.createElement("button");
      button.dataset.topic = key;
      button.textContent = label;
      button.title = label + " / " + countLabel(library.filter(matches).length);
      button.addEventListener("click", () => {
        if (topics.has(key)) topics.delete(key);
        else topics.add(key);
        refresh();
      });
      $("#topics").append(button);
    }
  }

  const compare = {
    newest: (a,b) => (b.date || 0) - (a.date || 0),
    oldest: (a,b) => (a.date || Infinity) - (b.date || Infinity),
    views: (a,b) => b.views - a.views,
    title: (a,b) => a.title.localeCompare(b.title, "en-US")
  };

  function card(video) {
    const node = $("#card").content.firstElementChild.cloneNode(true);
    node.href = video.url;
    node.dataset.sport = video.sport;
    node.classList.toggle("short", video.format === "short");
    node.querySelector("h3").textContent = video.title.replace(/(\d)-(\d)/g, "$1\u2011$2");
    node.querySelector(".cover").textContent = video.title;
    node.querySelector(".length").textContent = video.duration;
    node.querySelector("strong").textContent = video.sport === "other" ? "Lineups10" : video.sport.toUpperCase();
    node.querySelector(".views").textContent = viewLabel.format(video.views) + (video.views === 1 ? " view" : " views");
    const time = node.querySelector("time");
    if (Number.isFinite(video.date)) {
      time.dateTime = new Date(video.date).toISOString();
      time.textContent = dateLabel.format(video.date);
    }
    const image = node.querySelector("img");
    const backup = "https://i.ytimg.com/vi/" + video.id + "/hqdefault.jpg";
    image.onload = () => {
      // Full portrait lineups stay visible when mixed into a landscape grid.
      if (image.naturalHeight > image.naturalWidth) {
        node.classList.add("portrait");
        image.parentElement.style.setProperty("--still", 'url("' + image.src.replace(/["\\]/g, "") + '")');
      }
      image.classList.add("ready");
    };
    image.onerror = () => {
      if (image.src !== backup) image.src = backup;
      else image.remove();
    };
    image.src = video.thumb || backup;
    return node;
  }

  function addCards(container, videos) {
    const batch = document.createDocumentFragment();
    for (const video of videos) batch.append(card(video));
    container.append(batch);
  }

  function appendPage() {
    const start = grid.childElementCount;
    addCards(grid, results.slice(start, start + pageSize));
    $("#loadMore").hidden = grid.childElementCount >= results.length;
  }

  function refresh() {
    const query = search.value.trim();
    $("#clearSearch").hidden = !search.value;
    $("kbd").hidden = !!search.value;
    if (!loaded) return;

    const words = normalize(query).split(" ").filter(Boolean);
    const selected = team?.value ? teamKeys(team.value) : [];
    const year = season?.value.slice(0, 4);
    const next = Number(year) + 1;
    const seasonMatch = year && new RegExp("\\b" + year + " (?:20)?" + String(next).slice(-2) + "\\b");
    const filters = [...topics].map(key => categories[key][1]);
    const preview = home && !query && !["#videos", "#shorts", "#search-results"].includes(location.hash);
    const active = !!(query || selected.length || year || topics.size || format !== "all" || sort.value !== "newest");

    results = library.filter(v =>
      (format === "all" || format === v.format) &&
      words.every(word => v.text.includes(word)) &&
      (!selected.length || selected.some(key => v.text.includes(key))) &&
      (!seasonMatch || seasonMatch.test(v.text)) &&
      filters.every(matches => matches(v))
    ).sort(compare[preview ? "newest" : sort.value]);

    document.body.classList.toggle("preview", preview);
    if (home) {
      $(".posters").hidden = !preview;
      $("#browseAll").hidden = !preview;
      $(".sorting").hidden = preview;
      $("#popular").hidden = !preview || format !== "all";
      if (!$("#popular").hidden && !$("#shortGrid").childElementCount) {
        const popular = library.filter(v => v.format === "short").sort(compare.views).slice(0, 5);
        if (popular.length) addCards($("#shortGrid"), popular);
        else $("#popular").hidden = true;
      }
    }
    $("#sectionTitle").textContent = preview ? (format === "short" ? "Latest Shorts" : "Latest videos")
      : query ? "Search results" : home ? "All videos" : "Video library";
    formats.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.format === format)));
    document.querySelectorAll("[data-topic]").forEach(button => {
      button.setAttribute("aria-pressed", String(topics.has(button.dataset.topic)));
    });
    $("#resetFilters").hidden = preview || !active;
    $("#videoCount").textContent = countLabel(results.length);
    $(".results").hidden = preview || (!home && !active);
    status.hidden = results.length > 0;
    status.textContent = results.length ? "" : "No matching videos. Try another team, season or search.";
    grid.classList.toggle("vertical", format === "short");
    grid.replaceChildren();
    if (preview) {
      addCards(grid, results.slice(0, 5));
      $("#loadMore").hidden = true;
    } else appendPage();
  }

  function clearFilters() {
    search.value = "";
    if (!home) team.value = season.value = "";
    sort.value = "newest";
    format = "all";
    topics.clear();
  }

  function showResults() {
    $("#search-results").scrollIntoView({block:"start"});
  }

  function restoreHome() {
    clearFilters();
    if (location.hash === "#videos" && history.state?.format) format = history.state.format;
    if (location.hash === "#shorts") {
      format = "short";
      sort.value = "views";
    }
    refresh();
    window.scrollTo(0, 0);
  }

  if (home) {
    $("#browseAll").addEventListener("click", () => {
      history.pushState({format}, "", "#videos");
      refresh();
      window.scrollTo(0, 0);
    });
    $("#browseShorts").addEventListener("click", () => {
      history.pushState({}, "", "#shorts");
      restoreHome();
    });
    window.addEventListener("popstate", restoreHome);
    if (location.hash === "#shorts" || location.hash === "#videos") restoreHome();
  } else {
    team.addEventListener("change", refresh);
    season.addEventListener("change", refresh);
  }

  formats.forEach(button => button.addEventListener("click", () => {
    format = button.dataset.format;
    refresh();
  }));
  sort.addEventListener("change", refresh);
  search.addEventListener("input", () => {
    refresh();
    if (window.scrollY > $("#search-results").offsetTop) showResults();
  });
  $("#searchForm").addEventListener("submit", event => {
    event.preventDefault();
    if (search.value.trim()) showResults();
    else search.focus();
  });
  $("#clearSearch").addEventListener("click", () => {
    search.value = "";
    refresh();
    search.focus();
    window.scrollTo(0, 0);
  });
  $("#resetFilters").addEventListener("click", () => {
    clearFilters();
    refresh();
    formats[0].focus({preventScroll:true});
  });
  $("#loadMore").addEventListener("click", () => {
    const start = grid.childElementCount;
    appendPage();
    grid.children[start]?.focus({preventScroll:true});
  });
  document.addEventListener("keydown", event => {
    if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey && !event.target.closest("input,select,textarea,[contenteditable]")) {
      event.preventDefault();
      search.focus();
    }
  });

  async function start() {
    try {
      const data = await window.loadLineups10Library();
      const videos = data.videos.map(prepare);
      library = home ? videos : videos.filter(v => v.sport === world);
      document.querySelectorAll("[data-total]").forEach(el => {
        el.textContent = countLabel(videos.filter(v => v.sport === el.dataset.total).length);
      });
      if (!home) buildFilters();
      loaded = true;
      refresh();
    } catch (error) {
      console.error(error);
      status.hidden = false;
      status.textContent = "The library could not load. Refresh this page or visit the YouTube channel below.";
    }
  }
  start();
})();
