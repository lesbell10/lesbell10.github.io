(() => {
  const list = document.querySelector('#latestVideosList');
  const status = document.querySelector('#latestVideosStatus');
  const panel = document.querySelector('.latest-videos');
  const heading = document.querySelector('#latestVideosTitle');
  const toggle = document.querySelector('#showAllVideos');
  const controls = document.querySelector('#channelLibraryControls');
  const search = document.querySelector('#channelVideoSearch');
  const format = document.querySelector('#channelVideoFormat');
  const more = document.querySelector('#channelLoadMore');
  let videos = [];
  let showAll = false;
  let limit = 24;
  const normalize = text => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const count = value => value.toLocaleString('en-US');

  function render() {
    const words = normalize(search.value).trim().split(/\s+/).filter(Boolean);
    const matching = showAll ? videos.filter(video =>
      words.every(word => normalize(video.title).includes(word)) &&
      (format.value === 'all' || video.format === format.value)
    ) : videos;
    const shown = matching.slice(0, showAll ? limit : 5);
    const fragment = document.createDocumentFragment();
    shown.forEach(video => {
      const link = document.createElement('a');
      link.className = 'latest-video';
      link.href = video.url || `https://www.youtube.com/watch?v=${video.id}`;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      const image = document.createElement('img');
      image.src = video.thumbnail || `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`;
      image.alt = '';
      image.loading = 'lazy';
      const title = document.createElement('strong');
      title.textContent = video.title;
      link.append(image, title);
      fragment.append(link);
    });
    list.replaceChildren(fragment);
    list.classList.toggle('all-channel-videos', showAll);
    heading.textContent = showAll ? 'All Channel Videos' : 'Last 5 Videos';
    toggle.textContent = showAll ? 'Back to last 5' : `Browse all ${count(videos.length)}`;
    toggle.setAttribute('aria-pressed', String(showAll));
    controls.classList.toggle('hidden', !showAll);
    more.classList.toggle('hidden', !showAll || shown.length >= matching.length);
    status.classList.toggle('hidden', !showAll);
    status.textContent = matching.length ? `Showing ${count(shown.length)} of ${count(matching.length)} videos` : 'No videos match your search.';
  }

  toggle.addEventListener('click', () => { showAll = !showAll; limit = 24; render(); });
  search.addEventListener('input', () => { limit = 24; render(); });
  format.addEventListener('change', () => { limit = 24; render(); });
  more.addEventListener('click', () => { const oldCount = list.children.length; limit += 24; render(); list.children[oldCount]?.focus(); });
  panel.addEventListener('mouseenter', () => { panel.open = true; });
  panel.addEventListener('mouseleave', () => {
    if (!showAll && !panel.contains(document.activeElement)) panel.open = false;
  });

  window.loadLineups10Library().then(payload => {
    videos = [...payload.videos].sort((a, b) => {
      const aTime = Date.parse(a.publishedAt);
      const bTime = Date.parse(b.publishedAt);
      if (Number.isFinite(aTime) && Number.isFinite(bTime)) return bTime - aTime;
      if (Number.isFinite(aTime)) return -1;
      if (Number.isFinite(bTime)) return 1;
      return 0;
    });
    document.querySelectorAll('[data-world-count]').forEach(label => {
      const total = videos.filter(video => window.lineupsVideoWorld(video) === label.dataset.worldCount).length;
      label.textContent = `${count(total)} videos`;
    });
    toggle.disabled = false;
    render();
  }).catch(() => {
    status.textContent = 'Videos are unavailable. Please try refreshing.';
    status.classList.remove('hidden');
    toggle.disabled = true;
  });
})();
