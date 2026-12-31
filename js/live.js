/* Adapter for MLB's public Stats API. Converts its JSON to the same shape the engine produces. */
(function (root) {
  const BASE = 'https://statsapi.mlb.com/api/';
  const IDS = { 108: 'LAA', 109: 'ARI', 110: 'BAL', 111: 'BOS', 112: 'CHC', 113: 'CIN', 114: 'CLE', 115: 'COL', 116: 'DET', 117: 'HOU', 118: 'KC', 119: 'LAD', 120: 'WSH', 121: 'NYM', 133: 'ATH', 134: 'PIT', 135: 'SD', 136: 'SEA', 137: 'SF', 138: 'STL', 139: 'TB', 140: 'TEX', 141: 'TOR', 142: 'MIN', 143: 'PHI', 144: 'ATL', 145: 'CWS', 146: 'MIA', 147: 'NYY', 158: 'MIL' };
  const TYPES = 'R,F,D,L,W,S,A';

  async function get(path) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 12000);
    try {
      const r = await fetch(BASE + path, { signal: c.signal });
      if (!r.ok) throw new Error('MLB returned ' + r.status);
      return await r.json();
    } finally { clearTimeout(t); }
  }
  const abbr = t => IDS[t.id] || t.abbreviation || t.name;
  const STATUS = { Live: 'live', Final: 'final', Preview: 'pre' };

  function lines(ls, status) {
    const inns = (ls && ls.innings) || [];
    const out = ['away', 'home'].map(k => inns.map(i => (i[k] && typeof i[k].runs === 'number' ? i[k].runs : null)));
    if (status === 'final' && inns.length && out[1][inns.length - 1] === null) out[1][inns.length - 1] = 'X';
    return out;
  }

  function summary(g) { // a schedule entry
    const ls = g.linescore || {}, status = STATUS[g.status.abstractGameState] || 'pre';
    return {
      pk: g.gamePk, status, detail: g.status.detailedState, start: g.gameDate, venue: g.venue && g.venue.name,
      inn: ls.currentInning || 1, half: ls.isTopInning === false ? 1 : 0, line: lines(ls, status),
      sides: ['away', 'home'].map(k => {
        const t = g.teams[k], x = (ls.teams && ls.teams[k]) || {};
        return { team: abbr(t.team), R: x.runs ?? t.score ?? 0, H: x.hits ?? 0, E: x.errors ?? 0, pitcher: { num: '' } };
      })
    };
  }

  function fromFeed(feed) {
    const gd = feed.gameData, ld = feed.liveData, ls = ld.linescore || {}, box = ld.boxscore || { teams: {} };
    const status = STATUS[gd.status.abstractGameState] || 'pre';
    const half = ls.isTopInning === false ? 1 : 0, off = ls.offense || {}, def = ls.defense || {};
    const sides = ['away', 'home'].map((k, n) => {
      const t = box.teams[k] || {}, ps = t.players || {}, tot = (ls.teams && ls.teams[k]) || {};
      const lineup = (t.battingOrder || []).map(id => {
        const p = ps['ID' + id] || {}, b = (p.stats && p.stats.batting) || {};
        return { id, num: p.jerseyNumber || '', name: last(p.person), pos: (p.position && p.position.abbreviation) || '', ab: b.atBats || 0, h: b.hits || 0, hr: b.homeRuns || 0, rbi: b.rbi || 0 };
      });
      const probable = gd.probablePitchers && gd.probablePitchers[k];
      const used = t.pitchers || [];
      const pid = (status === 'live' && n !== half && def.pitcher && def.pitcher.id) || used[used.length - 1] || (probable && probable.id);
      const pp = ps['ID' + pid] || {}, ps2 = (pp.stats && pp.stats.pitching) || {};
      const up = off.batter ? lineup.findIndex(x => x.id === off.batter.id) : -1;
      return {
        team: abbr(gd.teams[k]), lineup, up: n === half ? up : -1,
        pitcher: { num: pp.jerseyNumber || '', name: last(pp.person || probable), pitches: ps2.numberOfPitches ?? ps2.pitchesThrown ?? 0 },
        R: tot.runs || 0, H: tot.hits || 0, E: tot.errors || 0
      };
    });
    const plays = ld.plays || {}, all = plays.allPlays || [], cur = plays.currentPlay;
    const done = all.filter(p => p.result && p.result.description), lp = done[done.length - 1];
    const pitches = ((cur && cur.playEvents) || []).filter(e => e.pitchData && e.pitchData.startSpeed);
    const hr = lp && lp.result.eventType === 'home_run';
    const w = gd.weather || {}, on = status === 'live';
    return {
      status, detail: gd.status.detailedState, start: gd.datetime && gd.datetime.dateTime, venue: gd.venue && gd.venue.name,
      inn: ls.currentInning || 1, half, sides, line: lines(ls, status),
      b: (on && ls.balls) || 0, s: (on && ls.strikes) || 0, o: (on && ls.outs) || 0, // MLB keeps the last count after the final out
      bases: ['first', 'second', 'third'].map(k => (on && off[k] ? last(off[k]) : null)),
      last: lp ? lp.result.description : gd.status.detailedState,
      event: hr ? { type: 'hr', id: 'p' + (lp.about ? lp.about.atBatIndex : done.length), half: lp.about && lp.about.isTopInning === false ? 1 : 0, name: last(lp.matchup && lp.matchup.batter), runs: lp.result.rbi || 1 } : null,
      speed: pitches.length ? Math.round(pitches[pitches.length - 1].pitchData.startSpeed) : null,
      umps: ['', '', '', ''], weather: w.temp ? `${w.temp}\u00b0 ${w.condition || ''}`.trim() : ''
    };
  }
  function last(p) { // "Fernando Tatis Jr." -> "Tatis Jr."
    if (!p || !p.fullName) return '';
    if (p.lastName) return p.lastName;
    const w = p.fullName.split(' ');
    return w.length > 1 ? w.slice(1).join(' ') : w[0];
  }

  async function schedule(date) {
    const j = await get(`v1/schedule?sportId=1&date=${date}&hydrate=linescore,team`);
    return ((j.dates && j.dates[0] && j.dates[0].games) || []).map(summary);
  }
  async function lastGameDay(before) { // newest date with a finished game in the past 200 days
    const d = new Date(before + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 200);
    const j = await get(`v1/schedule?sportId=1&startDate=${d.toISOString().slice(0, 10)}&endDate=${before}&gameTypes=${TYPES}&fields=dates,date,games,gamePk,status,abstractGameState`);
    const ds = (j.dates || []).filter(x => (x.games || []).some(g => g.status.abstractGameState === 'Final'));
    return ds.length ? ds[ds.length - 1].date : null;
  }
  const game = async pk => fromFeed(await get(`v1.1/game/${encodeURIComponent(pk)}/feed/live`));
  async function standings(date) {
    const j = await get(`v1/standings?leagueId=103&season=${date.slice(0, 4)}&date=${date}`);
    const east = (j.records || []).find(r => r.division && r.division.id === 201);
    return east ? east.teamRecords.map(t => ({ team: abbr(t.team), w: t.wins, l: t.losses, gb: t.gamesBack })) : [];
  }

  const api = { schedule, game, standings, lastGameDay, fromFeed, summary };
  if (typeof module !== 'undefined') module.exports = api; else root.Live = api;
})(typeof self !== 'undefined' ? self : this);
