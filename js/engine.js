/* Baseball scoring engine. Pure functions: apply(state, action) returns a new state. */
(function (root) {
  const POS = ['CF', 'SS', 'RF', '1B', 'DH', 'LF', '3B', 'C', '2B'];
  // Fictional players, used by exhibition games and as a starting point for operators.
  const SURNAMES = ('Abbott Barlow Castellan Delacroix Easley Fontaine Garrity Hollis Ibarra Jessup Kowal Lindqvist Marchetti Navarro ' +
    'Okafor Pruitt Quintero Radcliffe Santoro Tillman Underhill Valdivia Whitlock Yamada Zeller Boudreau Carmody Dunleavy Escobar Farrow').split(' ');

  function rng(seed) { // mulberry32
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const hash = s => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);

  const player = (num, name, pos) => ({ num: String(num), name, pos, ab: 0, h: 0, hr: 0, rbi: 0 });

  function roster(seed) {
    const r = rng(hash(seed));
    const names = SURNAMES.slice(), nums = new Set();
    const pick = () => names.splice(Math.floor(r() * names.length), 1)[0];
    const num = () => { let n; do n = 1 + Math.floor(r() * 58); while (nums.has(n)); nums.add(n); return n; };
    return { lineup: POS.map(p => player(num(), pick(), p)), pitcher: { num: String(num()), name: pick(), pitches: 0 } };
  }

  function side(team, players) {
    return { team, lineup: players.lineup, pitcher: players.pitcher, up: 0, R: 0, H: 0, E: 0 };
  }

  function newGame({ away, home, awayRoster, homeRoster, umps, innings = 9, ghost = true }) {
    return {
      status: 'live', inn: 1, half: 0, regulation: innings, ghost,
      sides: [side(away, awayRoster || roster(away + 'a')), side(home, homeRoster || roster(home + 'h'))],
      line: [[0], []], b: 0, s: 0, o: 0,
      bases: [null, null, null], // lineup index of each runner
      last: 'Play ball!', event: null, seq: 0, speed: null, umps: umps || ['', '', '', '']
    };
  }

  const who = (g, i) => g.sides[g.half].lineup[i];

  function score(g, n, rbi) {
    let counted = 0;
    for (let i = 0; i < n; i++) {
      g.sides[g.half].R++; g.line[g.half][g.inn - 1]++; counted++;
    }
    if (rbi) who(g, g.sides[g.half].up).rbi += counted;
    return counted;
  }
  // On anything but a home run, a walk-off play ends as soon as the winning run is in.
  function cap(g, n) {
    if (g.half !== 1 || g.inn < g.regulation) return n;
    return Math.min(n, Math.max(0, g.sides[0].R - g.sides[1].R + 1));
  }

  function nextBatter(g) {
    const s = g.sides[g.half];
    s.up = (s.up + 1) % s.lineup.length; g.b = g.s = 0;
  }

  function finish(g) {
    g.status = 'final'; g.bases = [null, null, null]; g.b = g.s = 0;
    const [a, h] = g.sides;
    g.last = a.R === h.R ? `Final: tied at ${a.R}` : `Final: ${a.R > h.R ? a.team : h.team} win ${Math.max(a.R, h.R)}\u2013${Math.min(a.R, h.R)}`;
  }

  function endHalf(g) {
    const [a, h] = g.sides;
    g.b = g.s = g.o = 0; g.bases = [null, null, null];
    if (g.half === 0) {
      if (g.inn >= g.regulation && h.R > a.R) { g.line[1][g.inn - 1] = 'X'; return finish(g); }
      g.half = 1;
    } else {
      if (g.inn >= g.regulation && a.R !== h.R) return finish(g);
      g.half = 0; g.inn++;
    }
    g.line[g.half][g.inn - 1] = 0;
    if (g.ghost && g.inn > g.regulation) {
      const s = g.sides[g.half];
      g.bases[1] = (s.up + s.lineup.length - 1) % s.lineup.length;
    }
  }

  function out(g, n = 1) { g.o = Math.min(3, g.o + n); }

  function settle(g) {
    if (g.status !== 'live') return g;
    if (g.half === 1 && g.inn >= g.regulation && g.sides[1].R > g.sides[0].R) { const l = g.last; finish(g); g.last = `${l} ${g.last}`; }
    else if (g.o >= 3) { const l = g.last; endHalf(g); if (g.status === 'final') g.last = `${l} ${g.last}`; }
    return g;
  }

  const runs = n => n ? ` ${n} run${n > 1 ? 's' : ''} score${n > 1 ? '' : 's'}.` : '';

  function hit(g, kind) {
    const s = g.sides[g.half], i = s.up, p = s.lineup[i], [r1, r2, r3] = g.bases;
    p.ab++; p.h++; s.H++;
    const on = v => v !== null;
    let n = 0, word;
    if (kind === '1b') { n = cap(g, on(r3) + on(r2)); g.bases = [i, r1, null]; word = 'singles'; }
    if (kind === '2b') { n = cap(g, on(r3) + on(r2)); g.bases = [null, i, r1]; word = 'doubles'; }
    if (kind === '3b') { n = cap(g, on(r1) + on(r2) + on(r3)); g.bases = [null, null, i]; word = 'triples'; }
    if (kind === 'hr') { n = 1 + on(r1) + on(r2) + on(r3); g.bases = [null, null, null]; p.hr++; word = n === 4 ? 'hits a grand slam!' : 'homers!'; }
    score(g, n, true);
    g.last = `${p.name} ${word}${kind === 'hr' ? '' : '.'}${runs(n)}`;
    if (kind === 'hr') g.event = { type: 'hr', id: g.seq, half: g.half, name: p.name, runs: n };
    nextBatter(g);
  }

  function award(g, word) { // walk or hit by pitch: only forced runners move
    const s = g.sides[g.half], i = s.up, b = g.bases;
    let n = 0;
    if (b[0] !== null) { if (b[1] !== null) { if (b[2] !== null) n = 1; b[2] = b[1]; } b[1] = b[0]; }
    b[0] = i; score(g, n, true);
    g.last = `${s.lineup[i].name} ${word}.${runs(n)}`; nextBatter(g);
  }

  function apply(prev, type, arg) {
    const g = JSON.parse(JSON.stringify(prev));
    g.seq++; g.event = null;
    if (type === 'runs') { // correction; allowed after the final out too
      const s = g.sides[arg.side], row = g.line[arg.side];
      const k = Math.min(g.inn, row.length) - 1;
      if (k < 0 || typeof row[k] !== 'number' || row[k] + arg.by < 0) return prev;
      row[k] += arg.by; s.R += arg.by; g.last = 'Score corrected.'; return g;
    }
    if (type === 'stat') { const s = g.sides[arg.side]; if (s[arg.key] + arg.by < 0) return prev; s[arg.key] += arg.by; return g; }
    if (g.status !== 'live') return prev;
    const s = g.sides[g.half], d = g.sides[1 - g.half], p = s.lineup[s.up];
    const pitch = () => { d.pitcher.pitches++; };
    switch (type) {
      case 'ball': pitch(); if (++g.b === 4) award(g, 'walks'); break;
      case 'strike': pitch(); if (++g.s === 3) { p.ab++; out(g); g.last = `${p.name} strikes out.`; nextBatter(g); } break;
      case 'foul': pitch(); if (g.s < 2) g.s++; break;
      case 'out': pitch(); p.ab++; out(g); g.last = `${p.name} is out${arg ? ' on a ' + arg : ''}.`; nextBatter(g); break;
      case 'dp': {
        if (g.bases[0] === null || g.o > 1) return prev;
        pitch(); p.ab++;
        const n = g.o === 0 && g.bases[2] !== null ? cap(g, 1) : 0;
        g.bases = [null, null, g.o === 0 ? g.bases[1] : null]; out(g, 2); score(g, n, false);
        g.last = `${p.name} grounds into a double play.${runs(n)}`; nextBatter(g); break;
      }
      case 'sf': {
        if (g.bases[2] === null || g.o > 1) return prev;
        pitch(); g.bases[2] = null; out(g); score(g, 1, true);
        g.last = `${p.name} hits a sacrifice fly.${runs(1)}`; nextBatter(g); break;
      }
      case '1b': case '2b': case '3b': case 'hr': pitch(); hit(g, type); break;
      case 'hbp': pitch(); award(g, 'is hit by a pitch'); break;
      case 'error': {
        pitch(); p.ab++; d.E++;
        const [r1, r2, r3] = g.bases, n = r3 !== null ? cap(g, 1) : 0;
        g.bases = [s.up, r1, r2]; score(g, n, false);
        g.last = `${p.name} reaches on an error.${runs(n)}`; nextBatter(g); break;
      }
      case 'base': // toggle a runner; a new runner is the previous batter in the order
        if (g.bases[arg] !== null) g.bases[arg] = null;
        else {
          let i = s.up; do i = (i + s.lineup.length - 1) % s.lineup.length; while (g.bases.includes(i) && i !== s.up);
          g.bases[arg] = i;
        }
        break;
      case 'runnerOut': if (g.bases.every(x => x === null)) return prev;
        for (const i of [2, 1, 0]) if (g.bases[i] !== null) { g.last = `${who(g, g.bases[i]).name} is out on the bases.`; g.bases[i] = null; break; }
        out(g); break;
      case 'nextHalf': endHalf(g); break;
      case 'final': finish(g); break;
      default: throw new Error('Unknown action: ' + type);
    }
    return settle(g);
  }

  const OUTS = ['groundout', 'fly ball', 'pop-up', 'line drive', 'groundout', 'fly ball'];
  function simulate(g, r = Math.random) { // one plausible pitch
    if (g.status !== 'live') return g;
    const x = r();
    let n;
    if (x < .36) n = apply(g, 'ball');
    else if (x < .63) n = apply(g, 'strike');
    else if (x < .81) n = apply(g, 'foul');
    else {
      const y = r();
      if (y < .045) n = apply(g, 'hr');
      else if (y < .052) n = apply(g, '3b');
      else if (y < .12) n = apply(g, '2b');
      else if (y < .33) n = apply(g, '1b');
      else if (y < .35) n = apply(g, 'error');
      else if (y < .45 && g.bases[0] !== null && g.o < 2) n = apply(g, 'dp');
      else if (y < .5 && g.bases[2] !== null && g.o < 2) n = apply(g, 'sf');
      else n = apply(g, 'out', OUTS[Math.floor(r() * OUTS.length)]);
    }
    n.speed = Math.round(80 + r() * 19);
    return n;
  }
  function simulateTo(g, inn, half, r) {
    while (g.status === 'live' && (g.inn < inn || (g.inn === inn && g.half < half))) g = simulate(g, r);
    return g;
  }

  const api = { newGame, apply, simulate, simulateTo, roster, player, rng, hash };
  if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(typeof self !== 'undefined' ? self : this);
