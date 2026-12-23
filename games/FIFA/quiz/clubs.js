// Quiz XI club colours and original tournament shields. No external badge requests.
(() => {
  'use strict';
  // Archive name, scoreboard code, shirt, trim, shirt pattern.
  const clubs = [
    ['Manchester City',     'MCI', '6cc6ef', 'ffffff', 'sash'],
    ['Real Madrid',         'RMA', 'faf8f3', 'd3a030', 'slash'],
    ['Paris Saint-Germain', 'PSG', '04326a', 'ed1846', 'panel'],
    ['FC Barcelona',        'BAR', '174ba8', 'b90f46', 'stripes'],
    ['Bayern Munich',       'BAY', 'dc0736', 'ffffff', 'diamonds'],
    ['Chelsea',             'CHE', '0645b3', 'ffffff', 'chevron'],
    ['Inter Milan',         'INT', '125ad9', '0a101c', 'stripes'],
    ['Arsenal',             'ARS', 'df1536', 'fffafa', 'sleeves'],
    ['Juventus',            'JUV', '111621', 'ffffff', 'stripes'],
    ['Liverpool',           'LIV', 'ce112f', 'ffda75', 'chevron'],
    ['AC Milan',            'MIL', 'da1434', '0b0e14', 'stripes'],
    ['Manchester United',   'MUN', 'de112c', 'ffce40', 'bars'],
    ['AS Roma',             'ROM', '92143c', 'ffb230', 'slash'],
    ['SSC Napoli',          'NAP', '159ce4', 'f6fcff', 'sleeves'],
    ['Atletico Madrid',     'ATM', 'cc0e30', 'ffffff', 'stripes'],
    ['Tottenham Hotspur',   'TOT', 'ffffff', '1b2d59', 'bars'],
    ['Lazio',               'LAZ', '88d3f5', 'ffffff', 'chevron'],
    ['Borussia Dortmund',   'BVB', 'ffdd08', '181c25', 'slash'],
    ['FC Porto',            'POR', '004bad', 'ffffff', 'stripes'],
    ['Bayer Leverkusen',    'LEV', 'd71632', '0c1220', 'sash'],
    ['SL Benfica',          'BEN', 'e31931', 'ffffff', 'chevron'],
    ['Valencia',            'VAL', 'ffffff', 'ff821f', 'sash'],
    ['Villarreal',          'VIL', 'ffe410', '1b4a8c', 'chevron'],
    ['AS Monaco',           'MON', 'e11437', 'ffffff', 'halves'],
    ['Ajax Amsterdam',      'AJA', 'f7f7f4', 'd41230', 'panel'],
    ['PSV Eindhoven',       'PSV', 'e10823', 'ffffff', 'sash'],
    ['Sporting CP',         'SCP', '00824e', 'ffffff', 'hoops'],
    ['Marseille',           'MAR', 'ffffff', '00a6df', 'sleeves'],
    ['Sevilla',             'SEV', 'ffffff', 'dc002f', 'slash'],
    ['Newcastle United',    'NEW', 'fafafa', '161b22', 'stripes'],
    ['Aston Villa',         'AVL', '74183a', '89cdee', 'sleeves']
  ];
  const patterns = {
    bars:     'M0 20H96V27H0ZM0 73H96V79H0Z',
    chevron:  'M0 6L48 27 96 6V16L48 37 0 16ZM0 57L48 80 96 57V68L48 91 0 68Z',
    diamonds: 'M26 23L37 9 48 23 37 37ZM48 23L59 9 70 23 59 37ZM37 78L48 64 59 78 48 92Z',
    halves:   'M96 0V110H0V96Z',
    hoops:    'M0 15H96V26H0ZM0 72H96V83H0ZM0 94H96V105H0Z',
    panel:    'M34 0H62V110H34Z',
    sash:     'M0 75L75 0H96V4L0 100Z',
    slash:    'M-10 0H9L106 97V116H99ZM26 0H34L96 62V70Z',
    sleeves:  'M0 0H24V110H0ZM72 0H96V110H72Z',
    stripes:  'M12 0H26V110H12ZM41 0H55V110H41ZM70 0H84V110H70Z'
  };
  function shield(code, shirt, trim, style) {
    const shape = 'M48 3Q70 3 92 11V54Q92 90 48 107Q4 90 4 54V11Q26 3 48 3Z';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 110">
      <defs>
        <clipPath id="cut"><path d="${shape}"/></clipPath>
        <linearGradient id="gloss" x1="0" y1="0" x2=".2" y2="1">
          <stop stop-color="white" stop-opacity=".19"/><stop offset=".4" stop-opacity="0"/><stop offset="1" stop-opacity=".27"/>
        </linearGradient>
      </defs>
      <g clip-path="url(#cut)">
        <path fill="${shirt}" d="M0 0H96V110H0Z"/>
        <path fill="${trim}" d="${patterns[style]}"/>
        <path fill="url(#gloss)" d="M0 0H96V110H0Z"/>
        <path fill="#0b1422" stroke="#fff" stroke-opacity=".65" stroke-width="1.5" d="M0 34Q48 27 96 34V68Q48 63 0 68Z"/>
        <text x="48" y="59" fill="white" font-family="Arial, sans-serif" font-size="29" font-weight="900" text-anchor="middle" textLength="70" lengthAdjust="spacingAndGlyphs">${code}</text>
      </g>
      <path d="${shape}" fill="none" stroke="#0b1422" stroke-width="7" stroke-linejoin="round"/>
      <path d="${shape}" fill="none" stroke="#fff" stroke-width="2.8" stroke-linejoin="round"/>
    </svg>`;
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
  }
  window.QuizClubs = Object.fromEntries(clubs.map(([name, code, shirt, trim, style]) => [
    name, { code, primary: '#' + shirt, secondary: '#' + trim, crest: shield(code, '#' + shirt, '#' + trim, style) }
  ]));
})();
