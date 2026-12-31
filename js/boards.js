/* Turns a game state into board markup. One renderer per layout family. */
(function (root) {
  const { team } = root.Parks;
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const range = (a, b) => Array.from({ length: Math.max(0, b - a) }, (_, i) => a + i);

  // Boards show a fixed number of inning columns; extra innings slide the window along.
  const windowOf = (g, cols) => { const n = Math.max(g.line[0].length, g.line[1].length, g.inn || 0); return Math.max(0, n - cols); };
  const isNow = (g, k, i) => g.status === 'live' && g.half === k && i === g.inn - 1;
  const cell = (g, k, i) => { const v = g.line[k][i]; return `<td class="${isNow(g, k, i) ? 'now' : ''}"><i>${v ?? ''}</i></td>`; };
  const when = g => {
    if (g.status === 'final') { const n = Math.max(g.line[0].length, g.line[1].length); return n > 9 ? `Final/${n}` : 'Final'; }
    if (g.status === 'pre') return g.start ? new Date(g.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : g.detail || 'Today';
    return `${g.half ? 'Bot' : 'Top'} ${g.inn}`;
  };
  const batting = g => g.sides[g.half] || g.sides[0];
  const batter = g => { const s = batting(g); return g.status === 'live' && s.up >= 0 ? s.lineup[s.up] : null; };
  const runner = (g, b) => { const v = g.bases[b]; return v === null || v === undefined ? '' : typeof v === 'number' ? (batting(g).lineup[v] || {}).name : v; };

  const diamond = g => {
    const on = [0, 1, 2].map(b => g.bases[b] !== null && g.bases[b] !== undefined);
    const names = ['first', 'second', 'third'].filter((_, i) => on[i]);
    const sq = (x, y, o) => `<rect x="${x - 11}" y="${y - 11}" width="22" height="22" transform="rotate(45 ${x} ${y})" class="${o ? 'on' : ''}"/>`;
    return `<svg class="dia" viewBox="0 0 100 62" role="img" aria-label="${names.length ? 'Runners on ' + names.join(' and ') : 'Bases empty'}">${sq(78, 42, on[0])}${sq(50, 17, on[1])}${sq(22, 42, on[2])}</svg>`;
  };
  const lamps = (n, max, cls) => `<span class="lamps ${cls}">${range(0, max).map(i => `<b class="${i < n ? 'on' : ''}"></b>`).join('')}</span>`;
  const count = g => [['Ball', g.b, 3, 'ba'], ['Strike', g.s, 2, 'st'], ['Out', g.o, 2, 'ou']]
    .map(([t, n, m, c]) => `<div role="img" aria-label="${t}s: ${n}"><span>${t}</span>${lamps(n, m, c)}</div>`).join('');

  /* Eyelet digits: the 5 by 7 dot grid of Wrigley's batter and count dials */
  const DIG = ['0E11111111110E', '040C040404040E', '0E11010204081F', '1F02040201110E', '02060A121F0202', '1F101E0101110E', '0608101E11110E', '1F010204080808', '0E11110E11110E', '0E11110F01020C'].map(s => s.replace(' ', ''));
  const dial = (v, n, label) => {
    const t = String(v ?? '').padStart(n, ' ').slice(-n);
    return `<svg class="dial" viewBox="0 0 ${n * 34} 42" role="img" aria-label="${esc(label)} ${esc(v)}">${[...t].map((c, k) => range(0, 35).map(i => {
      const row = /\d/.test(c) ? parseInt(DIG[+c].substr(Math.floor(i / 5) * 2, 2), 16) : 0;
      return `<circle cx="${k * 34 + 5 + (i % 5) * 6}" cy="${3 + Math.floor(i / 5) * 6}" r="2.5" class="${row >> (4 - (i % 5)) & 1 ? 'on' : ''}"/>`;
    }).join('')).join('')}</svg>`;
  };

  function strip(g, others, park) { // every park: who's up, who's on, what just happened
    const p = batter(g), d = g.sides[1 - g.half];
    const manual = park.layout === 'wrigley' || park.layout === 'monster';
    return `<div class="ribbon">${manual ? `${diamond(g)}<p>${p ? `<b>${esc(p.num)} ${esc(p.name)}</b> batting, <b>${esc(d.pitcher.name)}</b> pitching` : `<b>${esc(when(g))}</b>`}</p>` : `<b>${esc(when(g))}</b>`}<p class="last">${esc(g.status === 'final' ? g.last.replace('Final: ', '') : g.last)}</p></div>`;
  }
  function outOfTown(others, park) {
    if (!others.length || park.layout === 'wrigley' || park.layout === 'monster') return '';
    return `<div class="oot ${park.oot || 'lit'}"><h3>Around the league</h3><ul>${others.slice(0, 12).map(g => `<li>${[0, 1].map(k => `<span>${esc(team(g.sides[k].team).abbr)}</span><i>${g.status === 'pre' ? '' : g.sides[k].R}</i>`).join('')}<em>${esc(when(g))}</em></li>`).join('')}</ul></div>`;
  }

  /* ---------- Wrigley Field ---------- */
  function wrigley(g, others) {
    const league = (name, games) => {
      const rows = games.map(x => {
        const from = windowOf(x, 10);
        return `<tbody class="${x === g ? 'main' : ''}">${[0, 1].map(k => `<tr><th scope="row">${esc(team(x.sides[k].team).city)}</th><td class="p"><i>${esc(x.status === 'live' ? x.sides[k].pitcher.num : '')}</i></td>${range(from, from + 10).map(i => cell(x, k, i)).join('')}<td class="r"><i>${x.status === 'pre' ? '' : x.sides[k].R}</i></td></tr>`).join('')}</tbody>`;
      }).join('');
      const f = games.length && games[0] === g ? windowOf(g, 10) : 0;
      return `<section class="lg"><h3>${name}</h3><table><thead><tr><th></th><th class="p">P</th>${range(f, f + 10).map(i => `<th>${i + 1}</th>`).join('')}<th class="r">R</th></tr></thead>${rows}</table></section>`;
    };
    const of = lg => others.filter(x => team(x.sides[1].team).lg === lg);
    const p = batter(g), nm = g.sides.map(s => team(s.team).city);
    return `<div class="wr">${league('National', [g, ...of('NL').slice(0, 5)])}
      <section class="mid"><div class="bat"><span>Batter</span>${dial(p ? p.num : '', 2, 'Batter')}</div>
      <div class="cnt">${[['Ball', g.b], ['Strike', g.s], ['Out', g.o]].map(([t, v]) => `<div><span>${t}</span>${dial(g.status === 'live' ? v : '', 1, t)}</div>`).join('')}</div>
      <div class="hits"><h4>Hits</h4>${[0, 1].map(k => `<div><span>${esc(nm[k])}</span>${dial(g.status === 'pre' ? '' : g.sides[k].H, 2, 'Hits')}</div>`).join('')}</div>
      <div class="ump"><h4>Umpires</h4>${['Plate', '1B', '2B', '3B'].map((t, i) => `<div><span>${t}</span><i>${esc((g.umps || [])[i])}</i></div>`).join('')}</div></section>
      ${league('American', of('AL').slice(0, 6))}</div>`;
  }

  /* ---------- Fenway Park ---------- */
  function monster(g, others, standings) {
    const f = windowOf(g, 10), p = batter(g);
    const small = lg => { const xs = others.filter(x => team(x.sides[1].team).lg === lg).slice(0, 4); return xs.length ? `<section class="mo"><h3>${lg === 'AL' ? 'American League' : 'National League'}</h3><div>${xs.map(x => `<table>${[0, 1].map(k => `<tr><td class="p"><i>${esc(x.status === 'live' ? x.sides[k].pitcher.num : '')}</i></td><th scope="row">${esc(team(x.sides[k].team).abbr)}</th><td><i>${x.status === 'pre' ? '' : x.sides[k].R}</i></td>${k ? '' : `<td rowspan="2" class="in"><i>${x.status === 'final' ? 'F' : x.status === 'pre' ? '' : x.inn}</i></td>`}</tr>`).join('')}</table>`).join('')}</div></section>` : ''; };
    return `<div class="mon"><section class="ml"><table><thead><tr><th></th><th class="p">P</th>${range(f, f + 10).map(i => `<th>${i + 1}</th>`).join('')}<th class="t">R</th><th class="t">H</th><th class="t">E</th></tr></thead><tbody>${[0, 1].map(k => `<tr><th scope="row">${esc(team(g.sides[k].team).city)}</th><td class="p"><i>${esc(g.sides[k].pitcher.num)}</i></td>${range(f, f + 10).map(i => cell(g, k, i)).join('')}${['R', 'H', 'E'].map(x => `<td class="t"><i>${g.status === 'pre' ? '' : g.sides[k][x]}</i></td>`).join('')}</tr>`).join('')}</tbody></table>
      <div class="lights"><div class="ab"><span>At bat</span><i>${esc(p ? p.num : '')}</i></div>${count(g)}</div></section>
      ${standings.length ? `<section class="ms"><h3>AL East</h3><table><thead><tr><th></th><th>W</th><th>L</th><th>GB</th></tr></thead><tbody>${standings.map(s => `<tr><th scope="row">${esc(team(s.team).city)}</th><td><i>${esc(s.w)}</i></td><td><i>${esc(s.l)}</i></td><td><i>${esc(s.gb)}</i></td></tr>`).join('')}</tbody></table></section>` : ''}
      ${small('AL')}${small('NL')}</div>`;
  }

  /* ---------- video boards ---------- */
  function led(g, park) {
    const f = windowOf(g, 9);
    const line = `<section class="line"><table><thead><tr><th></th>${range(f, f + 9).map(i => `<th>${i + 1}</th>`).join('')}<th class="t">R</th><th class="t">H</th><th class="t">E</th></tr></thead><tbody>${[0, 1].map(k => { const t = team(g.sides[k].team); return `<tr style="--c1:${t.c1};--c2:${t.c2}"><th scope="row"><span class="full">${esc(t.nick)}</span><span class="abb">${esc(t.abbr)}</span></th>${range(f, f + 9).map(i => cell(g, k, i)).join('')}${['R', 'H', 'E'].map(x => `<td class="t ${x}"><i>${g.status === 'pre' ? '' : g.sides[k][x]}</i></td>`).join('')}</tr>`; }).join('')}</tbody></table></section>`;
    const list = k => {
      const s = g.sides[k], t = team(s.team);
      return `<section class="lu ${k ? 'home' : 'away'}" style="--c1:${t.c1};--c2:${t.c2}"><h3>${esc(t.nick)}</h3><ol>${s.lineup.length ? s.lineup.map((p, i) => `<li class="${g.status === 'live' && g.half === k && i === s.up ? 'up' : ''}"><span class="n">${esc(p.num)}</span><span class="nm">${esc(p.name)}</span><span class="ps">${esc(p.pos)}</span><span class="st">${p.h}-${p.ab}</span></li>`).join('') : '<li class="none">Lineup not posted yet</li>'}</ol><p class="pit"><span>P</span><b>${esc(s.pitcher.num)} ${esc(s.pitcher.name)}</b><span>${s.pitcher.pitches || 0} pitches</span></p></section>`;
    };
    const p = batter(g), s = batting(g), t = team(s.team), d = g.sides[1 - g.half];
    const jersey = (c, trim, num, name) => `<svg class="jer" viewBox="0 0 200 190" aria-hidden="true"><path d="M62 8L8 44L30 92L52 78V190H148V78L170 92L192 44L138 8Q100 34 62 8Z" fill="${c}"/><path d="M52 78V190H70V60ZM8 44L30 92L52 78L40 24Z" fill="#000" opacity=".2"/><path d="M62 8Q100 34 138 8M8 44L30 92M192 44L170 92" fill="none" stroke="${trim}" stroke-width="7"/><text x="100" y="66" text-anchor="middle" font-size="22" font-weight="700" fill="#fff" ${name.length > 8 ? 'textLength="92" lengthAdjust="spacingAndGlyphs"' : ''}>${esc(name.toUpperCase())}</text><text x="100" y="156" text-anchor="middle" font-size="92" font-weight="700" fill="#fff" stroke="${trim}" stroke-width="2">${esc(num)}</text></svg>`;
    const more = p ? [p.hr ? `${p.hr} HR` : '', p.rbi ? `${p.rbi} RBI` : ''].filter(Boolean).join(', ') : '';
    const lead = g.sides[g.sides[1].R >= g.sides[0].R ? 1 : 0], lt = team(lead.team);
    const at = `<section class="abx" style="--c1:${p ? t.c1 : lt.c1};--c2:${p ? t.c2 : lt.c2}">${p ? `${jersey(t.c1, t.c2, p.num, p.name)}<div class="who"><small>At bat</small><strong>${esc(p.name)}</strong><span>${p.h} for ${p.ab} today${more ? ', ' + more : ''}</span><span>vs. ${esc(d.pitcher.name)}${g.speed ? `, ${g.speed} mph` : ''}</span></div>`
      : `${jersey(lt.c1, lt.c2, g.status === 'final' ? lead.R : '', lt.nick)}<div class="who"><small>${g.status === 'pre' ? 'First pitch' : 'Final'}</small><strong>${g.status === 'pre' ? esc(when(g)) : `${g.sides[0].R}\u2013${g.sides[1].R}`}</strong><span>${esc(team(g.sides[0].team).nick)} at ${esc(team(g.sides[1].team).nick)}</span>${g.weather ? `<span>${esc(g.weather)}</span>` : ''}</div>`}</section>
      <section class="sit">${diamond(g)}<div class="cnts">${count(g)}</div></section>`;
    return `<div class="led ${park.layout}">${line}${list(0)}<div class="cen">${at}</div>${list(1)}</div>`;
  }

  const board = (g, others, standings, park) => park.layout === 'wrigley' ? wrigley(g, others) : park.layout === 'monster' ? monster(g, others, standings) : led(g, park);
  root.Boards = { board, strip, outOfTown, esc, when, batter, runner };
})(self);
