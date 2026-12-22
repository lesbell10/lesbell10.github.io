'use strict';

// Keep Classic's lineup selection, peak seasons, jersey numbers and position evidence.
// Only the question and its alternatives use the Cup's seeded draw.
window.CupFixtures = (() => {
  const featured = new Set([
    'BOSTON CELTICS', 'CHICAGO BULLS', 'CLEVELAND CAVALIERS', 'DALLAS MAVERICKS',
    'DENVER NUGGETS', 'GOLDEN STATE WARRIORS', 'HOUSTON ROCKETS', 'LOS ANGELES LAKERS',
    'MIAMI HEAT', 'MILWAUKEE BUCKS', 'NEW YORK KNICKS', 'OKLAHOMA CITY THUNDER',
    'PHOENIX SUNS', 'SAN ANTONIO SPURS', 'TORONTO RAPTORS'
  ]);
  const east = new Set([
    'ATLANTA HAWKS', 'BOSTON CELTICS', 'BROOKLYN NETS', 'CHARLOTTE HORNETS',
    'CHICAGO BULLS', 'CLEVELAND CAVALIERS', 'DETROIT PISTONS', 'INDIANA PACERS',
    'MIAMI HEAT', 'MILWAUKEE BUCKS', 'NEW YORK KNICKS', 'ORLANDO MAGIC',
    'PHILADELPHIA 76ERS', 'TORONTO RAPTORS', 'WASHINGTON WIZARDS'
  ]);
  const clean = s => s.normalize('NFD').replace(/\p{M}/gu, '').trim();
  const periods = ['all', ...Quiz.eras];
  function surname(name) {
    const simple = name.replace(/\s+(?:Jr\.?|Sr\.?|II|III|IV|V)$/i, '');
    if (/^(Yao Ming|Yi Jianlian|Zhou Qi|Yang Hansen|Sun Yue|Ha Seung-Jin|Wang Zhizhi)$/.test(simple)) {
      return simple.split(' ')[0];
    }
    return simple.replace(/^\S+\s+/, '');
  }
  function makeSquad(id, period) {
    const five = Quiz.preview(id, period);
    const team = id.toLowerCase().replace(/(^| )[a-z]/g, ch => ch.toUpperCase());
    const names = five.players.map(p => clean(p.fullName));
    const family = names.map(surname);
    const players = five.players.map((p, i) => {
      const name = names[i];
      let label = family[i];
      const shared = names.filter((_, j) => i !== j && family[j] === label);
      // Both Atlanta Johnsons also share their initial.
      if (shared.length) label = shared.some(n => n[0] === name[0]) ? name : name[0] + '. ' + label;
      return {...p, name, label, role:p.pos};
    });
    return {id, team, era:period === 'all' ? 'Best since 2005' : period, players};
  }

  const teams = Quiz.teams.map(id => {
    const roster = Quiz.ranked(id, 'all');
    const squads = periods.map(period => makeSquad(id, period));
    const ratings = squads.map(s => s.players.reduce((total, p) => total + p.ovr, 0) / 5);
    // Rookie gets the all-era five and two high-rated multi-season groups.
    const strongest = [0, ...periods.map((_, i) => i).slice(1, -1)
      .sort((a, b) => ratings[b] - ratings[a]).slice(0, 2)];
    return {id, squads, ratings, strongest,
      rosterIds:new Set(roster.map(p => p.id)),
      rosterNames:new Set(roster.map(p => clean(p.fullName)))};
  });

  function draw({seed, index, difficulty, kind, used = []}) {
    let state = 2166136261;
    for (const ch of JSON.stringify(['NBA', seed, index, difficulty, kind])) {
      state = Math.imul(state ^ ch.charCodeAt(0), 16777619);
    }
    const random = () => {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      return (state >>> 0) / 4294967296;
    };
    const pick = a => a[Math.floor(random() * a.length)];
    // A long Survival run cycles through the league before repeating a franchise.
    const recent = new Set(used.slice(1 - teams.length));
    const fresh = teams.filter(t => !recent.has(t.id));
    const easy = fresh.filter(t => featured.has(t.id));
    const team = pick(difficulty === 0 && easy.length ? easy : fresh);
    const period = difficulty === 0 ? pick(team.strongest)
      : Math.floor(random() * (difficulty === 1 ? periods.length - 1 : periods.length));
    const squad = team.squads[period];
    const slots = squad.players.map((_, i) => i);
    slots.sort((i, j) => squad.players[j].ovr - squad.players[i].ovr);
    const target = kind === 'team' ? null : pick(difficulty === 0 ? slots.slice(0, 2) : slots);
    const answer = target === null ? squad.team : squad.players[target].name;
    const rivals = [];
    for (const other of teams) {
      if (other === team) continue;
      const opponent = other.squads[period];
      const cross = east.has(other.id) !== east.has(team.id);
      const noise = random() * [24, 11, 5][difficulty];
      if (target === null) {
        const distance = Math.abs(other.ratings[period] - team.ratings[period]);
        const rank = noise + (difficulty ? distance : 0) + (difficulty === 2 && cross ? 20 : 0);
        rivals.push({name:opponent.team, rank});
      } else {
        const p = opponent.players[target];
        // Match the exact starting slot and period, excluding the entire franchise roster.
        if (team.rosterIds.has(p.id) || team.rosterNames.has(p.name)) continue;
        const gap = Math.abs(p.ovr - squad.players[target].ovr);
        const rank = noise + (difficulty ? gap : 0) + (difficulty === 2 && cross ? 4 : 0);
        rivals.push({name:p.name, rank});
      }
    }
    const choices = [answer];
    for (const {name} of rivals.sort((a, b) => a.rank - b.rank)) {
      if (!choices.includes(name)) choices.push(name);
      if (choices.length === 4) break;
    }
    if (choices.length !== 4) throw new Error('Not enough distinct NBA answers for ' + squad.team);
    for (let i = choices.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [choices[i], choices[j]] = [choices[j], choices[i]];
    }
    return {squad, choices, correct:choices.indexOf(answer), target};
  }

  function openCard(squad, index) {
    const player = squad.players[index];
    const info = basketProfile(player, squad.id);
    if (!info || PlayerCard.open) return;
    const roleNote = player.positionEvidence.percent + '% of estimated minutes at ' + player.role;
    PlayerCard.show({...info, roleNote}, squad.id, player.season);
  }
  return {draw, openCard};
})();
