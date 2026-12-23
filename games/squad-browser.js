// Share the squad picker without changing the season keys in the three archives.
window.SquadBrowser = (() => {
  const label = period => period === '2026-27' ? 'LIVE' : period;

  function mount(cfg) {
    const trigger = document.getElementById(cfg.trigger);
    const panel = document.createElement('dialog');
    panel.id = 'browseSports';
    panel.setAttribute('aria-labelledby', 'squadBrowserTitle');
    panel.autofocus = true;
    panel.innerHTML = `
      <div class="sHead">
        <strong id="squadBrowserTitle">Browse all squads</strong>
        <button type="button" class="sReset">Reset filters</button>
        <button type="button" class="sClose" aria-label="Close">×</button>
      </div>
      <p>Choose a team or nation, or search for a player.</p>
      <input type="search" aria-label="Search teams or players" placeholder="Search teams, nations or players">
      <div class="sPeriod">
        <div class="sPeriodTitle">Era or season</div>
        <div class="sYears" role="group" aria-label="Era or season"></div>
      </div>
      <div class="sTeams" id="squadResults"></div>`;
    document.body.append(panel);
    const find = selector => panel.querySelector(selector);
    const search = find('input');
    const list = find('.sTeams');
    const pitchYear = document.getElementById('pitchYear');
    let year = '', selected = '', expanded = false, resume = false;
    let birthplace;
    if (cfg.birthplaces) {
      birthplace = document.createElement('select');
      birthplace.className = 'sBirthplace';
      birthplace.setAttribute('aria-label', 'Filter NHL teams by player birthplace');
      birthplace.add(new Option('Player birthplace · Anywhere', ''));
      for (const option of cfg.birthplaces) {
        if (option.value) birthplace.add(new Option('Born in ' + option.text, option.value));
      }
      birthplace.onchange = refresh;
      list.before(birthplace);
    }

    function button(parent, text, onClick, className = '') {
      const el = document.createElement('button');
      el.type = 'button';
      el.textContent = text;
      el.className = className;
      el.onclick = onClick;
      parent.append(el);
      return el;
    }

    // Keep the same period buttons alive while the user changes seasons by keyboard.
    const periods = ['', ...cfg.years].map(value =>
      button(find('.sYears'), label(value) || 'Since 2005', () => {
        year = year === value ? '' : value;
        refresh();
      })
    );
    function results(group, query = '') {
      return cfg.list(year, group, query, expanded, birthplace?.value || '');
    }

    function choose(key, name) {
      selected = key;
      resume = false;
      panel.close();
      // Football owns its pitch controls. The rink and court use the same selector.
      if (!cfg.available) return cfg.open(key, year);
      const filter = birthplace?.value || '';
      document.getElementById('pitchName').textContent = name;
      pitchYear.replaceChildren(...['', ...cfg.years].map(period => {
        const option = new Option(label(period) || 'Since 2005', period || 'all');
        option.disabled = !cfg.available(key, period, filter);
        return option;
      }));
      pitchYear.value = year || 'all';
      pitchYear.onchange = () => {
        if (pitchYear.selectedOptions[0]?.disabled) return;
        year = pitchYear.value === 'all' ? '' : pitchYear.value;
        selected = key;
        if (birthplace) birthplace.value = filter;
        cfg.open(key, year, filter);
      };
      cfg.open(key, year, filter);
    }

    function teamButton(box, [key, name]) {
      const el = button(box, name, () => choose(key, name));
      el.setAttribute('aria-pressed', String(selected === key));
    }
    function column(group, title) {
      const section = document.createElement('section');
      section.className = 'sColumn';
      const heading = document.createElement('h3');
      heading.id = 'squad-' + group;
      heading.textContent = title;
      section.setAttribute('aria-labelledby', heading.id);
      const rows = document.createElement('div');
      rows.className = 'sRows';
      rows.id = group + '-rows';
      section.append(heading, rows);
      list.append(section);
      const teams = results(group);
      for (const team of teams) teamButton(rows, team);
      if (!teams.length) rows.textContent = 'No teams for these filters.';
      if (group === 'nations') {
        const toggle = button(section, expanded ? 'Show popular nations' : 'Show all nations', () => {
          expanded = !expanded;
          section.remove();
          column(group, cfg.groups.nations);
          find('.sNationToggle').focus({preventScroll:true});
        }, 'sNationToggle');
        toggle.setAttribute('aria-controls', rows.id);
        toggle.setAttribute('aria-expanded', String(expanded));
        if (expanded) heading.textContent = 'All Nations';
      }
      if (selected) rows.querySelector('[aria-pressed="true"]')?.scrollIntoView({block:'nearest'});
    }

    // A player has one search result with their other eligible teams nested below.
    function playerButton(box, title, key) {
      const el = button(box, title, () => cfg.openPlayer(key, year));
      el.setAttribute('aria-haspopup', 'dialog');
      return el;
    }
    function playerEntry(player) {
      const entry = document.createElement('div');
      entry.className = 'sEntry';
      list.append(entry);
      const [main, ...others] = player.teams;
      const el = playerButton(entry, player.name, main.key);
      el.className = 'sPlayer';
      const fact = player.extra || main.extra;
      if (fact) {
        const extra = document.createElement('small');
        extra.className = 'sFact';
        extra.textContent = fact;
        el.append(extra);
      }
      const detail = document.createElement('small');
      detail.textContent = main.detail;
      el.append(detail);
      if (!others.length) return;
      const details = document.createElement('details');
      const toggle = document.createElement('summary');
      toggle.textContent = others.length + (others.length === 1 ? ' more team' : ' more teams');
      details.append(toggle);
      for (const team of others) playerButton(details, team.detail, team.key);
      entry.append(details);
    }
    function searchResults(query) {
      const choices = results('', query);
      let limit = 0;
      function page() {
        const end = Math.min(choices.length, limit + 100);
        for (const team of choices.slice(limit, end)) {
          if (team[2]) playerEntry(team[2]);
          else teamButton(list, team);
        }
        limit = end;
        if (limit < choices.length) {
          button(list, 'Show more results', event => {
            event.currentTarget.remove();
            page();
          }, 'sMore');
        }
      }
      page();
      if (!choices.length) list.textContent = 'No matches. Try another era or reset filters.';
      if (cfg.onlineSearch) {
        const link = document.createElement('a');
        link.href = 'https://www.espn.com/search/_/q/' + encodeURIComponent(query);
        link.className = 'onlineSearch';
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'Search ESPN online';
        list.after(link);
      }
    }
    function render() {
      const query = search.value.trim().toLowerCase();
      find('.sPeriodTitle').textContent = year ? (year === '2026-27' ? 'Season' : 'Era') + ' · ' + label(year) : 'Era or season';
      periods.forEach((el, i) => el.setAttribute('aria-pressed', String((cfg.years[i-1] || '') === year)));
      find('.onlineSearch')?.remove();
      list.replaceChildren();
      list.classList.toggle('sDirectory', !query);
      if (query) searchResults(query);
      else {
        column('clubs', cfg.groups.clubs);
        column('nations', cfg.groups.nations);
      }
    }
    function refresh() {
      selected = '';
      render();
      list.scrollTop = 0;
    }
    function open() {
      if (panel.open) return;
      resume = cfg.pause?.() || false;
      if (!cfg.isPreview()) {
        selected = '';
        expanded = false;
      }
      render();
      panel.showModal();
      find('.sRows [aria-pressed="true"]')?.scrollIntoView({block:'nearest'});
    }
    trigger.onclick = open;
    trigger.setAttribute('aria-controls', panel.id);
    if (cfg.second) document.getElementById(cfg.second).onclick = open;
    if (cfg.available) document.getElementById('pitchBack').onclick = open;
    else pitchYear.addEventListener('change', () => {year = pitchYear.value === 'all' ? '' : pitchYear.value});
    pitchYear.addEventListener('keydown', event => event.stopPropagation());
    find('.sClose').onclick = () => panel.close();
    find('.sReset').onclick = () => {
      expanded = false;
      year = search.value = '';
      if (birthplace) birthplace.value = '';
      if (cfg.isPreview()) cfg.reset();
      refresh();
    };
    search.oninput = refresh;
    panel.addEventListener('click', event => {
      if (event.target !== panel) return;
      const r = panel.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) panel.close();
    });
    panel.addEventListener('close', () => {
      if (resume) cfg.resume();
      resume = false;
    });
    panel.addEventListener('keydown', event => event.stopPropagation());
    window.browseTeams = open;
  }
  return {label, mount};
})();
