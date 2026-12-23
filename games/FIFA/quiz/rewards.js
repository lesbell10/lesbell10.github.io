'use strict';
window.QuizRewards = (() => {
  const slots = [
    ['GK',  'Goalkeeper',           'GK'],
    ['LB',  'Left Back',            'LB'],
    ['LCB', 'Centre Back',          'CB'],
    ['RCB', 'Centre Back',          'CB'],
    ['RB',  'Right Back',           'RB'],
    ['LCM', 'Defensive Midfielder', 'DM'],
    ['RCM', 'Central Midfielder',   'CM'],
    ['LW',  'Left Winger',          'LW'],
    ['AMC', 'Attacking Midfielder', 'AM'],
    ['RW',  'Right Winger',         'RW'],
    ['STC', 'Striker',              'ST']
  ].map(([slot, label, short]) => ({slot, label, short}));

  // Keep each player's best pictured season in each exact role.
  const byRole = new Map();
  for (const [id, name, team, pos, ovr, era, pic, season] of window.ArcadePool) {
    if (!pic) continue;
    if (!byRole.has(pos)) byRole.set(pos, new Map());
    const role = byRole.get(pos);
    const previous = role.get(id);
    if (!previous || ovr > previous.ovr ||
        (ovr === previous.ovr && name.length < previous.name.length)) {
      role.set(id, {id, name, pic, team, pos, ovr, era, season});
    }
  }

  // Each slot has an independent draw. Reloading the screen cannot reroll it.
  function drawRandom(key) {
    let state = 2166136261;
    for (const c of key) state = Math.imul(state ^ c.charCodeAt(0), 16777619);
    return () => {
      state = (state + 0x6d2b79f5) | 0;
      let n = Math.imul(state ^ (state >>> 15), state | 1);
      n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
      return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
    };
  }

  function offer(seed, day, picked, stars) {
    const {slot, short} = slots[day];
    const random = drawRandom(seed + '/' + slot);
    const used = new Set(picked.filter(Boolean).map(p => p.id));
    const pool = [...byRole.get(short).values()].filter(p => !used.has(p.id));

    // Shuffle before a stable sort to give all players tied on rating a chance.
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    pool.sort((a, b) => b.ovr - a.ovr);
    const shortlist = pool.slice(0, [20, 12, 6][stars - 1]);
    return Array.from({length: 3}, () => {
      const index = Math.floor(random() * shortlist.length);
      return {...shortlist.splice(index, 1)[0]};
    });
  }

  return {slots, offer};
})();
