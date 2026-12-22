// Static stadium layer. All distances below are in CSS pixels.
(() => {
  'use strict';
  const screen = document.getElementById('arena');
  if (!screen) return;
  screen.setAttribute('aria-hidden', 'true');
  const ctx = screen.getContext('2d', { alpha: false });

  function render() {
    const width = screen.clientWidth, height = screen.clientHeight;
    if (!width || !height) return;
    const density = Math.min(window.devicePixelRatio || 1, 2, 3200 / width, 3200 / height);
    screen.width = Math.round(width * density);
    screen.height = Math.round(height * density);
    ctx.setTransform(screen.width / width, 0, 0, screen.height / height, 0, 0);
    let seed = 200708;
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const scale = Math.max(.65, Math.min(height / 900, width / 730));
    const mix = (a, b, t) => a + (b - a) * t;
    const colors = (grad, stops) => {
      for (const [position, color] of stops) grad.addColorStop(position, color);
      return grad;
    };
    function rect(x, y, w, h, color) {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    }
    function bloom(x, y, rx, ry, color) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(rx, ry);
      const wash = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      wash.addColorStop(0, color);
      wash.addColorStop(1, 'transparent');
      rect(-1, -1, 2, 2, wash);
      ctx.restore();
    }
    const edge = x => Math.abs(2 * x / width - 1);
    // The upper bowl curves away while the courtside seats converge into the distance.
    const row = (side, middle) => x => height * mix(middle, side, edge(x) ** 2.25);
    function ribbon(curve, color, thickness) {
      ctx.beginPath();
      for (let i = 0; i <= 240; i++) {
        const x = i * width / 240;
        ctx.lineTo(x, curve(x));
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = thickness;
      ctx.stroke();
    }
    const roof = row(-.026, .107), upper = row(.092, .158);
    const suite = row(.136, .185), fascia = row(.182, .23);
    const lights = row(.209, .282), walk = row(.342, .317);
    const rim = row(.614, .394);

    rect(0, 0, width, height, colors(ctx.createLinearGradient(0, 0, 0, height), [
      [0,'#030714'], [.12,'#0b142e'], [.23,'#272037'], [.34,'#1b1724'],
      [.52,'#0b0b12'], [.74,'#070912'], [1,'#03050b']
    ]));
    ribbon(roof, '#17203a', 9 * scale);
    ribbon(roof, '#283349', 1.2 * scale);
    for (let x = 1; x < width; x += 13 * scale) {
      const y = roof(x);
      ctx.globalAlpha = .22 + rand() * .25;
      bloom(x, y, 11 * scale, 11 * scale, '#ffcf95');
      rect(x, y, 3 * scale, 2.4 * scale, '#fff9e6');
    }
    ctx.globalAlpha = 1;

    // Layer small backlit heads and jerseys, with radial gaps between seating blocks.
    const jerseys = ['#35354d','#171e30','#986d56','#5f4144','#c6aa8c','#5b6182',
      '#3a3343','#344353','#8e6756','#31384d','#825853','#aba2a2','#202338'];
    const flashes = [];
    function spectators(top, bottom, rows, size, illumination) {
      for (let j = 0; j < rows; j++) {
        const t = (j + .5) / rows;
        const spacing = size * (.75 + .48 * t) * scale;
        for (let x = rand() * spacing; x < width; x += spacing * (.86 + .28 * rand())) {
          const aisle = (edge(x) * (6 - .9 * t) + .18) % 1;
          if (aisle < .044 || rand() < .075) continue;
          const y = mix(top(x), bottom(x), t) + (rand() - .5) * spacing;
          const s = spacing * (.52 + .42 * rand());
          ctx.globalAlpha = illumination * (.18 + rand() * .8) * (1 - .34 * t);
          rect(x - s * .47, y, s, s * .93, jerseys[Math.floor(rand() * jerseys.length)]);
          rect(x - s * .25, y - s * .52, s * .51, s * .56, rand() > .5 ? '#d1a189' : '#807176');
          if (rand() < .17) rect(x + s * .34, y - s * .67, s * .17, s, '#d4b69c');
          if (rand() < .0038) flashes.push([x, y]);
        }
      }
      ctx.globalAlpha = 1;
    }
    spectators(x => roof(x) + 9 * scale, upper, 15, 3.3, .29);
    ribbon(upper, '#141534', 12 * scale);
    ribbon(upper, '#52499b', 3.2 * scale);
    ribbon(x => upper(x) + 2 * scale, '#9788ff99', .85 * scale);
    // Suites and aisle entrances under the upper tier.
    for (let x = 0; x < width; x += 22 * scale) {
      const a = upper(x) + 4 * scale, b = suite(x);
      rect(x, a, 20 * scale, b - a, rand() < .3 ? '#161629' : '#201d35');
      rect(x, a + 2 * scale, 18 * scale, 1.3 * scale, rand() > .4 ? '#c9a88377' : '#73678980');
      for (let i = 0; i < 4; i++) rect(x + i * 5 * scale, b - 5 * scale, 3 * scale, 4 * scale, '#090c1c');
    }
    ribbon(suite, '#121021', 6 * scale);
    ribbon(suite, '#a9674377', 1.8 * scale);
    spectators(suite, fascia, 9, 4, .51);
    ribbon(fascia, '#100f1c', 10 * scale);
    ribbon(fascia, '#e47f4455', 2 * scale);
    spectators(x => fascia(x) + 8 * scale, walk, 27, 4.75, .74);
    ribbon(walk, '#11121c', 7 * scale);
    ribbon(x => walk(x) - 3 * scale, '#ac785966', 1.2 * scale);
    spectators(x => walk(x) + 5 * scale, rim, 32, 6.35, .61);
    for (const [x, y] of flashes) {
      bloom(x, y, 6 * scale, 6 * scale, '#94beff92');
      rect(x, y, 1.3 * scale, 1.1 * scale, '#e3edffdd');
    }
    ribbon(rim, '#161825', 11 * scale);
    ribbon(rim, '#9e7c6659', 1.5 * scale);

    // Twin banks of lamps. The second bank recedes into the bowl.
    ctx.globalCompositeOperation = 'lighter';
    for (const direction of [0, 1]) {
      ctx.save();
      if (direction) { ctx.translate(width, 0); ctx.scale(-1, 1); }
      bloom(.06 * width, .105 * height, .37 * width, .062 * height, '#4d2bb965');
      bloom(.095 * width, .215 * height, .44 * width, .21 * height, '#be472a76');
      for (const [start, end, strength] of [[-.01, .125, 1], [.166, .24, .62]]) {
        const middle = (start + end) * width / 2;
        const y = lights(middle);
        const radius = (end - start) * width;
        const unit = scale * strength;
        bloom(middle, y, radius * 1.12, 65 * unit, '#ff711c83');
        bloom(middle, y, radius * 2, 3.2 * unit, '#ffb86682');
        for (let x = start * width; x < end * width; x += 6.7 * unit) {
          const cy = lights(x);
          bloom(x, cy, 13 * unit, 23 * unit, '#ff672323');
          for (const dy of [-3.4, 3.4]) {
            const yy = cy + dy * unit;
            bloom(x, yy, 7.4 * unit, 7.4 * unit, '#ffbd6ea8');
            ctx.fillStyle = '#fff0be';
            ctx.beginPath();
            ctx.arc(x, yy, 1.7 * unit, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        bloom(middle, y, 38 * unit, 130 * unit, '#ff8c3d30');
        bloom(middle, y, 2 * unit, 42 * unit, '#ffdb97ad');
      }
      bloom(.06 * width, .405 * height, .22 * width, .23 * height, '#e88c3a18');
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over';
    rect(0, 0, width, height, colors(ctx.createLinearGradient(0, 0, 0, height), [
      [0, '#01041075'], [.14, '#06081600'], [.245, '#06081600'], [.45, '#05071072'],
      [.655, '#040612d7'], [1, '#03040b']
    ]));
    // Dim patches of reflected amber on the polished floor.
    for (const side of [.17, .83]) {
      bloom(side * width, height * .74, width * .225, height * .32, '#d2743615');
      for (let i = 0; i < 170; i++) {
        const y = (.625 + rand() * .35) * height;
        const x = (side + (rand() - .5) * .14) * width;
        rect(x - 20 * scale, y, rand() * 40 * scale, .6 * scale, '#f1a66109');
      }
    }
  }
  new ResizeObserver(render).observe(screen);
  render();
})();
