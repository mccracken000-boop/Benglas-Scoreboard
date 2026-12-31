{
  const { PARKS, TEAMS, team } = Parks, B = Boards, E = Engine, esc = B.esc;
  const $ = id => document.getElementById(id), stage = $('stage');
  const DISPLAY = new URLSearchParams(location.search).has('display');
  const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode: run without saving */ } } };
  const saved = store.get('sb.app') || {};
  const localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  let park = PARKS.find(p => p.id === (location.hash.slice(1) || saved.park)) || PARKS[0];
  let mode = ['demo', 'op', 'live'].includes(saved.mode) ? saved.mode : 'demo';
  let demo = null, op = saved.op || null, hist = [], live = { date: localDate(), games: [], pk: null, game: null, standings: [], msg: '' };
  let playing = true, speed = saved.speed || 1500, seen = null, celT = 0, liveT = 0, liveRun = 0, demoT = 0;

  /* ---------- exhibition ---------- */
  function newDemo(p, fresh) {
    const seed = E.hash(p.id) + (fresh ? Date.now() % 1e6 : 0), r = E.rng(seed);
    const umps = [0, 1, 2, 3].map(() => String(2 + Math.floor(r() * 96)));
    const inn = fresh ? 1 : 4 + Math.floor(r() * 4);
    let g = E.simulateTo(E.newGame({ away: p.vs, home: p.team, umps }), inn, 1, r);
    if (!fresh) for (let i = 0; i < 9 && g.status === 'live'; i++) g = E.simulate(g, r);
    g.event = null;
    const others = [];
    for (const lg of ['NL', 'AL']) {
      const pool = Object.keys(TEAMS).filter(a => TEAMS[a][2] === lg && a !== p.vs && a !== p.team).sort((a, b) => E.hash(a + p.id) - E.hash(b + p.id));
      for (let i = 0; i < 6 && pool[i * 2 + 1]; i++) others.push(E.simulateTo(E.newGame({ away: pool[i * 2], home: pool[i * 2 + 1] }), 2 + Math.floor(r() * 9), Math.floor(r() * 2), r));
    }
    const standings = ['NYY', 'TOR', 'BOS', 'BAL', 'TB'].map((t, i) => ({ team: t, w: 58 - i * 3, l: 41 + i * 3, gb: i ? i * 3 : '-' }));
    demo = { park: p.id, g, others, standings };
  }
  function demoTick() {
    clearTimeout(demoT);
    if (mode !== 'demo' || !playing || DISPLAY) return;
    let wait = speed;
    if (demo.g.event) wait = 5500; else if (demo.g.status === 'final') wait = 9000;
    demoT = setTimeout(() => { if (!document.hidden) pitch(); demoTick(); }, wait);
  }
  function pitch() {
    if (demo.g.status === 'final') newDemo(park, true); else demo.g = E.simulate(demo.g);
    demo.others = demo.others.map(o => (Math.random() < .5 ? E.simulate(o) : o));
    draw();
  }

  /* ---------- operator ---------- */
  const trim = g => ({ status: g.status, inn: g.inn, half: g.half, line: g.line, start: g.start, sides: g.sides.map(s => ({ team: s.team, R: s.R, H: s.H, E: s.E, pitcher: { num: s.pitcher.num } })) });
  function startOp(away, home, ar, hr) { hist = []; op = E.newGame({ away, home, awayRoster: ar, homeRoster: hr, ghost: $('ghost').checked, innings: +$('innings').value }); save(); draw(); }
  function act(type, arg) {
    const n = E.apply(op, type, arg);
    if (n === op) return say(type === 'dp' ? 'A double play needs a runner on first and fewer than two outs.' : type === 'sf' ? 'A sacrifice fly needs a runner on third and fewer than two outs.' : op.status === 'final' ? 'The game is final. Undo it or start a new one.' : type === 'runs' ? 'That side has no runs to change in this inning.' : 'That does not apply right now.');
    hist.push(op); if (hist.length > 300) hist.shift();
    op = n; say(''); save(); draw();
  }
  function undo() { if (!hist.length) return say('Nothing to undo.'); op = hist.pop(); op.event = null; say('Undone.'); save(); draw(); }
  const say = t => { $('opmsg').textContent = t; };
  const KNOWN = new Set(['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH', 'OF', 'IF', 'UT', 'PH', 'PR']);
  function parseRoster(text, pit, key) {
    const ps = text.split('\n').map(l => l.trim()).filter(Boolean).slice(0, 12).map(l => {
      const w = l.split(/\s+/), num = /^\d{1,2}$/.test(w[0]) ? w.shift() : '';
      const pos = w.length > 1 && KNOWN.has(w[w.length - 1].toUpperCase()) ? w.pop().toUpperCase() : '';
      return E.player(num, w.join(' ').slice(0, 18) || 'Player', pos);
    });
    const base = E.roster(key), m = pit.trim().match(/^(\d{1,2})?\s*(.*)$/);
    return { lineup: ps.length ? ps : base.lineup, pitcher: pit.trim() ? { num: m[1] || '', name: m[2].slice(0, 18), pitches: 0 } : base.pitcher };
  }
  function fillSetup() {
    op.sides.forEach((s, k) => {
      const n = k ? 'home' : 'away';
      $(n + 'Team').value = s.team; $(n + 'Pit').value = `${s.pitcher.num} ${s.pitcher.name}`.trim();
      $(n + 'Lineup').value = s.lineup.map(p => `${p.num} ${p.name} ${p.pos}`.trim()).join('\n');
    });
  }
  const teamKey = v => { const t = v.trim(), u = t.toUpperCase(); return TEAMS[u] ? u : Object.keys(TEAMS).find(a => TEAMS[a][1].toUpperCase() === u) || t.slice(0, 12) || 'Team'; };

  /* ---------- live ---------- */
  const failed = e => window.top !== window ? 'Live scores are blocked inside this preview page. Run the app from its own folder or website to use them.' : `Could not reach MLB (${e.name === 'AbortError' ? 'timed out' : e.message}). Trying again shortly.`;
  async function loadLive() {
    clearTimeout(liveT); const run = ++liveRun; let wait = 30000;
    if (mode !== 'live' || DISPLAY) return;
    if (!document.hidden) try {
      const date = live.date, games = await Live.schedule(date);
      if (run !== liveRun) return;
      live.games = games;
      live.msg = games.length ? '' : 'No games on this date.';
      if (!games.some(g => String(g.pk) === String(live.pk))) { live.pk = null; live.game = null; }
      if (!live.pk && games.length) { const pick = games.find(g => g.status === 'live') || games[0]; follow(pick.pk); return; }
      if (live.pk) {
        const [g, st] = await Promise.all([Live.game(live.pk), park.layout === 'monster' ? Live.standings(date).catch(() => live.standings) : live.standings]);
        if (run !== liveRun) return;
        live.game = g; live.standings = st;
        if (g.status === 'live') wait = 10000;
      }
    } catch (e) { if (run !== liveRun) return; live.msg = failed(e); }
    drawLive(); draw();
    liveT = setTimeout(loadLive, wait);
  }
  function follow(pk) {
    live.pk = pk; live.game = null; seen = null;
    const g = live.games.find(x => String(x.pk) === String(pk)), p = g && PARKS.find(x => x.team === g.sides[1].team);
    if (p) setPark(p, true);
    loadLive();
  }
  function drawLive() {
    $('livemsg').textContent = live.msg; $('date').value = live.date;
    $('games').innerHTML = live.games.map(g => `<button type="button" data-pk="${esc(g.pk)}" aria-pressed="${String(g.pk) === String(live.pk)}"><b>${esc(g.sides[0].team)} ${g.status === 'pre' ? '' : g.sides[0].R}</b><b>${esc(g.sides[1].team)} ${g.status === 'pre' ? '' : g.sides[1].R}</b><span>${esc(B.when(g))}</span></button>`).join('');
  }

  /* ---------- drawing ---------- */
  function view() {
    if (DISPLAY) return store.get('sb.view');
    if (mode === 'op') return { key: 'op', g: op, others: demo.others, standings: demo.standings };
    if (mode === 'live' && live.game) return { key: 'live' + live.pk, g: live.game, others: live.games.filter(g => String(g.pk) !== String(live.pk)), standings: live.standings };
    return { key: 'demo' + park.id, g: demo.g, others: demo.others, standings: demo.standings };
  }
  function dress() { // everything that depends on the park alone
    const [s1, s2, field] = park.sky, [f, edge, wall] = park.frame;
    stage.dataset.layout = park.layout; stage.dataset.park = park.id;
    for (const [k, v] of Object.entries({ s1, s2, field, f, edge, wall, disp: `"${park.font || 'Barlow Condensed'}"` })) document.documentElement.style.setProperty('--' + k, v);
    $('back').innerHTML = `<svg viewBox="0 0 1440 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${park.back(park)}</svg>`;
    $('top').innerHTML = `<svg viewBox="0 0 1200 170" aria-hidden="true">${park.top(park)}</svg>`;
    $('parkname').textContent = park.name; $('parkcity').textContent = park.city; $('note').textContent = park.note;
    $('park').value = park.id;
    document.title = 'Ballpark scoreboard';
    document.querySelectorAll('#parks a').forEach(a => a.toggleAttribute('aria-current', a.hash === '#' + park.id));
    hands();
  }
  function hands() {
    document.querySelectorAll('[data-hand]').forEach(h => {
      const [H, M] = new Intl.DateTimeFormat('en-GB', { timeZone: h.dataset.tz, hour: '2-digit', minute: '2-digit', hour12: false }).format().split(':').map(Number);
      h.setAttribute('transform', `rotate(${h.dataset.hand === 'h' ? (H % 12) * 30 + M / 2 : M * 6} ${h.dataset.at})`);
    });
  }
  function draw() {
    const v = view();
    if (!v || !v.g) return;
    if (DISPLAY && v.park !== park.id) { park = PARKS.find(p => p.id === v.park) || park; dress(); }
    const g = v.g;
    $('board').innerHTML = B.board(g, v.others, v.standings, park);
    $('strip').innerHTML = B.strip(g, v.others, park);
    $('oot').innerHTML = B.outOfTown(v.others, park);
    if (park.id === 'wrigley') { // win and loss flags after the last out
      const f = document.querySelector('.flags'), [a, h] = g.sides, cubs = a.team === 'CHC' ? a : h, x = cubs === a ? h : a;
      const w = g.status === 'final' && cubs.team === 'CHC' && cubs.R !== x.R ? (cubs.R > x.R ? 'W' : 'L') : '';
      f.innerHTML = w ? `<rect x="604" y="8" width="76" height="50" fill="${w === 'W' ? '#fff' : '#0e3386'}" stroke="#cfd4d8"/><text x="642" y="50" text-anchor="middle" font-size="48" font-weight="700" fill="${w === 'W' ? '#0e3386' : '#fff'}">${w}</text>` : '';
    }
    const ev = g.event && v.key + ':' + g.event.id;
    if (ev && seen && seen.key === v.key && ev !== seen.ev) celebrate(g.event.name, g.event.runs, g.event.half === 1);
    if (!seen || seen.key !== v.key || ev) seen = { key: v.key, ev: ev || null };
    if (mode === 'op' && !DISPLAY) opState();
    if (!DISPLAY) store.set('sb.view', { key: v.key, park: park.id, g, others: v.others.map(trim), standings: v.standings });
    if (DISPLAY) fit();
  }
  function celebrate(name, runs, home) {
    clearTimeout(celT); stage.classList.remove('cel', 'hr'); void stage.offsetWidth;
    $('banner').innerHTML = `<strong>${runs === 4 ? 'Grand slam' : 'Home run'}</strong><span>${esc(name)}</span>`;
    stage.classList.add('hr'); if (home) stage.classList.add('cel');
    celT = setTimeout(() => stage.classList.remove('cel', 'hr'), 5200);
  }
  function fit() { // the display window fills the screen without scrolling
    const rig = $('rig'); let w = innerWidth * .97; rig.style.width = w + 'px';
    for (let i = 0; i < 6; i++) { const h = rig.offsetHeight + innerHeight * .03; if (h <= innerHeight) break; w *= Math.max(.7, innerHeight / h * .995); rig.style.width = w + 'px'; }
  }
  function opState() {
    [0, 1, 2].forEach(i => { const b = $('b' + i), on = op.bases[i] !== null; b.setAttribute('aria-pressed', on); b.querySelector('span').textContent = on ? op.sides[op.half].lineup[op.bases[i]].name : 'Empty'; });
    $('opnow').textContent = op.status === 'final' ? op.last : `${op.half ? 'Bottom' : 'Top'} ${op.inn}, ${op.b}-${op.s}, ${op.o} out. ${team(op.sides[0].team).abbr} ${op.sides[0].R}, ${team(op.sides[1].team).abbr} ${op.sides[1].R}.`;
    ['la', 'lh'].forEach((id, k) => { $(id).textContent = team(op.sides[k].team).abbr; });
    $('undo').disabled = !hist.length;
  }

  function save() { store.set('sb.app', { park: park.id, mode, op, speed }); }
  function setPark(p, quiet) {
    park = p; if (!demo || demo.park !== p.id) newDemo(p); seen = null;
    clearTimeout(celT); stage.classList.remove('cel', 'hr');
    if (location.hash !== '#' + p.id) history.replaceState(null, '', '#' + p.id);
    dress(); save(); if (!quiet) { draw(); demoTick(); if (mode === 'live') loadLive(); }
  }
  function setMode(m) {
    mode = m; seen = null; liveRun++; clearTimeout(liveT);
    document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === m));
    document.querySelectorAll('[data-panel]').forEach(s => { s.hidden = s.dataset.panel !== m; });
    if (m === 'op') { if (!op) op = E.newGame({ away: park.vs, home: park.team }); fillSetup(); }
    if (m === 'live') { live.msg = 'Loading games\u2026'; drawLive(); loadLive(); }
    save(); draw(); demoTick();
  }

  /* ---------- wiring ---------- */
  if (DISPLAY) {
    document.body.classList.add('display');
    const v = view(); if (v) park = PARKS.find(p => p.id === v.park) || park; else newDemo(park);
    dress(); draw();
    addEventListener('storage', e => { if (e.key === 'sb.view') draw(); });
    addEventListener('resize', fit); document.fonts && document.fonts.ready.then(fit);
  } else {
    const sorted = PARKS.slice().sort((a, b) => a.name.localeCompare(b.name));
    $('park').innerHTML = sorted.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
    $('teams').innerHTML = Object.keys(TEAMS).map(a => `<option value="${esc(TEAMS[a][1])}">`).join('');
    $('parks').innerHTML = PARKS.map(p => `<a href="#${p.id}"><svg viewBox="0 0 1200 460" aria-hidden="true" style="background:linear-gradient(${p.sky[0]},${p.sky[1]})"><g transform="translate(-120 40)">${p.back(p)}</g><rect y="400" width="1200" height="60" fill="${p.frame[2]}"/><g transform="translate(240 70) scale(.6)">${p.top(p).replace(/data-\w+="[^"]*"/g, '')}</g><rect x="${p.layout === 'tall' ? 330 : 240}" y="172" width="${p.layout === 'tall' ? 540 : 720}" height="232" fill="${p.frame[0]}"/>${p.layout === 'wrigley' || p.layout === 'monster' ? '' : `<rect x="${p.layout === 'tall' ? 344 : 254}" y="186" width="${p.layout === 'tall' ? 512 : 692}" height="204" fill="#0b0e12"/>`}</svg><b>${esc(p.name)}</b><span>${esc(team(p.team).nick)}</span></a>`).join('');
    $('park').onchange = e => setPark(PARKS.find(p => p.id === e.target.value));
    const step = d => setPark(sorted[(sorted.indexOf(park) + d + sorted.length) % sorted.length]);
    $('prev').onclick = () => step(-1); $('next').onclick = () => step(1);
    addEventListener('hashchange', () => { const p = PARKS.find(x => x.id === location.hash.slice(1)); if (p && p !== park) setPark(p); });
    $('parks').onclick = e => { const a = e.target.closest('a'); if (!a) return; e.preventDefault(); setPark(PARKS.find(p => p.id === a.hash.slice(1))); stage.scrollIntoView({ block: 'start' }); };
    document.querySelectorAll('[data-mode]').forEach(b => { b.onclick = () => setMode(b.dataset.mode); });
    $('show').onclick = () => { const s = view().g.sides[1]; celebrate((s.lineup[3] || { name: team(s.team).nick }).name, 1, true); stage.scrollIntoView({ block: 'start' }); };
    const full = $('full'); full.hidden = !document.documentElement.requestFullscreen;
    full.onclick = () => (document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen()).catch(() => { full.textContent = 'Full screen unavailable'; });
    $('second').hidden = window.top !== window;
    $('play').onclick = () => { playing = !playing; $('play').textContent = playing ? 'Pause' : 'Play'; demoTick(); };
    $('one').onclick = () => { pitch(); demoTick(); };
    $('again').onclick = () => { newDemo(park, true); seen = null; draw(); demoTick(); };
    $('speed').value = speed; $('speed').onchange = e => { speed = +e.target.value; save(); demoTick(); };
    $('ops').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.id === 'undo') return undo();
      const [t, x, y] = b.dataset.a.split(' ');
      if (t === 'base') act('base', +x); else if (t === 'runs') act('runs', { side: +x, by: +y }); else if (t === 'H' || t === 'E') act('stat', { side: +x, key: t, by: +y }); else act(t);
    };
    const KEYS = { b: 'ball', s: 'strike', f: 'foul', o: 'out', d: 'dp', y: 'sf', 1: '1b', 2: '2b', 3: '3b', 4: 'hr', h: 'hbp', e: 'error' };
    addEventListener('keydown', e => {
      if (mode !== 'op' || e.ctrlKey || e.metaKey || e.altKey || e.repeat || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      const k = e.key.toLowerCase();
      if (k === 'u') undo(); else if (Object.hasOwn(KEYS, k)) act(KEYS[k]);
    });
    $('setup').onsubmit = e => {
      e.preventDefault();
      const a = teamKey($('awayTeam').value), h = teamKey($('homeTeam').value);
      startOp(a, h, parseRoster($('awayLineup').value, $('awayPit').value, a + 'a'), parseRoster($('homeLineup').value, $('homePit').value, h + 'h'));
      fillSetup(); $('setupbox').open = false; say('New game started.');
    };
    $('names').onclick = () => { // keep the score, change only the people
      const g = JSON.parse(JSON.stringify(op));
      ['away', 'home'].forEach((n, k) => {
        const s = g.sides[k], r = parseRoster($(n + 'Lineup').value, $(n + 'Pit').value, s.team);
        s.team = teamKey($(n + 'Team').value);
        if (r.lineup.length === s.lineup.length) r.lineup.forEach((p, i) => Object.assign(s.lineup[i], { num: p.num, name: p.name, pos: p.pos }));
        if (s.pitcher.name !== r.pitcher.name || s.pitcher.num !== r.pitcher.num) s.pitcher = r.pitcher;
      });
      hist.push(op); op = g; op.event = null; save(); draw(); say('Names updated.'); $('setupbox').open = false;
    };
    $('games').onclick = e => { const b = e.target.closest('button'); if (b) follow(b.dataset.pk); };
    const setDate = d => { live.date = d; live.pk = null; live.game = null; live.games = []; live.msg = 'Loading games\u2026'; drawLive(); draw(); loadLive(); };
    $('date').onchange = e => e.target.value && setDate(e.target.value);
    $('recent').onclick = async () => { $('livemsg').textContent = 'Looking for the last game day\u2026'; try { const d = await Live.lastGameDay(localDate()); if (d) setDate(d); else $('livemsg').textContent = 'No recent games found.'; } catch (e) { $('livemsg').textContent = failed(e); } };
    addEventListener('visibilitychange', () => { if (!document.hidden && mode === 'live') loadLive(); });
    newDemo(park); dress(); setMode(mode);
  }
  setInterval(hands, 15000);
}
