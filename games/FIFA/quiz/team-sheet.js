'use strict';
window.QuizPoster = (() => {
  const width = 1440, height = 1800;
  const lime = '#c5fa42', white = '#f6fff8', ink = '#061817';
  // Same order as the 4-2-3-1 prize slots, goalkeeper to striker.
  const spots = [
    [720, 1574],
    [222, 1212], [552, 1285], [888, 1285], [1218, 1212],
    [520, 993], [920, 993],
    [280, 646], [720, 707], [1160, 646],
    [720, 416]
  ];

  async function photo(player, portrait) {
    try {
      const source = await portrait(player.pic);
      // Only draw self-contained raster photos. Remote badges can block PNG export.
      if (!/^data:image\/(?:webp|jpeg|png);base64,/i.test(source)) return null;
      const img = new Image();
      img.src = source;
      await img.decode();
      return img;
    } catch {
      return null;
    }
  }

  async function download({xi, points, stars, portrait, nameOf}) {
    if (xi.length !== spots.length) throw new Error('The XI is incomplete.');
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const c = canvas.getContext('2d');
    const fonts = ['112px Anton', '700 28px Barlow', '800 32px Inter'];
    const [photos] = await Promise.all([
      Promise.all(xi.map(p => photo(p, portrait))),
      Promise.allSettled(fonts.map(font => document.fonts.load(font)))
    ]);

    function gradient(x1,y1,x2,y2,...colors) {
      const g = c.createLinearGradient(x1,y1,x2,y2);
      colors.forEach((color,i) => g.addColorStop(i / (colors.length - 1), color));
      return g;
    }
    function block(x,y,w,h,fill,cut=0) {
      c.beginPath();
      c.moveTo(x+cut,y);
      c.lineTo(x+w,y);
      c.lineTo(x+w,y+h-cut);
      c.lineTo(x+w-cut,y+h);
      c.lineTo(x,y+h);
      c.lineTo(x,y+cut);
      c.closePath();
      c.fillStyle = fill;
      c.fill();
    }
    function text(value,x,y,font,color,maxWidth,align='center') {
      c.textAlign = align;
      c.textBaseline = 'middle';
      c.font = font + ', Arial, sans-serif';
      c.fillStyle = color;
      c.fillText(value,x,y,maxWidth);
    }
    function circle(x,y,r,fill) {
      c.beginPath();
      c.arc(x,y,r,0,Math.PI*2);
      if (fill) { c.fillStyle = fill; c.fill(); }
      else c.stroke();
    }

    // Stadium gradient and the same Lineups10 mark as the game header.
    block(0,0,width,height, gradient(0,0,width,height, '#183e34',ink,'#092a2a',ink));
    c.save();
    c.transform(1,0,-.35,1,0,0);
    [76,35,10].forEach((w,i) => block([766,856,908][i],0,w,260,'#aaffc409'));
    c.restore();
    c.save();
    c.translate(60,36);
    c.scale(1.17,1.17);
    c.fillStyle = lime;
    c.fill(new Path2D('M7 3h5L5 31H0zm9 0h5l-7 28H9zm9 0 17 14-24 14z'));
    c.restore();
    text('Lineups10',121,57,'800 33px Inter',white,181,'left');
    circle(325,56,4,lime);
    text('FOOTBALL QUIZ XI',353,57,'700 31px Barlow',lime,280,'left');
    text('4-2-3-1',1375,56,'700 32px Barlow',white,180,'right');
    c.save();
    c.translate(64,166);
    c.transform(1,0,-.08,1,0,0);
    text('MY DREAM XI',0,0,'118px Anton',white,656,'left');
    c.restore();
    const rating = Math.round(xi.reduce((sum,p) => sum+p.ovr, 0) / xi.length);
    const stats = [[834,rating,'XI RATING'],[1030,stars+' / 33','STARS'],[1256,points.toLocaleString('en-US'),'POINTS']];
    stats.forEach(([x,value,label],i) => {
      if(i) block(i === 1 ? 925 : 1135,109,2,101,'#cef7ec44');
      text(value,x,149,'60px Anton',lime,i===2?205:164);
      text(label,x,206,'700 26px Barlow',white,160);
    });

    // Striped turf with a softly illuminated centre and mirrored goal areas.
    const turf = c.createRadialGradient(660,874,80,720,994,991);
    turf.addColorStop(0,'#207458');
    turf.addColorStop(.6,'#10513f');
    turf.addColorStop(1,'#072f2c');
    block(30,250,1380,1520,turf);
    for(let y=250;y<1770;y+=304) block(30,y,1380,152,'#cfffd308');
    c.lineWidth = 3;
    c.strokeStyle = '#caffd14a';
    c.strokeRect(56,276,1328,1468);
    c.fillStyle = c.strokeStyle;
    c.fillRect(56,1008,1328,3);
    circle(720,1010,186);
    circle(720,1010,9,c.strokeStyle);
    for(const side of [1,-1]) {
      c.save();
      c.translate(720,1010-734*side);
      c.scale(1,side);
      c.strokeRect(-364,0,728,242);
      c.strokeRect(-158,0,316,86);
      c.beginPath();
      c.arc(0,170,130,.59,Math.PI-.59);
      c.stroke();
      for(const corner of [-1,1]) {
        c.save();
        c.scale(corner,1);
        c.beginPath();
        c.arc(-664,0,44,0,Math.PI/2);
        c.stroke();
        block(-666,-2,68,5,lime);
        block(-666,-2,5,68,lime);
        c.restore();
      }
      c.restore();
    }

    function card(player,index) {
      c.save();
      c.translate(...spots[index]);
      const label = nameOf(player);
      const club = window.QuizClubs[player.team];
      const image = photos[index];
      const chrome = gradient(-95,-115,98,81,'#739f91','#fcfff8','#8eb3a7','#e4f2de','#577868');
      c.shadowBlur = 22; c.shadowOffsetY = 12; c.shadowColor = '#001514bd';
      block(-94,-129,188,230,chrome,18);
      c.shadowColor = 'transparent';
      block(-90,-125,180,222,ink,16);
      block(-87,-122,174,216,gradient(-84,-122,84,90,'#296650','#092226'),14);
      c.save();
      c.clip();
      if (image) {
        const scale = Math.max(174/image.width,216/image.height);
        const w = image.width*scale, h = image.height*scale;
        c.drawImage(image,-w/2,-122-(h-216)*.32,w,h);
      } else {
        const initials = label.split(' ').map(s=>s[0]).slice(0,2).join('');
        text(initials,0,-11,'72px Anton',white,101);
      }
      block(-87,30,174,62,gradient(0,30,0,92,'#06181700',ink));
      c.restore();

      // Hang the rating and position off the portrait to keep the face visible.
      block(-133,-110,63,90,ink,10);
      block(-131,-108,59,52,lime,8);
      text(player.ovr,-102,-80,'36px Anton',ink,52);
      text(player.pos,-102,-37,'700 27px Barlow',white,53);
      block(57,31,74,46,ink,8);
      block(63,38,6,30,club.primary);
      block(69,38,6,30,club.secondary);
      text(club.code,101,54,'700 24px Barlow',white,44);

      c.shadowBlur = 12; c.shadowOffsetY = 6; c.shadowColor = '#001514aa';
      block(-144,70,288,59,ink,11);
      c.shadowColor = 'transparent';
      block(-111,126,222,3,lime);
      text(label.toUpperCase(),0,99,'700 34px Barlow',white,260);
      c.restore();
    }
    xi.forEach(card);

    const blob = await new Promise(resolve => canvas.toBlob(resolve,'image/png'));
    if (!blob) throw new Error('Could not create the team image.');
    const link = document.createElement('a');
    link.download = 'Lineups10-My-Dream-XI.png';
    link.href = URL.createObjectURL(blob);
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  return {download};
})();
