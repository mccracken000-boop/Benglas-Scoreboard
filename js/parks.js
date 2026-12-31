/* Teams, ballparks, and the drawings that dress each board. */
(function (root) {
  // abbr: [city as painted on a hand-operated board, nickname, league, main colour, trim colour]
  const TEAMS = {
    ARI: ['ARIZONA', 'Diamondbacks', 'NL', '#a71930', '#e3d4ad'], ATL: ['ATLANTA', 'Braves', 'NL', '#13274f', '#e0304b'],
    BAL: ['BALTIMORE', 'Orioles', 'AL', '#c43a08', '#111111'], BOS: ['BOSTON', 'Red Sox', 'AL', '#b0232c', '#0c2340'],
    CHC: ['CHICAGO', 'Cubs', 'NL', '#0e3386', '#e0393a'], CWS: ['CHICAGO', 'White Sox', 'AL', '#27251f', '#c4ced4'],
    CIN: ['CINCINNATI', 'Reds', 'NL', '#c6011f', '#111111'], CLE: ['CLEVELAND', 'Guardians', 'AL', '#00385d', '#e50022'],
    COL: ['COLORADO', 'Rockies', 'NL', '#3b2a72', '#c4ced4'], DET: ['DETROIT', 'Tigers', 'AL', '#0c2340', '#fa4616'],
    HOU: ['HOUSTON', 'Astros', 'AL', '#0a2a55', '#eb6e1f'], KC: ['KANSAS CITY', 'Royals', 'AL', '#004687', '#d3b26f'],
    LAA: ['ANAHEIM', 'Angels', 'AL', '#ba0021', '#c4ced4'], LAD: ['LOS ANGELES', 'Dodgers', 'NL', '#005a9c', '#ef3e42'],
    MIA: ['MIAMI', 'Marlins', 'NL', '#00718f', '#ef3340'], MIL: ['MILWAUKEE', 'Brewers', 'NL', '#12284b', '#ffc52f'],
    MIN: ['MINNESOTA', 'Twins', 'AL', '#002b5c', '#d31145'], NYM: ['NEW YORK', 'Mets', 'NL', '#0a3f86', '#ff5910'],
    NYY: ['NEW YORK', 'Yankees', 'AL', '#132448', '#c4ced4'], ATH: ['ATHLETICS', 'Athletics', 'AL', '#003831', '#efb21e'],
    PHI: ['PHILA', 'Phillies', 'NL', '#c81325', '#2d5fae'], PIT: ['PITTSBURGH', 'Pirates', 'NL', '#27251f', '#fdb827'],
    SD: ['SAN DIEGO', 'Padres', 'NL', '#3f3125', '#ffc425'], SF: ['SAN FRAN', 'Giants', 'NL', '#33302a', '#fd5a1e'],
    SEA: ['SEATTLE', 'Mariners', 'AL', '#0c2c56', '#2fa59b'], STL: ['ST. LOUIS', 'Cardinals', 'NL', '#b71c35', '#fedb00'],
    TB: ['TAMPA BAY', 'Rays', 'AL', '#092c5c', '#8fbce6'], TEX: ['TEXAS', 'Rangers', 'AL', '#003278', '#c0111f'],
    TOR: ['TORONTO', 'Blue Jays', 'AL', '#134a8e', '#e8291c'], WSH: ['WASHINGTON', 'Nationals', 'NL', '#ab0003', '#14225a']
  };
  const team = a => {
    const t = TEAMS[a];
    return t ? { abbr: a, city: t[0], nick: t[1], lg: t[2], c1: t[3], c2: t[4] } : { abbr: a, city: a, nick: a, lg: '', c1: '#30363d', c2: '#c4ced4' };
  };

  /* ---------- drawing helpers ---------- */
  const R = (x, y, w, h, f, a = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" ${a}/>`;
  const C = (x, y, r, f, a = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${a}/>`;
  const P = (d, f = 'none', s = '', w = 0, a = '') => `<path d="${d}" fill="${f}" ${s ? `stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"` : ''} ${a}/>`;
  const G = (c, s, a = '') => `<g class="${c}" ${a}>${s}</g>`;
  const at = (x, y, s, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})">${s}</g>`;
  const rep = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
  const seeded = s => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

  const clock = (x, y, r, tz, face = '#f3efe0', ink = '#1b1b1b', rim = '#1b1b1b') =>
    C(x, y, r + r * .12, rim) + C(x, y, r, face) +
    rep(12, i => `<rect x="${x - r * .035}" y="${y - r * .92}" width="${r * .07}" height="${r * (i % 3 ? .12 : .22)}" fill="${ink}" transform="rotate(${i * 30} ${x} ${y})"/>`) +
    `<g data-hand="h" data-tz="${tz}" data-at="${x} ${y}">${R(x - r * .05, y - r * .55, r * .1, r * .6, ink)}</g>` +
    `<g data-hand="m" data-tz="${tz}" data-at="${x} ${y}">${R(x - r * .035, y - r * .82, r * .07, r * .9, ink)}</g>` + C(x, y, r * .08, ink);
  const lights = (x, y, w, rows, cols, pole = '#5b636b') => // floodlight bank
    R(x - 4, y, 8, 170 - y, pole) + R(x - w / 2, y, w, rows * 14 + 6, pole) +
    rep(rows * cols, i => C(x - w / 2 + (w / cols) * (i % cols + .5), y + 10 + 14 * Math.floor(i / cols), 5, '#fffbe2', 'class="lamp"'));
  const flag = (x, y, h, f, txt = '') => R(x, y, 4, h, '#cfd4d8') + P(`M${x + 4} ${y + 2}q15 -6 28 0t28 0v24q-14 6 -28 0t-28 0z`, f) + (txt ? `<text x="${x + 32}" y="${y + 21}" font-size="18" text-anchor="middle" fill="#fff" font-weight="700">${txt}</text>` : '');
  const skyline = (seed, c1, c2, lit = '#ffe9a8', top = 90) => {
    const r = seeded(seed); let s = '';
    for (const [f, h, o] of [[c1, 230, 0], [c2, 150, 1]]) {
      for (let x = -20; x < 1450;) {
        const w = 46 + r() * 62, t = 420 - h * (.45 + r() * .75);
        s += R(x.toFixed(), Math.max(top, t).toFixed(), w.toFixed(), 420, f);
        if (o) for (let k = 0; k < 7; k++) if (r() > .35) s += R((x + 7 + r() * (w - 16)).toFixed(), (t + 14 + r() * 90).toFixed(), 6, 9, lit, 'opacity=".7"');
        x += w + (o ? r() * 18 : 2);
      }
    }
    return s;
  };
  const hills = (y, amp, f, k = 0) => { let d = `M0 420V${y}`; for (let x = 0; x < 1440; x += 240) d += `q60 ${-amp * (1 + ((x / 240 + k) % 3) * .35)} 120 0t120 0`; return P(d + 'V420Z', f); };
  const peaks = (f, snow, pts) => pts.map(([x, y, w]) => P(`M${x - w} 420L${x - w * .35} ${y + (420 - y) * .38}L${x} ${y}L${x + w * .4} ${y + (420 - y) * .42}L${x + w} 420Z`, f) + (snow ? P(`M${x} ${y}L${x - w * .17} ${y + (420 - y) * .19}l${w * .1} -8l${w * .06} 18l${w * .1} -20l${w * .1} 14z`, snow) : '')).join('');
  const palm = (x, y, h, f = '#2c5a3c', t = '#6d5138') => P(`M${x} ${y + h}Q${x + 8} ${y + h / 2} ${x} ${y}`, 'none', t, h * .055) +
    [[-1, .1], [-.8, -.35], [-.3, -.6], [.35, -.6], [.85, -.3], [1, .15]].map(([a, b]) => P(`M${x} ${y}Q${x + a * h * .22} ${y + b * h * .38 - h * .06} ${x + a * h * .38} ${y + b * h * .3 + h * .1}Q${x + a * h * .16} ${y + b * h * .16} ${x} ${y}`, f)).join('');
  const pine = (x, y, h, f = '#1f4a36') => rep(3, i => P(`M${x} ${y + i * h * .22}l${h * (.16 + i * .05)} ${h * .38}h${-h * (.32 + i * .1)}z`, f)) + R(x - 3, y + h * .8, 6, h * .2, '#4c3827');
  const water = (y, f, l) => R(0, y, 1440, 420 - y, f) + rep(24, i => R((i * 197) % 1400, y + 8 + (i * 37) % Math.max(20, 400 - y), 40 + (i % 4) * 16, 3, l, 'opacity=".45"'));
  const brick = (x, y, w, h, f = '#8f4632', m = '#743524') => R(x, y, w, h, f) + rep(Math.floor(h / 12), r => R(x, y + r * 12, w, 1.5, m) + rep(Math.floor(w / 34), c => R(x + c * 34 + (r % 2 ? 17 : 0), y + r * 12, 1.5, 12, m)));
  const windows = (x, y, w, nx, ny, dx, dy, ww, wh, f) => rep(nx * ny, i => R(x + (i % nx) * dx, y + Math.floor(i / nx) * dy, ww, wh, f));
  const truss = (x, y, w, h, f) => P(`M${x} ${y}h${w}M${x} ${y + h}h${w}` + rep(Math.floor(w / h), i => `M${x + i * h} ${y + h}l${h / 2} ${-h}l${h / 2} ${h}`), 'none', f, 5);
  const jets = (xs, h, f = '#dff3fb') => xs.map(x => P(`M${x - 13} 170Q${x - 4} ${170 - h} ${x} ${170 - h}T${x + 13} 170Z`, f, '', 0, 'class="jet" opacity=".9"')).join('');
  const suspension = (y, f, towers, h = 120) => R(0, y, 1440, 9, f) + towers.map((x, i) => { const n = towers[i + 1]; return R(x - 9, y - h, 18, h + 60, f) + (n ? P(`M${x} ${y - h}Q${(x + n) / 2} ${y + h * .75} ${n} ${y - h}`, 'none', f, 6) + rep(9, k => { const u = (k + 1) / 10, cy = (1 - u) ** 2 * (y - h) + 2 * u * (1 - u) * (y + h * .75) + u * u * (y - h); return R(x + (n - x) * u, cy, 2.5, Math.max(0, y - cy), f); }) : ''); }).join('');
  const tiger = `${P('M6 62Q18 30 62 34L150 30Q190 12 214 26L226 14L232 28Q252 34 252 50Q246 62 226 60L212 70L222 100H204L188 76L132 74L118 100H100L104 76L62 74L46 100H28L34 70Q14 74 0 48Q-8 26 10 14Q0 40 14 56Z', '#e98b2c')}${rep(6, i => P(`M${62 + i * 20} 34l6 24l6 -25z`, '#2a1b12'))}${P('M214 28l4 14l6 -14zM206 52l10 4l-8 6z', '#2a1b12')}${C(236, 40, 4, '#d8ff5a', 'class="lamp"')}`;

  /* ---------- the 30 parks ----------
     layout: wrigley | monster | wide | split | band | tall | hex | bulb
     frame:  [frame colour, frame edge, wall colour]   sky: [top, bottom, field colour]
     font:   display face for the board's lettering     oot: painted = hand-hung number plates */
  const PARKS = [
    { id: 'wrigley', team: 'CHC', vs: 'STL', name: 'Wrigley Field', city: 'Chicago', tz: 'America/Chicago', layout: 'wrigley', sky: ['#5fa8dc', '#cfe6f3', '#4f8a3c'], frame: ['#1d4a37', '#123126', '#2f5a2c'],
      note: 'The hand-turned centre field board of 1937: painted league columns, hung number plates, eyelet dials for the batter and the count, a clock on top, and a W or L flag when it ends.',
      top: p => R(596, 8, 8, 60, '#d5d9dc') + R(500, 100, 200, 70, '#1d4a37') + R(500, 100, 200, 6, '#2f6a50') + G('flags', flag(604, 10, 1, '#0e3386')) + clock(600, 122, 42, p.tz, '#1d4a37', '#f5f2e6', '#f5f2e6') + rep(5, i => flag(40 + i * 90, 106 - i * 8, 64 + i * 8, ['#0e3386', '#b71c35', '#c6011f', '#12284b', '#27251f'][i]) + flag(740 + i * 90, 74 + i * 8, 96 - i * 8, ['#33302a', '#005a9c', '#3f3125', '#a71930', '#3b2a72'][i])),
      back: () => rep(9, i => { const x = i * 165 - 15, h = 150 + (i * 53) % 60; return brick(x, 420 - h, 150, h, ['#9a5a44', '#b08465', '#7f4537'][i % 3], '#6b3a2d') + windows(x + 18, 420 - h + 26, 0, 3, 3, 42, 46, 26, 30, '#dfe9ee') + rep(4, k => R(x + 6, 420 - h - 12 - k * 9, 138, 5, '#c9ced2')); }) },
    { id: 'fenway', team: 'BOS', vs: 'NYY', name: 'Fenway Park', city: 'Boston', tz: 'America/New_York', layout: 'monster', sky: ['#7fb4da', '#e3eef2', '#4f8a3c'], frame: ['#2f5d4a', '#23483a', '#2f5d4a'],
      note: 'The left field wall: green steel, white painted lines, number plates hung from behind, round lights for balls, strikes and outs, the AL East standings, and seats on top.',
      top: () => rep(3, r => R(0, 104 + r * 22, 1200, 20, '#28503f') + rep(48, i => R(6 + i * 25, 108 + r * 22, 17, 14, r % 2 ? '#b0232c' : '#97303a'))) + R(0, 164, 1200, 6, '#dfe6e0') + rep(4, i => lights(150 + i * 300, 8, 130, 3, 7)),
      back: () => skyline(7, '#a9c3d2', '#7d99a9', '#e9f2f6', 170) + P('M1030 200l70 -110l70 110z', '#e2442f') + R(1092, 200, 16, 220, '#57646d') },
    { id: 'yankee', team: 'NYY', vs: 'BOS', name: 'Yankee Stadium', city: 'New York', tz: 'America/New_York', layout: 'wide', sky: ['#1b2c55', '#8a7fa6', '#3d7a3a'], frame: ['#e9e7df', '#b9b6aa', '#17305e'], font: 'Oswald',
      note: 'A wide centre field screen in limestone, under the white scalloped frieze that rings the upper deck.',
      top: () => R(0, 26, 1200, 26, '#f7f6f0') + rep(15, i => P(`M${i * 80} 52h80v92h-8Q${i * 80 + 70} 78 ${i * 80 + 40} 78T${i * 80 + 8} 144h-8z`, '#f7f6f0') + C(i * 80 + 40, 64, 6, '#5a6893') + P(`M${i * 80 + 4} 52v84`, 'none', '#c9c7bd', 2)) + R(0, 156, 1200, 14, '#dedcd2'),
      back: () => skyline(21, '#39406d', '#262d55') },
    { id: 'dodger', team: 'LAD', vs: 'SF', name: 'Dodger Stadium', city: 'Los Angeles', tz: 'America/Los_Angeles', layout: 'hex', sky: ['#e58a5c', '#f8d9a0', '#4c8a3e'], frame: ['#dfe9ee', '#7fb2cf', '#12639f'], font: 'Barlow Condensed',
      note: 'The six-sided outfield board, the folded pavilion roof, and palms against the San Gabriel Mountains at sunset.',
      top: () => rep(12, i => P(`M${i * 100} 170l50 -46l50 46z`, i % 2 ? '#e9f2f5' : '#d3e4ec') + P(`M${i * 100} 170l50 -46v46z`, '#b7cfdb')) + palm(70, 40, 130) + palm(140, 66, 104) + palm(1060, 60, 110) + palm(1140, 36, 134),
      back: () => peaks('#b06a63', '', [[200, 190, 360], [620, 150, 420], [1080, 180, 420], [1400, 210, 300]]) + hills(340, 26, '#7a5a4a') + rep(14, i => palm(30 + i * 108, 300 + (i % 3) * 14, 110, '#46573a')) },
    { id: 'oracle', team: 'SF', vs: 'LAD', name: 'Oracle Park', city: 'San Francisco', tz: 'America/Los_Angeles', layout: 'split', sky: ['#6aa7cc', '#dbe7e6', '#4c8a3e'], frame: ['#8c4a35', '#5f3022', '#1f4938'], font: 'Zilla Slab', oot: 'painted',
      note: 'Brick arcade on McCovey Cove, with the giant old four-fingered glove beside the board. A home run sends up a splash.',
      top: () => rep(20, i => R(i * 60, 150, 60, 20, '#8c4a35') + R(i * 60, 146, 34, 10, '#a55c44')) + G('hop', P('M150 170Q120 130 128 88Q118 40 140 34Q158 32 164 74Q160 18 184 16Q204 16 202 72Q208 20 230 24Q250 28 240 82Q262 52 278 64Q290 78 262 118Q250 150 236 170Z', '#9a6233') + P('M164 74q6 28 4 44M202 72q0 26 -4 44M240 82q-6 20 -10 36M150 150q44 -24 84 0', 'none', '#6b3f1d', 5)) + jets([900, 960, 1020], 130) + flag(1130, 30, 130, '#fd5a1e'),
      back: () => hills(280, 40, '#8fa9ae') + suspension(270, '#8b98a0', [180, 620, 1060], 130) + water(320, '#3f7f9f', '#cfe6ee') + rep(5, i => { const x = 160 + i * 270; return P(`M${x} 372l34 -76v76zM${x + 38} 372v-60l24 60z`, '#fff') + P(`M${x - 10} 376h84l-14 14h-56z`, '#8c4a35'); }) },
    { id: 'pnc', team: 'PIT', vs: 'CIN', name: 'PNC Park', city: 'Pittsburgh', tz: 'America/New_York', layout: 'band', sky: ['#2c3c63', '#e9a36c', '#478239'], frame: ['#cdb98f', '#9b8759', '#23482f'], font: 'Barlow Condensed',
      note: 'Yellow limestone, with the gold Clemente Bridge carrying the crowd over the Allegheny from downtown.',
      top: () => R(0, 150, 1200, 20, '#cdb98f') + rep(15, i => R(i * 80 + 20, 156, 40, 14, '#a8935f')) + lights(120, 20, 120, 4, 6, '#2d4a63') + lights(1080, 20, 120, 4, 6, '#2d4a63') + flag(560, 30, 120, '#27251f') + flag(640, 44, 106, '#fdb827'),
      back: () => skyline(12, '#4a5279', '#343b60') + P('M1010 80l24 -50l24 50v340h-48z', '#3d4a72') + suspension(330, '#f2b51d', [260, 720, 1180], 130) + water(374, '#3c5b75', '#f0c79b') },
    { id: 'camden', team: 'BAL', vs: 'TOR', name: 'Oriole Park at Camden Yards', city: 'Baltimore', tz: 'America/New_York', layout: 'band', sky: ['#6fa3cf', '#e9dcc4', '#4b873b'], frame: ['#20352c', '#8f4632', '#1d3f31'], font: 'Zilla Slab',
      note: 'Dark green steel under a round clock with two oriole weathervanes, and the long brick B&O Warehouse behind.',
      top: p => truss(0, 128, 1200, 40, '#20352c') + P('M470 128Q600 20 730 128Z', '#20352c') + clock(600, 84, 40, p.tz) + [380, 820].map((x, i) => R(x - 3, 70, 6, 60, '#1a1a1a') + `<g transform="translate(${x} 58) scale(${i ? -1 : 1} 1)">` + G('hop', P('M-34 8Q-10 -18 14 -10Q22 -20 32 -12L44 -8L32 -2Q24 18 0 16L-40 22Z', '#e2570f') + P('M-30 8Q-8 -8 10 4L-14 12Z', '#111') + P('M14 -10Q22 -20 32 -12L32 -2Q22 2 14 -10Z', '#111')) + '</g>').join(''),
      back: () => skyline(5, '#a9b7c4', '#94a3b1', '#dfe8ee', 130) + brick(-10, 210, 1460, 210, '#96503a', '#7a3c2a') + windows(16, 232, 0, 30, 4, 48, 46, 22, 30, '#38434a') + R(-10, 202, 1460, 10, '#6d3626') },
    { id: 'kauffman', team: 'KC', vs: 'STL', name: 'Kauffman Stadium', city: 'Kansas City', tz: 'America/Chicago', layout: 'tall', sky: ['#12305f', '#5c86b8', '#3f7d39'], frame: ['#d3b26f', '#8d7138', '#0b4a86'], font: 'Barlow Condensed',
      note: 'The upright crown board in right-centre, over the outfield fountains. The jets climb on a home run.',
      top: () => P('M150 170L110 60L290 116L390 26L500 104L600 6L700 104L810 26L910 116L1090 60L1050 170Z', '#d9b765') + P('M150 170L110 60L290 116L390 26L500 104L600 6V170Z', '#e8cb80') + [110, 390, 600, 810, 1090].map((x, i) => C(x, [56, 24, 10, 24, 56][i], 13, '#fff6d8', 'class="lamp"')).join('') + R(150, 144, 900, 26, '#a88740') + rep(14, i => C(182 + i * 64, 157, 8, i % 2 ? '#004687' : '#fff6d8', 'class="lamp"')),
      back: () => hills(300, 30, '#1f4a5c') + R(0, 318, 1440, 102, '#2b6d9b') + rep(40, i => P(`M${i * 37} 420Q${i * 37 + 9} ${270 - (i % 5) * 16} ${i * 37 + 13} ${262 - (i % 5) * 16}T${i * 37 + 26} 420Z`, '#dff1fa', '', 0, 'opacity=".75" class="jet"')) },
    { id: 'rate', team: 'CWS', vs: 'MIN', name: 'Rate Field', city: 'Chicago', tz: 'America/Chicago', layout: 'bulb', sky: ['#0d1018', '#3b3f55', '#35703a'], frame: ['#1a1b1e', '#8f979e', '#1d1f24'], font: 'Doto',
      note: 'The exploding scoreboard: seven lit pinwheels on masts over an amber bulb board. They spin and the fireworks go on a home run.',
      top: () => rep(7, i => { const x = 90 + i * 170, y = i % 2 ? 62 : 74, c = ['#ff4d3d', '#ffd23d', '#4db8ff', '#7be05a', '#ff8a2a', '#e36bff', '#ffd23d'][i]; return R(x - 5, y, 10, 170 - y, '#8f979e') + G('spin', C(x, y, 54, 'transparent') + rep(8, k => `<g transform="rotate(${k * 45} ${x} ${y})">${P(`M${x} ${y}Q${x + 30} ${y - 22} ${x + 6} ${y - 52}Q${x - 6} ${y - 24} ${x} ${y}`, k % 2 ? '#f4f4f4' : c)}</g>`)) + C(x, y, 8, '#fff', 'class="lamp"'); }),
      back: () => skyline(33, '#262a3a', '#191c29') },
    { id: 'citi', team: 'NYM', vs: 'ATL', name: 'Citi Field', city: 'New York', tz: 'America/New_York', layout: 'band', sky: ['#24457c', '#f0a878', '#478239'], frame: ['#7e4334', '#4e281f', '#0a3f86'], font: 'Oswald',
      note: 'Ebbets-style brick arches, with the Home Run Apple waiting in its housing. It rises when a ball leaves the park.',
      top: () => rep(6, i => brick(i * 80, 104, 80, 66) + P(`M${i * 80 + 14} 170v-30a26 26 0 0 1 52 0v30z`, '#2c2220')) + rep(6, i => brick(720 + i * 80, 104, 80, 66) + P(`M${734 + i * 80} 170v-30a26 26 0 0 1 52 0v30z`, '#2c2220')) + G('rise', P('M600 66Q560 40 532 72Q506 108 540 158Q560 186 600 172Q640 186 660 158Q694 108 668 72Q640 40 600 66Z', '#d8202c') + P('M548 78Q528 104 546 140', 'none', '#f28a86', 9) + P('M600 66Q600 42 612 30', 'none', '#5b3a1e', 8) + P('M612 44Q636 18 664 32Q644 58 612 44Z', '#4c9a3f') + `<circle cx="600" cy="118" r="26" fill="#fff"/>` + P('M584 100q12 18 0 36M616 100q-12 18 0 36', 'none', '#d8202c', 3)) + P('M480 132h240v38h-240z', '#0a3f86') + R(480, 128, 240, 8, '#ff5910'),
      back: () => skyline(9, '#6b5f83', '#443f66') + suspension(330, '#2f3157', [140, 700, 1260], 150) },
    { id: 'citizens', team: 'PHI', vs: 'NYM', name: 'Citizens Bank Park', city: 'Philadelphia', tz: 'America/New_York', layout: 'wide', sky: ['#1c2747', '#c97872', '#437e38'], frame: ['#8f4632', '#5d2b1e', '#1d4d34'], font: 'Barlow Condensed',
      note: 'Red brick and steel, with the big lighted bell that swings and rings after every Phillies homer.',
      top: () => R(0, 140, 1200, 30, '#8f4632') + rep(24, i => R(i * 50 + 12, 146, 26, 24, '#5d2b1e')) + truss(300, 112, 600, 28, '#39434c') + R(500, 4, 200, 8, '#39434c') + R(500, 4, 8, 136, '#39434c') + R(692, 4, 8, 136, '#39434c') + G('swing', P('M580 12h40v14h-40z', '#6b4a2b') + P('M566 26Q600 14 634 26Q640 78 666 116H534Q560 78 566 26Z', '#d13b45') + P('M566 26Q600 14 634 26Q640 78 666 116H534Q560 78 566 26Z', 'none', '#ffd9d4', 4, 'class="lamp"') + P('M612 116l-8 -20l8 -14l-6 -16', 'none', '#5c1218', 4) + C(600, 124, 9, '#5c1218')) + flag(120, 40, 100, '#c81325') + flag(1040, 40, 100, '#2d5fae'),
      back: () => skyline(44, '#5b4c69', '#3b3550') + R(700, 96, 40, 330, '#4a4260') + P('M700 96l20 -46l20 46z', '#4a4260') },
    { id: 'busch', team: 'STL', vs: 'CHC', name: 'Busch Stadium', city: 'St. Louis', tz: 'America/Chicago', layout: 'band', sky: ['#4d8ec9', '#f0e2c6', '#4b873b'], frame: ['#7f3427', '#4b1c14', '#1f4d38'], font: 'Zilla Slab', oot: 'painted',
      note: 'Red brick and a rooftop clock, with the Gateway Arch standing over downtown beyond the outfield.',
      top: p => brick(0, 134, 1200, 36, '#8a3c2d', '#6b2a1e') + P('M500 134V96Q600 34 700 96V134Z', '#7f3427') + clock(600, 98, 34, p.tz) + [330, 870].map((x, i) => `<g transform="translate(${x} 104) scale(${i ? -1 : 1} 1)">` + R(-90, 22, 180, 9, '#e8b93c') + G('hop', P('M-46 16Q-30 -30 14 -28L10 -56L34 -26Q46 -22 46 -8L30 0Q22 24 -12 20L-62 34Z', '#c4122f') + P('M46 -12l18 6l-18 6z', '#f2b51d') + P('M-34 10Q-12 -14 10 0Q-6 18 -34 10Z', '#8e0c22')) + '</g>').join(''),
      back: () => skyline(17, '#9fb0c0', '#8395a7', '#e4ecf2', 200) + P('M470 420Q500 20 720 20T970 420', 'none', '#eef3f6', 22) + P('M478 420Q508 30 720 28', 'none', '#b5c2cb', 7) },
    { id: 'coors', team: 'COL', vs: 'ARI', name: 'Coors Field', city: 'Denver', tz: 'America/Denver', layout: 'band', sky: ['#5a6cae', '#f3b98a', '#4b873b'], frame: ['#3c2d5e', '#9d6a4a', '#1f4a36'], font: 'Oswald', oot: 'painted',
      note: 'Pines, boulders and bullpen fountains below the board, with the Front Range turning purple at dusk.',
      top: () => P('M0 170L120 84L210 130L340 40L470 126L600 54L740 128L860 36L980 124L1090 80L1200 170Z', '#5b4791') + P('M340 40l-46 32l24 -4l16 18l22 -20l28 8zM860 36l-44 32l24 -4l16 18l22 -20l28 8zM600 54l-34 22l20 -2l12 14l18 -14l24 6z', '#f4f1fa') + [30, 90, 170, 1030, 1110, 1170].map((x, i) => pine(x, 70 + (i % 3) * 14, 100 - (i % 3) * 14)).join('') + jets([250, 285, 930, 965], 70),
      back: () => peaks('#7f74ae', '#f6eef2', [[160, 130, 330], [520, 80, 380], [900, 110, 360], [1270, 90, 360]]) + hills(350, 34, '#4b4a78') },
    { id: 'comerica', team: 'DET', vs: 'CLE', name: 'Comerica Park', city: 'Detroit', tz: 'America/Detroit', layout: 'band', sky: ['#17294a', '#8f9fb8', '#437e38'], frame: ['#5c3a2a', '#e98b2c', '#1c4534'], font: 'Graduate',
      note: 'Two prowling tigers on top of the left field board. Their eyes light up on a home run.',
      top: () => R(0, 144, 1200, 26, '#5c3a2a') + rep(30, i => R(i * 40 + 8, 150, 24, 14, '#e98b2c')) + G('hop', at(90, 38, tiger, 1.08)) + `<g transform="translate(1110 38) scale(-1.08 1.08)">${G('hop', tiger)}</g>` + R(420, 70, 360, 74, '#0c2340') + `<text x="600" y="124" text-anchor="middle" font-size="50" font-weight="700" fill="#fff" letter-spacing="6">DETROIT</text>`,
      back: () => skyline(28, '#5d6d88', '#3d4c68') },
    { id: 'progressive', team: 'CLE', vs: 'DET', name: 'Progressive Field', city: 'Cleveland', tz: 'America/New_York', layout: 'split', sky: ['#13233f', '#6f86a4', '#437e38'], frame: ['#e6e9ea', '#9aa4ab', '#00385d'], font: 'Barlow Condensed',
      note: 'White steel and the tall upright “toothbrush” light towers that stand over downtown Cleveland.',
      top: () => rep(6, i => { const x = 70 + i * 212; return R(x - 6, 30, 12, 140, '#e6e9ea') + R(x - 24, 0, 48, 104, '#f4f6f6') + rep(21, k => C(x - 14 + (k % 3) * 14, 10 + 14 * Math.floor(k / 3), 5, '#fff3b0', 'class="lamp"')); }) + truss(0, 146, 1200, 22, '#e6e9ea'),
      back: () => skyline(51, '#4a5f7e', '#2f415e') + R(860, 120, 70, 300, '#42567a') + P('M860 120l35 -80l35 80z', '#42567a') },
    { id: 'target', team: 'MIN', vs: 'CWS', name: 'Target Field', city: 'Minneapolis', tz: 'America/Chicago', layout: 'split', sky: ['#5f9ccc', '#e4ecea', '#4b873b'], frame: ['#cfae76', '#a2834d', '#1c4a38'], font: 'Barlow Condensed', oot: 'painted',
      note: 'Gold Kasota limestone and pines, with two ballplayers shaking hands across the river when a Twin goes deep.',
      top: () => R(0, 150, 1200, 20, '#cfae76') + rep(16, i => R(i * 76, 150, 2, 20, '#a2834d')) + [40, 110, 180, 1020, 1090, 1160].map((x, i) => pine(x, 56 + (i % 3) * 16, 98 - (i % 3) * 16)).join('') + P('M430 150Q440 20 600 14T770 150Z', '#f4f1e6') + P('M592 150Q612 110 594 84T606 14', 'none', '#4b93c4', 12) + [[530, 1, '#002b5c'], [670, -1, '#d31145']].map(([x, k, c]) => `<g transform="translate(${x} 66) scale(${k} 1)">` + P('M-22 84L-18 20Q0 8 18 20L20 84Z', '#fff') + P('M-18 36h36M-19 52h38', 'none', c, 3) + G('shake', P('M12 30L66 44', 'none', '#fff', 13) + C(68, 44, 9, '#e9b58c')) + C(0, 0, 18, '#e9b58c') + P('M-19 -4Q-16 -24 4 -22Q18 -20 18 -6H32V0H-19Z', c) + '</g>').join(''),
      back: () => skyline(63, '#a8bccb', '#8ba1b2', '#e9f1f5') },
    { id: 'amfam', team: 'MIL', vs: 'CHC', name: 'American Family Field', city: 'Milwaukee', tz: 'America/Chicago', layout: 'split', sky: ['#5f9fd0', '#e8ecdf', '#4b873b'], frame: ['#7d3a2c', '#ffc52f', '#12284b'], font: 'Barlow Condensed',
      note: 'Brick under the fan-shaped roof, with a yellow slide in left. The mascot rides it on a home run.',
      top: () => P('M0 170Q600 -150 1200 170H1130Q600 -70 70 170Z', '#dfe5e4') + rep(13, i => P(`M600 170L${i * 100} ${170 - 160 * Math.sin(Math.PI * i / 12)}`, 'none', '#b4bfc0', 3)) + brick(0, 146, 1200, 24, '#8a4132', '#6b2f22') + P('M820 40h70v30h-70z', '#12284b') + P('M850 66Q910 72 940 110T1060 140H1130', 'none', '#ffc52f', 24) + P('M850 58Q914 62 946 100T1060 130H1130', 'none', '#ffe493', 5) + G('ride', C(0, 0, 13, '#e9b58c') + P('M-13 -3Q-10 -17 3 -16T13 -4H22V0H-13Z', '#12284b') + P('M-10 10h20l4 18h-28z', '#ffc52f')),
      back: () => hills(310, 34, '#8fae9a') + hills(360, 24, '#5f8a6a', 1) },
    { id: 'gabp', team: 'CIN', vs: 'PIT', name: 'Great American Ball Park', city: 'Cincinnati', tz: 'America/New_York', layout: 'band', sky: ['#2b3a63', '#f0a07a', '#478239'], frame: ['#f0ede4', '#c6011f', '#8d0c1d'], font: 'Graduate',
      note: 'Riverboat stacks in centre field that fire on a home run, by the Ohio River and the Roebling Bridge.',
      top: () => R(0, 146, 1200, 24, '#f0ede4') + rep(40, i => R(i * 30 + 12, 150, 5, 20, '#c9c4b6')) + R(0, 142, 1200, 6, '#c6011f') + [480, 720].map(x => G('jet', P(`M${x - 26} 26Q${x - 34} -20 ${x} -44Q${x + 34} -20 ${x + 26} 26Z`, '#ff9a2e') + P(`M${x - 12} 26Q${x - 12} 0 ${x} -14Q${x + 12} 0 ${x + 12} 26Z`, '#ffe07a')) + R(x - 24, 34, 48, 110, '#1f2226') + P(`M${x - 40} 34l8 -16h64l8 16z`, '#1f2226') + R(x - 24, 74, 48, 10, '#c6011f') + R(x - 24, 100, 48, 5, '#c6011f')).join('') + R(504, 60, 192, 6, '#1f2226') + flag(110, 40, 104, '#c6011f') + flag(1040, 40, 104, '#c6011f'),
      back: () => hills(300, 30, '#5d6387') + suspension(330, '#5a86b8', [320, 1040], 170) + water(372, '#4b5f80', '#f3c1a0') },
    { id: 'daikin', team: 'HOU', vs: 'TEX', name: 'Daikin Park', city: 'Houston', tz: 'America/Chicago', layout: 'wide', sky: ['#1b3a66', '#a9bfd3', '#4b873b'], frame: ['#c9b28a', '#8c7850', '#0a2a55'], font: 'Oswald', oot: 'painted',
      note: 'The train on the arcade wall, hauling its load of oranges. It rolls down the track on a home run.',
      top: () => rep(15, i => P(`M${i * 80} 170V134h80v36h-12v-6a28 22 0 0 0 -56 0v6z`, '#c9b28a')) + R(0, 128, 1200, 7, '#4c4236') + G('run', R(120, 60, 190, 44, '#23262b') + R(120, 34, 66, 70, '#a5311f') + R(132, 44, 40, 26, '#ffe9a8') + R(272, 30, 18, 32, '#23262b') + P('M266 30h30l-5 -11h-20z', '#d9a441') + P('M310 104l26 22h-26z', '#d9a441') + rep(4, k => C(146 + k * 48, 112, 16, '#d9a441') + C(146 + k * 48, 112, 6, '#23262b')) + R(14, 74, 96, 32, '#5b3b24') + rep(9, k => C(24 + k * 9.6, 70 - (k % 3) * 8, 10, '#f28a1c')) + C(34, 114, 12, '#23262b') + C(90, 114, 12, '#23262b') + R(106, 98, 18, 5, '#23262b')),
      back: () => skyline(72, '#7e97b0', '#5a7692') },
    { id: 'angel', team: 'LAA', vs: 'HOU', name: 'Angel Stadium', city: 'Anaheim', tz: 'America/Los_Angeles', layout: 'split', sky: ['#4f86c4', '#f7cfa4', '#4b873b'], frame: ['#ba0021', '#7a0016', '#1d4a36'], font: 'Barlow Condensed',
      note: 'The Big A with its halo, over the rock pile and geyser in left-centre. The halo lights on a win or a homer.',
      top: () => P('M524 170L584 22h32l60 148h-36L600 72L560 170Z', '#ba0021') + P('M548 118h104v18H548z', '#ba0021') + P('M584 22h32l60 148h-14L604 30z', '#8d0018') + `<ellipse cx="600" cy="20" rx="52" ry="11" fill="none" stroke="#f7d774" stroke-width="8" class="lamp"/>` + [[0, 96, 150], [110, 120, 120], [200, 104, 130], [880, 110, 140], [980, 88, 130], [1080, 116, 130]].map(([x, y, w], i) => P(`M${x} 170L${x + w * .2} ${y + 14}L${x + w * .55} ${y}L${x + w * .9} ${y + 22}L${x + w} 170Z`, i % 2 ? '#a08a76' : '#8d7763') + P(`M${x + w * .55} ${y}L${x + w * .9} ${y + 22}L${x + w} 170H${x + w * .6}Z`, '#75614f')).join('') + jets([250, 940, 1070], 110),
      back: () => hills(300, 44, '#b98d8d') + hills(350, 28, '#8d6f74', 1) + rep(9, i => palm(60 + i * 165, 290, 120, '#4a6545')) },
    { id: 'petco', team: 'SD', vs: 'LAD', name: 'Petco Park', city: 'San Diego', tz: 'America/Los_Angeles', layout: 'split', sky: ['#4f9dcf', '#f9e3bd', '#4b873b'], frame: ['#c9ab7c', '#8d7046', '#3f3125'], font: 'Zilla Slab',
      note: 'Sandstone and palms beside the 1909 brick warehouse whose corner serves as the left field foul pole.',
      top: () => brick(20, 10, 320, 160, '#93492f', '#763620') + R(20, 4, 320, 10, '#6b2f1c') + windows(48, 60, 0, 5, 2, 56, 54, 34, 38, '#e8edf0') + `<text x="180" y="46" text-anchor="middle" font-size="25" font-weight="700" fill="#f7ecd4">WESTERN METAL</text>` + R(340, 0, 8, 170, '#ffd21f') + R(348, 150, 852, 20, '#c9ab7c') + palm(980, 36, 134) + palm(1060, 60, 110) + palm(1130, 30, 140),
      back: () => skyline(80, '#b7c6cc', '#9db1ba', '#eef4f6', 190) + water(384, '#3b8db3', '#e6f4f8') },
    { id: 'tmobile', team: 'SEA', vs: 'HOU', name: 'T-Mobile Park', city: 'Seattle', tz: 'America/Los_Angeles', layout: 'split', sky: ['#33597d', '#d6b9a6', '#3f7d3c'], frame: ['#1d4a4d', '#0c2c56', '#12395f'], font: 'Barlow Condensed', oot: 'painted',
      note: 'The sliding steel roof, a hand-operated out-of-town board, and Mount Rainier on a clear evening.',
      top: () => P('M0 170V96Q600 -44 1200 96V170H1150V118Q600 -6 50 118V170Z', '#26585c') + rep(15, i => { const x = 50 + i * 78, u = x / 1200, y = 96 - 280 * u * (1 - u) / 2 * 1; return P(`M${x} ${y + 26}V160`, 'none', '#1d4a4d', 6); }) + R(0, 152, 1200, 18, '#1d4a4d') + R(0, 146, 1200, 6, '#2fa59b'),
      back: () => peaks('#8d93b3', '#fbf3f0', [[980, 70, 440]]) + hills(320, 30, '#4e6a74') + skyline(90, '#54708a', '#36536c', '#ffe9a8', 210) + R(247, 150, 6, 270, '#eaf0f2') + P('M196 150Q250 128 304 150L280 166H220Z', '#eaf0f2') + R(249, 90, 3, 50, '#eaf0f2') },
    { id: 'truist', team: 'ATL', vs: 'NYM', name: 'Truist Park', city: 'Atlanta', tz: 'America/New_York', layout: 'wide', sky: ['#22386b', '#efb38e', '#478239'], frame: ['#7e3b2c', '#4b1f15', '#13274f'], font: 'Oswald',
      note: 'Red brick and a deep steel canopy, next to the lit towers of The Battery.',
      top: () => brick(0, 110, 150, 60) + brick(1050, 110, 150, 60) + P('M100 70H1100L1160 96H40Z', '#2f3943') + P('M40 96H1160V106H40Z', '#e0304b') + truss(150, 110, 900, 34, '#46525d') + R(150, 146, 900, 24, '#7e3b2c') + rep(12, i => C(100 + i * 91, 101, 5, '#fff3c4', 'class="lamp"')) + lights(300, 8, 130, 3, 7) + lights(900, 8, 130, 3, 7),
      back: () => skyline(101, '#6d668c', '#49466e') },
    { id: 'globe', team: 'TEX', vs: 'HOU', name: 'Globe Life Field', city: 'Arlington', tz: 'America/Chicago', layout: 'wide', sky: ['#3f73ad', '#f2d8b2', '#4b873b'], frame: ['#8f4b38', '#5e2c20', '#003278'], font: 'Graduate',
      note: 'Texas brick arches and a lone star beneath the transparent sliding roof.',
      top: () => P('M0 60L1200 20V44L0 84Z', '#e3e9ec') + rep(16, i => P(`M${i * 78} ${82 - i * 2.6}l40 60`, 'none', '#b9c4ca', 4)) + rep(12, i => i > 4 && i < 7 ? '' : brick(i * 100, 112, 100, 58, '#97503b', '#793b2a') + P(`M${i * 100 + 20} 170v-20a30 28 0 0 1 60 0v20z`, '#33211b')) + R(500, 96, 200, 74, '#003278') + G('hop', P('M600 28l15 44h46l-37 28l14 45l-38 -27l-38 27l14 -45l-37 -28h46z', '#fff') + P('M600 28l15 44h46l-61 28zM600 100l38 45l-38 -27z', '#d3dce4')),
      back: () => skyline(110, '#b9b3b0', '#a09a9c', '#f6efe4', 230) + `<g fill="none" stroke="#d9503f" stroke-width="7">${C(1150, 290, 92, 'none')}${rep(6, i => P(`M1150 290L${1150 + 92 * Math.cos(i * 1.047)} ${290 + 92 * Math.sin(i * 1.047)}`, 'none', '#d9503f', 4))}</g>` },
    { id: 'rogers', team: 'TOR', vs: 'BOS', name: 'Rogers Centre', city: 'Toronto', tz: 'America/Toronto', layout: 'wide', sky: ['#16294f', '#7d9cc4', '#3f7f45'], frame: ['#cdd3d7', '#8f999f', '#134a8e'], font: 'Barlow Condensed',
      note: 'The extra-wide outfield screen with hotel windows around it, the white dome, and the CN Tower.',
      top: () => P('M60 170Q600 -120 1140 170Z', '#eef2f4') + rep(6, i => P(`M${150 + i * 180} 170Q${375 + i * 90} ${-10} 600 26`, 'none', '#c1cbd1', 4)) + R(0, 128, 1200, 42, '#cdd3d7') + windows(16, 136, 0, 24, 1, 49, 0, 34, 26, '#ffe9a8'),
      back: () => skyline(121, '#4d6791', '#334b74') + P('M1174 420L1186 150h12L1210 420Z', '#e4eaee') + P('M1160 150q32 -26 64 0l-10 18h-44z', '#f6f8f9') + R(1189, 20, 6, 110, '#e4eaee') },
    { id: 'nats', team: 'WSH', vs: 'PHI', name: 'Nationals Park', city: 'Washington', tz: 'America/New_York', layout: 'wide', sky: ['#5f94c6', '#f5dfdc', '#4b873b'], frame: ['#eceae3', '#b7b4aa', '#14225a'], font: 'Oswald',
      note: 'Pale stone and glass, cherry blossoms over the wall, and the Capitol and Washington Monument in the distance.',
      top: () => R(0, 150, 1200, 20, '#eceae3') + rep(20, i => R(i * 60 + 10, 154, 40, 16, '#c9d6de')) + [90, 220, 980, 1110].map((x, k) => P(`M${x} 170Q${x - 4} 130 ${x + 6} 100`, 'none', '#5a4238', 9) + rep(9, i => C(x - 48 + (i * 37) % 100, 74 + (i * 23) % 48, 25, ['#f7bccb', '#f3a5ba', '#fbd5dd'][(i + k) % 3]))).join('') + flag(560, 30, 120, '#ab0003') + flag(640, 30, 120, '#14225a'),
      back: () => hills(370, 16, '#94ab93') + R(560, 300, 330, 90, '#f4f2ec') + windows(576, 320, 0, 13, 1, 24, 0, 9, 56, '#c5ccd0') + R(668, 256, 114, 48, '#f4f2ec') + P('M672 256Q672 176 725 170T778 256Z', '#fbfaf6') + R(716, 144, 18, 30, '#fbfaf6') + P('M220 400L228 90l12 -26l12 26l8 310z', '#f4f2ec') + P('M240 64l12 26l8 310h-20z', '#dcd9cf') },
    { id: 'chase', team: 'ARI', vs: 'SD', name: 'Chase Field', city: 'Phoenix', tz: 'America/Phoenix', layout: 'band', sky: ['#e07a4e', '#fbdca2', '#4b873b'], frame: ['#5f7a78', '#a71930', '#1f4543'], font: 'Barlow Condensed',
      note: 'Hangar-style roof panels open to a desert sunset, with the outfield pool ready for a splash.',
      top: () => [[0, 0], [1, 60], [2, 110]].map(([i, d]) => P(`M${d} ${30 + i * 34}H${430 - d}V${58 + i * 34}H${d}Z M${770 + d} ${30 + i * 34}H${1200 - d}V${58 + i * 34}H${770 + d}Z`, ['#6d8987', '#5f7a78', '#4f6866'][i])).join('') + R(0, 142, 1200, 28, '#4f6866') + C(600, 110, 58, '#ffe3a0') + R(470, 142, 260, 28, '#38a9c9') + jets([540, 600, 660], 100),
      back: () => P('M80 420V270l30 -40h170l40 46v144zM980 420V230l26 -30h210l34 46v174z', '#b65a45') + P('M280 230l40 46v144h-60zM1216 200l34 46v174h-70z', '#8f4138') + hills(370, 24, '#8d4a3c') + [420, 560, 860, 1330].map(x => P(`M${x} 420V310M${x - 34} 330v22q0 14 34 14M${x + 34} 316v26q0 14 -34 14`, 'none', '#3f6b4c', 16)).join('') },
    { id: 'loandepot', team: 'MIA', vs: 'ATL', name: 'loanDepot park', city: 'Miami', tz: 'America/New_York', layout: 'split', sky: ['#ef7f93', '#ffd9a3', '#4b9a4b'], frame: ['#f4f6f6', '#00a3c4', '#00718f'], font: 'Barlow Condensed',
      note: 'White curves and sea-blue trim under the sliding roof, with a leaping marlin and Biscayne palms.',
      top: () => P('M0 170V132Q300 60 600 110T1200 96V170Z', '#f4f6f6') + P('M0 132Q300 60 600 110T1200 96v14Q900 60 600 124T0 148Z', '#00a3c4') + G('hop', P('M470 116Q520 20 640 26Q690 28 712 50L800 26L720 66Q690 92 640 82Q560 78 516 122L500 156L488 124L452 122Z', '#0b6f96') + P('M712 50Q690 92 640 82Q590 80 540 104Q600 60 712 50Z', '#dff1f5') + P('M584 38Q600 -4 636 2L650 28Z', '#ef3340') + C(694, 50, 5, '#111')) + palm(110, 34, 130, '#2b7a55') + palm(1070, 26, 130, '#2b7a55') + palm(1140, 50, 110, '#2b7a55'),
      back: () => C(1080, 250, 96, '#fff0bd') + skyline(130, '#f3b6a8', '#df9a98', '#fff6dc', 220) + water(376, '#2f9fb8', '#ffe3c0') },
    { id: 'tropicana', team: 'TB', vs: 'NYY', name: 'Tropicana Field', city: 'St. Petersburg', tz: 'America/New_York', layout: 'wide', sky: ['#c9ced1', '#eef0ee', '#4b8f52'], frame: ['#092c5c', '#8fbce6', '#0b3a75'], font: 'Barlow Condensed',
      note: 'Indoors under the tilted white dome, with its ring catwalks overhead and the ray tank beyond right-centre.',
      top: () => rep(4, i => `<ellipse cx="600" cy="${40 + i * 26}" rx="${250 + i * 110}" ry="${14 + i * 8}" fill="none" stroke="#7f8b92" stroke-width="6"/>`) + R(820, 122, 320, 48, '#4db3d9') + [[880, 144], [980, 152], [1070, 142]].map(([x, y]) => G('hop', P(`M${x - 34} ${y}Q${x} ${y - 24} ${x + 34} ${y}Q${x} ${y + 16} ${x - 34} ${y}Z`, '#5f5a4f') + P(`M${x} ${y + 6}q4 14 26 14`, 'none', '#5f5a4f', 3))).join(''),
      back: () => rep(15, i => P(`M720 -260L${i * 110 - 50} 420`, 'none', '#b9c0c4', 4)) + rep(5, i => P(`M0 ${60 + i * 80}Q720 ${-20 + i * 90} 1440 ${60 + i * 80}`, 'none', '#c3cacd', 3)) + R(0, 300, 1440, 120, '#5c7fa6') + rep(144, i => R((i % 48) * 30 + 6, 312 + Math.floor(i / 48) * 32, 18, 14, '#1f4a80')) },
    { id: 'sutter', team: 'ATH', vs: 'SF', name: 'Sutter Health Park', city: 'West Sacramento', tz: 'America/Los_Angeles', layout: 'tall', sky: ['#4f86bd', '#fbd9a0', '#4b873b'], frame: ['#7e4534', '#4c261c', '#1f4a36'], font: 'Barlow Condensed',
      note: 'A small brick river park with one modest board, a grass berm, and the golden Tower Bridge behind.',
      top: () => brick(0, 138, 1200, 32) + R(0, 130, 1200, 10, '#e9e2d0') + lights(140, 16, 150, 3, 7) + lights(1060, 16, 150, 3, 7) + flag(560, 30, 100, '#003831') + flag(640, 30, 100, '#efb21e'),
      back: () => skyline(140, '#c3b7a8', '#a99e95', '#fdf3dc', 230) + rep(2, i => { const x = 480 + i * 400; return P(`M${x - 34} 420V130l14 -24h40l14 24V420h-22V170h-24V420z`, '#e3ab2c') + R(x - 34, 210, 68, 10, '#e3ab2c'); }) + truss(500, 160, 360, 34, '#e3ab2c') + R(0, 346, 1440, 12, '#e3ab2c') + water(384, '#5b8aa3', '#fce8c5') }
  ];

  const api = { TEAMS, team, PARKS };
  if (typeof module !== 'undefined') module.exports = api; else root.Parks = api;
})(typeof self !== 'undefined' ? self : this);
