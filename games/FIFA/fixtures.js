'use strict';

// Use only the packaged archive. Live lookup results and the classic quiz's
// shuffle history must not change a daily puzzle or a resumed cup.
window.createCupFixtures = function ({
  teamDirectory, featured, leagues, nationOrder, nationalIds, playable, ratedXI, validXI
}) {
  function generator(key) {
    let state = 2166136261;
    for (let i = 0; i < key.length; i++) {
      state = Math.imul(state ^ key.charCodeAt(i), 16777619);
    }
    if (!state) state = 1;
    return () => {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      return (state >>> 0) / 4294967296;
    };
  }

  const teams = [];
  const topNations = new Set(nationOrder.slice(0, 40));
  const topLeagues = new Set(leagues.slice(0, 5));
  for (const [id, periods] of playable) {
    const team = teamDirectory.get(id);
    if (!team || !periods.length) continue;
    const slugs = team.groups.map(g => g.slug);
    const womenNation = slugs.some(s => /^(fifa\.wwc|fifa\.friendly\.w|uefa\.weuro|uefa\.w\.nations|afc\.w\.asian\.cup|caf\.w\.nations|conmebol\.america\.femenina|concacaf\.womens\.championship)$/.test(s));
    const women = womenNation || slugs.some(s => /\.w\.|\.wchampions|\.nwsl$|\.nsl$/.test(s));
    const nation = womenNation || nationalIds.has(id) || slugs.some(s => s.startsWith('fifa.worldq.'));
    const league = slugs.find(s => /\.[1-5]$/.test(s)) || slugs[0];
    const name = Football.teamName(team.name) + (women ? ' Women' : '');
    const [roster, data] = window.RATED_TEAMS[id];
    const eras = new Map();
    for (const period of periods) {
      const [, slots] = data[period];
      // Two different IDs occasionally share the same printed name.
      if (new Set(slots.map(([ix]) => roster[ix][1].toLowerCase())).size !== 11) continue;
      const ratings = slots.map(p => p[2]).filter(Boolean);
      const power = ratings.length ? ratings.reduce((sum, n) => sum + n, 0) / ratings.length : 0;
      eras.set(period, { slots, power, rated: ratings.length === 11 });
    }
    if (!eras.size) continue;
    const major = nation ? topNations.has(id) : topLeagues.has(league) &&
      [...eras.values()].some(e => e.rated && e.power >= 78);
    const tier = featured.includes(id) ? 0 : major ? 1 : 2;
    teams.push({ id, name, roster, eras, women, nation, league, tier });
  }

  function draw({ seed, index, difficulty, kind, used = [] }) {
    const random = generator(JSON.stringify([seed, index, difficulty, kind]));
    function shuffle(items) {
      const copy = [...items];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    }

    const excluded = new Set(used);
    const unused = teams.filter(t => !excluded.has('espn-' + t.id));
    const available = unused.length ? unused : teams;
    let pool = available.filter(t => t.tier <= difficulty);
    if (!pool.length) pool = available;
    const nation = random() < .42;
    const order = shuffle(pool).sort((a, b) => Number(b.nation === nation) - Number(a.nation === nation));
    for (const team of order) {
      const periods = shuffle(team.eras.keys()).sort((a, b) => Number(team.eras.get(b).rated) - Number(team.eras.get(a).rated));
      for (const period of periods) {
        const squad = ratedXI(team, period);
        if (!validXI(squad)) continue;
        const edition = team.eras.get(period);
        const rivals = teams.filter(t => t !== team && t.nation === team.nation &&
          t.women === team.women && t.eras.has(period));
        const slots = shuffle(squad.players.keys());
        // Start beginners on a familiar player. Later rounds may hide anyone.
        if (difficulty === 0) slots.sort((a, b) => edition.slots[b][2] - edition.slots[a][2]);
        const targets = kind === 'team' ? [null] : difficulty ? slots : shuffle(slots.slice(0, 5));
        // Draw against the original slots so saved questions keep the same answer.
        for (const original of targets) {
          const target = original === null ? null : squad.roleProof.findIndex(p => p.sourceIndex === original);
          const correctName = target === null ? team.name : Football.clean(squad.players[target][0]);
          const candidates = [];
          const bannedNames = new Set([correctName.toLowerCase()]);
          const bannedIds = new Set();
          if (target !== null) {
            // Avoid ambiguous decoys who played for the club in another era.
            for (const [pid, name] of team.roster) {
              bannedNames.add(Football.clean(name).toLowerCase());
              bannedIds.add(String(pid));
            }
          }
          for (const rival of rivals) {
            const other = rival.eras.get(period);
            const distance = (team.league === rival.league || team.nation ? 0 : 9) +
              Math.abs(team.tier - rival.tier) * (difficulty === 0 ? 12 : 6);
            if (target === null) {
              const rank = distance + Math.abs(edition.power - other.power) + random() * 12;
              candidates.push({ name: rival.name, rank });
              continue;
            }
            const [, role, rating, , raw] = edition.slots[original];
            for (const [ix, pos, ovr, , detail] of other.slots) {
              if (role !== pos) continue;
              const [pid, name] = rival.roster[ix];
              const rank = distance + (detail === raw ? 0 : 8) + Math.abs(rating - ovr) + random() * 10;
              candidates.push({ pid, name: Football.clean(name), rank });
            }
          }
          const answers = [correctName];
          for (const { name, pid } of candidates.sort((a, b) => a.rank - b.rank)) {
            if (!name || bannedNames.has(name.toLowerCase()) || bannedIds.has(String(pid))) continue;
            answers.push(name);
            bannedNames.add(name.toLowerCase());
            if (pid != null) bannedIds.add(String(pid));
            if (answers.length === 4) break;
          }
          if (answers.length < 4) continue;
          const choices = shuffle(answers);
          return { squad, choices, correct: choices.indexOf(correctName), target };
        }
      }
    }
    throw new Error('No complete lineups with three matching alternatives.');
  }
  return { draw };
};
